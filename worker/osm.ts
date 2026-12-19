// Free venue search with OpenStreetMap data, used when no Google key is set.
// Venues come from public Overpass API instances whose policies allow use in
// any project or are free without a key (Private.coffee, VK Maps, and the regional dresel.systems instance). OSM has no travel-time service here, so
// travel times are estimates from straight-line distance and typical speeds.
import { DEFAULT_PREFS, type Participant, type Prefs } from './venues';
import { isOpenAt, localTime } from './openingHours';
import { routeMinutes } from './routing';

const GLOBAL_OVERPASS_URLS = [
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.vk.com/osm/tools/overpass/api/interpreter',
];

// dresel.systems runs one instance per region (the plain /api/ path holds
// Europe only), so pick the one that covers the search area.
function dreselUrl(lat: number, lng: number): string {
  const base = 'https://ovp.dresel.systems';
  if (lat >= 35 && lng >= -25 && lng <= 45) return `${base}/api/interpreter`; // Europe
  if (lat >= 7 && lat < 23 && lng >= -118 && lng <= -59) return `${base}/api-ca/interpreter`; // Central America
  if (lat >= 15 && lng >= -170 && lng < -50) return `${base}/api-na/interpreter`; // North America
  if (lat < 15 && lng >= -92 && lng <= -30) return `${base}/api-sa/interpreter`; // South America
  if (lat < 38 && lat >= -36 && lng >= -20 && lng <= 52) return `${base}/api-af/interpreter`; // Africa
  if (lat < -10 && lng >= 110) return `${base}/api-oc/interpreter`; // Oceania
  if (lng > 25) return `${base}/api-as/interpreter`; // Asia
  return `${base}/api/interpreter`;
}

// Tries each instance in turn; a non-JSON reply (an error page) counts as a failure.
// An empty answer also moves on to the next instance, because a server with
// missing or stale data can return nothing for a busy area; the empty answer is
// returned only if every instance answered and none had places.
async function overpass(query: string, near: { lat: number; lng: number }): Promise<{ elements?: OsmElement[] }> {
  const problems: string[] = [];
  let empty: { elements?: OsmElement[] } | null = null;
  let failures = 0;
  for (const url of [...GLOBAL_OVERPASS_URLS, dreselUrl(near.lat, near.lng)]) {
    try {
      // GET keeps the query if the server redirects (a redirected POST loses its body).
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15_000);
      let res: Response;
      let text: string;
      try {
        res = await fetch(`${url}?data=${encodeURIComponent(query)}`, {
          headers: { Accept: 'application/json', 'User-Agent': 'FairMeet/1.0 (meetup planner)' },
          signal: controller.signal,
        });
        // Keep the timer running while the body streams, so a stalled server still times out.
        text = await res.text();
      } finally {
        clearTimeout(timer);
      }
      if (res.ok) {
        try {
          const data = JSON.parse(text) as { elements?: OsmElement[]; remark?: string };
          // A timeout or memory error comes back as JSON with a remark and no data.
          if (data.remark && /error/i.test(data.remark) && !data.elements?.length) {
            problems.push(`${new URL(url).host} remark: ${data.remark.slice(0, 200)}`);
            failures += 1;
            continue;
          }
          console.log(`Overpass ${new URL(url).host}: ${data.elements?.length ?? 0} elements${data.remark ? `, remark: ${data.remark.slice(0, 120)}` : ''}`);
          if (data.elements?.length) return data;
          empty ??= data;
          problems.push(`${new URL(url).host} returned no elements`);
          continue;
        } catch {
          // not JSON: fall through and record the error page
        }
      }
      // Overpass reports errors as an HTML page; keep its plain text.
      const plain = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      const at = plain.search(/(Error|runtime|remark)/i);
      problems.push(`${new URL(url).host} ${res.status} ${plain.slice(Math.max(0, at), Math.max(0, at) + 300)}`);
      failures += 1;
    } catch (e) {
      problems.push(`${new URL(url).host} ${(e as Error).message}`);
      failures += 1;
    }
  }
  // "No places" is a real answer only if every instance agreed; if any failed,
  // report an error so the user can try again instead of seeing an empty list.
  if (empty && failures === 0) {
    console.log(`Overpass: no instance had places (${problems.join(' | ')})`);
    return empty;
  }
  throw new Error(`All Overpass instances failed: ${problems.join(' | ')}`);
}

// Category -> OSM amenity values.
const CATEGORY_AMENITIES: Record<string, string[]> = {
  Food: ['restaurant', 'fast_food', 'food_court'],
  Coffee: ['cafe'],
  Drinks: ['bar', 'pub', 'biergarten'],
};

// Cuisine labels used by the app -> OSM cuisine tag values.
const CUISINE_TAG: Record<string, string> = {
  Italian: 'italian', Japanese: 'japanese', Korean: 'korean', Chinese: 'chinese', Thai: 'thai',
  Indian: 'indian', Mexican: 'mexican', Vietnamese: 'vietnamese', American: 'american',
  Mediterranean: 'mediterranean', French: 'french',
};

// Typical door-to-door speeds in km/h and a detour factor for street networks.
const SPEED_KMH: Record<string, number> = { walking: 4.5, cycling: 14, driving: 22, transit: 16 };
const DETOUR = 1.35;
const FIXED_MINUTES: Record<string, number> = { walking: 0, cycling: 2, driving: 5, transit: 8 };

function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function estimateMinutes(mode: string | undefined, metres: number): number {
  const m = mode && SPEED_KMH[mode] ? mode : 'driving';
  return Math.round(FIXED_MINUTES[m] + ((metres * DETOUR) / 1000 / SPEED_KMH[m]) * 60);
}

interface OsmElement {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

function addressOf(tags: Record<string, string>): string {
  const street = [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ');
  return [street, tags['addr:suburb'] || tags['addr:district'], tags['addr:city']].filter(Boolean).join(', ');
}

export async function searchVenuesOsm(
  located: Participant[],
  prefsFor: (userId: string) => Prefs,
  opts: { timeZone?: string; now?: Date; orsApiKey?: string } = {},
) {
  const allPrefs = located.map((p) => prefsFor(p.user_id));
  const maxTravelMin = Math.min(...allPrefs.map((pr) => pr.max_travel_minutes));
  const categories = [...new Set(allPrefs.flatMap((pr) => (pr.categories.length ? pr.categories : DEFAULT_PREFS.categories)))]
    .filter((c) => CATEGORY_AMENITIES[c]);
  const cuisines = [...new Set(allPrefs.map((pr) => CUISINE_TAG[pr.cuisine]).filter(Boolean))];
  // Narrow food places to the chosen cuisines only when everyone picked one;
  // if anyone left it open, other places stay in and matches rank a little higher.
  const everyonePickedCuisine = allPrefs.every((pr) => Boolean(CUISINE_TAG[pr.cuisine]));
  const openNow = allPrefs.some((pr) => pr.open_now);
  const keywords = [...new Set(allPrefs.map((pr) => pr.keyword.trim().toLowerCase()).filter(Boolean))];

  const center = {
    lat: located.reduce((s, p) => s + p.location.lat, 0) / located.length,
    lng: located.reduce((s, p) => s + p.location.lng, 0) / located.length,
  };
  const spreadRadius = located.reduce((m, p) => Math.max(m, haversine(center, p.location)), 0);
  const searchRadius = Math.round(clamp(spreadRadius + 2000, 3000, 12000));

  const nowLocal = localTime(opts.now ?? new Date(), opts.timeZone, center.lng);

  const around = `(around:${searchRadius},${center.lat.toFixed(6)},${center.lng.toFixed(6)})`;
  const amenities = categories.flatMap((c) => CATEGORY_AMENITIES[c]);
  if (!amenities.length) return { midpoint: center, radius: searchRadius, venues: [], source: 'openstreetmap' };
  // One statement for all amenity types keeps the query cheap for the server.
  const query = `[out:json][timeout:20];nwr["amenity"~"^(${amenities.join('|')})$"]["name"]${around};out center tags 500;`;

  const data = await overpass(query, center);

  const candidates = (data.elements ?? [])
    .map((el) => {
      const tags = el.tags ?? {};
      const lat = el.lat ?? el.center?.lat;
      const lng = el.lon ?? el.center?.lon;
      if (lat == null || lng == null || !tags.name) return null;
      const amenity = tags.amenity;
      const category = Object.entries(CATEGORY_AMENITIES).find(([, list]) => list.includes(amenity))?.[0];
      // Keep only the kinds of place that were asked for.
      if (!category || !categories.includes(category)) return null;
      const haystack = `${tags.name} ${tags.cuisine ?? ''} ${Object.keys(tags).filter((k) => k.startsWith('diet:') && tags[k] !== 'no').join(' ')}`.toLowerCase();
      if (keywords.length && !keywords.every((k) => haystack.includes(k))) return null;
      // A cuisine preference applies to food places only.
      const cuisineMatch = category === 'Food' && cuisines.some((c) => (tags.cuisine ?? '').toLowerCase().includes(c));
      if (category === 'Food' && everyonePickedCuisine && !cuisineMatch) return null;
      // "Open now only" drops places whose posted hours say they're closed;
      // places with no or unreadable hours stay in, since OSM often lacks them.
      const open = isOpenAt(tags.opening_hours, nowLocal);
      if (openNow && open === false) return null;
      const location = { lat, lng };
      if (haversine(center, location) > searchRadius) return null;
      return { id: `osm:${el.type}/${el.id}`, tags, category, location, cuisineMatch, open };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const score = (times: number[], c: (typeof candidates)[number]) => {
    const maxT = Math.max(...times);
    const minT = Math.min(...times);
    const meanT = times.reduce((sum, v) => sum + v, 0) / times.length;
    // Same priorities as the Google path: equal travel time first, then
    // average and worst-case time.
    const bonus = (c.cuisineMatch ? 2 : 0) + (openNow && c.open === true ? 1 : 0);
    return { maxT, score: 0.7 * (maxT - minT) + 0.2 * meanT + 0.1 * maxT - bonus };
  };

  // First pass with straight-line estimates.
  const estimated = candidates.map((c) => {
    const est = located.map((p) => estimateMinutes(p.transport_mode, haversine(p.location, c.location)));
    return { c, est, ...score(est, c) };
  });

  // With an openrouteservice key, re-check the best candidates with real
  // routes. The estimate keeps some slack so a place isn't dropped before its
  // real time is known, and the pool stays small to save the daily quota.
  let pool = estimated;
  let routed: Record<string, (number | null)[]> = {};
  let travelTimeSource: 'openrouteservice' | 'estimate' | 'mixed' = 'estimate';
  if (opts.orsApiKey && estimated.length) {
    const POOL_PER_CATEGORY = 15;
    const byCat: Record<string, typeof estimated> = {};
    for (const e of [...estimated].filter((e) => e.maxT <= maxTravelMin * 1.5 + 5).sort((a, b) => a.score - b.score)) {
      (byCat[e.c.category] ||= []).push(e);
    }
    pool = Object.values(byCat).flatMap((arr) => arr.slice(0, POOL_PER_CATEGORY));
    if (pool.length) {
      const r = await routeMinutes(opts.orsApiKey, located, pool.map((e) => e.c.location));
      routed = r.minutes;
      if (r.failed.length) console.error(`openrouteservice failed: ${r.failed.join(' | ').slice(0, 400)}`);
      console.log(`openrouteservice: routed ${r.routed} of ${located.length} people to ${pool.length} venues`);
      // "openrouteservice" only if every person-to-venue time is a real route.
      const allRouted = located.every((p) => routed[p.user_id]?.length === pool.length && routed[p.user_id].every((m) => m !== null));
      travelTimeSource = r.routed === 0 ? 'estimate' : allRouted ? 'openrouteservice' : 'mixed';
    }
  }

  const scored = pool
    .map((e, idx) => {
      const travel_times: Record<string, number> = {};
      const times = located.map((p, i) => {
        const t = routed[p.user_id]?.[idx] ?? e.est[i];
        travel_times[p.user_id] = t;
        return t;
      });
      return { c: e.c, travel_times, ...score(times, e.c) };
    })
    .filter((x) => x.maxT <= maxTravelMin)
    .sort((a, b) => a.score - b.score);

  const PER_CATEGORY = 5;
  const byCategory: Record<string, typeof scored> = {};
  for (const item of scored) (byCategory[item.c.category] ||= []).push(item);
  const top = Object.values(byCategory).flatMap((arr) => arr.slice(0, PER_CATEGORY));

  const venues = top.map(({ c, travel_times, maxT }) => ({
    name: c.tags.name,
    category: c.category,
    rating: 0,
    address: addressOf(c.tags),
    location: c.location,
    travel_times,
    ai_theme: null,
    in_poll: false,
    worst_minutes: maxT,
    photo_reference: null,
    price_level: null,
    google_place_id: c.id,
    website: c.tags.website || c.tags['contact:website'] || null,
    phone: c.tags.phone || c.tags['contact:phone'] || null,
    opening_hours: c.tags.opening_hours
      ? { weekday_text: [c.tags.opening_hours], ...(c.open === null ? {} : { open_now: c.open }) }
      : null,
  }));

  return { midpoint: center, radius: searchRadius, venues, source: 'openstreetmap', travel_time_source: travelTimeSource };
}
