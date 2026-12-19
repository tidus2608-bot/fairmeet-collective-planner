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
- Google Maps JavaScript API in the browser; Google Places (New) and Routes
  APIs on the server for venue search

## Local development

```bash
npm install
npx wrangler d1 migrations apply fairmeet-db --local   # once
npm run dev:api   # Worker + local D1 on http://127.0.0.1:8787
npm run dev       # Vite on http://localhost:8080, proxies /api to the Worker
```

`.env` holds `VITE_GOOGLE_MAPS_API_KEY` (the browser key for maps). Venue search
needs a server key: put `GOOGLE_MAPS_API_KEY=...` in `.dev.vars` locally, and
set it as a Worker secret in production (`npx wrangler secret put GOOGLE_MAPS_API_KEY`
or Cloudflare dashboard → Workers → fairmeet → Settings → Variables and Secrets).
The key needs Places API (New) and Routes API enabled.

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
