import { useMemo, useState } from 'react';
import { Plus, Loader2, MapPin, Star, Clock, Trash2, RefreshCw, Globe, Phone, Award, Sparkles } from 'lucide-react';
import { FilterChip } from '@/components/ui/chip';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { MeetupRow, VenueRow, useAddVenues, useToggleVenuePoll, useDeleteVenue } from '@/hooks/useMeetups';
import MeetupMap from '@/components/MeetupMap';
import AddVenueDialog from '@/components/meetup/AddVenueDialog';
import { api } from '@/lib/api';
import { venuePhotoUrl, priceLevelLabel, fairZoneRadius } from '@/lib/venue';
import { fairMeetScore, sortScored, type SortKey } from '@/lib/score';
import SortSelect from '@/components/SortSelect';
import VenueScore from '@/components/VenueScore';
import FavoriteButton from '@/components/FavoriteButton';
import type { Participant, TransportMode, VenueCategory } from '@/types/meetup';
import { toast } from 'sonner';

const categories = ['Food', 'Drinks', 'Coffee'] as const;

interface Props {
  meetup: MeetupRow;
  userId: string;
}

export default function VenuesTab({ meetup, userId }: Props) {
  const addVenues = useAddVenues();
  const togglePoll = useToggleVenuePoll();
  const deleteVenue = useDeleteVenue();
  const [activeFilter, setActiveFilter] = useState<string | null>(null);
  const [loadingVenues, setLoadingVenues] = useState(false);
  const [confirmRefresh, setConfirmRefresh] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('score');
  const isOrganizer = meetup.organizer_id === userId;

  const participants = meetup.participants || [];
  const venues = meetup.venue_suggestions || [];
  const locatedParticipants = participants.filter((p) => p.location);

  const midpoint = (() => {
    const locs = locatedParticipants.map((p) => p.location!);
    if (locs.length === 0) return undefined;
    return {
      lat: locs.reduce((s, l) => s + l.lat, 0) / locs.length,
      lng: locs.reduce((s, l) => s + l.lng, 0) / locs.length,
    };
  })();

  const searchRadius = fairZoneRadius(locatedParticipants.map((p) => p.location!));
  // FairMeet Score for every venue, from the travel times saved with it.
  const scored = useMemo(
    () =>
      venues.map((v) => ({
        venue: v,
        name: v.name,
        rating: Number(v.rating) || null,
        missing: locatedParticipants.filter((p) => v.travel_times?.[p.user_id] == null).length,
        breakdown: fairMeetScore({
          travelTimes: locatedParticipants
            .map((p) => v.travel_times?.[p.user_id])
            .filter((t): t is number => t != null),
          expectedPeople: locatedParticipants.length,
          rating: Number(v.rating),
          location: v.location,
          centre: midpoint,
          radiusMetres: searchRadius,
        }),
      })),
    // midpoint is rebuilt each render; its coordinates are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [venues, locatedParticipants.map((p) => p.user_id).join(','), midpoint?.lat, midpoint?.lng, searchRadius],
  );
  const breakdownById = new Map(scored.map((s) => [s.venue.id, s.breakdown]));
  const missingById = new Map(scored.map((s) => [s.venue.id, s.missing]));
  const topId = sortScored(scored, 'score').find((s) => s.breakdown)?.venue.id;
  const sortedVenues = sortScored(scored, sortKey).map((s) => s.venue);
  const anyRated = scored.some((s) => s.rating);
  const filteredVenues = activeFilter ? sortedVenues.filter((v) => v.category === activeFilter) : sortedVenues;

  const mapParticipants = participants.map((p) => ({
    id: p.id,
    userId: p.user_id,
    userName: p.user_name,
    location: p.location || undefined,
    address: p.address || undefined,
    transportMode: p.transport_mode as TransportMode,
    status: p.status as Participant['status'],
  }));

  const mapVenues = filteredVenues.map((v) => ({
    id: v.id,
    name: v.name,
    category: v.category as VenueCategory,
    rating: Number(v.rating),
    address: v.address,
    location: v.location,
    travelTimes: v.travel_times || undefined,
    aiTheme: v.ai_theme || undefined,
    inPoll: v.in_poll,
  }));

  const discoverVenues = async (replace: boolean) => {
    if (!midpoint) {
      toast.error('Set at least one participant location on the Prefs tab first');
      return;
    }
    setLoadingVenues(true);
    try {
      const departureTime =
        meetup.scheduled_at && new Date(meetup.scheduled_at).getTime() > Date.now()
          ? meetup.scheduled_at
          : undefined;
      // The server reads everyone's saved locations and preferences itself.
      const data = await api<{ venues?: VenueRow[] }>(`/meetups/${meetup.id}/search-venues`, {
        body: { departureTime },
      });
      const found: VenueRow[] = data?.venues ?? [];
      if (!found.length) {
        toast.warning('No venues matched — try widening your preferences in Settings.');
        return;
      }
      // On append, skip venues already in the list so we don't pile up duplicates.
      let toAdd = found;
      if (!replace) {
        const existing = new Set(
          venues.map((v) => v.google_place_id).filter(Boolean) as string[],
        );
        toAdd = found.filter((v) => !v.google_place_id || !existing.has(v.google_place_id));
        if (!toAdd.length) {
          toast.info('No new venues found — try widening your preferences in Settings.');
          return;
        }
      }
      await addVenues.mutateAsync({ meetupId: meetup.id, venues: toAdd, replace });
      toast.success(
        replace
          ? `Found ${toAdd.length} fair venue${toAdd.length === 1 ? '' : 's'}!`
          : `Added ${toAdd.length} new venue${toAdd.length === 1 ? '' : 's'}!`,
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Could not reach the venue search service';
      toast.error(`Venue search failed: ${msg}`);
    } finally {
      setLoadingVenues(false);
    }
  };

  const handleDelete = (venue: VenueRow) => {
    deleteVenue.mutate(
      { venueId: venue.id, meetupId: meetup.id },
      {
        onSuccess: () => toast.success(`Removed ${venue.name}`),
        onError: () => toast.error('Could not remove venue'),
      },
    );
  };

  return (
    <div className="space-y-4">
      <MeetupMap
        participants={mapParticipants}
        venues={mapVenues}
        midpoint={midpoint}
        fairZoneRadius={searchRadius}
      />

      {locatedParticipants.length === 0 && (
        <Card>
          <CardContent className="p-6 text-center text-muted-foreground space-y-1">
            <MapPin className="w-6 h-6 mx-auto opacity-50" />
            <p className="text-body-medium font-medium">No participant locations yet</p>
            <p className="text-body-small">Ask everyone to set their starting point on the Prefs tab so FairMeet can find venues that are fair for the whole group.</p>
          </CardContent>
        </Card>
      )}

      {venues.length === 0 && locatedParticipants.length > 0 && (
        <Button onClick={() => discoverVenues(false)} className="w-full gap-2" disabled={loadingVenues}>
          {loadingVenues ? <Loader2 className="w-4 h-4 animate-spin" /> : <MapPin className="w-4 h-4" />}
          Find Fair Venues (by travel time)
        </Button>
      )}

      {venues.length === 0 && isOrganizer && locatedParticipants.length > 0 && (
        <AddVenueDialog meetupId={meetup.id} userId={userId} />
      )}

      {venues.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex gap-2 overflow-x-auto pb-1 flex-1">
            <FilterChip selected={activeFilter === null} onClick={() => setActiveFilter(null)}>All</FilterChip>
            {categories.map((c) => (
              <FilterChip key={c} selected={activeFilter === c} onClick={() => setActiveFilter(c)}>{c}</FilterChip>
            ))}
          </div>
          <Button variant="secondary" size="sm" className="gap-1.5" onClick={() => discoverVenues(false)} disabled={loadingVenues}>
            {loadingVenues ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            Get suggestions
          </Button>
          <SortSelect value={sortKey} onChange={setSortKey} showRating={anyRated} />
          {isOrganizer && (
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setConfirmRefresh(true)} disabled={loadingVenues}>
              {loadingVenues ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              Refresh
            </Button>
          )}
        </div>
      )}

      {venues.length > 0 && isOrganizer && <AddVenueDialog meetupId={meetup.id} userId={userId} />}

      {loadingVenues && venues.length === 0 && (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Card key={i}><CardContent className="p-4 space-y-3">
              <Skeleton className="h-32 w-full rounded-lg" />
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
            </CardContent></Card>
          ))}
        </div>
      )}

      <div className="grid items-start gap-3 lg:grid-cols-2">
        {filteredVenues.map((v) => {
          const photo = venuePhotoUrl(v.photo_reference);
          const price = priceLevelLabel(v.price_level);
          const breakdown = breakdownById.get(v.id) ?? null;
          const isTop = v.id === topId;
          const canRemove = isOrganizer || v.added_by === userId;
          return (
            <Card key={v.id} className={isTop ? 'border-primary' : ''}>
              <CardContent className="p-0">
                {photo && (
                  <img src={photo} alt={v.name} className="w-full h-32 object-cover rounded-t-lg" loading="lazy" />
                )}
                <div className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h4 className="font-medium">{v.name}</h4>
                        {isTop && (
                          <Badge className="gap-0.5"><Award className="w-3 h-3" /> Top pick</Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        <Badge variant="secondary">{v.category}</Badge>
                        {Number(v.rating) > 0 && (
                          <span className="text-body-small text-muted-foreground flex items-center gap-0.5">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-400" /> {Number(v.rating).toFixed(1)}
                          </span>
                        )}
                        {price && <span className="text-body-small text-muted-foreground">{price}</span>}
                        {v.opening_hours?.open_now != null && (
                          <Badge variant={v.opening_hours.open_now ? 'default' : 'outline'}>
                            {v.opening_hours.open_now ? 'Open now' : 'Closed'}
                          </Badge>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center">
                      <FavoriteButton
                        place={{
                          place_ref: v.google_place_id || `${v.name}@${v.location.lat.toFixed(5)},${v.location.lng.toFixed(5)}`,
                          name: v.name,
                          category: v.category,
                          address: v.address,
                          location: v.location,
                        }}
                      />
                      {canRemove && (
                        <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive" onClick={() => handleDelete(v)} disabled={deleteVenue.isPending} aria-label={`Remove ${v.name}`}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>

                  <p className="text-body-medium text-muted-foreground">{v.address}</p>

                  {(v.website || v.phone) && (
                    <div className="flex flex-wrap gap-3 text-body-small">
                      {v.website && (
                        <a href={v.website} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-primary hover:underline">
                          <Globe className="w-3 h-3" /> Website
                        </a>
                      )}
                      {v.phone && (
                        <a href={`tel:${v.phone}`} className="flex items-center gap-1 text-primary hover:underline">
                          <Phone className="w-3 h-3" /> {v.phone}
                        </a>
                      )}
                    </div>
                  )}

                  <VenueScore breakdown={breakdown} missingPeople={missingById.get(v.id) ?? 0} />

                  {v.travel_times && Object.keys(v.travel_times).length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {participants
                        .filter((p) => v.travel_times?.[p.user_id] != null)
                        .map((p) => {
                          const mins = v.travel_times![p.user_id];
                          const worstT = Math.max(...Object.values(v.travel_times!));
                          const isWorst = mins === worstT;
                          return (
                            <Badge key={p.user_id} variant={isWorst ? 'default' : 'outline'} className="gap-1">
                              <Clock className="w-3 h-3" />
                              {p.user_name.split(' ')[0]} {mins}m
                            </Badge>
                          );
                        })}
                    </div>
                  )}

                  {v.ai_theme && (
                    <div className="rounded-medium bg-tertiary-container p-3 text-on-tertiary-container">
                      <p className="text-body-medium">✨ {v.ai_theme}</p>
                    </div>
                  )}

                  <div className="flex gap-2 flex-wrap">
                    {isOrganizer && !v.in_poll && (
                      <Button size="sm" variant="secondary" className="gap-1.5" onClick={() => togglePoll.mutate({ venueId: v.id, inPoll: true, meetupId: meetup.id })}>
                        <Plus className="w-3.5 h-3.5" /> Add to Vote
                      </Button>
                    )}
                    {isOrganizer && v.in_poll && (
                      <Button size="sm" variant="ghost" className="gap-1.5 text-muted-foreground" onClick={() => togglePoll.mutate({ venueId: v.id, inPoll: false, meetupId: meetup.id })}>
                        Remove from Vote
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <AlertDialog open={confirmRefresh} onOpenChange={setConfirmRefresh}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Refresh venues?</AlertDialogTitle>
            <AlertDialogDescription>
              This replaces the current suggestions with a fresh search using all participants' latest locations. Venues currently in the vote will be cleared.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => discoverVenues(true)}>Refresh</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
