# FairMeet

Find the fairest meeting spot for everyone. Participants share where they're
coming from and how they travel; FairMeet suggests venues that minimise the total
(and most lopsided) travel burden across the group.

## Tech stack

- React + TypeScript + Vite, Tailwind CSS + shadcn/ui, TanStack Query
- Cloudflare Workers: one Worker (`worker/`) serves the built app as static
  assets and the `/api` routes
- Cloudflare D1 (SQLite) database `fairmeet-db`; schema in `migrations/`
- A Durable Object per meetup (`worker/room.ts`) pushes live updates, chat and
  typing indicators over WebSockets
- Accounts: email + password (PBKDF2) or guest (name only), with an HttpOnly
  session cookie
- Maps and places use free OpenStreetMap services: Leaflet with OSM tiles,
  Photon for address search, and the Overpass API (Private.coffee instance)
  for venue search. Travel times are estimated from distance and typical
  speeds per transport mode.
- Optional: set an `ORS_API_KEY` Worker secret (free openrouteservice key) for
  real route times by car, bike and on foot. Transit stays an estimate, and
  any failed call falls back to the estimate.
- Optional: set a `GOOGLE_MAPS_API_KEY` Worker secret to switch venue search
  back to Google Places (New) and Routes, with real travel times and ratings

## Local development

```bash
npm install
npx wrangler d1 migrations apply fairmeet-db --local   # once
npm run dev:api   # Worker + local D1 on http://127.0.0.1:8787
npm run dev       # Vite on http://localhost:8080, proxies /api to the Worker
```

No API keys are needed. To use Google for venue search instead, put
`GOOGLE_MAPS_API_KEY=...` in `.dev.vars` locally, or set it as a Worker secret
in production (`npx wrangler secret put GOOGLE_MAPS_API_KEY`). The key needs
Places API (New) and Routes API enabled. For openrouteservice route times, set
`ORS_API_KEY` the same way (`npx wrangler secret put ORS_API_KEY`).

## Scripts

```bash
npm run lint         # eslint
npm run type-check   # app + worker
npm run test         # vitest
npm run build        # production build to dist/
npm run deploy       # build + wrangler deploy
```

## Deployment

Merging to `main` runs `.github/workflows/deploy.yml`, which builds the app and
runs `wrangler deploy` (Worker name `fairmeet`, served on workers.dev). New D1
migrations are applied separately with
`npx wrangler d1 migrations apply fairmeet-db --remote`.
