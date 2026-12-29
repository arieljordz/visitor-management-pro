# Visitor Management Pro

Pre-registration, front-desk check-in/out, host arrival notifications, printable QR badges and visit reports for an organization's sites.

> Status: in development. See [docs/ROADMAP.md](docs/ROADMAP.md) for progress.

## Stack
- **Client:** React 18, TypeScript, Vite, shadcn/ui, Tailwind, TanStack Query (served by the server in production)
- **Server:** Node, Express 5, TypeScript, Mongoose (deployed on Render)
- **Database:** MongoDB Atlas

## Local setup
1. Create `server/.env` and `client/.env` (both gitignored). Variable names are listed under **Env** in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); the JWT secrets need 32+ random characters (`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`). The client needs only `VITE_API_BASE_URL=http://localhost:5000`.
2. Point `MONGODB_URI` at Atlas, or run MongoDB locally as a replica set, which transactions need: `mongod --replSet rs0`, then once `mongosh --eval "rs.initiate()"`.
3. In `server/`: `npm install`, then `npm run seed`, then `npm run dev`
4. In `client/`: `npm install`, then `npm run dev`, and open http://localhost:8080

Demo sign-ins created by `npm run seed` (local only, never production): `admin@vmp.local` (admin), `reception@vmp.local` (receptionist), `host1@vmp.local` and `host2@vmp.local` (host). Password for all four: `Demo12345`.

## Install as an app
Open the deployed site over HTTPS, sign in, and choose **Install app** in the account menu (Chrome, Edge, Android). On iPhone or iPad, use Share → **Add to Home Screen**. The app needs a connection for signing in and for all data.

## Deploy

Production: one **Render web service** builds both apps; the server answers `/api` and serves the built web app (`client/dist`) on the same address, so the refresh cookie is first-party. Data is on **MongoDB Atlas**, email goes through **Resend**. In the steps below, `https://<service>.onrender.com` stands for the service's address.

1. **Atlas:** back up the cluster. If it holds data from before Phase 3, run the site migration once from your machine with `MONGODB_URI` pointing at it: `npm run migrate:sites -- --yes --timezone=Asia/Manila` (in `server/`).
2. **Resend:** verify the sending domain, then create an API key.
3. **Render**, a new Web Service on this repository:
   - Branch `main` · Root directory **empty** (so changes in either folder deploy) · Health check path `/api/health` · Auto-deploy on.
   - Build command: `npm ci --include=dev --prefix client && npm run build --prefix client && npm ci --include=dev --prefix server && npm run build --prefix server`. Vite and TypeScript are dev dependencies, which npm skips under `NODE_ENV=production` without `--include=dev` ("vite: not found").
   - Start command: `npm start --prefix server`
   - An always-on instance type. A free instance sleeps when idle, which pauses the hourly end-of-day job and makes the next page load wait for it to start.
   - Environment: `NODE_VERSION=22.22.0` (there is no root `package.json` to take it from), `NODE_ENV=production` (the server refuses to start on Render without it), `TRUST_PROXY=2` (see docs/ARCHITECTURE.md §8), `MONGODB_URI`, `CLIENT_URLS` and `APP_URL` (both `https://<service>.onrender.com`), `JWT_SECRET` and `JWT_REFRESH_SECRET` (two different random values, 32+ characters), `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `EMAIL_FROM` (an address on the verified domain). Do **not** set `VITE_API_BASE_URL`: the web app calls `/api` on its own address.
   - Deploy, then check that `https://<service>.onrender.com/api/health` returns `{"ok":true}` and that `https://<service>.onrender.com/login` opens.
4. **Old services:** the app used to run as a static site (https://visitor-management-pro-app.onrender.com) and a separate API (https://visitor-management-pro.onrender.com). Keep both until the new address passes the smoke test. Links in emails already sent, and apps installed from the old address, stop working when they are deleted.
5. **First admin:** from `server/` on your machine, with `server/.env` temporarily holding the production `MONGODB_URI`, `APP_URL` and Resend settings, run `npm run create-admin`. It asks for the admin's email and name (and the site's name and time zone if none exists) and emails an invite. It refuses once an active admin exists. Put your local values back afterwards.
6. **Sample data (optional):** `npm run sample-data` adds sample hosts, visitors, appointments and visits to the site, without deleting anything or sending email; sample hosts have no password, so nobody can sign in as them. `npm run sample-data -- --remove` deletes exactly that data again. Never use `npm run seed` on production: it wipes the database and creates logins with a published password.
7. **Smoke test** on the new address: sign in · reload (stays signed in) · invite a user · pre-register a visitor (invitation email with QR) · check in at the front desk · print the badge · check out · export the CSV from Reports.

## Documentation
- [Product requirements](docs/PRD.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Roadmap](docs/ROADMAP.md)
- [Build prompt for coding agents](docs/BUILD_PROMPT.md)
