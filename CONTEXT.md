# FairMeet — Agent Handoff

## Project
React 19 + TypeScript + Vite + Tailwind/shadcn/ui, TanStack Query. Backend is
Cloudflare only since December 2026 (moved off Supabase, whose free project
had been paused):

- `worker/index.ts`: API router under `/api/*`; everything else is the static
  app from `dist/` (SPA fallback via `assets.not_found_handling`).
- `worker/auth.ts`: email/password + guest accounts, PBKDF2 hashes, session
  tokens in the `fm_session` HttpOnly cookie (SHA-256 stored in `sessions`).
  Writes must be `Content-Type: application/json` (CSRF guard).
- `worker/room.ts`: `MeetupRoom` Durable Object, one per meetup, WebSocket
  hibernation. Sends `{type:"changed", scope}` after writes and relays
  `{type:"typing"}`.
- `worker/venues.ts`: venue search (port of the old `calculate-midpoint`
  edge function); needs the `GOOGLE_MAPS_API_KEY` Worker secret.
- D1 database `fairmeet-db` (id in `wrangler.jsonc`); schema `migrations/`.
- Client: `src/lib/api.ts` (fetch wrapper), `src/lib/realtime.ts` (shared
  WebSocket per meetup), hooks in `src/hooks/`.

## Authorization rules (enforced in the Worker)
- Only participants can read or change a meetup, its venues, votes and chat.
- Only the organizer can rename, schedule, confirm or delete a meetup.
- Joining is by invite code (`POST /api/join`); `GET /api/invite/:code` gives a
  public preview (name, organizer name, head count).

## Not carried over from Supabase
- Google sign-in (needs an OAuth client) and password reset by email (needs an
  email provider). Signed-in users can change their password in Settings.
- Data from the old Supabase project.

## Working conventions
- Feature branch + PR into `main`; CI (`verify`) must pass: lint, type-check
  (app + worker), test, build.
- Merging to `main` deploys via `.github/workflows/deploy.yml`.
