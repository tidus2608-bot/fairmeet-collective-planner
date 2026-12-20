import { Info } from 'lucide-react';
import type { ScoreBreakdown } from '@/lib/score';

interface Props {
  breakdown: ScoreBreakdown | null;
  // People with no travel time to this venue, when known.
  missingPeople?: number;
  // Shown when travel times are rough estimates rather than real routes.
  estimated?: boolean;
}

const pct = (w: number) => `${Math.round(w * 100)}%`;

function Row({ label, value, weight }: { label: string; value: string; weight?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-0.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium text-foreground tabular-nums">
        {value}
        {weight && <span className="ml-1.5 text-muted-foreground font-normal">({weight})</span>}
      </dd>
    </div>
  );
}

// The FairMeet Score (0-100) with a "Why this venue?" breakdown.
export default function VenueScore({ breakdown, estimated, missingPeople = 0 }: Props) {
  if (!breakdown) {
    return (
      <p className="text-body-small text-muted-foreground">
        {missingPeople > 0
          ? `No FairMeet Score: ${missingPeople} ${missingPeople === 1 ? 'person has' : 'people have'} no travel time to this place yet.`
          : 'No travel times yet, so no FairMeet Score.'}
      </p>
    );
  }
  const b = breakdown;
  const w = b.weights;
  return (
    <div className="space-y-1.5 rounded-medium bg-surface-container-highest px-3 py-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-label-medium text-on-surface-variant">FairMeet Score</span>
        <span className="text-title-large tabular-nums text-primary">
          {b.score.toFixed(1)}
          <span className="text-body-small font-normal text-muted-foreground"> / 100</span>
        </span>
      </div>
      <p className="text-body-small text-muted-foreground">
        Average {b.avgMinutes} min · longest {b.maxMinutes} min · gap {b.spreadMinutes} min
        {estimated ? ' · times are estimates' : ''}
      </p>
      <details className="text-body-small group">
        <summary className="flex min-h-8 cursor-pointer list-none select-none items-center gap-1 rounded-small text-label-large text-primary focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-secondary">
          <Info className="h-4 w-4" /> Why this venue?
        </summary>
        <dl className="mt-2 space-y-0.5">
          <Row label="Travel fairness" value={`${b.fairness} / 100`} weight={pct(w.fairness)} />
          <Row label="Travel time" value={`${b.travel} / 100`} weight={pct(w.travel)} />
          {b.quality != null && <Row label="Venue rating" value={`${b.quality} / 100`} weight={pct(w.quality)} />}
          {b.distance != null && <Row label="Closeness to the centre" value={`${b.distance} / 100`} weight={pct(w.distance)} />}
          {b.distanceMetres != null && (
            <Row
              label="Distance from the centre"
              value={b.distanceMetres >= 1000 ? `${(b.distanceMetres / 1000).toFixed(1)} km` : `${b.distanceMetres} m`}
            />
          )}
        </dl>
        <p className="mt-2 text-muted-foreground leading-relaxed">
          Fairness is 100 when everyone travels the same time and drops as the gap between the longest and shortest trip
          grows. Travel time is 100 for no travel and 0 at an hour.
          {b.quality == null ? ' This place has no rating, so rating is left out and the other parts count for more.' : ''}
        </p>
      </details>
    </div>
  );
}
