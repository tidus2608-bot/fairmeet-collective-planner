// FairMeet API on Cloudflare Workers. Static files (the React app) are served
// from the assets binding; everything under /api/ is handled here.
import { currentUser, endSession, hashPassword, startSession, toPublicUser, verifyPassword, type UserRow } from './auth';
import { DEFAULT_PREFS, searchVenues, type Participant, type Prefs } from './venues';
import { searchVenuesOsm } from './osm';

export { MeetupRoom } from './room';

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// Rate limits. If a limiter isn't bound (local tests), the request goes ahead.
async function limit(limiter: RateLimit | undefined, key: string) {
  if (!limiter) return;
  let ok = true;
  try {
    ok = (await limiter.limit({ key })).success;
  } catch (e) {
    console.error('Rate limiter failed', e);
  }
  if (!ok) throw new HttpError(429, 'Too many attempts. Please wait a minute and try again.');
}

const clientIp = (request: Request) => request.headers.get('CF-Connecting-IP') ?? 'unknown';

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers },
  });

const nowIso = () => new Date().toISOString();
const uuid = () => crypto.randomUUID();

function parseJson<T>(v: unknown, fallback: T): T {
  if (typeof v !== 'string' || v === '') return fallback;
  try {
    return JSON.parse(v) as T;
  } catch {
    return fallback;
  }
}

const str = (v: unknown, max: number): string | null => {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t.length > 0 && t.length <= max ? t : null;
};

const isLatLng = (v: unknown): v is { lat: number; lng: number } =>
  !!v &&
  typeof v === 'object' &&
  Number.isFinite((v as { lat: number }).lat) &&
  Number.isFinite((v as { lng: number }).lng) &&
  Math.abs((v as { lat: number }).lat) <= 90 &&
  Math.abs((v as { lng: number }).lng) <= 180;

const TRANSPORT_MODES = new Set(['driving', 'walking', 'cycling', 'transit']);

async function body<T = Record<string, unknown>>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new HttpError(400, 'Invalid JSON body');
  }
}

// ---------- row shaping ----------

type Row = Record<string, unknown>;

const participantOut = (r: Row) => ({
  ...r,
  location: parseJson(r.location, null),
  venue_types: parseJson(r.venue_types, null),
  venue_prefs: parseJson(r.venue_prefs, null),
});

const venueOut = (r: Row) => ({
  ...r,
  in_poll: !!r.in_poll,
  location: parseJson(r.location, { lat: 0, lng: 0 }),
  travel_times: parseJson(r.travel_times, null),
  opening_hours: parseJson(r.opening_hours, null),
});

const meetupOut = (r: Row) => ({ ...r, final_venue: parseJson(r.final_venue, null) });

function prefsOut(r: Row | null): Prefs {
  if (!r) return DEFAULT_PREFS;
  const categories = parseJson<string[]>(r.categories, []);
  const price_levels = parseJson<number[]>(r.price_levels, []);
  return {
    categories: categories.length ? categories : DEFAULT_PREFS.categories,
    min_rating: Number(r.min_rating ?? 0),
    max_travel_minutes: Number(r.max_travel_minutes ?? 60),
    price_levels: price_levels.length ? price_levels : DEFAULT_PREFS.price_levels,
    keyword: String(r.keyword ?? ''),
    open_now: !!r.open_now,
    cuisine: String(r.cuisine ?? ''),
  };
}

function cleanPrefs(input: unknown): Prefs | null {
  if (!input || typeof input !== 'object') return null;
  const p = input as Record<string, unknown>;
  const categories = Array.isArray(p.categories)
    ? p.categories.filter((c): c is string => typeof c === 'string').slice(0, 10)
    : DEFAULT_PREFS.categories;
  const price_levels = Array.isArray(p.price_levels)
    ? p.price_levels.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 4)
    : DEFAULT_PREFS.price_levels;
  return {
    categories,
    min_rating: Math.min(5, Math.max(0, Number(p.min_rating) || 0)),
    max_travel_minutes: Math.min(600, Math.max(5, Number(p.max_travel_minutes) || 60)),
    price_levels,
    keyword: typeof p.keyword === 'string' ? p.keyword.slice(0, 100) : '',
    open_now: !!p.open_now,
    cuisine: typeof p.cuisine === 'string' ? p.cuisine.slice(0, 50) : '',
  };
}

// ---------- shared queries ----------

async function requireParticipant(env: Env, meetupId: string, userId: string) {
  const meetup = await env.DB.prepare(
    `SELECT m.* FROM meetups m JOIN participants p ON p.meetup_id = m.id
      WHERE m.id = ? AND p.user_id = ?`,
  )
    .bind(meetupId, userId)
    .first<Row>();
  if (!meetup) throw new HttpError(404, 'Meetup not found');
  return meetup;
}

async function requireOrganizer(env: Env, meetupId: string, userId: string) {
  const meetup = await requireParticipant(env, meetupId, userId);
  if (meetup.organizer_id !== userId) throw new HttpError(403, 'Only the organizer can do that');
  return meetup;
}

async function meetupIdOf(env: Env, table: 'venue_suggestions' | 'chat_messages', id: string) {
  const row = await env.DB.prepare(`SELECT meetup_id FROM ${table} WHERE id = ?`).bind(id).first<{ meetup_id: string }>();
  if (!row) throw new HttpError(404, 'Not found');
  return row.meetup_id;
}

async function loadMeetups(env: Env, ids: string[], withChat: boolean) {
  if (!ids.length) return [];
  const marks = ids.map(() => '?').join(',');
  const q = (sql: string) => env.DB.prepare(sql.replace('$IDS', marks)).bind(...ids);
  const statements = [
    q('SELECT * FROM meetups WHERE id IN ($IDS) ORDER BY created_at DESC'),
    q('SELECT * FROM participants WHERE meetup_id IN ($IDS) ORDER BY created_at'),
    q('SELECT * FROM venue_suggestions WHERE meetup_id IN ($IDS) ORDER BY created_at'),
    q('SELECT * FROM poll_votes WHERE meetup_id IN ($IDS)'),
  ];
  if (withChat) {
    statements.push(q('SELECT * FROM chat_messages WHERE meetup_id IN ($IDS) ORDER BY created_at'));
    statements.push(q('SELECT * FROM message_reactions WHERE meetup_id IN ($IDS) ORDER BY created_at'));
  }
  const [m, p, v, pv, c, r] = (await env.DB.batch(statements)).map((x) => x.results as Row[]);
  const byMeetup = <T extends Row>(rows: T[] | undefined, id: string) => (rows ?? []).filter((x) => x.meetup_id === id);
  return m.map((meetup) => {
    const id = meetup.id as string;
    const out: Row = {
      ...meetupOut(meetup),
      participants: byMeetup(p, id).map(participantOut),
      venue_suggestions: byMeetup(v, id).map(venueOut),
      poll_votes: byMeetup(pv, id),
    };
    if (withChat) {
      out.chat_messages = byMeetup(c, id).map((msg) => ({
        ...msg,
        message_reactions: (r ?? []).filter((x) => x.message_id === msg.id),
      }));
    }
    return out;
  });
}

function notify(env: Env, ctx: ExecutionContext, meetupId: string, scope: 'meetup' | 'chat' = 'meetup') {
  const stub = env.ROOM.get(env.ROOM.idFromName(meetupId));
  ctx.waitUntil(
    stub
      .fetch('https://room/notify', { method: 'POST', body: JSON.stringify({ type: 'changed', scope }) })
      .catch(() => undefined),
  );
}

async function newInviteCode(env: Env): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const bytes = crypto.getRandomValues(new Uint8Array(4));
    const code = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 6).toUpperCase();
    const taken = await env.DB.prepare('SELECT 1 FROM meetups WHERE invite_code = ?').bind(code).first();
    if (!taken) return code;
  }
  throw new HttpError(500, 'Could not create an invite code');
}

// ---------- handlers ----------

async function handleAuth(request: Request, env: Env, path: string, user: UserRow | null): Promise<Response> {
  const method = request.method;
  if (method === 'POST' && ['/api/auth/signup', '/api/auth/login', '/api/auth/password'].includes(path)) {
    await limit(env.AUTH_LIMITER, `auth:${clientIp(request)}`);
  }
  if (method === 'POST' && path === '/api/auth/guest') {
    await limit(env.PUBLIC_LIMITER, `guest:${clientIp(request)}`);
  }

  if (path === '/api/auth/me' && method === 'GET') {
    return json({ user: user ? toPublicUser(user) : null });
  }

  if (path === '/api/auth/signup' && method === 'POST') {
    const b = await body(request);
    const email = str(b.email, 254)?.toLowerCase();
    const password = typeof b.password === 'string' ? b.password : '';
    const name = str(b.name, 60) ?? email?.split('@')[0] ?? 'User';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Enter a valid email address');
    if (password.length < 8 || password.length > 200) throw new HttpError(400, 'Use a password of at least 8 characters');
    const exists = await env.DB.prepare('SELECT 1 FROM users WHERE email = ?').bind(email).first();
    if (exists) throw new HttpError(409, 'An account with this email already exists. Log in instead.');
    const id = uuid();
    await env.DB.prepare('INSERT INTO users (id, email, password_hash, display_name, is_guest) VALUES (?, ?, ?, ?, 0)')
      .bind(id, email, await hashPassword(password), name)
      .run();
    const cookie = await startSession(env, id);
    return json({ user: toPublicUser({ id, email, display_name: name, is_guest: 0 }) }, 200, { 'Set-Cookie': cookie });
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const b = await body(request);
    const email = str(b.email, 254)?.toLowerCase() ?? '';
    const password = typeof b.password === 'string' ? b.password : '';
    const row = await env.DB.prepare('SELECT id, email, display_name, is_guest, password_hash FROM users WHERE email = ?')
      .bind(email)
      .first<UserRow & { password_hash: string | null }>();
    if (!row?.password_hash || !(await verifyPassword(password, row.password_hash))) {
      throw new HttpError(401, 'Invalid email or password');
    }
    const cookie = await startSession(env, row.id);
    return json({ user: toPublicUser(row) }, 200, { 'Set-Cookie': cookie });
  }

  if (path === '/api/auth/guest' && method === 'POST') {
    const b = await body(request);
    const name = str(b.name, 60);
    if (!name) throw new HttpError(400, 'Enter your name');
    const id = uuid();
    await env.DB.prepare('INSERT INTO users (id, display_name, is_guest) VALUES (?, ?, 1)').bind(id, name).run();
    const cookie = await startSession(env, id);
    return json({ user: toPublicUser({ id, email: null, display_name: name, is_guest: 1 }) }, 200, { 'Set-Cookie': cookie });
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    const cookie = await endSession(request, env);
    return json({ ok: true }, 200, { 'Set-Cookie': cookie });
  }

  if (path === '/api/auth/me' && method === 'PATCH') {
    if (!user) throw new HttpError(401, 'Not signed in');
    const b = await body(request);
    const name = str(b.display_name, 60);
    if (!name) throw new HttpError(400, 'Enter a name');
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET display_name = ? WHERE id = ?').bind(name, user.id),
      env.DB.prepare('UPDATE participants SET user_name = ? WHERE user_id = ?').bind(name, user.id),
    ]);
    return json({ user: toPublicUser({ ...user, display_name: name }) });
  }

  if (path === '/api/auth/password' && method === 'POST') {
    if (!user || user.is_guest) throw new HttpError(401, 'Not signed in');
    const b = await body(request);
    const current = typeof b.current_password === 'string' ? b.current_password : '';
    const next = typeof b.new_password === 'string' ? b.new_password : '';
    const row = await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(user.id).first<{ password_hash: string }>();
    if (!row || !(await verifyPassword(current, row.password_hash))) throw new HttpError(401, 'Current password is wrong');
    if (next.length < 8 || next.length > 200) throw new HttpError(400, 'Use a password of at least 8 characters');
    await env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(await hashPassword(next), user.id).run();
    // Sign out every other device; this one gets a fresh session.
    await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id).run();
    const cookie = await startSession(env, user.id);
    return json({ ok: true }, 200, { 'Set-Cookie': cookie });
  }

  throw new HttpError(404, 'Not found');
}

async function handleApi(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');
  const method = request.method;

  // Writes must be JSON: browsers can't send that cross-site without a CORS
  // preflight, which this API never grants, so cookies can't be abused (CSRF).
  if (method !== 'GET' && method !== 'HEAD' && !(request.headers.get('Content-Type') || '').includes('application/json')) {
    throw new HttpError(415, 'Expected application/json');
  }

  const user = await currentUser(request, env);
  if (path.startsWith('/api/auth/')) return handleAuth(request, env, path, user);
  if (path === '/api/health') {
    return json({
      ok: true,
      venueSearch: env.GOOGLE_MAPS_API_KEY ? 'google' : 'openstreetmap',
      travelTimes: env.GOOGLE_MAPS_API_KEY ? 'google' : env.ORS_API_KEY ? 'openrouteservice' : 'estimate',
    });
  }

  // Public preview for the join page: only the meetup's name, the organizer's
  // display name and how many people are in it.
  const invite = path.match(/^\/api\/invite\/([A-Za-z0-9]{4,20})$/);
  if (invite && method === 'GET') {
    await limit(env.PUBLIC_LIMITER, `invite:${clientIp(request)}`);
    const row = await env.DB.prepare(
      `SELECT m.name, (SELECT user_name FROM participants WHERE meetup_id = m.id AND user_id = m.organizer_id) AS organizer_name,
              (SELECT count(*) FROM participants WHERE meetup_id = m.id) AS participant_count
         FROM meetups m WHERE m.invite_code = ?`,
    )
      .bind(invite[1].toUpperCase())
      .first<Row>();
    if (!row) throw new HttpError(404, 'That invite code is not valid');
    return json({ name: row.name, organizer_name: row.organizer_name ?? 'Someone', participant_count: Number(row.participant_count) });
  }
  // Single-person planning: anyone can try FairMeet without an account. One
  // person enters everyone's starting points; nothing is stored.
  if (path === '/api/plan/search' && method === 'POST') {
    await limit(env.SEARCH_LIMITER, `plan:${clientIp(request)}`);
    const b = await body<{ people?: unknown; categories?: unknown; open_now?: unknown; max_travel_minutes?: unknown }>(request);
    if (!Array.isArray(b.people) || b.people.length < 2 || b.people.length > 10) {
      throw new HttpError(400, 'Add between 2 and 10 starting points');
    }
    const located: Participant[] = b.people.map((p, i) => {
      const q = (p ?? {}) as { location?: unknown; transport_mode?: unknown };
      if (!isLatLng(q.location)) throw new HttpError(400, `Starting point ${i + 1} has no location`);
      const mode = typeof q.transport_mode === 'string' && TRANSPORT_MODES.has(q.transport_mode) ? q.transport_mode : 'driving';
      return { user_id: `p${i + 1}`, location: { lat: q.location.lat, lng: q.location.lng }, transport_mode: mode };
    });
    const allowed = new Set(DEFAULT_PREFS.categories);
    const categories = Array.isArray(b.categories)
      ? [...new Set(b.categories.filter((c): c is string => typeof c === 'string' && allowed.has(c)))]
      : [];
    const prefs: Prefs = {
      ...DEFAULT_PREFS,
      categories: categories.length ? categories : DEFAULT_PREFS.categories,
      open_now: b.open_now === true,
      max_travel_minutes: Math.min(600, Math.max(5, Number(b.max_travel_minutes) || DEFAULT_PREFS.max_travel_minutes)),
    };
    const result = env.GOOGLE_MAPS_API_KEY
      ? await searchVenues(env.GOOGLE_MAPS_API_KEY, located, () => prefs)
      : await searchVenuesOsm(located, () => prefs, {
          timeZone: (request as Request & { cf?: { timezone?: string } }).cf?.timezone,
          orsApiKey: env.ORS_API_KEY,
        }).catch((e: unknown) => {
          console.error('OSM plan search failed:', (e as Error)?.message ?? String(e));
          throw new HttpError(502, 'Venue search is unavailable right now. Please try again in a minute.');
        });
    return json(result);
  }

  if (!user) throw new HttpError(401, 'Not signed in');

  // ----- preferences -----
  if (path === '/api/preferences') {
    if (method === 'GET') {
      const row = await env.DB.prepare('SELECT * FROM user_preferences WHERE user_id = ?').bind(user.id).first<Row>();
      return json(prefsOut(row));
    }
    if (method === 'PUT') {
      const p = cleanPrefs(await body(request));
      if (!p) throw new HttpError(400, 'Invalid preferences');
      await env.DB.prepare(
        `INSERT INTO user_preferences (user_id, categories, min_rating, max_travel_minutes, price_levels, keyword, open_now, cuisine, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET categories = excluded.categories, min_rating = excluded.min_rating,
           max_travel_minutes = excluded.max_travel_minutes, price_levels = excluded.price_levels,
           keyword = excluded.keyword, open_now = excluded.open_now, cuisine = excluded.cuisine, updated_at = excluded.updated_at`,
      )
        .bind(user.id, JSON.stringify(p.categories), p.min_rating, p.max_travel_minutes, JSON.stringify(p.price_levels), p.keyword, p.open_now ? 1 : 0, p.cuisine, nowIso())
        .run();
      return json(p);
    }
  }

  // ----- favourite places -----
  if (path === '/api/favorites' && method === 'GET') {
    const rows = await env.DB.prepare(
      'SELECT id, place_ref, name, category, address, location, created_at FROM favorite_places WHERE user_id = ? ORDER BY created_at DESC',
    )
      .bind(user.id)
      .all<Row>();
    return json(rows.results.map((r) => ({ ...r, location: parseJson(r.location, { lat: 0, lng: 0 }) })));
  }
  if (path === '/api/favorites' && method === 'POST') {
    const b = await body(request);
    const placeRef = str(b.place_ref, 200);
    const name = str(b.name, 200);
    if (!placeRef || !name || !isLatLng(b.location)) throw new HttpError(400, 'A favourite needs a place, a name and a location');
    const count = await env.DB.prepare('SELECT count(*) AS n FROM favorite_places WHERE user_id = ?').bind(user.id).first<{ n: number }>();
    if (Number(count?.n ?? 0) >= 200) throw new HttpError(400, 'You can save up to 200 places');
    const category = str(b.category, 30) ?? 'Food';
    const address = typeof b.address === 'string' ? b.address.trim().slice(0, 300) : '';
    const id = uuid();
    await env.DB.prepare(
      `INSERT INTO favorite_places (id, user_id, place_ref, name, category, address, location) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, place_ref) DO NOTHING`,
    )
      .bind(id, user.id, placeRef, name, category, address, JSON.stringify({ lat: b.location.lat, lng: b.location.lng }))
      .run();
    const row = await env.DB.prepare('SELECT id FROM favorite_places WHERE user_id = ? AND place_ref = ?').bind(user.id, placeRef).first<Row>();
    return json({ id: row?.id ?? id });
  }
  const m0 = path.match(/^\/api\/favorites\/([\w-]+)$/);
  if (m0 && method === 'DELETE') {
    await env.DB.prepare('DELETE FROM favorite_places WHERE id = ? AND user_id = ?').bind(m0[1], user.id).run();
    return json({ ok: true });
  }

  // ----- meetups -----
  if (path === '/api/meetups' && method === 'GET') {
    const ids = await env.DB.prepare('SELECT meetup_id FROM participants WHERE user_id = ?').bind(user.id).all<{ meetup_id: string }>();
    return json(await loadMeetups(env, ids.results.map((r) => r.meetup_id), false));
  }

  if (path === '/api/meetups' && method === 'POST') {
    const b = await body(request);
    const name = str(b.name, 100);
    if (!name) throw new HttpError(400, 'Enter a meetup name');
    const id = uuid();
    const code = await newInviteCode(env);
    await env.DB.batch([
      env.DB.prepare('INSERT INTO meetups (id, name, organizer_id, invite_code) VALUES (?, ?, ?, ?)').bind(id, name, user.id, code),
      env.DB.prepare('INSERT INTO participants (id, meetup_id, user_id, user_name) VALUES (?, ?, ?, ?)').bind(uuid(), id, user.id, user.display_name),
    ]);
    const [meetup] = await loadMeetups(env, [id], false);
    return json(meetup, 201);
  }

  if (path === '/api/join' && method === 'POST') {
    await limit(env.PUBLIC_LIMITER, `join:${clientIp(request)}`);
    const b = await body(request);
    const code = str(b.code, 20)?.toUpperCase();
    if (!code) throw new HttpError(400, 'Enter an invite code');
    const meetup = await env.DB.prepare('SELECT id FROM meetups WHERE invite_code = ?').bind(code).first<{ id: string }>();
    if (!meetup) throw new HttpError(404, 'That invite code is not valid');
    const name = str(b.name, 60) ?? user.display_name;
    await env.DB.prepare(
      'INSERT INTO participants (id, meetup_id, user_id, user_name) VALUES (?, ?, ?, ?) ON CONFLICT(meetup_id, user_id) DO NOTHING',
    )
      .bind(uuid(), meetup.id, user.id, name)
      .run();
    notify(env, ctx, meetup.id);
    return json({ meetup_id: meetup.id });
  }

  let m = path.match(/^\/api\/meetups\/([\w-]+)$/);
  if (m) {
    const id = m[1];
    if (method === 'GET') {
      await requireParticipant(env, id, user.id);
      const [meetup] = await loadMeetups(env, [id], true);
      return json(meetup);
    }
    if (method === 'PATCH') {
      await requireOrganizer(env, id, user.id);
      const b = await body(request);
      const sets: string[] = [];
      const vals: unknown[] = [];
      if ('name' in b) {
        const name = str(b.name, 100);
        if (!name) throw new HttpError(400, 'Enter a meetup name');
        sets.push('name = ?');
        vals.push(name);
      }
      if ('scheduled_at' in b) {
        const s = b.scheduled_at;
        if (s !== null && (typeof s !== 'string' || !Number.isFinite(Date.parse(s)))) throw new HttpError(400, 'Invalid date');
        sets.push('scheduled_at = ?');
        vals.push(s);
      }
      if ('status' in b) {
        const s = str(b.status, 30);
        if (!s) throw new HttpError(400, 'Invalid status');
        sets.push('status = ?');
        vals.push(s);
      }
      if ('final_venue' in b) {
        const v = b.final_venue as Row | null;
        if (v !== null && (!v || typeof v.name !== 'string' || !isLatLng(v.location))) throw new HttpError(400, 'Invalid venue');
        sets.push('final_venue = ?');
        vals.push(v === null ? null : JSON.stringify({ name: v.name, address: String(v.address ?? ''), location: v.location }));
      }
      if (!sets.length) throw new HttpError(400, 'Nothing to update');
      sets.push('updated_at = ?');
      vals.push(nowIso());
      await env.DB.prepare(`UPDATE meetups SET ${sets.join(', ')} WHERE id = ?`).bind(...vals, id).run();
      notify(env, ctx, id);
      return json({ ok: true });
    }
    if (method === 'DELETE') {
      await requireOrganizer(env, id, user.id);
      await env.DB.prepare('DELETE FROM meetups WHERE id = ?').bind(id).run();
      notify(env, ctx, id);
      // The meetup is gone, so close every live connection to it.
      ctx.waitUntil(
        env.ROOM.get(env.ROOM.idFromName(id))
          .fetch('https://room/kick', { method: 'POST' })
          .then(() => undefined, () => undefined),
      );
      return json({ ok: true });
    }
  }

  m = path.match(/^\/api\/meetups\/([\w-]+)\/participants\/me$/);
  if (m) {
    const id = m[1];
    await requireParticipant(env, id, user.id);
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM participants WHERE meetup_id = ? AND user_id = ?').bind(id, user.id).run();
      notify(env, ctx, id);
      // Close the leaver's open live connections (other tabs) so they stop getting updates.
      ctx.waitUntil(
        env.ROOM.get(env.ROOM.idFromName(id))
          .fetch(`https://room/kick?userId=${encodeURIComponent(user.id)}`, { method: 'POST' })
          .then(() => undefined, () => undefined),
      );
      return json({ ok: true });
    }
    if (method === 'PATCH') {
      const b = await body(request);
      const sets: string[] = [];
      const vals: unknown[] = [];
      if ('location' in b) {
        if (b.location !== null && !isLatLng(b.location)) throw new HttpError(400, 'Invalid location');
        sets.push('location = ?', 'address = ?', 'status = ?');
        const loc = b.location as { lat: number; lng: number } | null;
        vals.push(loc ? JSON.stringify({ lat: loc.lat, lng: loc.lng }) : null, typeof b.address === 'string' ? b.address.slice(0, 300) : null, loc ? 'location_set' : 'awaiting');
      }
      if ('transport_mode' in b) {
        if (typeof b.transport_mode !== 'string' || !TRANSPORT_MODES.has(b.transport_mode)) throw new HttpError(400, 'Invalid transport mode');
        sets.push('transport_mode = ?');
        vals.push(b.transport_mode);
      }
      if ('max_travel_time' in b) {
        const v = b.max_travel_time;
        if (v !== null && !(Number.isInteger(v) && (v as number) > 0 && (v as number) <= 600)) throw new HttpError(400, 'Invalid travel time');
        sets.push('max_travel_time = ?');
        vals.push(v);
      }
      if ('fairness_importance' in b) {
        const v = Number(b.fairness_importance);
        if (!Number.isFinite(v)) throw new HttpError(400, 'Invalid value');
        sets.push('fairness_importance = ?');
        vals.push(Math.round(v));
      }
      if ('venue_prefs' in b) {
        const p = b.venue_prefs === null ? null : cleanPrefs(b.venue_prefs);
        sets.push('venue_prefs = ?');
        vals.push(p ? JSON.stringify(p) : null);
      }
      if (!sets.length) throw new HttpError(400, 'Nothing to update');
      await env.DB.prepare(`UPDATE participants SET ${sets.join(', ')} WHERE meetup_id = ? AND user_id = ?`).bind(...vals, id, user.id).run();
      notify(env, ctx, id);
      return json({ ok: true });
    }
  }

  m = path.match(/^\/api\/meetups\/([\w-]+)\/venues$/);
  if (m && method === 'POST') {
    const id = m[1];
    await requireParticipant(env, id, user.id);
    const b = await body<{ venues?: Row[]; replace?: boolean }>(request);
    const venues = Array.isArray(b.venues) ? b.venues.slice(0, 50) : [];
    const stmts: D1PreparedStatement[] = [];
    if (b.replace) stmts.push(env.DB.prepare('DELETE FROM venue_suggestions WHERE meetup_id = ?').bind(id));
    for (const v of venues) {
      const name = str(v.name, 200);
      if (!name || !isLatLng(v.location)) continue;
      stmts.push(
        env.DB.prepare(
          `INSERT INTO venue_suggestions (id, meetup_id, name, category, rating, address, location, travel_times, ai_theme, in_poll,
             photo_reference, price_level, website, phone, opening_hours, google_place_id, worst_minutes, added_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(
          uuid(),
          id,
          name,
          str(v.category, 40) ?? 'Food',
          Number(v.rating) || 0,
          typeof v.address === 'string' ? v.address.slice(0, 300) : '',
          JSON.stringify({ lat: (v.location as { lat: number }).lat, lng: (v.location as { lng: number }).lng }),
          v.travel_times && typeof v.travel_times === 'object' ? JSON.stringify(v.travel_times) : null,
          typeof v.ai_theme === 'string' ? v.ai_theme.slice(0, 200) : null,
          v.in_poll ? 1 : 0,
          typeof v.photo_reference === 'string' ? v.photo_reference.slice(0, 500) : null,
          Number.isInteger(v.price_level) ? v.price_level : null,
          typeof v.website === 'string' ? v.website.slice(0, 500) : null,
          typeof v.phone === 'string' ? v.phone.slice(0, 50) : null,
          v.opening_hours && typeof v.opening_hours === 'object' ? JSON.stringify(v.opening_hours) : null,
          typeof v.google_place_id === 'string' ? v.google_place_id.slice(0, 200) : null,
          Number.isFinite(v.worst_minutes) ? Math.round(v.worst_minutes as number) : null,
          typeof v.added_by === 'string' ? v.added_by.slice(0, 60) : null,
        ),
      );
    }
    if (stmts.length) await env.DB.batch(stmts);
    notify(env, ctx, id);
    return json({ ok: true });
  }

  m = path.match(/^\/api\/meetups\/([\w-]+)\/search-venues$/);
  if (m && method === 'POST') {
    const id = m[1];
    await requireParticipant(env, id, user.id);
    await limit(env.SEARCH_LIMITER, `search:${user.id}`);
    const b = await body<{ departureTime?: string }>(request);
    const parts = await env.DB.prepare('SELECT user_id, location, transport_mode, venue_prefs FROM participants WHERE meetup_id = ?')
      .bind(id)
      .all<Row>();
    const located: Participant[] = parts.results
      .map((p) => ({
        user_id: p.user_id as string,
        location: parseJson<{ lat: number; lng: number } | null>(p.location, null) as { lat: number; lng: number },
        transport_mode: p.transport_mode as string,
        venue_prefs: parseJson<Prefs | null>(p.venue_prefs, null),
      }))
      .filter((p) => isLatLng(p.location));
    if (!located.length) throw new HttpError(400, 'No participant locations yet');
    const need = located.filter((p) => !p.venue_prefs).map((p) => p.user_id);
    const prefsByUser = new Map<string, Prefs>();
    if (need.length) {
      const rows = await env.DB.prepare(`SELECT * FROM user_preferences WHERE user_id IN (${need.map(() => '?').join(',')})`)
        .bind(...need)
        .all<Row>();
      for (const r of rows.results) prefsByUser.set(r.user_id as string, prefsOut(r));
    }
    for (const p of located) if (p.venue_prefs) prefsByUser.set(p.user_id, p.venue_prefs);
    const prefsFor = (u: string) => prefsByUser.get(u) ?? DEFAULT_PREFS;
    // Google when a server key is set; otherwise free OpenStreetMap data.
    const result = env.GOOGLE_MAPS_API_KEY
      ? await searchVenues(env.GOOGLE_MAPS_API_KEY, located, prefsFor, b.departureTime)
      : await searchVenuesOsm(located, prefsFor, {
          timeZone: (request as Request & { cf?: { timezone?: string } }).cf?.timezone,
          orsApiKey: env.ORS_API_KEY,
        }).catch((e: unknown) => {
          console.error('OSM venue search failed:', (e as Error)?.message ?? String(e));
          throw new HttpError(502, 'Venue search is unavailable right now. Please try again in a minute.');
        });
    return json(result);
  }

  m = path.match(/^\/api\/venues\/([\w-]+)$/);
  if (m) {
    const venueId = m[1];
    const meetupId = await meetupIdOf(env, 'venue_suggestions', venueId);
    await requireParticipant(env, meetupId, user.id);
    if (method === 'PATCH') {
      const b = await body(request);
      await env.DB.prepare('UPDATE venue_suggestions SET in_poll = ? WHERE id = ?').bind(b.in_poll ? 1 : 0, venueId).run();
      notify(env, ctx, meetupId);
      return json({ ok: true });
    }
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM venue_suggestions WHERE id = ?').bind(venueId).run();
      notify(env, ctx, meetupId);
      return json({ ok: true });
    }
  }

  m = path.match(/^\/api\/venues\/([\w-]+)\/vote$/);
  if (m && method === 'POST') {
    const venueId = m[1];
    const meetupId = await meetupIdOf(env, 'venue_suggestions', venueId);
    await requireParticipant(env, meetupId, user.id);
    const b = await body(request);
    const voteType = b.vote_type;
    if (voteType === null) {
      await env.DB.prepare('DELETE FROM poll_votes WHERE venue_id = ? AND user_id = ?').bind(venueId, user.id).run();
    } else if (voteType === 'up' || voteType === 'down') {
      await env.DB.prepare(
        `INSERT INTO poll_votes (id, meetup_id, venue_id, user_id, vote_type) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(venue_id, user_id) DO UPDATE SET vote_type = excluded.vote_type`,
      )
        .bind(uuid(), meetupId, venueId, user.id, voteType)
        .run();
    } else {
      throw new HttpError(400, 'Invalid vote');
    }
    notify(env, ctx, meetupId);
    return json({ ok: true });
  }

  m = path.match(/^\/api\/meetups\/([\w-]+)\/messages$/);
  if (m && method === 'POST') {
    const id = m[1];
    await requireParticipant(env, id, user.id);
    const b = await body(request);
    const content = str(b.content, 2000);
    if (!content) throw new HttpError(400, 'Message is empty or too long');
    const part = await env.DB.prepare('SELECT user_name FROM participants WHERE meetup_id = ? AND user_id = ?').bind(id, user.id).first<{ user_name: string }>();
    await env.DB.prepare('INSERT INTO chat_messages (id, meetup_id, user_id, user_name, content) VALUES (?, ?, ?, ?, ?)')
      .bind(uuid(), id, user.id, part?.user_name ?? user.display_name, content)
      .run();
    notify(env, ctx, id, 'chat');
    return json({ ok: true }, 201);
  }

  m = path.match(/^\/api\/messages\/([\w-]+)\/reactions$/);
  if (m && method === 'POST') {
    const messageId = m[1];
    const meetupId = await meetupIdOf(env, 'chat_messages', messageId);
    await requireParticipant(env, meetupId, user.id);
    const b = await body(request);
    const emoji = str(b.emoji, 16);
    if (!emoji) throw new HttpError(400, 'Invalid reaction');
    if (b.active) {
      await env.DB.prepare('DELETE FROM message_reactions WHERE message_id = ? AND user_id = ? AND emoji = ?').bind(messageId, user.id, emoji).run();
    } else {
      await env.DB.prepare(
        'INSERT INTO message_reactions (id, message_id, meetup_id, user_id, emoji) VALUES (?, ?, ?, ?, ?) ON CONFLICT(message_id, user_id, emoji) DO NOTHING',
      )
        .bind(uuid(), messageId, meetupId, user.id, emoji)
        .run();
    }
    notify(env, ctx, meetupId, 'chat');
    return json({ ok: true });
  }

  m = path.match(/^\/api\/meetups\/([\w-]+)\/ws$/);
  if (m && method === 'GET') {
    const id = m[1];
    await requireParticipant(env, id, user.id);
    if (request.headers.get('Upgrade') !== 'websocket') throw new HttpError(426, 'Expected a WebSocket upgrade');
    const part = await env.DB.prepare('SELECT user_name FROM participants WHERE meetup_id = ? AND user_id = ?').bind(id, user.id).first<{ user_name: string }>();
    const target = new URL('https://room/ws');
    target.searchParams.set('userId', user.id);
    target.searchParams.set('name', part?.user_name ?? user.display_name);
    const stub = env.ROOM.get(env.ROOM.idFromName(id));
    return stub.fetch(new Request(target.toString(), request));
  }

  throw new HttpError(404, 'Not found');
}

// Daily cleanup: expired sign-ins, and guest accounts that are in no meetup and
// haven't signed in for 7 days (their sessions have all expired or ended).
async function cleanup(env: Env) {
  const [sessions, guests] = await env.DB.batch([
    env.DB.prepare(`DELETE FROM sessions WHERE expires_at <= strftime('%Y-%m-%dT%H:%M:%fZ','now')`),
    env.DB.prepare(
      `DELETE FROM users
        WHERE is_guest = 1
          AND created_at < strftime('%Y-%m-%dT%H:%M:%fZ','now','-7 days')
          AND NOT EXISTS (SELECT 1 FROM participants p WHERE p.user_id = users.id)
          AND NOT EXISTS (SELECT 1 FROM meetups m WHERE m.organizer_id = users.id)
          AND NOT EXISTS (SELECT 1 FROM sessions s WHERE s.user_id = users.id)
          AND NOT EXISTS (SELECT 1 FROM chat_messages c WHERE c.user_id = users.id)
          AND NOT EXISTS (SELECT 1 FROM favorite_places f WHERE f.user_id = users.id)`,
    ),
  ]);
  console.log(`Cleanup: ${sessions.meta.changes ?? 0} expired sessions, ${guests.meta.changes ?? 0} unused guest accounts`);
}

export default {
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(cleanup(env));
  },

  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApi(request, env, ctx);
      } catch (e) {
        if (e instanceof HttpError) return json({ error: e.message }, e.status);
        console.error('API error', e);
        return json({ error: 'Something went wrong. Please try again.' }, 500);
      }
    }
    return env.ASSETS.fetch(request);
  },
};
