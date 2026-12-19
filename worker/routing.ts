// Real route travel times from openrouteservice's Matrix API (free plan,
// OpenStreetMap data), used when an ORS_API_KEY Worker secret is set.
// Limits from openrouteservice's hosted-API restrictions page: up to 3,500
// origin x destination pairs per request. The free plan's matrix quota is
// counted per request, so we make one request per travel mode in use.
// Public transport has no ORS profile, so transit stays an estimate.

const ORS_MATRIX = 'https://api.heigit.org/openrouteservice/v2/matrix';
const PROFILE: Record<string, string> = {
  driving: 'driving-car',
  cycling: 'cycling-regular',
  walking: 'foot-walking',
};
const MAX_PAIRS = 3500;

export interface LatLng {
  lat: number;
  lng: number;
}

/**
 * Minutes from each origin to each destination, as rows[origin][destination],
 * with null where ORS found no route. Throws on any failed call.
 */
async function matrix(apiKey: string, profile: string, origins: LatLng[], destinations: LatLng[]): Promise<(number | null)[][]> {
  const rows: (number | null)[][] = origins.map(() => []);
  // Keep each request within the pair limit by splitting the destinations.
  const chunk = Math.max(1, Math.floor(MAX_PAIRS / origins.length));
  for (let start = 0; start < destinations.length; start += chunk) {
    const dests = destinations.slice(start, start + chunk);
    const locations = [...origins, ...dests].map((p) => [p.lng, p.lat]);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    let data: { durations?: (number | null)[][] };
    try {
      const res = await fetch(`${ORS_MATRIX}/${profile}`, {
        method: 'POST',
        headers: { Authorization: apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          locations,
          sources: origins.map((_, i) => i),
          destinations: dests.map((_, i) => origins.length + i),
          metrics: ['duration'],
        }),
        signal: controller.signal,
      });
      const text = await res.text();
      if (!res.ok) throw new Error(`openrouteservice ${profile} ${res.status}: ${text.slice(0, 200)}`);
      data = JSON.parse(text);
    } finally {
      clearTimeout(timer);
    }
    if (!Array.isArray(data.durations) || data.durations.length !== origins.length) {
      throw new Error(`openrouteservice ${profile}: unexpected response`);
    }
    data.durations.forEach((row, i) => {
      for (let j = 0; j < dests.length; j++) {
        const s = row?.[j];
        rows[i].push(typeof s === 'number' && Number.isFinite(s) ? Math.round(s / 60) : null);
      }
    });
  }
  return rows;
}

/**
 * Route minutes per participant per venue: result[userId][venueIndex].
 * A mode ORS can't route (transit), a failed call or a missing route gives
 * no entry, and the caller falls back to its estimate for that pair.
 */
export async function routeMinutes(
  apiKey: string,
  people: { user_id: string; location: LatLng; transport_mode?: string }[],
  venues: LatLng[],
): Promise<{ minutes: Record<string, (number | null)[]>; routed: number; failed: string[] }> {
  const byProfile = new Map<string, typeof people>();
  for (const p of people) {
    const profile = PROFILE[p.transport_mode ?? 'driving'];
    if (!profile) continue;
    (byProfile.get(profile) ?? byProfile.set(profile, []).get(profile)!).push(p);
  }
  const minutes: Record<string, (number | null)[]> = {};
  const failed: string[] = [];
  let routed = 0;
  await Promise.all(
    [...byProfile].map(async ([profile, group]) => {
      try {
        const rows = await matrix(apiKey, profile, group.map((p) => p.location), venues);
        group.forEach((p, i) => {
          minutes[p.user_id] = rows[i];
          routed += 1;
        });
      } catch (e) {
        failed.push((e as Error).message);
      }
    }),
  );
  return { minutes, routed, failed };
}
