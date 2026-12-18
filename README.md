# pl-app

A mobile-first powerlifting training log, installable on the phone as a web app (PWA). It imports the
coach's program from Google Sheets, opens on the next session to train, logs each row the way the sheet
does ("225/245/245 kg @ 8"), prefills next week's weights, and writes every saved row back to the coach's
sheet.

What it does, how it's built and why: [SPEC.md](SPEC.md).

## Stack

npm workspaces monorepo:

- `client/`: React 19 + Vite, `vite-plugin-pwa`. The Vite dev server forwards `/api` to the server, so
  the browser talks to one origin.
- `server/`: Express 5, Zod validation, Drizzle ORM on PostgreSQL 16, server-side sessions (httpOnly
  cookie), Google sign-in and Google Sheets.
- Tests: Vitest in both workspaces (Supertest for the API).

## Run it locally

Needs Node 22+ and Docker Desktop.

```sh
npm install
cp server/.env.example server/.env        # then fill it in (see below)
docker compose up -d                      # Postgres on 127.0.0.1:5433
npm run db:migrate -w server              # create the tables
npm run dev                               # server on :3000, app on http://localhost:5173
```

In `server/.env`, only the database settings are required. Leave the Google settings empty and the app
still works with email and password; Google sign-in and importing from Sheets are then switched off. Each
Google setting is explained in [server/.env.example](server/.env.example).

Optional test data: `npm run seed` adds a sample program and the login `test@example.com` /
`password123`. **It wipes every table first**, so never run it on a database with data you want to keep.

Everything listens on `127.0.0.1` only, so other devices on the same Wi-Fi can't reach it.

## Run it on your phone

The phone reaches the laptop through [Tailscale](https://tailscale.com), on any Wi-Fi or mobile data,
over HTTPS (needed to install the PWA). Setup and day-to-day steps: [docs/phone-access.md](docs/phone-access.md).

In short, with `npm run dev` running:

```sh
tailscale serve --bg 5173                 # share the app with your own devices only
tailscale serve status                    # prints the https://….ts.net address to open on the phone
```

Then, in Safari, Share → **Add to Home Screen**.

## Deploy

One public HTTPS address for the app, the API and Google sign-in, on Render with a Neon database:
[docs/deploy.md](docs/deploy.md).

Work is merged into `dev`; the live site is the `prod` branch, released with a PR from `dev` into
`prod` ([Releasing](docs/deploy.md#releasing)).

```sh
npm run build                             # client to client/dist, server to server/dist
npm run migrate                           # apply new migrations (production runs this on every deploy)
npm start                                 # with NODE_ENV=production: the app and /api from one server
```

## Tests

```sh
npm test                                  # server and client
npm run typecheck -w server
npm run build -w client                   # type-checks and builds the client
npm run lint -w client
```

## Database changes

Edit `server/src/db/schema.ts`, then from `server/`:

```sh
npx drizzle-kit generate --name <what_changed>
npx drizzle-kit migrate
```
