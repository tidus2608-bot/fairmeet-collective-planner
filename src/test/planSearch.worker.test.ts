import { describe, it, expect, vi, afterEach } from 'vitest';
import worker from '../../worker/index';

// Quick plan search (POST /api/plan/search) with Overpass mocked, so the test
// needs no network. No cookie is sent, so the database is never touched.
const overpassReply = {
  elements: [
    { type: 'node', id: 1, lat: 21.027, lon: 105.809, tags: { amenity: 'cafe', name: 'Centre Cafe' } },
    { type: 'node', id: 2, lat: 21.031, lon: 105.849, tags: { amenity: 'cafe', name: 'Lake Cafe' } },
    { type: 'node', id: 3, lat: 21.03, lon: 105.81, tags: { amenity: 'restaurant', name: 'Should Be Filtered' } },
  ],
};

const env = { DB: {} as never, ROOM: {} as never, ASSETS: {} as never } as unknown as Env;
const ctx = { waitUntil: () => {} } as unknown as ExecutionContext;

const call = (body: unknown) =>
  worker.fetch(
    new Request('https://example.test/api/plan/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
    env,
    ctx,
  );

const people = [
  { location: { lat: 21.028667, lng: 105.852148 }, transport_mode: 'driving' },
  { location: { lat: 21.031996, lng: 105.812406 }, transport_mode: 'walking' },
  { location: { lat: 21.020483, lng: 105.763919 }, transport_mode: 'bogus' },
];

afterEach(() => vi.unstubAllGlobals());

describe('POST /api/plan/search', () => {
  it('finds venues for the chosen categories without signing in', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(overpassReply), { status: 200 })));
    const res = await call({ people, categories: ['Coffee'] });
    expect(res.status).toBe(200);
    const data = (await res.json()) as { venues: { name: string; category: string; travel_times: Record<string, number> }[]; source: string };
    expect(data.source).toBe('openstreetmap');
    // The restaurant is filtered out, and Lake Cafe is over an hour on foot for person 2.
    expect(data.venues.map((v) => v.name)).toEqual(['Centre Cafe']);
    expect(data.venues.every((v) => v.category === 'Coffee')).toBe(true);
    expect(Object.keys(data.venues[0].travel_times)).toEqual(['p1', 'p2', 'p3']);
  });

  it('rejects fewer than 2 or more than 10 people', async () => {
    expect((await call({ people: people.slice(0, 1) })).status).toBe(400);
    expect((await call({ people: Array(11).fill(people[0]) })).status).toBe(400);
  });

  it('rejects a person without a location', async () => {
    const res = await call({ people: [people[0], { location: null }] });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toMatch(/Starting point 2/);
  });

  it('still requires sign-in for saved places', async () => {
    const res = await worker.fetch(new Request('https://example.test/api/favorites'), env, ctx);
    expect(res.status).toBe(401);
  });
});
