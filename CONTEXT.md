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
- `worker/osm.ts`: default venue search with OpenStreetMap data (Overpass at
  overpass.private.coffee, with fallbacks); travel times are distance-based
  estimates unless `ORS_API_KEY` is set, in which case `worker/routing.ts`
  gets route times from openrouteservice's Matrix API (api.heigit.org) for
  the top 15 candidates per category, one request per travel mode. Rating
  and price preferences have no effect here because OSM has no such data.
- `worker/venues.ts`: Google venue search (port of the old `calculate-midpoint`
  edge function), used only if the `GOOGLE_MAPS_API_KEY` secret is set. The
  old browser key was rejected by Google as invalid on 2026-12-19.
- Client map: Leaflet + OSM tiles (`src/components/MeetupMap.tsx`); address
  search: Photon (`src/components/PlacesAutocomplete.tsx`).
- D1 database `fairmeet-db` (id in `wrangler.jsonc`); schema `migrations/`.
- Client: `src/lib/api.ts` (fetch wrapper), `src/lib/realtime.ts` (shared
  WebSocket per meetup), hooks in `src/hooks/`.

## Scoring, quick plan and saved places
- `src/lib/score.ts`: the FairMeet Score (0-100) shown on venue cards, with a
  "Why this venue?" breakdown (`src/components/VenueScore.tsx`): fairness 40%,
  average travel time 30%, rating 20% (left out when a venue has none, as with
  OSM) and closeness to the centre 10%. Computed in the browser from saved
  travel times; the server's own ranking is unchanged. `sortScored` backs the
  sort menu.
- `/plan` (`src/pages/SoloPlan.tsx`): quick plan with no account. One person
  enters 2-10 starting points; `POST /api/plan/search` runs the same venue
  search without storing anything. Rate limited with SEARCH_LIMITER per IP.
- Saved places: `favorite_places` table (`migrations/0002_favorite_places.sql`),
  `GET/POST /api/favorites`, `DELETE /api/favorites/:id`; heart button on venue
  cards, list on the dashboard. Guests with saved places are kept by cleanup.
- Overview tab: "Add to Google Calendar" opens a prefilled Google Calendar
  event (link only, no Google API).

## Authorization rules (enforced in the Worker)
- Only participants can read or change a meetup, its venues, votes and chat.
- Only the organizer can rename, schedule, confirm or delete a meetup.
- Joining is by invite code (`POST /api/join`); `GET /api/invite/:code` gives a
  public preview (name, organizer name, head count).

## Not carried over from Supabase
- Google sign-in (needs an OAuth client) and password reset by email (needs an
  email provider). Signed-in users can change their password in Settings.
- Data from the old Supabase project.

## Design system (Material Design 3)
Since December 2026 the UI follows Material Design 3 (m3.material.io). Radix
(shadcn/ui) still provides behaviour and accessibility; only the styling is
Material. `@material/web` was not used because its maintainers put it in
maintenance mode (GitHub discussion material-components/material-web#5642).
- Tokens live in `src/index.css` as `--md-sys-*` custom properties: colour
  roles (light and dark, generated with @material/material-color-utilities
  from seed #494bd6 and tertiary #006c49), the type scale (`text-title-large`,
  `text-body-medium`, `text-label-large`...), shape (`rounded-extra-small` 4px
  to `rounded-extra-large` 28px), elevation (`shadow-elevation-1`..`5`) and
  motion (`ease-standard`). Regenerate colours rather than hand-editing them.
- Old shadcn names (`bg-background`, `text-muted-foreground`, `bg-accent`,
  `border-input`...) are aliases of Material roles; prefer the Material names.
- `state-layer` adds Material's hover/focus/press overlay; `focus-ring` adds
  the 3px secondary focus outline. Use both on custom clickable elements.
- `src/lib/utils.ts` teaches tailwind-merge the Material utilities; add new
  ones there or `cn()` may drop them.
- Components: `Button` variants default (filled), tonal, elevated, outline,
  text, ghost (neutral icon button), destructive; `Card` variants elevated
  (default), filled, outlined; `FilterChip` (`ui/chip.tsx`) for on/off
  choices; `TopAppBar` for page headers; inputs and selects are outlined text
  fields (56px).
- M3 Expressive touches: `shape-morph` springs a control's corners to a new
  radius (buttons and icon buttons square up while pressed; filter chips go
  from 8px to round when selected; vote buttons go from round to 12px when
  picked). `spring-enter` opens dialogs, sheets and menus on a spring. The
  springs are CSS `linear()` curves in `--ease-spring-*`, computed from
  damping/stiffness pairs (see the comment in index.css). Button radii are
  pixel values (half the height), because a change from `rounded-full`
  (9999px) would not animate smoothly.
- Font: Roboto from Google Fonts. Icons: lucide-react.

## Working conventions
- Feature branch + PR into `main`; CI (`verify`) must pass: lint, type-check
  (app + worker), test, build.
- Merging to `main` deploys via `.github/workflows/deploy.yml`.

## Limits and cleanup
- Rate limits (Cloudflare's built-in binding, per location, approximate):
  log-in/sign-up/password change 10 a minute per IP; guest accounts, invite
  checks and joining 30 a minute per IP; venue search 6 a minute per user.
- A daily cron at 20:00 UTC deletes expired sessions and guest accounts that
  are in no meetup, organize none, wrote no chat, have no session and are
  over 7 days old. Changing a password signs out every other device.
