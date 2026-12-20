import { venuePhotoUrl } from '@/lib/venue';
import { useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import { MapPin, Star, ExternalLink, MessageCircle, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { MeetupRow } from '@/hooks/useMeetups';

interface Props {
  meetup: MeetupRow;
  onOpenChat: () => void;
}

export default function WinnerView({ meetup, onOpenChat }: Props) {
  const fired = useRef(false);
  const venue = meetup.final_venue;

  useEffect(() => {
    if (fired.current || !venue) return;
    fired.current = true;
    confetti({
      particleCount: 120,
      spread: 70,
      origin: { y: 0.6 },
      // Material 3 scheme colours from index.css (primary, containers, tertiary)
      colors: ['#494bd6', '#e1e0ff', '#c0c1ff', '#0e6c4a', '#a1f4c9'],
    });
  }, [venue]);

  if (!venue) return null;

  const finalVenueData = meetup.venue_suggestions?.find((v) => v.name === venue.name);
  const travelTimes = finalVenueData?.travel_times;
  const participants = meetup.participants || [];

  const times = travelTimes ? Object.values(travelTimes) : [];
  const avgTime = times.length > 0 ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : null;
  const maxTime = times.length > 0 ? Math.max(...times) : null;
  const rating = finalVenueData?.rating ? Number(finalVenueData.rating) : null;

  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${venue.location?.lat},${venue.location?.lng}`;

  return (
    <div className="space-y-6 py-4">
      {/* Celebration header */}
      <div className="text-center space-y-3">
        <div className="mx-auto flex h-16 w-16 animate-bounce items-center justify-center rounded-full bg-primary-container text-3xl">
          🎉
        </div>
        <div>
          <h1 className="text-headline-medium text-primary">We have a winner!</h1>
          <p className="mt-1 text-body-medium text-on-surface-variant">The fairest venue for everyone in the group</p>
        </div>
      </div>

      {/* Winner venue card */}
      <Card className="overflow-hidden">
        <CardContent className="p-0">
          {/* Venue image placeholder */}
          {finalVenueData?.photo_reference && venuePhotoUrl(finalVenueData.photo_reference, 800) ? (
            <div className="relative h-48 w-full">
              <img
                src={venuePhotoUrl(finalVenueData.photo_reference, 800) ?? undefined}
                alt={venue.name}
                className="w-full h-full object-cover"
              />
              {rating != null && (
                <div className="absolute right-3 top-3 flex h-8 items-center gap-1 rounded-small bg-surface-container-low px-3 text-label-large text-on-surface shadow-elevation-2">
                  <Star className="w-3 h-3 fill-current" />
                  {rating.toFixed(1)}
                </div>
              )}
            </div>
          ) : (
            <div className="h-32 bg-surface-container-low flex items-center justify-center text-on-surface-variant/30">
              <MapPin className="w-10 h-10" />
            </div>
          )}

          <div className="p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-title-large text-on-surface">{venue.name}</h2>
                {rating != null && (
                  <div className="flex items-center gap-0.5 mt-1">
                    {[...Array(5)].map((_, i) => (
                      <Star
                        key={i}
                        className={`w-3.5 h-3.5 ${i < Math.round(rating) ? 'fill-amber-400 text-amber-400' : 'text-outline-variant'}`}
                      />
                    ))}
                    <span className="text-body-medium text-on-surface-variant ml-1">{rating.toFixed(1)}</span>
                  </div>
                )}
              </div>
            </div>

            <p className="text-body-medium text-on-surface-variant flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 flex-shrink-0 text-primary" />
              {venue.address}
            </p>

            {maxTime != null && (
              <p className="text-body-small text-on-surface-variant flex items-center gap-1">
                <Clock className="w-3 h-3 text-primary" />
                Longest trip: <span className="font-medium text-on-surface ml-1">{maxTime} min</span>
              </p>
            )}

            <Button asChild size="lg" className="w-full">
              <a href={directionsUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink /> Get Directions
              </a>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Fairness card */}
      {(avgTime != null || maxTime != null || participants.length > 0) && (
        <Card variant="filled">
          <CardContent className="space-y-4 p-4 sm:p-4">
            <h3 className="text-title-small text-on-surface">Why it's the fairest choice</h3>
            {avgTime != null && maxTime != null && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-body-medium">
                  <span className="text-on-surface-variant">Travel time variance</span>
                  <span className="font-medium text-tertiary">
                    Low (±{Math.round(maxTime - avgTime)} min)
                  </span>
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-tertiary-container">
                  <div
                    className="h-full rounded-full bg-tertiary"
                    style={{ width: `${maxTime > 0 ? Math.max(10, 100 - ((maxTime - avgTime) / maxTime) * 100) : 100}%` }}
                  />
                </div>
              </div>
            )}
            {participants.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-body-medium">
                  <span className="text-on-surface-variant">Attendees notified</span>
                  <span className="font-medium text-tertiary">
                    {participants.length} / {participants.length}
                  </span>
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-tertiary-container">
                  <div className="h-full w-full rounded-full bg-tertiary" />
                </div>
              </div>
            )}
            {avgTime != null && (
              <p className="text-body-small text-on-surface-variant flex items-center gap-1">
                <Clock className="w-3 h-3" />
                Average trip: <span className="font-medium text-on-surface ml-1">{avgTime} min</span>
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <Button variant="tonal" size="lg" onClick={onOpenChat} className="w-full">
        <MessageCircle /> Open Chat
      </Button>
    </div>
  );
}
