# Visitor Management Pro — Architecture

See [PRD.md](PRD.md) for the product and [ROADMAP.md](ROADMAP.md) for build order.

## 1. Repository layout

Two independent apps, no workspaces:

```
/
├─ client/   React 18 + TypeScript + Vite 5 (shadcn/ui, Tailwind 3)
├─ server/   Node + TypeScript + Express 5 + Mongoose 8
├─ docs/     PRD, ARCHITECTURE, ROADMAP, BUILD_PROMPT
├─ CLAUDE.md
└─ README.md
```

**Decision:** keep the existing stack and structure. Fix code in place; do not rewrite modules wholesale.

## 2. Frontend (`client/`)

| Concern | Choice |
|---|---|
| Build | Vite 5, `@vitejs/plugin-react-swc`, alias `@` → `src` |
| UI | shadcn/ui + Radix + Tailwind; lucide-react icons only |
| Routing | react-router-dom v6, role-based route guards |
| Server state | TanStack React Query v5 |
| App state | React Context (Auth, Theme, Sidebar) |
| Forms | **react-hook-form + zod** (migrate existing forms when touched) |
| Toasts | **sonner only** (remove react-toastify) |
| HTTP | **one shared API client** `src/lib/api.ts`: base URL, Bearer header, one retry on 401 via `/api/auth/refresh`, typed errors. All `services/*.ts` use it. |
| QR scan (webcam) | `html5-qrcode` 2.3.8, loaded on demand when the camera dialog opens (its own chunk). A USB/Bluetooth scanner needs nothing: it types into the front-desk box and presses Enter |
| Tests | Vitest + Testing Library |

**Env** (local `client/.env`, production `client/.env.production`; both gitignored, never `client/src/.env`):
- `VITE_API_BASE_URL`: empty in production (same origin via the Render static site rewrite); `http://localhost:5000` in dev.

### Routes
| Path | Roles |
|---|---|
| `/login`, `/forgot-password`, `/reset-password/:token`, `/accept-invite/:token` | public |
| `/dashboard` (today's counts and lists; hosts see their own visitors) | all |
| `/front-desk` (search/scan, check-in, walk-in) | admin, receptionist |
| `/on-site` | admin, receptionist |
| `/visits/:id/badge` (print view; `?print=1` prints once the QR loads, then returns to `/front-desk`) | admin, receptionist |
| `/appointments` | all (hosts see their own) |
| `/visitors` | admin, receptionist |
| `/reports` (visit history, filters, CSV export) | admin, receptionist |
| `/users` | admin |
| `/settings` | all (site section admin only) |

The role table lives in `client/src/lib/access.ts` (`PAGE_ROLES`); `ProtectedRoute roles=…` and the sidebar both read it. A signed-in user without the role sees a 403 page instead of a redirect.

### Theme
Navy and white surfaces, with electric blue (`primary`) and cyan (`live`) as accents only.
- **Tokens**: every colour is an HSL variable in `src/index.css` (`:root` light, `.dark` dark), exposed through `tailwind.config.ts`. Use tokens in components, never palette classes such as `blue-500`. Text keeps at least 4.5:1 contrast.
- **Dark is the default.** A choice made with the toggle is saved in `localStorage`, and a script in `index.html` applies it before first paint.
- **Status colours** come from `src/lib/status.ts`, so a status looks the same on every page, always with its text label.
- **Type**: Space Grotesk for headings and numbers (`font-display`), Inter for the rest. Both are bundled, so nothing loads from Google.
- **Shared pieces**: `StatStrip` (one slim row of numbers above a list), `InitialsTile`, `ThemeToggle`. Signed-out pages use `AuthCard`.

### Responsive layout
Supported from 360 px phones to desktops, using Tailwind's default breakpoints (`sm` 640, `md` 768, `lg` 1024, `xl` 1280).
- **Shell** (`SidebarContext`): below `md` there is a bottom tab bar (`MobileNav`) instead of a sidebar. Its tabs depend on the role, and what does not fit is under More (`layout/navigation.ts`). From `md` to `lg` it is an icon rail by default, and from `lg` up it is expanded. The tablet and desktop choice is remembered per browser in `localStorage` (`vms.sidebar.expanded.{tablet|desktop}`). The footer is static, and the layout respects safe-area insets (`viewport-fit=cover`).
- **Hooks**: `useIsMobile` (< `md`), `useIsDesktop` (≥ `lg`) and `useMediaQuery` (`src/hooks/useMobile.tsx`) read the media query synchronously, so there is no desktop flash on phones. Tests set a width with `src/test/viewport.ts`.
- **Lists**: `AdminTable` takes `renderMobileCard` (cards and a sort control below `md`) and per-column `hideBelow` (`sm`…`2xl`). Appointments, Visitors, Users and On Site use cards on phones. Above that, secondary columns hide until `xl` or `2xl` and their values fold into the name or date cell. `lg` and `xl` count as narrow because the sidebar is expanded from `lg`. From `md` to `xl`, Appointments row actions shrink to Approve/Decline icons plus a "⋯" menu. Reports keeps a table on phones. The Reports filters move into a bottom sheet on phones.
- **Dialogs**: form dialogs use `ResponsiveDialogContent`, which is a centred modal from `md` up and a bottom sheet below it (`fullScreen` for the camera scanner).
- **Touch**: below `md`, buttons, inputs and selects are 44 px tall. Inputs use 16 px text so iOS does not zoom. Row actions are always visible, never hover-only.
- **Badge**: only the on-screen preview scales to fit. The printed label keeps its physical size.

## 3. Backend (`server/`)

- Express 5, helmet, cors (allow-list from `CLIENT_URLS`, comma-separated), **cookie-parser**, compression, **express-rate-limit** on `/api/auth/*`.
- Layering: `routes → middleware (auth, role, validate) → controllers (thin) → services (business logic) → models`.
- Shared pieces, so a rule is written once: `utils/personLookups.ts` (paged lists joined with visitor and host), `utils/transaction.ts` (`inTransaction`), `services/notify.ts` (background emails), `siteTimezone`/`requireSiteId` in `site.service.ts`, `utils/toJSON.ts`, `utils/transitions.ts`.
- **Transactions:** an approved appointment and its visit are created, edited, cancelled and deleted together through `inTransaction`. MongoDB must therefore be a replica set (Atlas is; see the README for a local one). Emails are sent after the transaction.
- **API reference:** `/api/docs` (Swagger UI) and `/api/docs/openapi.json`, not in production. `src/docs/openapi.ts` lists the endpoints and takes the request fields from the zod schemas; `tests/docs.test.ts` fails when a route is missing from it.
- Validation: **zod** schemas per endpoint via a `validate(schema)` middleware. (Replace express-validator when touching a route.)
- Errors: one error handler returning `{ success: false, message, errors? }`. Successful responses are `{ success: true, data, meta? }`.
- Pagination: `?page=&limit=` → `meta: { page, limit, total, totalPages }` (one field name everywhere; the client reads `meta.total`). Lists return the array as `data`; list endpoints also take `search` (or `q`), `sortColumn` (whitelisted per resource) and `sortOrder=asc|desc`. Single resources return the object as `data`; auth endpoints return `data: { accessToken?, user }`.
- Validation errors: `400` with `errors: [{ field, message }]`, where `field` is prefixed with `body.`, `query.` or `params.`. Duplicate keys return `409`.
- Schemas live in `src/schemas/*.schemas.ts`; `validate()` replaces `req.body/query/params` with the parsed values, so unknown body fields are stripped (this is how `PUT /appointments/:id` is whitelisted).
- Config: `src/config/env.ts` parses and validates `process.env` with zod at startup and fails fast.
- Logging: `src/utils/logger.ts` (pino or console wrapper); no `console.log` of env or tokens.
- Jobs: `node-cron` in-process, started from `server.ts` (not in tests). `src/jobs/nightly.ts` runs hourly at :05 and once at startup; for each site, in its own time zone, it checks out visits still `checked_in` from an earlier day (`checkOutAt` = the local midnight ending their check-in day, `checkedOutBy = null`, `autoCheckedOut = true`) and turns visits still `expected` from an earlier day into `no_show`. Hourly rather than at one fixed hour, so every zone's day closes within the hour after its midnight and a missed run is caught up; running it again changes nothing. `runNightly(now)` takes the clock as a parameter for tests.
- Health: `GET /api/health` → `{ ok: true }`.
- Tests: Vitest + Supertest + `mongodb-memory-server` (a one-member replica set).

**Env** (local `server/.env`, production `server/.env.production` imported into Render; both gitignored):
`NODE_ENV, PORT, TRUST_PROXY, MONGODB_URI, CLIENT_URLS, APP_URL, JWT_SECRET, JWT_EXPIRES_IN, JWT_REFRESH_SECRET, JWT_REFRESH_EXPIRES_IN, BCRYPT_SALT_ROUNDS, EMAIL_PROVIDER (console|resend), RESEND_API_KEY, EMAIL_FROM`

`JWT_SECRET` and `JWT_REFRESH_SECRET` must be at least 32 characters. The legacy `CLIENT_URL` is read only when `CLIENT_URLS` is empty (kept so existing deployments keep working until their dashboards are updated); outside production, `http://localhost:8080` is always allowed.

## 4. Auth

- **Access token:** JWT (15 min), returned in the JSON body, kept **in memory** on the client (not localStorage), sent as `Authorization: Bearer`.
- **Refresh token:** JWT (7 days), httpOnly, `secure` in production, `sameSite: "lax"`, path `/api/auth`. It works because the browser sees a single origin (the static site's /api rewrite, see §8). On app load the client calls `/api/auth/refresh` to restore the session.
- Revocation: access and refresh JWTs carry `tv` (the user's `tokenVersion`). It is bumped on password change, password reset and invite acceptance, which signs out every other session; `PATCH /users/me/password` returns a fresh access token and cookie for the current one.
- **Invite / reset tokens:** random 32 bytes, stored **hashed** (sha256) with an expiry and `usedAt`, in a `UserToken` collection.
- Middleware: `protect` (valid JWT, matching `tv`, `isActive`), `restrictTo(...roles)`. Deactivating a user blocks them on their next request.
- No self-registration: accounts come from an admin invite. There is no `isEmailVerified` login gate; accepting an invite sets it. An invited user has no password until they accept (`invitePending` in admin user lists).
- Invite links live 72 h, reset links 1 h; issuing a new one deletes the older unused ones.
- Passwords: 8–128 characters with an uppercase letter, a lowercase letter and a digit (server `strongPassword`, client `lib/validation.ts`).
- Rate limits: 300 requests / 15 min per IP on `/api/auth/*`; 10 / 15 min on login, forgot, reset and accept-invite.
- Guards: an admin cannot change their own role or deactivate themselves, and the last active admin cannot be demoted or deactivated.

## 5. Data model (Mongoose)

All models have `timestamps`. `siteId` refs are required where shown; the seed creates one default site. Every visitor, appointment and visit query is limited to the viewer's site (`requireSiteId` in `site.service.ts`; an account without a site gets a 409 until `npm run migrate:sites` runs).

**Site**: `name`, `address?`, `timezone` (IANA, e.g. `Asia/Manila`), `badgeLabelSize` enum `4x3|62mm` (default `4x3`).

**User**: `name`, `email` (unique, lowercase), `password` (select:false), `avatar?`, `role` enum `admin|receptionist|host`, `siteId → Site`, `isActive` (default true), `isEmailVerified`, `tokenVersion` (default 0), `lastLoginAt?`.

**UserToken**: `userId → User`, `type` enum `invite|reset`, `tokenHash`, `expiresAt` (TTL index), `usedAt?`.

**Visitor**: `firstname`, `middlename?`, `lastname`, `fullname` (pre-save), `email?` (indexed, **not unique**), `phone?`, `company?`, `address?`, `siteId → Site`. Text index on fullname, email, company.

**Appointment**: `visitorId → Visitor`, `hostId → User`, `createdBy → User`, `siteId → Site`, `purpose`, `scheduledAt` (Date, UTC), `status` enum `pending|approved|declined|cancelled`, `decidedAt?`, `decidedBy?`, `declineReason?` (max 300).

**Visit**: `visitorId → Visitor`, `hostId → User`, `appointmentId? → Appointment`, `siteId → Site`, `purpose`, `type` enum `pre_registered|walk_in`, `status` enum `expected|checked_in|checked_out|no_show|cancelled`, `expectedAt?`, `checkInAt?`, `checkOutAt?`, `checkedInBy? → User`, `checkedOutBy? → User`, `autoCheckedOut` (bool), `qrToken` (random, unique, indexed). Indexes: `{siteId, status, expectedAt}`, `{siteId, checkInAt}`, `{hostId, expectedAt}`, `{visitorId}`, `{appointmentId}`, and the unique `one_open_visit_per_visitor` on `{siteId, visitorId}` where `status = checked_in`. The API creates missing indexes at startup and logs an error if the visit ones cannot be built.

### Status transitions
```
Appointment: pending → approved | declined;  approved → cancelled
  (a host creating their own appointment goes straight to approved)
approved → creates Visit(expected)
Visit: expected → checked_in → checked_out
       expected → no_show | cancelled
       walk-in: created directly as checked_in
```
The maps live in `server/src/utils/transitions.ts` (mirrored for the UI in `client/src/types/appointment.types.ts`). Services call `assertTransition`, so an invalid change is a `409` with `errors: [{ field: "status" }]`. Updates are conditional on the status that was read, so two people changing the same record at once cannot both succeed. `visit.service.ts` stamps `checkInAt/checkedInBy` and `checkOutAt/checkedOutBy` (`autoCheckedOut` for the nightly job). Approving or declining an appointment sets `decidedAt/decidedBy`; a declined or cancelled appointment can no longer be edited.

**Appointment lifecycle (appointment.service):**
- **Create.** Booking for yourself (`hostId` = current user) is approved at once. That is the default, and the only option for hosts. A booking for another host starts `pending` and emails that host (`appointmentRequest`, linking to `/appointments?view=requests`).
- **Dates.** Booking for, or moving to, a day before today (site time) is a `400`; earlier today is allowed. A pending request whose day has passed can be declined or given a new date, but approving it is a `409`.
- **Approve** creates `Visit(expected, pre_registered)` with `expectedAt = scheduledAt` and the `appointmentId`. It then emails the visitor their QR (`visitInvitation`), unless the visitor has no email.
- **Decline** stores the optional reason and emails whoever booked it (`appointmentDeclined`), unless they declined it themselves.
- **Cancel** (approved only) also cancels the expected visit and emails the visitor (`visitCancelled`), unless they have no email. Once the visit is checked in or later, cancel is refused with `409`.
- **Edit** (`PUT`) never changes status. An approved appointment cannot change host (`409`: cancel and rebook). Its expected visit follows edits to the visitor, purpose and time, and the invitation is re-sent when the visitor or time changes.
- **Delete** (admin) also removes an untouched visit. It is refused with `409` when the visit has history.

**Visitor matching:** `findOrCreateVisitor` (visitor.service) matches at the same site by email (case-insensitive), then by phone digits; a match only fills in missing fields. Empty optional fields are omitted on create and cleared on update.

**Time zones:** dates are stored in UTC. The client shows them in the site's `timezone` (`client/src/lib/datetime.ts`, `useSite`), and the appointment form converts a site-local date and time to UTC before sending `scheduledAt`. On the server, "today" always means the site's day: `dayRangeInZone(date, timezone)` (`utils/timezone.ts`) gives its `[start, end)` as UTC instants and handles daylight-saving changes.

**Front desk (frontDesk.service):**
- **Lookup.** An exact `qrToken` match finds a visit in any status, so scanning a checked-in visitor's badge offers check-out. Otherwise the text is matched against visitor name, email, phone and company. It returns today's expected visits and everyone on site, plus matching visitors without such a visit, who can be started as a walk-in.
- **Walk-in** finds or creates the visitor and creates `Visit(walk_in, checked_in)`. It is refused with `409` if that visitor is already checked in at the site.
- **Check-in** (pre-registered or walk-in) emails the host (`hostArrival`) in the background. A pre-registered visit can only be checked in on its own day (site time); on another day it is a `409` naming the date, and the visitor can be recorded as a walk-in.
- **One open visit per visitor.** Nobody can be checked in twice at a site, by appointment or walk-in. The unique index above enforces it, so it also holds for simultaneous requests (`409`).
- **Badge** data exists only while the visit is `expected` or `checked_in`. It carries the name, company, host, date, site name, label size and the QR as a data URL, and no contact details.

## 6. API (all under `/api`)

| Method & path | Roles | Notes |
|---|---|---|
| `GET /health` | public | |
| `POST /auth/login` · `POST /auth/refresh` · `POST /auth/logout` · `GET /auth/me` | public / auth | |
| `POST /auth/forgot-password` · `POST /auth/reset-password` | public | always 200 on forgot |
| `GET /auth/invite/:token` · `POST /auth/accept-invite` | public | validate token, then set password |
| `GET/PATCH /users/me` · `PATCH /users/me/password` | auth | |
| `GET /users` · `GET /users/stats` · `POST /users/invite` · `GET/PATCH /users/:id` · `PATCH /users/:id/status` · `POST /users/:id/resend-invite` | admin | `GET /users?role=host` is also allowed for receptionists (active hosts, id/name/email only). Users are deactivated, never deleted: there is no `PUT` or `DELETE /users/:id`. Deactivating returns `meta: {upcomingVisits, pendingRequests}`, what the host still has open |
| `GET/POST /visitors` · `GET/PUT/DELETE /visitors/:id` · `GET /visitors/stats` | admin, receptionist | `?search=`; only `firstname` and `lastname` are required; stats are `totalVisitors`, `totalCompanies`, `newThisWeek`. `DELETE` is a `409` while the visitor has appointments or visits |
| `GET/POST /appointments` · `GET/PUT /appointments/:id` | all (scoped) | Hosts see and create their own only. List filters: `?status=`, `?hostId=`. Create takes either `{visitorId}` or `{visitor: {firstname, lastname, email?, phone?, company?, …}}` (find-or-create, see above), plus `hostId?`, `purpose` and `scheduledAt` (ISO date-time, UTC). `PUT` accepts only `visitorId`, `hostId`, `purpose`, `scheduledAt`. `GET /appointments/stats` is admin/receptionist; `DELETE` is admin-only |
| `POST /appointments/:id/approve` · `/decline` · `/cancel` | host (own), admin | Receptionists get `403`; another host gets `404`. `/decline` takes an optional `{reason}` (max 300). An invalid transition is a `409` with `errors[0].field = "status"` |
| `GET /visits` | admin, receptionist; host (own) | Visit history for `/reports`. Filters: `from`, `to` (site-local `YYYY-MM-DD`, inclusive; `400` if `from > to`), `hostId` (ignored for hosts, who always get their own), `status`, `q` (visitor name, email, phone or company, host name, purpose). A visit's date is `checkInAt ?? expectedAt ?? createdAt`. Sort: `date` (default), `visitor`, `company`, `host`, `status`, `checkInAt`, `checkOutAt`. Paginated; visitor and host filled in; no `qrToken` |
| `GET /visits/on-site` · `GET /visits/expected-today` | admin, receptionist | On site: everyone `checked_in`, newest first. Expected today: `expected` visits in the site's day, earliest first. Both return visits with the visitor and host filled in |
| `POST /visits/lookup` | admin, receptionist | Body `{q}` (1–200 chars). It is a `POST`, not `GET ?q=`, so tokens and names stay out of URLs and access logs. Returns `{match: "token" \| "search", visits, visitors}` (see Front desk above) |
| `POST /visits/:id/check-in` · `POST /visits/:id/check-out` | admin, receptionist | Follows the transitions; stamps `checkInAt/checkedInBy` or `checkOutAt/checkedOutBy`. An invalid move, a second simultaneous one, a check-in on the wrong day or of someone already on site is a `409` |
| `POST /visits/walk-in` | admin, receptionist | Body: `{visitorId}` or `{visitor: {…}}`, plus `hostId` and `purpose`. Returns `201`. `409` if the visitor is already on site |
| `GET /visits/:id/badge` | admin, receptionist | `{visitorName, company, hostName, purpose, date, siteName, timezone, labelSize, qr, status, type, visitId}`. `409` unless the visit is expected or checked in |
| `GET /visits/export.csv` | admin, receptionist | Same filters and sort as `GET /visits`, no paging (up to 50,000 rows; `X-Truncated: true` beyond). Columns: Date, Visitor, Company, Email, Phone, Host, Purpose, Type, Status, Expected, Checked in, Checked out, Minutes on site, Auto check-out. For Excel: UTF-8 with a BOM, CRLF line ends, RFC 4180 quoting, times as `YYYY-MM-DD HH:mm` in the site's zone, and a leading `'` on any cell starting with `= + - @` (so a phone like `+63…` shows as `'+63…`; this blocks formula injection). `Content-Disposition: attachment; filename="visits-<from>-to-<to>.csv"` (dates only) and `X-Row-Count`; CORS exposes both. The client fetches it with the Bearer token (`api.download`) and saves the Blob |
| `GET /dashboard/summary` | all (scoped for hosts) | `{scope: "site" | "host", timezone, counts: {onSiteNow, expectedToday, checkedInToday, noShowsThisWeek, pendingApprovals}, expectedToday, recentCheckIns}`. Days and the Monday-start week are the site's; "expected today" counts visits still `expected`; the two lists hold up to 10 visits each (soonest expected first, newest check-in first). Hosts get only their own visitors and requests |
| `GET/PATCH /sites/:id` | admin (GET: all) | non-admins can read only their own site; PATCH takes `name`, `address`, `timezone` (IANA, validated), `badgeLabelSize` |

## 7. Email

`src/services/email/` exposes `EmailProvider { send({to, subject, html, text, attachments?}) }` with:
- `ConsoleEmailProvider` (dev): prints the message with the recipient masked, lists attachments and draws the QR as text. It is silent in tests.
- `ResendEmailProvider` (production): plain `fetch` to `POST https://api.resend.com/emails` with a 10 s timeout. A non-2xx response throws; the error is logged and never shown to the user. `EMAIL_PROVIDER=resend` requires `RESEND_API_KEY` and `EMAIL_FROM` (a sender on a domain verified in Resend); without them the API refuses to start.

Selected by `EMAIL_PROVIDER`. Templates live in `src/services/email/templates/`: `invite`, `resetPassword`, `visitInvitation` (with the QR as an inline image or attachment), `hostArrival`, `visitCancelled`, `appointmentRequest`, `appointmentDeclined`. Sending is fire-and-forget with error logging; failures never fail the request. Appointment emails are in `services/appointmentNotifications.ts`; `notify(label, task)` (`services/notify.ts`) runs them in the background and logs only the label and the error. Recipients:
- `appointmentRequest`: the host;
- `visitInvitation` and `visitCancelled`: the visitor;
- `appointmentDeclined`: whoever booked it;
- `hostArrival`: the host, on check-in (says "as a walk-in" for walk-ins). Sent from `services/frontDeskNotifications.ts`.

Emails show times in the site's time zone.

QR images are generated server-side with `qrcode` (`utils/qr.ts`), encoding only `qrToken`. In `visitInvitation` the PNG is attached as `check-in-qr.png` with content id `visit-qr` and shown inline with `<img src="cid:visit-qr">`.

## 8. Deployment

- **Client → Render static site** https://visitor-management-pro-app.onrender.com (root `client/`, build `npm ci && npm run build`, publish `dist`). Redirects/Rewrites, in this order:
  | Source | Destination | Action |
  |---|---|---|
  | `/api/*` | `https://visitor-management-pro.onrender.com/api/*` | Rewrite |
  | `/*` | `/index.html` | Rewrite |

  The browser only ever talks to the static site's origin, so the refresh cookie is first-party (`onrender.com` is a public suffix, so the two services are different sites and a direct cross-site call would not carry the `sameSite: "lax"` cookie). `VITE_API_BASE_URL` stays unset on Render; production builds then call the same origin (`lib/api.ts` never falls back to localhost in a production build).
- **Server → Render** web service https://visitor-management-pro.onrender.com (root `server/`, build `npm ci --include=dev && npm run build` because TypeScript is a dev dependency and `NODE_ENV=production` would skip it, start `npm start`, health check `/api/health`). An always-on instance, so the hourly job runs. `TRUST_PROXY` (default 1) is the number of proxies in front of the app; requests come browser → static site rewrite → API service → app, so production uses `2` and `req.ip` (the auth rate limit's key) is the visitor's address rather than the rewrite proxy's. Callers who skip the static site and hit the onrender.com address directly can forge that header to get a fresh rate-limit bucket; passwords and tokens are still checked as usual. The API refuses to start when `RENDER` is set and `NODE_ENV` is not `production` (development mode returns stack traces and allows localhost origins).
- **DB → MongoDB Atlas** (new credentials after rotation). Seed with `npm run seed` (dev only). Data from before Phase 3 must be upgraded once with `npm run migrate:sites -- --yes --timezone=<IANA zone>` after a backup: it creates the default site, links users, visitors and appointments to it, renames `visitDate` → `scheduledAt`, sets `createdBy`, and rebuilds indexes (dropping the old unique visitor email). It is idempotent; the API logs a warning at startup while any user has no site.
- **Email → Resend**: verify the sending domain in Resend, then set `EMAIL_PROVIDER=resend`, `RESEND_API_KEY` and `EMAIL_FROM` on Render.
- **First admin:** `npm run create-admin` (in `server/`, run from a workstation against the production database). Prompts for email and name, plus the site's name and time zone if no site exists; creates the admin without a password and emails an invite (72 h). It refuses when an active admin already exists. If the email cannot be sent, it prints the one-time link on that terminal instead (never to the app's logs).
- **Sample data:** `npm run sample-data` (in `server/`) adds 2 invite-pending sample hosts, 10 visitors, and appointments and visits across the past week, today and the next days to the site, with no email and no deletes. Every sample person uses an `@sample.invalid` address, which is how `npm run sample-data -- --remove` finds and deletes exactly that data.
- Env vars are set in the Render dashboard, never committed. The full checklist is in the README's Deploy section.
