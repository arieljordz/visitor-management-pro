# Visitor Management Pro — Roadmap

Each phase ends in a working, tested, committed state. Work one phase per session, in order. Tick a box only after its acceptance criteria are verified. See [BUILD_PROMPT.md](BUILD_PROMPT.md) for how to run a phase.

Legend: `[ ]` todo · `[x]` done

---

## Phase 0 — Security and repo hygiene
**Manual step for the owner, outside the code:** rotate the MongoDB Atlas user password, generate new `JWT_SECRET` / `JWT_REFRESH_SECRET`, and revoke the Google API key. Then reset the database.

- [x] `git rm --cached server/.env client/src/.env`; add a root `.gitignore` (node_modules, dist, .env*, !.env.example, coverage)
- [x] Add `server/.env.example` and `client/.env.example` (names only, from ARCHITECTURE §2–3)
- [x] Move the client env file to `client/.env`; rename the variable to `VITE_API_BASE_URL` everywhere
- [x] Remove the debug `console.log`s (env dump in `App.tsx`, `Updateres:` in services)
- [x] Add the root `README.md` and `CLAUDE.md`; delete the Lovable `client/README.md` and the unused `pages/Index.tsx`
- [x] Make the server `clean` script cross-platform (`rimraf`); add a server `lint` script and ESLint config
- [x] Set up Vitest in both apps with one passing smoke test each; add `npm test` scripts

**Acceptance:** `git ls-files | grep .env` shows only `.env.example` files · both apps build · `npm test` passes in both · the client reads `VITE_API_BASE_URL` in dev.

**Notes (Phase 0, 2026-12-02):**
- The owner still has to do the manual rotation above. The old `.env` values remain in git history, so untracking the files does not make them safe.
- `server/node_modules` was tracked too; it is now untracked.
- The root `README.md` and `CLAUDE.md` already existed.
- `server/.env.example` also lists the legacy `CLIENT_URL`, which `app.ts` reads until Phase 1 moves CORS to `CLIENT_URLS`.
- Lint baseline: the server has 0 errors (26 warnings). The client has 45 errors that were already there, mostly `any` in `services/*.ts`, which Phase 1 rewrites.
- The unused `VITE_GOOGLE_API_KEY` is kept only as a comment in the local `client/.env`; revoke it.

## Phase 1 — Fix the existing code and unify the API client
- [x] Server: `app.use(cookieParser())`, compression, `trust proxy`, `GET /api/health`, CORS allow-list from `CLIENT_URLS`
- [x] Server: fill in the empty `config/env.ts` (zod-validated env), `utils/logger.ts` and the error/response helpers; standard `{success,data,meta}` shape; pagination `meta.total`
- [x] Server: a `validate(zodSchema)` middleware; apply it to all existing write routes
- [x] Server: fix the appointment search on unpopulated refs (aggregate with `$lookup`, or look up visitor ids first); whitelist `PUT /appointments/:id` fields
- [x] Client: one `src/lib/api.ts` (base URL, Bearer, a single 401 → refresh → retry, typed errors); refactor all `services/*.ts` onto it
- [x] Client: fix the endpoint mismatches (change password, delete account, toggle status bodies) and read `meta.total` for list totals
- [x] Client: replace react-toastify with sonner; remove the "AdminLTE" footer and the hardcoded header notifications
- [x] Client: appointment form uses an async searchable visitor picker (not the first page only) and a host picker
- [x] Tests: Supertest for auth login/refresh/logout and the visitors CRUD

**Acceptance:** login survives a page reload (refresh works) · list totals are correct · appointment search returns matches · all tests pass.

**Notes (Phase 1, 2026-12-02):**
- Verified in the browser against a throwaway in-memory MongoDB with demo data: a reload with no stored token restores the session through `/auth/refresh`; visitor totals read 12 of 12; appointment search finds a visitor past the first page; the visitor picker finds the 12th visitor and the save shows a sonner toast.
- Fixed on the way: on a full page load, route guards redirected to `/login` before the session was restored, so a reload always landed on `/dashboard`. Auth now starts in `loading`, and the login page returns users to the page they came from.
- Left for Phase 2: the access token is still in `localStorage` (behind `getAccessToken/setAccessToken` in `lib/api.ts`); the refresh cookie is still `sameSite=strict` on path `/`; `toggle-status` accepts `{ isActive }` but the User model has no `isActive` yet; the user controller still holds its logic (no user service); the Settings cards are not wired.
- Left for Phase 4: the appointment and visitor forms still use `useState` (react-hook-form + zod is a Phase 4 item).
- `GET /visitors/stats` and `GET /appointments/stats` no longer return the unused `monthlyRegistrations`.
- The legacy `CLIENT_URL` still works as a CORS fallback; switch the Render dashboard to `CLIENT_URLS` before Phase 7.
- Lint: the server has 0 errors; the client is down from 45 to 28 errors, all `any` in files Phase 1 did not otherwise change (tables, `useSearch`, `Sidebar`).

## Phase 2 — Roles, auth and invites
- [x] User model: roles `admin|receptionist|host`, `isActive`, `tokenVersion`, `siteId` (nullable until Phase 3), `lastLoginAt`; `UserToken` model
- [x] Remove public register and the hardcoded default password; remove the `isEmailVerified` login gate; block inactive users in `protect`
- [x] Access token held in memory on the client; refresh cookie `httpOnly, secure(prod), sameSite=lax, path=/api/auth`; restore the session on load
- [x] Email provider interface plus `ConsoleEmailProvider`
- [x] Invite flow: `POST /users/invite`, `resend-invite`, `GET /auth/invite/:token`, `POST /auth/accept-invite`, and an `/accept-invite/:token` page
- [x] Forgot/reset password endpoints and pages; a password change bumps `tokenVersion`
- [x] Rate-limit `/api/auth/*`
- [x] Role-aware routing and sidebar on the client (ARCHITECTURE §2 table); wire up the Settings → Profile and Security cards
- [x] `npm run seed`: 1 admin, 1 receptionist, 2 hosts (credentials in README.md Local setup, for local use only)
- [x] Tests: invite accept, reset, an inactive user is blocked, role restrictions

**Acceptance:** an admin can invite a host, who sets a password from the console-logged link and logs in · forgot-password works end to end · a receptionist cannot reach `/users`.

**Notes (Phase 2, 2026-12-03):**
- Verified in the browser against a throwaway in-memory MongoDB seeded with `npm run seed`: the admin invited a host; the host opened the console-logged `/accept-invite` link, set a password and landed signed in with a Dashboard/Appointments/Settings sidebar. Forgot password → console-logged reset link → new password → sign-in worked. A receptionist gets the 403 page on `/users`, and their host picker (`GET /users?role=host`) returns 200.
- Password rule is now 8+ characters with upper, lower and a digit (was 6). `PUT` and `DELETE /users/:id` are gone: users are edited with `PATCH` and deactivated, never deleted. New: `POST /users/:id/resend-invite`, `GET /users/stats` (with `pendingInvites`), and `invitePending` on admin user rows.
- `EMAIL_PROVIDER=resend` falls back to the console provider (with a warning) until Phase 4.
- Hosts cannot book appointments yet: they cannot list visitors, so the client hides "Add Appointment" for them until Phase 4 adds inline visitor entry. They can view and edit their own appointments.
- Settings now has only the Profile and Password cards; the Notification, Application and System template cards are removed. `/analytics` is admin-only until Phase 6 removes it.
- Tests: server 50, client 19 (auth pages, route guard, `lib/api`). Lint: server 0 errors; client 23 errors, all older `any`s in files this phase did not rewrite (appointment and visitor tables, `useSearch`).

## Phase 3 — Data model: Site and Visit
- [x] `Site` model and `GET/PATCH /sites/:id`; the seed creates a default site; `siteId` required on User, Visitor, Appointment and Visit
- [x] Visitor: drop unique email, add a text index; find-or-create helper (match by email, then phone)
- [x] Appointment: `createdBy`, `scheduledAt`, status `pending|approved|declined|cancelled`, `decidedAt/By`
- [x] `Visit` model with indexes and a `qrToken` generator; a service enforcing the status transitions (ARCHITECTURE §5)
- [x] Settings → Site card (admin): name, address, timezone, badge label size
- [x] Tests: the transition rules (invalid transitions are rejected)

**Acceptance:** the seed produces a site, users and sample visitors · the transition unit tests pass.

**Notes (Phase 3, 2026-12-03):**
- **Before deploying:** back up Atlas, then run `npm run migrate:sites -- --yes --timezone=Asia/Manila` (or the right zone) from `server/`. `siteId` is now required, so older users fail to save until it runs; the API logs a warning at startup meanwhile. The migration is idempotent and covered by tests.
- Verified in the browser against a throwaway in-memory MongoDB seeded with `npm run seed` ("Demo HQ", Asia/Manila, 4 users, 6 visitors, 5 appointments, 3 visits): appointment times show in Manila time; editing one to 2:30 PM stored 06:30 UTC; a pending appointment offers only Pending/Approved/Declined and a declined one is read-only; the admin Site card saves name and badge size; a visitor can be created with only a name.
- Appointment `visitDate` is now `scheduledAt` (date and time). Visitors no longer have a `hostId`; email, phone and address are optional and email is not unique. Emptying an optional visitor field on edit clears it.
- Visitor stats are now `totalVisitors`, `totalCompanies`, `newThisWeek` (the per-visitor host count went away with `hostId`). The Visitors and Appointments pages still show placeholder "Active/Inactive" cards (Phase 6 dashboard work).
- No visit routes yet: `visit.service.ts` (create, transitions, QR tokens) is ready for Phases 4–5. Appointment status changes still go through `PUT`; Phase 4 adds approve/decline/cancel endpoints and creates the `Visit` on approval.
- `GET /users` is not yet limited to the admin's site (single site today).
- Tests: server 128, client 26 (adds time-zone conversion tests). Lint: server 0 errors; client 23 errors, all older `any`s (unchanged).

## Phase 4 — Pre-registration and email
- [x] Appointment create: auto-approve when `hostId === currentUser`; otherwise `pending` and an email to the host
- [x] Approve / decline / cancel endpoints and UI (a host's "Requests" view); approval creates `Visit(expected)`
- [x] Hosts see and create only their own appointments (server-side scoping)
- [x] `visitInvitation` email with the QR (`qrcode` package); `appointmentDeclined` email
- [x] `ResendEmailProvider` behind `EMAIL_PROVIDER=resend`
- [x] Migrate the appointment and visitor forms to react-hook-form + zod
- [x] Tests: auto-approve vs. pending, host scoping, Visit creation on approve

**Acceptance:** a host creates an appointment → the console shows a visitor email with a QR · a receptionist-created appointment needs host approval.

**Notes (Phase 4, 2026-12-03):**
- Verified against a throwaway in-memory MongoDB seeded with `npm run seed`.
  - **In the browser:** Hugo (host) booked Maya Lopez for Dec 8, 2:30 PM, entering her as a new visitor. The booking was approved at once, and the API console showed her invitation ("Tue, Dec 8, 2026, 2:30 PM GMT+8") with the QR attachment and a text QR. Hugo also approved Reception's pending request from the Requests tab, and the badge count cleared.
  - **Through the API:** Reception's booking for Hana stayed pending, and Hana got the request email with the `?view=requests` link. A receptionist got 403 on approve; another host got 404. Hana declined with a reason, which was emailed to Reception.
- The browser check found that the console QR preview crashed: `qrcode`'s text renderer fails with margin 1. That invitation was logged as failed while the approval still succeeded, as designed. Fixed, with a test.
- **Before deploying with real email:**
  - verify the sending domain in Resend;
  - set `EMAIL_PROVIDER=resend`, `RESEND_API_KEY` and `EMAIL_FROM` on Render.

  The API now refuses to start with `resend` if either value is missing; it no longer falls back to the console.
- **Appointment API changes:**
  - `PUT /appointments/:id` no longer changes status (a `status` field is ignored); use approve, decline or cancel.
  - An approved appointment cannot change host.
  - `DELETE` also removes an untouched visit, and is refused once the visitor has checked in.
- Declining emails whoever booked the appointment. The visitor is not emailed when an appointment is declined or cancelled (there is no template for that yet).
- Tests: server 150, client 34. Lint: server 0 errors; client 22 errors, all older `any`s (one fewer than before).

## Phase 5 — Front desk: check-in/out, badges, on-site list
- [x] `POST /visits/lookup` (exact `qrToken` match first, then a text search over today's expected visits and visitors). It was `GET ?q=` in the plan; see the notes.
- [x] `/front-desk` page: one autofocused input (keyboard-wedge scanner and typing), a webcam scan button, a results list, a confirm-and-check-in action
- [x] Walk-in flow: find-or-create visitor, host picker, purpose → `POST /visits/walk-in`
- [x] Check-in emails the host (`hostArrival`); email failure does not fail the check-in
- [x] `/visits/:id/badge` print page with `@page` CSS for `4x3` and `62mm`; opened automatically after check-in
- [x] `/on-site` page: live list (React Query refetch every 15 s), check-out button; scanning a checked-in visitor's QR offers check-out
- [x] Tests: lookup by token and name, check-in/out transitions, walk-in creates visitor and visit

**Acceptance:** expected visitor → scan → confirm → badge prints in 3 actions or fewer · walk-in works · the on-site list updates after check-out.

**Notes (Phase 5, 2026-12-03):**
- Verified in the browser as the receptionist, against a throwaway in-memory MongoDB seeded with `npm run seed`. `window.print` was stubbed so the print dialog would not block the pane; the stub recorded the call and fired `afterprint`.
  - **Expected visitor (Alice):** typing her token plus Enter (what a keyboard-wedge scanner sends) put focus on "Check in & print badge". Enter checked her in and opened the badge page, which printed once at 4×3 in and returned to the front desk. That is scan, confirm, print. Hugo got the "Alice Santos has arrived" email in the console.
  - **Walk-in:** "Grace Lee" matched no one, so "Record a walk-in" opened with her name prefilled. Choosing a host and purpose checked her in and printed her badge.
  - **On site:** checking out Felix took the list from 3 to 2. Scanning Alice's badge again offered "Check out", and Enter confirmed it.
- **Not verified: webcam decoding.** The browser pane blocks the camera. The dialog loaded the scanner on demand and showed the "camera access was blocked" message. Try it on the front-desk machine.
- **Deviation:** lookup is `POST /visits/lookup {q}`, not `GET ?q=`. A token or a name in the URL would end up in hosting access logs (CLAUDE.md: no personal data in URLs).
- The seed now puts dates on the site's day. Before, seeding after 16:00 UTC put "today's" Manila visits on yesterday.
- The sidebar uses lucide icons and gains Front Desk and On Site.
- Tests: server 172 (front desk API, site-day ranges), client 43. Lint: server 0 errors; client 21 errors, all older `any`s (one fewer than before).

## Phase 6 — Dashboard, reports, nightly job
- [x] `GET /dashboard/summary` (on site now, expected today, checked in today, no-shows this week, recent check-ins); a host-scoped variant
- [x] Replace the template dashboard entirely; remove the `/analytics` placeholder route
- [x] `/reports`: filters (date range, host, status, search), paginated table, CSV export via `GET /visits/export.csv`
- [x] `node-cron` nightly job per site timezone: auto-check-out (`autoCheckedOut=true`), expected → `no_show` for past days; disabled when `NODE_ENV=test`
- [x] Tests: summary counts, CSV columns, job logic (run the function directly with a fixed clock)

**Acceptance:** the dashboard shows only real data · the CSV opens correctly in Excel · the job function passes its tests.

**Notes (Phase 6, 2026-12-03):**
- Verified in the browser against a throwaway in-memory MongoDB seeded with `npm run seed`, signed in as Reception: the dashboard showed the seed's real numbers (1 on site, 1 expected, 1 checked in today, 0 no-shows), the expected and recent lists, and no Analytics link. Reports listed the last 7 site-local days, and Export CSV downloaded `visits-2026-11-27-to-2026-12-03.csv` starting with the UTF-8 BOM bytes and CRLF lines, with Manila times. Excel itself was not opened; the format follows what Excel needs (BOM, CRLF, quoting) and the tests check the exact bytes.
- The check found the page widening past the screen when a table is wide: the layout's main column lacked `min-w-0`. Fixed in `AppLayout`, which helps every page.
- The nightly job runs **hourly** (at :05, and once at startup) rather than once a night, so each site's day closes within the hour after its own midnight and a missed run catches up. Auto check-out time is the local midnight ending the check-in day.
- Phone numbers in the CSV start with `'` (e.g. `'+63 917…`): the formula-injection guard prefixes every cell that begins with `= + - @`. Excel would otherwise read `+63 917 …` as a formula.
- `GET /visits?q=` keeps the search in the API query string like the other list endpoints; the Reports page keeps its filters in page state, so nothing lands in the browser's address bar or history.
- Receptionists don't see the "Pending approvals" card (they can't approve). The dashboard and on-site lists refresh every 30 s and 15 s.
- StatBox, InfoBox and AdminCard stay: the Appointments, Visitors, Users and Settings pages still use them. `recharts` stays a dependency (`components/ui/chart.tsx`).
- Tests: server 197 (job with a fixed clock incl. other zones and idempotency, summary counts and host scoping, list filters, CSV bytes and escaping, time-zone helpers), client 54 (dashboard, reports, `api.download`, date helpers). Lint: server 0 errors; client 21 errors, all older `any`s (unchanged).

## Phase 7 — Deployment
- [ ] Render web service for `server/` (build, start, health check, env vars); `trust proxy`
- [x] `client/vercel.json` with the `/api/*` rewrite to Render, then the SPA fallback; `VITE_API_BASE_URL` empty in production
- [ ] Production `EMAIL_PROVIDER=resend` with a verified sender domain
- [x] Seed the production admin with a one-off script (prompts for email; sends an invite)
- [ ] Smoke test in production: login, reload (refresh cookie), invite, pre-register, check-in, badge, check-out, CSV
- [x] README deploy section updated

**Acceptance:** the full smoke test passes on the production URLs.

**Notes (Phase 7, in progress, 2026-12-03):**
- Repo side done: `client/vercel.json` forwards `/api/*` to https://visitor-management-pro.onrender.com and caches `/assets`; production builds call the same origin when `VITE_API_BASE_URL` is unset (never localhost); `TRUST_PROXY` (2 behind Vercel → Render); the API refuses to start on Render unless `NODE_ENV=production`; `npm run create-admin` (tested, and run by hand against a throwaway database: creates the site and admin, emails the invite, refuses a second admin, changes nothing on "n"); `engines.node` 22.x; README Deploy checklist.
- **Found on the live API (checked read-only):** it runs code from before Phase 1. `/api/health` and the Phase 6 routes return 404, and error responses include stack traces, so it is not running with `NODE_ENV=production` either. Render has not deployed `main` for a while: check auto-deploy and the build log, and use the build command `npm ci --include=dev && npm run build`.
- Production so far: Render builds with `npm ci --include=dev && npm run build` on Node 22 (`engines`), runs with `NODE_ENV=production`, and `/api/health` answers. The Vercel project had lost its GitHub link ("Project Link not found"; every deploy since Sept 2025 was a redeploy of an old build); after reconnecting, the Vercel address serves the current build and `/api/health` through the rewrite. The production database held one pre-Phase-3 admin: `migrate:sites` created "Main Office" (Asia/Manila) and linked it, and `npm run sample-data` added sample data (2 hosts, 10 visitors, 27 appointments, 25 visits).
- Still open, in your Render, Vercel, Atlas and Resend accounts: the Render settings and env vars, a deploy of current `main`, the Vercel project, the verified Resend domain, the first admin, and the smoke test.
- Tests: server 204 (adds the admin bootstrap and the deployment settings), client 54. Lint: server 0 errors; client 21 errors, all older `any`s (unchanged).

## Phase 8 — Responsive UI
Done ahead of Phase 7's remaining items, which are all account/ops work and do not touch the client.
- [x] Shell: phone drawer (closed by default, closes on navigate/Esc), tablet icon rail, desktop expanded; remembered per browser; remove the non-functional header search; static footer; safe-area insets
- [x] Shared pieces: `ResponsiveDialogContent` (bottom sheet on phones) for all form dialogs; `AdminCard`/`PageHeader` wrap; compact pagination; toasts top-center on phones; 404 uses theme tokens
- [x] Core lists as phone cards: Appointments (Approve/Decline buttons), Visitors, On Site; Front Desk search and results stack
- [x] Reports filter sheet on phones; Reports and Users hide columns progressively
- [x] Touch: 44 px controls and 16 px input text below `md`
- [x] Badge preview fits narrow screens; print size unchanged
- [x] Tests: layout shell, dialog sheet, pagination, `AdminTable` cards/columns, appointment cards, Reports filter sheet
- [x] Checked in the browser at 360, 390, 768, 1024, 1280 and 1440 px

**Acceptance:** at 360–1440 px no page scrolls sideways, every action is reachable by touch, and print output is unchanged.

**Notes (Phase 8, 2026-12-09):**
- Checked against the local dev server, read-only: pages were browsed and dialogs opened but nothing was saved. A script measured every page at 360, 390, 768, 1024, 1280 and 1440 px, and none scrolls sideways. The table cards fit without scrolling inside them, except Users on phones, where the table scrolls inside its card by design.
- The check found and fixed four problems:
  - The Dashboard list cards widened a phone page. The fix is `min-w-0` on the grid items and wrapping headers.
  - Tapping the current page in the drawer left it open.
  - The Reports date cell inherited `nowrap`.
  - Tables still overflowed at `lg`. The expanded sidebar leaves about as much room as a tablet, so secondary columns now hide until `xl`/`2xl`, and cell padding stays at `px-3` until `2xl`.
- The badge preview scaling has unit tests (`FitToWidth`). It was not seen on a real badge, because no visit was on site, and print output was not re-checked on a printer. Print styles are unchanged, and the transform is screen-only (`print:[transform:none]`).
- Tests: client 72 (adds the shell, dialog sheet, pagination, `AdminTable`, appointment card, Reports filter sheet and `FitToWidth`). Lint: client 21 errors, all older `any`s (unchanged). Build passes.

## Phase 9 — Neon blue redesign
Same features, routes and API; new look and page layouts.
- [x] Theme: navy/white tokens with blue and cyan accents, dark by default, bundled fonts, recoloured app icon
- [x] Shell: bottom tab bar per role on phones; sidebar and icon rail restyled
- [x] Shared pieces: one status colour map, `StatStrip`, `InitialsTile`; Font Awesome and unused template components removed
- [x] Dashboard "On site now" panel, Front Desk scan box and rows, split-screen signed-out pages
- [x] Users as cards on phones
- [x] Checked in the browser at 360, 390, 768, 1024, 1280, 1440 and 2560 px and in phone landscape, dark and light

**Acceptance:** no page scrolls sideways from 360 to 2560 px, text contrast is at least 4.5:1 in both themes, and the printed badge is unchanged.

**Notes (Phase 9, 2026-12-23):**
- Checked against a throwaway in-memory MongoDB seeded with demo data: check-in with badge, approval, and the admin and host views. A script measured every signed-in page at each size in both themes for sideways scrolling, contrast and touch size.
- The Appointments and Visitors pages used to show hard-coded zeros for "Active" and "Inactive". Appointments now shows real totals; Visitors shows its total in the list title.
- One check-in on the demo server took 30 s to answer. It did not happen again in later timings (20–190 ms), and the cause was not found. The server code is unchanged in this phase.
- Not checked: a real printer, the camera scanner, and physical phones.
- Tests: client 73. Lint: client 19 errors, all older. Build passes.

## Phase 10 — Backend hardening and API reference
Same folders, URLs and response formats.
- [x] One open visit per visitor, enforced by a unique index
- [x] Check-in only on the visit's own day; no booking or approving past days (site time)
- [x] Appointment and visit saved together (transactions)
- [x] Visitor emailed when an approved visit is cancelled
- [x] Visitors with appointments or visits cannot be deleted; deactivating a host reports what they have open
- [x] Lists join visitor and host only for the page shown; date filters use indexes
- [x] Repeated code moved to shared helpers; comments on services, middleware, models and schemas
- [x] API reference at `/api/docs` outside production, checked against the real routes by a test

**Acceptance:** each rule has a test in `server/tests/safeguards.test.ts`, and every route is in the API reference.

**Notes (Phase 10, 2026-12-23):**
- Read-only check of the live data first: no visitor checked in twice, no visits or appointments without a visitor, so the new index can be built. Two pending appointments were more than a day old; they can only be declined or given a new date.
- The indexes are created the first time the new server connects to a database, which includes a local server pointed at production.
- With 5,000 visits in a test database, the default Reports page took 63 ms instead of about 5,200 ms (on a busy computer; the ratio matters more than the numbers). Searching, or sorting by visitor, company or host, still joins every matching record.
- Still true: arrival emails go to a deactivated host until their visits are cancelled.

## Phase 11 — Installable app (PWA)
- [x] Web app manifest and icons (192, 512, maskable, Apple)
- [x] Service worker for the app's own files; nothing from `/api` is cached
- [x] "A new version is ready" toast (Reload) after a deploy instead of an automatic reload
- [x] "Server is waking up" notice with automatic retries (added 2027-01-01)
- [x] "Install app" button in the header and on the signed-out pages (first in the account menu, moved 2026-12-31), with instructions on iPhone and iPad
- [ ] Install from the production address on a computer and a phone

**Acceptance:** the app installs from the production address, opens in its own window, and picks up a new deploy through the toast.

**Notes (Phase 11, 2026-12-23):**
- Checked in a browser on a local production build with a fake session: service worker active, no `/api` entries in its cache, update toast and reload, install menu item (with a simulated browser offer), and opening with the server stopped.
- Toasts are now hidden in print, so the update notice cannot land on a badge.
- Tests: client 83. Lint: client 19 errors, all older. Build passes.

## Phase 12 — One Render service
- [x] The server serves the built web app in production; API only in development or without a build
- [x] Real 404s, caching, page security headers; CORS on `/api` only
- [x] Tests for the above without a frontend build; GitHub checks (`.github/workflows/ci.yml`)
- [x] Deploy docs for one service (replaces Phase 7's two addresses and the Vercel notes)
- [x] Deploy the service at https://visitor-management-pro.onrender.com and check it from outside: pages, caching, headers, 404s, allowed origins, `TRUST_PROXY=3`
- [x] Delete the old static site and API service
- [ ] Phase 7's smoke test with a real account on the new address
- [ ] Real `RESEND_API_KEY` and `EMAIL_FROM` in Render
- [ ] Disable the public test accounts, or change their passwords, before real use

**Acceptance:** pages, refresh, sign-in and the API work on one address, and the old services are gone.

**Notes (Phase 12, 2026-12-30):**
- Before this, the live web app called the API's address directly (the `/api` rewrite was not active), so browsers should not have sent the refresh cookie on a reload (inferred, not checked with a sign-in).
- Checked in Chrome on a local production build with a throwaway database: sign-in, reload on every main page, check-in, badge, camera view, CSV, service worker, sign-out.
- Live check without signing in: everything passed except `/%E0%A4%A`, which Render's network answers with a 520 before it reaches the app.
- Tests: server 263, client 83. Lint: server 0 errors; client 19 errors, all older.

## Phase 13 — Backup and restore
- [x] Admin page: download a backup; restore one in four steps
- [x] File checks, database lock, all-or-nothing swap that survives a server stop
- [x] `npm run backup` and `npm run restore` (into an empty database)
- [x] Tests: `server/tests/backup.test.ts`, `server/tests/restore.test.ts`, `client/e2e/backup.spec.ts`
- [ ] Deploy, then download a first backup from the live address
- [ ] Try `npm run restore` with a real backup into a new, empty database

**Acceptance:** after changing and deleting data, a restore brings back exactly what was in the backup, admins stay signed in, and a refused or failed restore changes nothing.

**Notes (Phase 13, 2027-01-01):**
- Tested on in-memory databases only, never on the live one.
- With 180,000 records on a development computer: backup 28 s, restore 75 s, up to about 350 MB of memory. Render's upload limit is not documented, so a large upload there is untested.

---

## Later phases (post-MVP, not scheduled)
Kiosk self-service mode · photo and ID capture (uploads) · watchlist / blocklist · walk-in host approval (site setting) · SMS · audit log · 2FA · multi-site UI and site switcher · analytics charts · visitor NDA / agreements · data retention and personal-data purge · multi-tenant SaaS.
