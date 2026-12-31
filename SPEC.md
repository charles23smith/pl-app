# pl-app — Spec

## 1. Scope
A mobile-first **installable web app (PWA)** for one athlete to log powerlifting training and sync the results to the coach's Google Sheet. It is added to the phone's home screen and opens full-screen with its own icon, like a native app, with no browser bar. All weights are in **kg**, the unit powerlifting is contested in.

- **In scope:** the features in §2.
- **Future (after the assessment):** rebuild `client/` as a native app in **Expo (React Native)**, reusing the same backend, database and API unchanged. To keep that possible, all business rules stay on the server, and the API must not assume a browser. A native app may need an `Authorization: Bearer` token as well as the session cookie; that will be decided when the app is ported.
- **Out of scope:** App Store / Play Store distribution, push notifications, offline logging and sync, coach accounts and comments, lb/kg toggle, charts, plate calculator, rest timer.
- **Dependency:** the coach's sheet layout (which tabs and columns hold what) must be known before the Sheets import can be built (Day 3).

## 2. Features
1. **Accounts:** register, log in and log out. The session lasts until sign-out (30-day sliding expiry).
2. **Program structure:** weeks → days → exercises → sets, each set with target reps plus a target RPE or %.
3. **Today screen:** opens on the day dated today (#72), rest days included, whatever is or isn't logged before it: it stays on the calendar. Training sessions earlier this week that aren't fully logged are listed under the heading ("Not logged yet this week: Wed 16 Dec"), each a link to that day. Before the start date it opens on Week 1 · Day 1 ("Starts Wed 16 Dec"); after the last day, on the last training day ("Block finished"); on a date the sheet has nothing for, on the next day ("Nothing in the sheet today"). A block without a start date, or a date that falls on days that can't be dated (a week out of weekday order), goes by progress as before: the first unfinished day of the earliest unfinished week, never a rest day, so a missed session is never skipped. Arrows step to the previous or next day, logged or not, rest days included (#65), and "Back to today" returns. A rest day shows its heading, "Rest day" and the coach's note. Two layouts, remembered on the device: **Checklist** (squat, bench, deadlift first, accessories last; the coach's order within each) and **By lift** (a tab per lift the day has).
4. **Tap-to-log:** each card is one row of the coach's sheet, shown as written ("3x8@7"). Tap anywhere on the card (#78; its own buttons, like "Change top set", keep their job) to log the row like the sheet does: one weight for every set ("130") or one per set ("225/245/245"; an empty box = a set not done), one reps and one RPE for the row, and the row's notes. The card then shows what was logged in the sheet's style: "225/245/245 kg @ 8".
5. **Recent weights:** chips showing up to 8 different weights used for this exercise, most recent first, plus an "Add new weight" option.
6. **± buttons:** change the weight by 2.5 kg, the smallest jump with standard plates (a different step can be chosen in Settings).
7. **Smart prefill:** last week's weight for the same exercise, day number, row (which of that exercise's rows on the day, e.g. top set or back-off sets) and set number, plus an increment. The increment is the exercise's override if set, otherwise the category default: squat +5 kg, bench +2.5 kg, deadlift +5 kg, accessory +0. Defaults are editable in Settings.
8. **Google Sheets:** import the program (prescriptions) from the sheet. **Every save of a row writes it back** to that row's Weight, RPE and Notes cells, in the sheet's own style ("130", "225/245/245", "7/8/8"). Each row shows "✓ In the sheet", or "Not in the sheet yet" with why and a **Write to sheet** button. The app never overwrites what someone typed in the sheet, never writes into a row that moved, and never clears text it didn't write (#56).
9. **Installable app:** add to the home screen on iPhone and Android. Opens full-screen with the pl-app icon, name, theme colour and splash screen, and no browser address bar.
10. **Backdowns (#66):** a row written as a % off the top set ("2x6@-12%", "@-12-14%", "@-10% of rep set") shows the weights to load once the top set has a saved weight: "−12% of 180: 157.5 or 160", rounded to 2.5 kg steps, each with its real %. One option when the target is within 0.5 kg of a step; a % range gives the steps inside it (at most 3), or the nearest step to each end. The top set is guessed (the nearest row above with the same exercise, brackets ignored, that isn't itself set off another set, so not "-14%" or "+10-15kg of top"; otherwise the nearest such row of the same main lift) and can be changed with the card's "Change top set" button (or in the logging sheet), a row or one of its sets; the choice is saved. Tapping a suggestion fills every set's weight; nothing is saved until Save.
11. **RPE as prescribed (#63):** the RPE box takes one RPE ("8") or a range ("7-8"). An **As prescribed (7-8)** button fills it with the row's prescribed RPE exactly as written; it shows as pressed while the box says that, typing something else unpresses it, and it's hidden when the prescription has no RPE. A range is kept as a range everywhere: saved as rpe 7 and rpe_max 8, shown as "@ 7–8", and written to the sheet as "7-8", never collapsed to 8. Importing a logged "6-6.5" keeps the range too.
12. **Onboarding (#81):** a friend goes from a link to logging without help. **Template sheet:** a made-up block in the importer's layout (`docs/template-program.csv`, tested to import with nothing to fix), uploaded to Google Sheets and set as `VITE_TEMPLATE_SHEET_URL`; "No program yet" and an Import of an unreadable tab (422) offer **Make a copy of the template** with a short "How to fill it in". No template set: no link. **Install app (#89):** an outlined **Install app** button on Today while the app is open in a phone's browser tab, never once installed, and never on a computer. It opens a bottom sheet, "Install pl-app", with numbered steps for the phone and its icons inline: iPhone "Share → View More → Add to Home Screen, then Add"; Android "⋮ → Add to Home screen → Install". When Chrome has offered to install (`beforeinstallprompt`), **Install now** opens Chrome's own dialog. **Don't show this again** hides the button on the device; closing the sheet (✕, Escape, a tap outside) keeps it. **Sign-in** says why Google: to import from Sheets and write results back. **Privacy note** at `/privacy.html` (a plain page, so it opens before signing in), linked from sign-in and Import: what's stored and where, cookies, what Google access allows and how to remove it, and that deleting an account is by request.
13. **Accessory weights as text (#84):** on an accessory the weight box takes text too, "1 100 plate and 2 hundreds" or "stack 12", for machines that don't load in kg. A number ("40") is still a number; anything else is kept as typed (trimmed), 1–60 characters, no "/" (it separates sets in the sheet). The box uses the full keyboard instead of the number pad, −/+ hide while it holds text, recent-weight chips include texts, per-set mode takes a text per box, the card shows "stack 12 @ 8" (no "kg"), and the sheet gets the text unchanged ("stack 10/stack 12" per set). Main lifts still need a number: the server refuses text on them, since their weights drive increments and backdowns. Importing an accessory's Weight cell that isn't numbers keeps it as each set's weight (split on "/" when there's one part per set), with nothing to check; on a main lift it's a note, as before.
14. **Colors (#79):** a Settings screen (the ⚙ on Today's header) to pick the app's colors, applied at once and remembered on the device. Palettes: **Default**; **Red-green safe** (protanopia, deuteranopia: done is blue, errors coral, so they no longer look alike); **Blue-yellow safe** (tritanopia: done teal, errors lavender, buttons coral); **High contrast** (black background, white text, every color at least 7:1, visible borders; borders and fills are separate colors, so text on a fill still reads). Each shows a preview in its own colors. **Custom colors:** a color picker for each part of the screen (buttons and links, done, errors, background, cards, text, secondary text) and for each lift label (Squat, Bench, Deadlift, Accessory: outlined labels on the exercise cards, by default amber for the main lifts and gray for accessories); changing one starts from the colors on screen and switches to Custom. Each is a row saying **Change**; tapping it opens its picker (one at a time): **presets** (named, the current one ticked; for text colors only those that read on the current background and cards, so a preset never brings a warning; dark and light shades for the backgrounds), then **Any color…** (the browser's color picker) and a hex code box. A color under 4.5:1 against what it's drawn on gets a written warning, with which way to fix it ("Hard to read on the cards: 3.1:1 contrast (4.5:1 or more reads easily). Try a lighter color."), and two one-tap fixes: the same color made just readable (**Readable**) and at 7:1 (**Bolder**). The faint color is still allowed. Text on filled buttons and done circles turns black or white when it wouldn't read. **Reset to default** goes back. Color never carries a status alone: done rows also say ✓ Done, errors are written out. Sign-in's Google button keeps Google's own colors. The page behind a sheet is dimmed with black, so it keeps its color in every palette, and the phone's status bar and browser bar (`theme-color`) take the background (#102).
15. **Categories (#97):** import doesn't ask for them: each exercise keeps its saved category or gets the one guessed from its name. A name that says competition but not which lift ("Comp Variation") is imported as an accessory, and its card says "The name doesn't say which lift." with **Check category**. The logging sheet has a **Category: Squat ›** button opening Squat, Bench, Deadlift and Accessory, each saying what it means; picking one saves it at once, for every day and block with that exercise, and the cards' order, the By lift tabs and backdowns follow. An unclear one opens on the choice, with **Yes, keep it as accessory**. An accessory whose weights are written as text can't become a main lift (it says why). Changes are counted on the block (`category_corrections`), to see how often the guesses miss.
16. **A second sheet layout (#64):** besides weeks side by side, a tab can hold one column of days with the weeks stacked top to bottom. It is found by a header row naming **Exercise**, **Sets x Reps**, **Actual Numbers** and **Actual RPE** (plus **Weight in KG** and **Notes** if present); anything above it, like the coach's instructions, is ignored. Days start with a heading left of the exercises ("D1 Monday", "Day 2", "D2 tueaday": named by weekday when one is there, misspelled or not, else as written). A week starts at a "Week 2" / "Wk 2" label or where day numbers start over (D1 after D5); with neither the tab is Week 1. Sets x Reps is read per set ("3x6", "1x10-12", "3x15, 1xAMRAP"); Weight in KG is an RPE ("RPE 6", "RPE 4-5") or a weight ("110kg": the logging sheet starts at it), and pounds are never converted. The card shows "3x6 @ RPE 6". Names are kept as written, cues included ("Belt Squat: VERTICAL SHIN"); a row with only text is a cue added to the day's note. Writing back uses that block's style, sets separated by ", " ("110, 112.5, 112.5"), and checks the Weight in KG cell too before writing. With no Notes column, notes stay in the app.
17. **Swipe down to close (#100):** the logging and install sheets close with a swipe down, the same as Cancel (nothing saved). The sheet follows the finger and the backdrop fades; past a third of its height, or flicked, it slides away, otherwise it springs back. A swipe starts on the grabber or heading, or anywhere once the sheet is scrolled to the top; never on a field, button or the weight chips, and not while a category or top set is saving. A mouse can drag the grabber. With reduced motion it closes without sliding.
18. **Re-import on the phone (#71):** Import opens on the spreadsheet of the latest imported block, its tabs listed (newest picked), so a block can be imported again, or the next one, without Google's file picker, which doesn't open on the iPhone ("The API developer key is invalid", "can't access your Google account": Safari blocks its frame). The app keeps access to a picked file (it writes logs back to it). **Choose a different spreadsheet** still opens the picker; on an iPhone a line says it may not open there and to choose a new spreadsheet once from a computer. A remembered spreadsheet that can't be opened any more is said so, with **Choose spreadsheet**; a picker failure it reports is said in plain words.
19. **Last week (#109):** the logging sheet shows, under the weight label, what was done on the same row last week (week − 1, same day of the block): "Last week: 200 kg × 3 @ 8", per set when sets differ ("225 / 245 / 245 kg × 5 @ 7 / 8 / 8"), a set not done as "–", a text weight as written ("stack 12 × 10", no kg), an RPE range as logged ("@ 7-8"). The same row is the same exercise with the same sets and reps ("1x7" ↔ "1x7"; the RPE or % after "@" may change), the nth such row on the day by position, so a back-off row gets its own sets, not the top set's. Every category, logged today or not; nothing in week 1, for a row new this week, when the sets or reps changed ("1x5" last week, "1x7" now), or when nothing on it was done. Last week's weights are marked among the recent-weight chips (accent outline, "last wk", read as "200 kg, last week"); one that isn't there is added as the first chip. Information only: nothing is filled in or saved from it, and it isn't on the cards.

## 3. Architecture & stack
```
React (Vite) ──/api──▶ Express ──Drizzle──▶ PostgreSQL
                          └──user OAuth token──▶ Google Sheets API
```
| Layer | Choice |
|---|---|
| Client | `client/`: React + Vite, mobile-first. The Vite dev server forwards `/api` to Express, so client and server share one origin. |
| PWA | `vite-plugin-pwa` generates the web app manifest (`display: standalone`, name, icons at 192 and 512 px, theme colour) and a service worker that caches the app shell only, never API responses. iOS also gets an `apple-touch-icon` and its status-bar meta tag. |
| Hosting | Installing a PWA requires HTTPS (localhost is exempt), so a real phone needs a deployed HTTPS URL or an HTTPS tunnel. The client and the API are served from one site: in dev Vite serves the app and forwards `/api`; in production (#80) Express serves the built client and mounts the API under `/api`, on Render (`docs/deploy.md`). |
| Server | `server/`: Node + Express. Zod validates every request; one error middleware formats all errors. |
| Database | PostgreSQL (local in Docker for dev, Neon in production) with Drizzle ORM. drizzle-kit generates migrations; `npm run migrate` applies them on every deploy. |
| Auth | Server-side sessions and bcrypt (cost 12). The token is kept in an httpOnly cookie `sid` (`sameSite=lax`, `secure` in production) and stored in the database as a SHA-256 hash. |
| Google | Sign in with Google (OAuth 2.0 authorization code flow + PKCE, run on the server). Scopes: `openid email profile drive.file` (only files the user picks). The refresh token is stored AES-256-GCM-encrypted on the server and never sent to the client; after sign-in the app uses its own `sid` session, so an expired Google token never logs the user out. |
| Tests | Vitest + Supertest. |
| Env | `DATABASE_URL`, `PORT`, `HOST`, `NODE_ENV`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `TOKEN_ENCRYPTION_KEY`, `APP_ORIGINS`, `GOOGLE_PICKER_API_KEY`, `GOOGLE_PROJECT_NUMBER` |

Business rules (`pickToday`, `computePrefill`) are pure functions with unit tests.

## 4. Data model
All foreign keys use `ON DELETE CASCADE`. Every query is scoped to the logged-in user (`req.user.id`). Sets have no `user_id` column; their owner comes from `sets → day_exercises → program_days → programs.user_id`.

Each training block from the coach is its own **program**, so importing a new block never overwrites old weeks or their logged sets. The current program is the user's most recently created one.

| Table | Columns | Constraints |
|---|---|---|
| `users` | id, email, password_hash NULL, google_sub NULL, google_refresh_token NULL (encrypted), created_at | `UNIQUE(email)`, `UNIQUE(google_sub)`; email stored lowercased; `CHECK` password_hash or google_sub is set |
| `sessions` | id (SHA-256 of the token), user_id, expires_at | index on user_id |
| `exercises` | id, user_id, name, category (`bench`\|`squat`\|`deadlift`\|`accessory`), category_unsure (imported as an accessory for want of a guess, #97), increment_override NULL | `UNIQUE(user_id, name)` |
| `progression` | user_id, category, increment | `PK(user_id, category)`; default rows created at registration |
| `programs` | id, user_id, name, created_at, spreadsheet_id NULL, sheet_tab_id NULL, sheet_tab_title NULL, keyword_misses NULL, category_corrections NULL, starts_on NULL (the date that is Week 1 · Day 1, #73), set_separator (`/` or `, `: between sets when writing back, #64) | index on user_id |
| `program_days` | id, program_id, week, day NULL (training day number; null on a rest day), position (place in the week, rest days included), rest, name, note NULL (the coach's note on the day) | `UNIQUE(program_id, week, day)`, `UNIQUE(program_id, week, position)`; a rest day has no day number and a training day has one |
| `day_exercises` | One row of the coach's sheet (#55): back-to-back rows of the same exercise stay separate. id, day_id, exercise_id, position, coach_note NULL (bracketed text in the sheet), notes NULL (the athlete's, editable; the sheet's Notes column), logged_text NULL (logged cells that weren't numbers), top_row_id NULL (a %-backdown row's top set: an earlier row of the same day, SET NULL on delete, #66), top_set_no NULL (one of its sets; null = the heaviest) | `UNIQUE(day_id, position)`; index on exercise_id; notes ≤ 2000 chars; top_set_no ≥ 1 |
| `sheet_rows` | One per day_exercise imported from a sheet (#56): day_exercise_id (PK), the Exercise/Prescribed/Weight/RPE/Notes cells (`*_cell`; a stacked tab also has its Weight in KG cell, `load_*`, and may have no Notes cell, #64), the text each held as the app last knew it (`*_text`: at import, or what the app last wrote), and `*_written` (the app wrote it, so it may clear it again) | Rows imported before #56 have none: import the block again to write back |
| `sets` | id, day_exercise_id, set_no, prescription NULL (as written), target_reps, target_reps_max, target_rpe, target_rpe_max, target_pct, target_weight (the coach's kg, #64), weight, weight_text (an accessory's weight as text, #84: 1–60 chars, no "/", never with weight), reps, rpe, rpe_max (a logged range "7-8": rpe 7, rpe_max 8; null for one RPE, #63), completed_at, sheet_cell (the row's Weight cell, e.g. `C14`) | `UNIQUE(day_exercise_id, set_no)`; max ≥ min |

Weights, increments, RPE and % values use `numeric`, so 2.5 kg and 0.5 kg steps are stored exactly. Check constraints reject impossible values in the database itself: RPE outside 1–10, negative weight, reps or increments, and week, day, position or set number below 1.

**Recent weights are derived, not stored.** `GET /exercises/:id/recent-weights` queries `sets` on every request (completed sets with a weight or a weight text, grouped by both, newest first, max 8) instead of keeping a cache table. A query can never go stale when a set is edited or un-completed, while a cache would need updating on every change. It stays cheap because of the index on `day_exercises.exercise_id`.

## 5. API design
Requests and responses are JSON with camelCase keys. Errors are always `{ "error": string }`. A resource that doesn't exist **or isn't yours** returns `404`. Every route except `/health`, `/auth/register|login|logout` and `/auth/google[/callback]` requires a session.

| Method | Path | Body | Success | Errors |
|---|---|---|---|---|
| GET | `/health` | — | 200 `{ status }` | — |
| POST | `/auth/register` | `{ email, password }` | 201 `{ id, email }` + cookie | 400, 409 |
| POST | `/auth/login` | `{ email, password }` | 200 `{ id, email }` + cookie | 400, 401 |
| POST | `/auth/logout` | — | 204, cookie cleared | — |
| GET | `/auth/me` | — | 200 `{ id, email }` | 401 |
| GET | `/auth/google` | — | 302 to Google (sets a 10-min `state`/PKCE cookie) | 302 `/?login_error=…` |
| GET | `/auth/google/callback` | `?code&state` from Google | 302 `/` + `sid` cookie | 302 `/?login_error=google_cancelled\|failed\|unverified\|conflict\|unavailable` |
| GET | `/days/today` | `?today=2026-12-16` (the phone's date) | 200 the day with its exercises and sets, plus `previousDayId`, `nextDayId` (null at either end), `todayId`, `todayStatus` (#72: `date`, `before`, `finished`, `gap`, `undated`, or `progress` without a start date) and `missed: [{ id, date }]` (training sessions earlier this week not fully logged); 204 if every set is done (only when Today goes by progress) | 400, 401, 404 (no program) |
| GET | `/days/last` | — | 200 the current program's last day (same shape), to look back once it's complete | 401, 404 (no program, or no sets) |
| GET | `/days/:id` | — | 200 any day of one of your programs (same shape), rest days included (`rest: true`, `day: null`, no exercises); neighbours come from that day's program. Every day response has `date` ("2026-12-16", null without a start date or for a day that can't be dated), `place: { week, day }` (counted from the start date in 7-day weeks; null before it or undated), `dayOfWeek` (place in the sheet's week, rest days included), `program: { id, startsOn, startWeekday, suggestedStartsOn }` (#73), `rest`; each exercise row has `lastWeek` (#109): the same row last week, per set `{ weight, weightText, reps, rpe, rpeMax }` or null for a set not done, or null when there's nothing to show | 400, 401, 404 (missing, someone else's, or a training day with no sets) |
| PATCH | `/sets/:id` | `{ weight?, reps?, rpe?, completed? }` | 200 the updated set | 400, 401, 404 |
| PATCH | `/day-exercises/:id` | `{ notes?: string \| null, sets?: [{ id, weight, weightText?, reps, rpe, rpeMax?, completed }], topRowId?: number \| null, topSetNo?: number \| null }`, at least one (topRowId: a %-backdown row's top set, #66; null goes back to the guess) | 200 `{ dayExerciseId, notes, sets, sheet }`: the whole row, saved in one transaction (notes trimmed; blank → null), then written to the sheet. `sheet`: `{ pending, message }`, or null if the row isn't from a sheet; a failed write never fails the save | 400 (incl. a set not in this row; a top set on a row that isn't a % backdown, or a top row that isn't earlier on the same day, or a set it doesn't have; a weightText on a main lift, #84), 401, 404 (incl. a top row that isn't yours) |
| GET | `/exercises/:id/recent-weights` | — | 200 `{ weights: (number \| string)[] }` (a string: an accessory's weight as text, #84) | 401, 404 |
| PATCH | `/exercises/:id` | `{ category }` | 200 `{ id, name, category, categoryUnsure: false }`: the exercise's category everywhere it's used (#97); choosing the one it has confirms it | 400, 401, 404, 409 (a main lift for an exercise with weights written as text, #84) |
| PATCH | `/programs/:id` | `{ startsOn: "2026-12-16" }` | 200 `{ id, startsOn }`: when Week 1 starts (#73) | 400 (not a date), 401, 404, 409 (the block's days don't name weekdays) |
| GET | `/progression` | — | 200 `[{ category, increment }]` | 401 |
| PUT | `/progression/:category` | `{ increment }` | 200 `{ category, increment }` | 400, 401 |
| GET | `/sheets/picker` | — | 200 `{ accessToken, apiKey, appId }` for Google's file picker (short-lived token; the refresh token never leaves the server) | 401, 403 (no Google access: sign in with Google), 502, 503 (not set up) |
| GET | `/sheets/latest` | — | 200 the spreadsheet of the latest imported block, as `/sheets/:spreadsheetId` gives it (#71): Import opens on its tabs without Google's picker, which fails on the iPhone. 204: nothing imported from a sheet yet | 401, 403 (no Google access), 410 (can't open it any more: deleted or access removed; choose it again), 502, 503 |
| GET | `/sheets/:spreadsheetId` | — | 200 `{ id, title, tabs: [{ id, title }], defaultTabId }`: visible tabs in tab-bar order; the default is the first one (the coach adds the newest block on the left) | 400, 401, 403, 404 (not picked or deleted), 502, 503 |
| GET | `/sheets/:spreadsheetId/tabs/:tabId/preview` | `?today=2026-12-15` (the phone's date) | 200 the block parsed (saves nothing): `{ spreadsheet, tab, calendar: { startWeekday, startsOn }` (#73: the weekday of the sheet's first day, null when the block can't have dates, and the suggested start date), ` weeks: [{ week, label, cell, days: [{ day, name, note, exercises: [{ name, note, comments, loggedText, weightText, sets }] }] }], skipped, problems: [{ cell, where, message, textWeightFor? }], exercises: [{ name, category, matched, saved }] }` | 400, 401, 403, 404, 422 (no weeks in the tab), 502, 503 |
| GET | `/sets/:id/prefill` *(Day 3)* | — | 200 `{ weight: number \| null }` | 401, 404 |
| POST | `/sheets/:spreadsheetId/tabs/:tabId/import` | `{ startsOn? }` (the date that is Week 1 · Day 1, any day of the week; left out, the suggested one). Each exercise keeps its saved category or gets the guessed one (#97); `categories` from older apps is ignored | 201 `{ programId, weeks, days, exercises, sets, doneSets }`: the block read again and saved as a new program in one transaction | 400 (not a date), 401, 403, 404, 422, 502, 503 |
| POST | `/day-exercises/:id/sheet` | — | 200 `{ sheet }`: writes the row to the sheet again ("Write to sheet") | 401, 404 |

## 6. User flow & UX
0. **Install:** open the URL on the phone → Android: the **Install app** prompt; iPhone: Safari **Share → Add to Home Screen** → launch from the home-screen icon.
1. **First visit:** Register → Settings → **Import from Sheet** → Today.
2. **Return visit:** the session cookie is still valid, so the app opens straight to **Today**.
3. **Log a set:** tap a set row → a bottom sheet opens, pre-filled with the logged value or the prefill → tap a weight chip or use ± → adjust reps/RPE → **Done**. The row is ticked off and the next set is highlighted.
4. **Day finished:** the next time the app opens, Today moves on to the next day.
5. **While training:** every **Save & mark done** also writes the row to the coach's sheet. The row shows "Writing to the sheet…", then "✓ In the sheet", or "Not in the sheet yet" with why and **Write to sheet**.

**UX rules:** designed for a 375 px wide screen first, with tap targets of at least 44 px. It must feel like an app, not a web page: no browser bar; content kept clear of the notch and home indicator (`viewport-fit=cover` + `env(safe-area-inset-*)`); no pinch-zoom or pull-to-refresh bounce; no text highlighting when buttons are tapped; inputs at least 16 px so iOS doesn't zoom in on focus. Logging a set takes 3 taps or fewer in the common case. Saves show on screen immediately and roll back with a toast if they fail. A `401` sends you to Login.

## 7. Edge cases & validation
**Validation** (Zod, strict: unknown keys → 400)
| Field | Rule |
|---|---|
| email | valid email address, trimmed and lowercased, ≤ 254 chars |
| password | 8–72 chars (bcrypt ignores anything past 72 bytes) |
| weight | 0–2000, in steps of 0.5, may be null |
| weightText | an accessory's weight as text (#84): trimmed, 1–60 chars, no "/"; left out or null for none; not with a weight; refused on main lifts |
| reps | whole number, 0–100, may be null |
| rpe | 1–10, in steps of 0.5, may be null |
| rpeMax | the top of an RPE range (#63): 1–10 in steps of 0.5, above rpe; left out or null for one RPE |
| completed | boolean |
| notes | text ≤ 2000 chars, trimmed, blank → null; or null |
| PATCH body | at least one field present |
| category | `bench` \| `squat` \| `deadlift` \| `accessory` |
| increment | 0–100, in steps of 0.5 |
| `:id` | positive integer |

**Edge cases**
| Case | Behaviour |
|---|---|
| No program imported yet | `/days/today` → 404; the client shows "Import your program". |
| Program finished (every set done) | `/days/today` → 204; the client shows "Program complete". |
| Rest days in the sheet ("Sunday" + "Rest") | Imported in their place in the week, without a day number, so "Day 2" stays the same session every week. Text on the Rest row joins the day's note. A week of nothing but rest isn't imported. Blocks imported before #65 have no rest days until imported again. |
| Weekdays the sheet doesn't list (#69) | Rest days too. A week starts on its first listed day; the weekdays missing between listed days, and after the last one up to the day before the next week starts (the block's last week: 7 days), are imported as rest days named after the weekday. An empty day heading is a rest day with its heading and note. A week whose days aren't in weekday order gets nothing added (which days were skipped can't be known). The preview says how many were added. |
| Dates (#73) | The sheet gives none, so each block has a start date, asked for at import: any day of the week, and it is Week 1 · Day 1, counted on in 7-day weeks ("Week 2 · Day 3 · Fri 25 Dec"). Every session stays on its weekday heading: the start date gets the sheet's session for its weekday, and sheet days before it are "Before Week 1"; the next week starts on the first date after the last one that's its first weekday, so a 3-day Deload runs straight into the next week. The suggested start is the sheet's first day, with the first session not yet done on its next weekday (today included), so nothing is marked missed. Days the app can't date: a week out of weekday order, or headings without a weekday (then no start date at all). Blocks imported before #73 ask for one on Today. Dates are "2026-12-16" strings in UTC arithmetic, and "today" is the phone's date. |
| A day has no sets | It is ignored when choosing Today, and skipped by the arrows. |
| A cell was changed in the sheet since the app imported or wrote it | Not overwritten. The row says "Weight was changed in the sheet, so it wasn't overwritten."; the other cells are still written. |
| The coach moved rows (the row's Exercise or Prescribed cell, or a stacked tab's Weight in KG cell, no longer matches) | Nothing in that row is written: "this row moved in the sheet. Import the block again." |
| The tab was renamed / deleted | Renamed: still found by its id and written. Deleted: "the tab this block came from is gone." |
| Only view access to the sheet, Google down, or Google access expired | The save succeeds in the app; the row shows "Not in the sheet yet" with the reason and **Write to sheet**. Still shown after a reload (worked out from `sheet_rows`). |
| Mark not done | Clears the cells the app wrote; text it didn't write ("3 plates 25 10 5") stays. |
| Two saves of the same row at once | Written one after the other (row lock); the sheet ends with what's stored. |
| By lift, on a day without one of the lifts | That tab isn't shown; the first tab the day has is shown. The chosen tab comes back on a day that has it. |
| One weight per set, with a box left empty | That set isn't done and keeps no reps or RPE; the card shows "2 of 3 sets". With every box empty, the sheet asks for a weight (a bodyweight row uses one empty weight for all sets). |
| A block imported before rows were kept apart (#55) | Its merged card lists each part ("1x6@4-5, 2x6@-12%") and still logs. Import the block again to get one card per row. |
| Stepping past the first or last day | The arrow is shown as disabled and does nothing; focus stays on it. |
| Program complete, but you want to look back | "Look back at the last day" opens `/days/last`; the arrows work from there. |
| A step to another day fails | The current day stays on screen with "Couldn't open that day: …"; the arrows still work. |
| No previous week, or last week's matching set wasn't logged | No prefill; the chips and manual entry still work. |
| An exercise appears twice in one week | Prefill also matches on day number, so heavy and light days progress separately. |
| No recent weights yet | Only "Add new weight" is shown. |
| Completing a set | `completed_at` is set only if it is currently null; editing a finished set keeps its timestamp. |
| Un-completing a set | `completed_at` is cleared. |
| Bodyweight exercise | It can be marked done with no weight. |
| Another user's set or exercise | 404. |
| Duplicate email | 409, detected from the unique-constraint error rather than a check before inserting. |
| Wrong email or wrong password | 401 with the same message for both. |
| Expired session | 401, and the session row is deleted. |
| Re-running import | Creates a new program (the newest is current); the old one and everything logged in it are kept. The preview warns that the block was imported before. |
| Importing a block partway through | Results already logged in the sheet are imported: every day before the last logged day is done; on that day only the logged rows. |
| A logged cell that isn't numbers ("3 plates 25 10 5") | The sets are done without a weight; the text is kept and shown on Today. On an accessory a Weight cell like that is the sets' weight as text (#84), and isn't reported. |
| A competition lift that doesn't say which ("Comp Stance RDL") | Imported as an accessory and marked "Check category" until it's chosen in the logging sheet (#97). |
| Push with nothing logged | 200 `{ updated: 0 }`. |
| Google API error | 502; safe to retry, because a push only writes logged values. |
| Phone is offline | The app shell still opens from the cache. API calls fail, and a "You're offline" banner is shown; no data is queued (offline sync is out of scope). |
| A new version is deployed | The service worker picks up the update and the next launch runs the new version. Cached API data can't go stale, because API responses are never cached. |
| iPhone shows no install prompt | Expected: iOS has no automatic install prompt. The app shows a one-time "Share → Add to Home Screen" hint in Safari, and never shows it once running installed. |
| The installed app is a separate context from the browser | On iOS, the installed app does not share the Safari login, so you log in once inside the installed app. |

## 8. Definition of done
**Every feature:** it works as described in §2, has validation and error cases covered, its tests pass, and it is committed.

**Every API endpoint:** its Zod schema rejects bad input and it returns the status codes in §5.

**MVP:**
- [ ] All §5 endpoints are implemented and covered by integration tests (the auth flow; 400/401/404/409; users can't reach each other's data).
- [ ] `pickToday` and `computePrefill` have unit tests.
- [ ] Migrations are committed, and the seed (2 weeks × 3 days, week 1 fully logged) runs on an empty database.
- [ ] A full seeded workout can be logged on a 375 px viewport.
- [ ] The app installs from an HTTPS URL on both an iPhone and an Android phone, and launches full-screen from its home-screen icon with no browser bar.
- [ ] Chrome DevTools → Application → Manifest reports no installability errors.
- [ ] Import → log → push works end to end on a **copy** of the coach's sheet.
- [ ] No secrets are committed, and `.env.example` is up to date.
- [ ] The README covers setup, running, testing and the key decisions.
