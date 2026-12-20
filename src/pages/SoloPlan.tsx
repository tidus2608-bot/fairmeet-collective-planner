import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, X, Loader2, MapPin, Clock, Star, ExternalLink, Award, Users } from 'lucide-react';
import { FilterChip } from '@/components/ui/chip';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import PlacesAutocomplete from '@/components/PlacesAutocomplete';
import TopAppBar from '@/components/TopAppBar';
import MeetupMap from '@/components/MeetupMap';
import SortSelect from '@/components/SortSelect';
import VenueScore from '@/components/VenueScore';
import FavoriteButton from '@/components/FavoriteButton';
import { useAuth } from '@/hooks/useAuth';
import { api } from '@/lib/api';
import { fairMeetScore, sortScored, type SortKey } from '@/lib/score';
import type { TransportMode, VenueCategory } from '@/types/meetup';
import { toast } from 'sonner';

// Single-person planning: one person enters where everyone starts from and
// gets fair venues right away, with no account and nothing saved on the server.

const MODES: { value: TransportMode; label: string }[] = [
  { value: 'driving', label: 'Car / motorbike' },
  { value: 'cycling', label: 'Bike' },
  { value: 'walking', label: 'Walk' },
  { value: 'transit', label: 'Public transport' },
];
const CATEGORIES = ['Food', 'Coffee', 'Drinks'] as const;
const MIN_PEOPLE = 2;
const MAX_PEOPLE = 10;

interface Person {
  key: number;
  name: string;
  location: { lat: number; lng: number } | null;
  address: string;
  mode: TransportMode;
}

interface PlanVenue {
  name: string;
  category: string;
  rating: number;
  address: string;
  location: { lat: number; lng: number };
  travel_times: Record<string, number> | null;
  website: string | null;
  phone: string | null;
  opening_hours: { open_now?: boolean } | null;
  google_place_id: string | null;
}

interface PlanResult {
  midpoint: { lat: number; lng: number };
  radius: number;
  venues: PlanVenue[];
  source?: string;
  travel_time_source?: string;
}

let nextKey = 1;
const newPerson = (): Person => ({ key: nextKey++, name: '', location: null, address: '', mode: 'driving' });

export default function SoloPlan() {
  const { user } = useAuth();
  const [people, setPeople] = useState<Person[]>(() => [newPerson(), newPerson()]);
  const [categories, setCategories] = useState<string[]>(['Food', 'Coffee', 'Drinks']);
  const [openNow, setOpenNow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PlanResult | null>(null);
  // People as they were when the search ran, so results don't change while editing.
  const [searchedPeople, setSearchedPeople] = useState<Person[]>([]);
  const [sortKey, setSortKey] = useState<SortKey>('score');
  const [filter, setFilter] = useState<string | null>(null);

  const label = (p: Person, i: number) => p.name.trim() || `Person ${i + 1}`;
  const ready = people.filter((p) => p.location).length;

  const update = (key: number, patch: Partial<Person>) =>
    setPeople((list) => list.map((p) => (p.key === key ? { ...p, ...patch } : p)));

  const toggleCategory = (c: string) =>
    setCategories((list) => (list.includes(c) ? list.filter((x) => x !== c) : [...list, c]));

  const search = async () => {
    const located = people.filter((p) => p.location);
    if (located.length < MIN_PEOPLE) {
      toast.error('Add a starting location for at least 2 people');
      return;
    }
    if (!categories.length) {
      toast.error('Pick at least one kind of place');
      return;
    }
    setLoading(true);
    try {
      const data = await api<PlanResult>('/plan/search', {
        body: {
          people: located.map((p) => ({ location: p.location, transport_mode: p.mode })),
          categories,
          open_now: openNow,
        },
      });
      // Keep each person's label as numbered in the form.
      setSearchedPeople(located.map((p) => ({ ...p, name: label(p, people.indexOf(p)) })));
      setResult(data);
      setFilter(null);
      if (!data.venues.length) toast.warning('No places found within an hour for everyone. Try other kinds of places.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Venue search failed');
    } finally {
      setLoading(false);
    }
  };

  // The server names people p1, p2... in the order they were sent.
  const names: Record<string, string> = Object.fromEntries(searchedPeople.map((p, i) => [`p${i + 1}`, p.name]));

  const scored = useMemo(() => {
    if (!result) return [];
    return result.venues.map((v, i) => ({
      id: `${i}`,
      venue: v,
      name: v.name,
      rating: Number(v.rating) || null,
      missing: searchedPeople.length - Object.keys(v.travel_times ?? {}).length,
      breakdown: fairMeetScore({
        travelTimes: v.travel_times ? Object.values(v.travel_times) : [],
        expectedPeople: searchedPeople.length,
        rating: Number(v.rating),
        location: v.location,
        centre: result.midpoint,
        radiusMetres: result.radius,
      }),
    }));
  }, [result, searchedPeople.length]);
  const topId = sortScored(scored, 'score').find((s) => s.breakdown)?.id;
  const shown = sortScored(scored, sortKey).filter((s) => !filter || s.venue.category === filter);
  const estimated = result ? result.travel_time_source !== 'openrouteservice' && result.source === 'openstreetmap' : false;

  const mapPeople = searchedPeople.map((p, i) => ({
    id: `p${i + 1}`,
    userId: `p${i + 1}`,
    userName: p.name,
    location: p.location ?? undefined,
    address: p.address,
    transportMode: p.mode,
    status: 'location_set' as const,
  }));
  const mapVenues = shown.map((s) => ({
    id: s.id,
    name: s.venue.name,
    category: s.venue.category as VenueCategory,
    rating: Number(s.venue.rating),
    address: s.venue.address,
    location: s.venue.location,
  }));

  return (
    <div className="min-h-screen bg-background">
      <TopAppBar
        innerClassName="max-w-3xl md:max-w-3xl"
        title={
          <Link to={user ? '/dashboard' : '/'} className="focus-ring inline-flex items-center gap-2 rounded-small text-primary">
            <MapPin className="h-6 w-6" /> FairMeet
          </Link>
        }
        trailing={
          <Button variant="outline" asChild>
            <Link to={user ? '/dashboard' : '/'}>{user ? 'My meetups' : 'Sign in'}</Link>
          </Button>
        }
      />

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6">
        <section className="space-y-1">
          <h1 className="text-headline-medium text-on-surface">Quick plan</h1>
          <p className="text-body-medium text-muted-foreground">
            Enter where everyone is starting from and how they travel. FairMeet finds places where nobody travels much
            longer than the others. No account needed, and nothing you enter is saved.
          </p>
        </section>

        <section className="space-y-3" aria-label="Who is meeting">
          {people.map((p, i) => (
            <Card key={p.key}>
              <CardContent className="p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Input
                    aria-label={`Name for person ${i + 1}`}
                    placeholder={`Person ${i + 1} (optional name)`}
                    value={p.name}
                    maxLength={40}
                    onChange={(e) => update(p.key, { name: e.target.value })}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="shrink-0"
                    aria-label={`Remove ${label(p, i)}`}
                    disabled={people.length <= MIN_PEOPLE}
                    onClick={() => setPeople((list) => list.filter((x) => x.key !== p.key))}
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </div>
                <div className="grid gap-2 sm:grid-cols-[1fr_180px]">
                  <PlacesAutocomplete
                    placeholder="Starting location"
                    defaultValue={p.address}
                    onSelect={(place) => update(p.key, { location: { lat: place.lat, lng: place.lng }, address: place.address })}
                    // Editing the text after picking a place drops the old pick,
                    // so a search never uses a place that no longer matches the box.
                    onEdit={() => p.location && update(p.key, { location: null, address: '' })}
                  />
                  <Select value={p.mode} onValueChange={(v) => update(p.key, { mode: v as TransportMode })}>
                    <SelectTrigger aria-label={`How ${label(p, i)} travels`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MODES.map((m) => (
                        <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {p.location && <p className="text-body-small text-muted-foreground truncate">✓ {p.address}</p>}
              </CardContent>
            </Card>
          ))}
          <Button
            variant="outline"
            className="gap-2"
            disabled={people.length >= MAX_PEOPLE}
            onClick={() => setPeople((list) => [...list, newPerson()])}
          >
            <Plus className="w-4 h-4" /> Add another person
          </Button>
        </section>

        <section className="space-y-3" aria-label="What kind of place">
          <h2 className="text-title-medium text-on-surface">What kind of place?</h2>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <FilterChip
                key={c}
                selected={categories.includes(c)}
                aria-pressed={categories.includes(c)}
                onClick={() => toggleCategory(c)}
              >
                {c}
              </FilterChip>
            ))}
          </div>
          <label className="flex min-h-12 cursor-pointer items-center gap-3 text-body-large">
            <Checkbox checked={openNow} onCheckedChange={(v) => setOpenNow(v === true)} />
            Only places open now
          </label>
        </section>

        <Button className="w-full gap-2" onClick={search} disabled={loading || ready < MIN_PEOPLE}>
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <MapPin className="w-4 h-4" />}
          Find fair places ({ready} of {people.length} locations set)
        </Button>

        {result && (
          <section className="space-y-4" aria-label="Results">
            <MeetupMap participants={mapPeople} venues={mapVenues} midpoint={result.midpoint} fairZoneRadius={result.radius} />
            <div className="flex flex-wrap items-center gap-2">
              <FilterChip selected={filter === null} onClick={() => setFilter(null)}>All</FilterChip>
              {CATEGORIES.filter((c) => result.venues.some((v) => v.category === c)).map((c) => (
                <FilterChip key={c} selected={filter === c} onClick={() => setFilter(c)}>{c}</FilterChip>
              ))}
              <div className="ml-auto">
                <SortSelect value={sortKey} onChange={setSortKey} showRating={scored.some((s) => s.rating)} />
              </div>
            </div>
            <p className="text-body-small text-muted-foreground">
              {shown.length} place{shown.length === 1 ? '' : 's'}
              {estimated ? ' · travel times are estimates from distance' : ''}
            </p>

            <div className="grid items-start gap-3 lg:grid-cols-2">
              {shown.map((s) => {
                const v = s.venue;
                const times = v.travel_times ?? {};
                const worst = Object.values(times).length ? Math.max(...Object.values(times)) : null;
                return (
                  <Card key={s.id} variant={s.id === topId ? 'outlined' : 'elevated'} className={s.id === topId ? 'border-2 border-primary' : ''}>
                    <CardContent className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h2 className="text-title-medium">{v.name}</h2>
                            {s.id === topId && (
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
                            {v.opening_hours?.open_now != null && (
                              <Badge variant={v.opening_hours.open_now ? 'default' : 'outline'}>
                                {v.opening_hours.open_now ? 'Open now' : 'Closed'}
                              </Badge>
                            )}
                          </div>
                        </div>
                        <FavoriteButton
                          place={{
                            place_ref: v.google_place_id || `${v.name}@${v.location.lat.toFixed(5)},${v.location.lng.toFixed(5)}`,
                            name: v.name,
                            category: v.category,
                            address: v.address,
                            location: v.location,
                          }}
                        />
                      </div>
                      {v.address && <p className="text-body-medium text-muted-foreground">{v.address}</p>}
                      <VenueScore breakdown={s.breakdown} estimated={estimated} missingPeople={Math.max(0, s.missing)} />
                      <div className="flex flex-wrap gap-1.5">
                        {Object.entries(times).map(([pid, mins]) => (
                          <Badge key={pid} variant={mins === worst ? 'default' : 'outline'} className="gap-1">
                            <Clock className="w-3 h-3" /> {names[pid] ?? pid} {mins}m
                          </Badge>
                        ))}
                      </div>
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${v.location.lat},${v.location.lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-body-small text-primary hover:underline"
                      >
                        <ExternalLink className="w-3 h-3" /> Open in maps
                      </a>
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            <Card variant="filled" className="bg-secondary-container text-on-secondary-container">
              <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2 text-body-medium">
                  <Users className="w-4 h-4 mt-0.5 text-primary" />
                  <span>Want everyone to add their own location, vote and chat? Create a group meetup and share the invite link.</span>
                </div>
                <Button size="sm" asChild className="shrink-0">
                  <Link to={user ? '/dashboard' : '/'}>{user ? 'Create a meetup' : 'Sign in to plan together'}</Link>
                </Button>
              </CardContent>
            </Card>
          </section>
        )}
      </main>
    </div>
  );
}
