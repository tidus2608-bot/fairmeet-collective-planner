// FairMeet Score: one 0-100 number per venue that people can read and compare,
// plus the parts it is made of, so the app can explain "Why this venue?".
//
// Parts (each 0-100, higher is better):
//   Fairness     100 when everyone travels the same time; falls with the gap
//                between the longest and shortest trip, as a share of the
//                longest trip. 20/20/20 -> 100, 10/20 -> 50.
//   Travel time  100 for a 0-minute average trip, 0 at 60 minutes or more.
//   Quality      the venue's rating out of 5. OpenStreetMap has no ratings,
//                so when a venue has none this part is left out and the
//                other weights are scaled up to fill its share.
//   Distance     100 at the group's centre point, 0 at the edge of the
//                search area.
//
// Weights put fairness first, like the server's ranking does.
export const SCORE_WEIGHTS = { fairness: 0.4, travel: 0.3, quality: 0.2, distance: 0.1 } as const;

const TRAVEL_SCALE_MINUTES = 60;

export interface LatLng {
  lat: number;
  lng: number;
}

export interface ScoreInput {
  travelTimes: number[]; // minutes, one per person
  // How many people the venue should have times for. When some are missing
  // (a route couldn't be worked out), there is no fair group score.
  expectedPeople?: number;
  rating?: number | null; // 0-5, 0 or null = unknown
  location?: LatLng | null;
  centre?: LatLng | null;
  radiusMetres?: number | null;
}

export interface ScoreBreakdown {
  score: number; // 0-100, one decimal
  fairness: number;
  travel: number;
  quality: number | null;
  distance: number | null;
  avgMinutes: number;
  maxMinutes: number;
  minMinutes: number;
  spreadMinutes: number;
  distanceMetres: number | null;
  // Weights actually used, after leaving out parts with no data.
  weights: { fairness: number; travel: number; quality: number; distance: number };
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const round1 = (v: number) => Math.round(v * 10) / 10;

export function distanceMetres(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Returns null when there are no travel times to score, or when someone's
// time is missing, because scoring part of the group would look fairer than it is.
export function fairMeetScore(input: ScoreInput): ScoreBreakdown | null {
  const times = input.travelTimes.filter((t) => Number.isFinite(t) && t >= 0);
  if (times.length === 0) return null;
  if (input.expectedPeople != null && times.length < input.expectedPeople) return null;
  const maxT = Math.max(...times);
  const minT = Math.min(...times);
  const avgT = times.reduce((s, v) => s + v, 0) / times.length;
  const spread = maxT - minT;

  const fairness = maxT > 0 ? 100 * clamp01(1 - spread / maxT) : 100;
  const travel = 100 * clamp01(1 - avgT / TRAVEL_SCALE_MINUTES);
  const rating = Number(input.rating ?? 0);
  const quality = rating > 0 ? 100 * clamp01(rating / 5) : null;

  let dist: number | null = null;
  let distance: number | null = null;
  if (input.location && input.centre && input.radiusMetres && input.radiusMetres > 0) {
    dist = distanceMetres(input.location, input.centre);
    distance = 100 * clamp01(1 - dist / input.radiusMetres);
  }

  const raw = {
    fairness: SCORE_WEIGHTS.fairness,
    travel: SCORE_WEIGHTS.travel,
    quality: quality == null ? 0 : SCORE_WEIGHTS.quality,
    distance: distance == null ? 0 : SCORE_WEIGHTS.distance,
  };
  const total = raw.fairness + raw.travel + raw.quality + raw.distance;
  const weights = {
    fairness: raw.fairness / total,
    travel: raw.travel / total,
    quality: raw.quality / total,
    distance: raw.distance / total,
  };
  const score =
    weights.fairness * fairness +
    weights.travel * travel +
    weights.quality * (quality ?? 0) +
    weights.distance * (distance ?? 0);

  return {
    score: round1(score),
    fairness: Math.round(fairness),
    travel: Math.round(travel),
    quality: quality == null ? null : Math.round(quality),
    distance: distance == null ? null : Math.round(distance),
    avgMinutes: Math.round(avgT),
    maxMinutes: maxT,
    minMinutes: minT,
    spreadMinutes: spread,
    distanceMetres: dist == null ? null : Math.round(dist),
    weights,
  };
}

export type SortKey = 'score' | 'fairest' | 'quickest' | 'shortest-max' | 'rating' | 'closest' | 'name';

export const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'score', label: 'FairMeet Score' },
  { value: 'fairest', label: 'Most equal travel times' },
  { value: 'quickest', label: 'Shortest average trip' },
  { value: 'shortest-max', label: 'Shortest longest trip' },
  { value: 'rating', label: 'Highest rating' },
  { value: 'closest', label: 'Closest to the centre' },
  { value: 'name', label: 'Name (A-Z)' },
];

export interface Sortable {
  name: string;
  rating?: number | null;
  breakdown: ScoreBreakdown | null;
}

// Venues without travel data always go last, whatever the sort.
export function sortScored<T extends Sortable>(items: T[], key: SortKey): T[] {
  const val = (b: ScoreBreakdown | null, f: (b: ScoreBreakdown) => number | null) => (b ? f(b) : null);
  const compareNum = (a: number | null, b: number | null, asc: boolean) => {
    if (a == null && b == null) return 0;
    if (a == null) return 1;
    if (b == null) return -1;
    return asc ? a - b : b - a;
  };
  return [...items].sort((a, b) => {
    let c = 0;
    switch (key) {
      case 'score':
        c = compareNum(val(a.breakdown, (x) => x.score), val(b.breakdown, (x) => x.score), false);
        break;
      case 'fairest':
        c = compareNum(val(a.breakdown, (x) => x.spreadMinutes), val(b.breakdown, (x) => x.spreadMinutes), true);
        break;
      case 'quickest':
        c = compareNum(val(a.breakdown, (x) => x.avgMinutes), val(b.breakdown, (x) => x.avgMinutes), true);
        break;
      case 'shortest-max':
        c = compareNum(val(a.breakdown, (x) => x.maxMinutes), val(b.breakdown, (x) => x.maxMinutes), true);
        break;
      case 'rating': {
        const ra = Number(a.rating ?? 0) || null;
        const rb = Number(b.rating ?? 0) || null;
        c = compareNum(ra, rb, false);
        break;
      }
      case 'closest':
        c = compareNum(val(a.breakdown, (x) => x.distanceMetres), val(b.breakdown, (x) => x.distanceMetres), true);
        break;
      case 'name':
        c = a.name.localeCompare(b.name);
        break;
    }
    // Ties: higher score first, then name, so the order is stable.
    if (c === 0 && key !== 'score') {
      c = compareNum(val(a.breakdown, (x) => x.score), val(b.breakdown, (x) => x.score), false);
    }
    if (c === 0) c = a.name.localeCompare(b.name);
    return c;
  });
}
