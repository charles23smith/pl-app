# Deploy: one public HTTPS address (Render + Neon)

In production one Node server serves the built app and the API from the same address. The database
is a hosted Postgres.

```
phone / browser ──HTTPS──▶ Render: npm start (Express)
                              ├── /api/*      → the API (same routes as in dev)
                              ├── /assets/*   → the built client (client/dist)
                              └── anything else → index.html
                                       └──▶ Neon Postgres
```

Anyone with the link can open the app and install it. Nothing to set up on their side.

Render and Neon change their plans and limits from time to time, so check both sites before signing
up. Notes on the free plans as of writing are at the end.

## 1. Database (Neon)

1. Sign up at https://neon.tech and create a project. Pick a region close to where the Render app will
   run (step 2), e.g. both in US East, or both in Frankfurt. Every request goes app → database, so
   distance between them adds up.
2. **Connect** → copy the connection string. Use the **direct** one, not the pooled one: there's a
   single server with its own small pool, and migrations are safer on a direct connection.
   It looks like `postgresql://user:password@ep-….neon.tech/neondb?sslmode=require`.
3. Backups: Neon keeps a restore history (how far back depends on the plan). For a copy of your own
   now and then: `pg_dump "<connection string>" > backup.sql`.

The tables are created by the first deploy. Never run `npm run seed` against this database: it
wipes every table (it refuses to when `NODE_ENV=production`, but the URL is what decides which
database is wiped).

## 2. App (Render)

1. Sign up at https://render.com with GitHub. **New → Web Service** → pick this repository.
2. Settings:

   | Setting | Value |
   |---|---|
   | Runtime | Node (the version comes from `engines` in package.json: 24.x) |
   | Branch | `prod` (the release branch: see [Releasing](#releasing)) |
   | Auto-Deploy | On Commit (Settings → Build & Deploy), so merging into `prod` deploys |
   | Build command | `npm ci --include=dev && npm run build` |
   | Start command | `npm run migrate && npm start` |
   | Health check path | `/api/health` (under Advanced) |

   - `--include=dev`: the build needs Vite and TypeScript, which are dev dependencies. With
     `NODE_ENV=production` set, `npm ci` would leave them out.
   - Migrations run in the start command, before the server starts. All new migrations run in one
     transaction: if one fails, none is applied, the new version doesn't start, and Render keeps the
     old one running.
3. **Environment** (the settings; there is no `.env` file on the server):

   | Name | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `DATABASE_URL` | Neon's connection string, from step 1 |
   | `APP_ORIGINS` | the app's address, e.g. `https://pl-app.onrender.com` (no trailing slash) |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | the OAuth client (step 3 adds this address to it) |
   | `TOKEN_ENCRYPTION_KEY` | a **new** key, never the dev one: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |
   | `GOOGLE_PICKER_API_KEY`, `GOOGLE_PROJECT_NUMBER` | as in dev |
   | `VITE_TEMPLATE_SHEET_URL` | optional: the template sheet's link (step 4). Read when the app is **built**, so a change needs a redeploy |

   Don't set `PORT` (Render sets it) or `HOST` (production listens on every interface by default).
   If any of these is missing, the server doesn't start, and the log names every missing one.

   Keep the encryption key somewhere safe: it encrypts each user's Google access in the database.
   With a different key, that access can't be read and everyone has to sign in with Google again.
4. **Create Web Service.** The first deploy builds, creates the tables and starts. The address is at
   the top of the service page, e.g. `https://pl-app.onrender.com`. If it differs from what you put
   in `APP_ORIGINS`, fix that setting (Render redeploys by itself).

After that, every merge into `prod` deploys again; merges into `dev` don't. Installed apps pick up the
new version on their next launch (the service worker updates itself).

## 3. Google Cloud

In https://console.cloud.google.com, in the project the app already uses:

1. **Google Auth Platform → Clients →** the web client:
   - Authorized JavaScript origins: add `https://pl-app.onrender.com` (the Picker needs it).
   - Authorized redirect URIs: add `https://pl-app.onrender.com/api/auth/google/callback`.

   Keep the localhost and ts.net entries, so dev keeps working with the same client.
2. **APIs & Services → Credentials →** the Picker API key → Website restrictions: add
   `https://pl-app.onrender.com/*`.
3. **Google Auth Platform → Audience → Publish app** (Testing → In production). In Testing, only the
   test users you added by hand can sign in, and their Google access expires every 7 days. The app
   only asks for basic profile and `drive.file` (files the user picks), which are non-sensitive
   scopes, so publishing shouldn't need a Google review. Don't upload a logo on the branding page:
   that can trigger brand verification.

## 4. The template sheet

New users without a program get a link to copy a template, a made-up block in the layout the importer
reads (#81). The template lives in the repo as [template-program.csv](template-program.csv), and a
test checks that it imports with nothing to fix.

1. In Google Sheets: **File → Import → Upload** `docs/template-program.csv`, "Replace spreadsheet".
   Name it e.g. "pl-app template", and the tab "Block 1".
2. **Share → General access → Anyone with the link → Viewer.**
3. Copy the link and set it as `VITE_TEMPLATE_SHEET_URL` on Render. Any link to the sheet works: the
   app turns it into Google's "Make a copy" link, so each person fills in their own copy.

Until it's set, the app doesn't mention a template. To see it in dev, put the same line in
`client/.env.local`.

## 5. Check it

- [ ] `https://pl-app.onrender.com/api/health` → `{"status":"ok"}`
- [ ] Sign in with Google, import a sheet through the Picker, log a row, and see it in the sheet.
- [ ] Android Chrome offers to install it; on iPhone, Safari → Share → Add to Home Screen. It opens
      full screen.

## Releasing

Two long-lived branches:

- **`dev`**: where work happens. Branch from `dev`, open the PR into `dev`, merge when it's done. Nothing
  deploys.
- **`prod`**: what's live. Render deploys every commit that lands on it. It only changes through a PR.

```
feature branch ──PR──▶ dev ──release PR──▶ prod ──▶ Render deploys
```

### A release

1. On `dev`, check the batch: `npm test`, `npm run build`, and a look on the phone (`npm run dev` and
   Tailscale, [phone-access.md](phone-access.md)).
2. Open a PR from `dev` into `prod`, titled "Release 2026-12-18", listing the PRs it includes.
3. Merge it with **Create a merge commit**, never squash or rebase: `prod` then holds `dev`'s own
   commits, so the next release PR shows only what's new.
4. Watch Render's **Events** until the deploy is live, then check the site (the list in step 5).

**Migrations go out with the release.** A migration merged into `dev` reaches the production database
only when it's released, and it runs before the new version starts. Read a release's migrations twice:
Render's Rollback goes back to the old code, but doesn't undo a migration. Only add things a release
can be rolled back over (a new nullable column, a new table), and remove old ones in a later release.

### A fix that can't wait (hotfix)

1. Branch from `prod`, fix it, and open the PR into `prod`. Merging it deploys.
2. Then open a PR from `prod` into `dev` and merge it (a merge commit), so the fix isn't lost or undone
   by the next release.

### Going back (rollback)

Render → **Events** → **Rollback** on the last good deploy. It runs the old code at once, without
changing `prod`. Then fix forward: a hotfix, or a revert PR into `prod`, so the next deploy doesn't
bring the problem back.

### Protecting `prod`

GitHub → the repo's **Settings → Rules → Rulesets → New ruleset → New branch ruleset**:

- Name `prod`, Enforcement status **Active**.
- Target branches → **Add target → Include by pattern** → `prod`.
- Keep **Restrict deletions** and **Block force pushes**; turn on **Require a pull request before
  merging**, with 0 required approvals (one person can't approve their own PR).

## Deleting someone's data

Everyone's data hangs off their row in `users`, and every table is set to delete along with it. In
Neon's **SQL Editor**:

```sql
delete from users where email = 'their@email.com';
```

That removes their account, sessions, programs, logs and Google access. Their spreadsheets are theirs,
in their Google Drive, and aren't touched.

## Try the production build on this computer

```
npm run build
npm run migrate          # the database in server/.env
```

Then start it with `NODE_ENV=production` (PowerShell: `$env:NODE_ENV='production'; npm start`; Git Bash:
`NODE_ENV=production npm start`) and open http://localhost:3000. Email and password work. Google
sign-in needs `http://localhost:3000` in `APP_ORIGINS` and on the Google client first.

## Free plans: what to expect

- **Render free:** the app sleeps after about 15 minutes with no visits, and the next visit waits
  about a minute while it wakes. A paid instance stays awake.
- **Neon free:** the database pauses when idle too, but wakes in about a second. Storage is limited,
  which a training log won't come near for a long time.

## A custom domain later

Add it in Render (Settings → Custom Domains), then add the new address everywhere the Render one is:
`APP_ORIGINS` (comma-separated, both work), the Google client's origins and redirect URIs, and the
Picker key's websites.
