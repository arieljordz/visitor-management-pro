# CLAUDE.md

Visitor Management Pro: pre-registration, front-desk check-in/out, host notifications, badges and visit reports for a single organization (multi-site ready).

## Docs (source of truth)
- `docs/PRD.md`: product and roles
- `docs/ARCHITECTURE.md`: stack, data model, API, auth, deployment
- `docs/ROADMAP.md`: phases with checklists; work the first unfinished phase
- `docs/BUILD_PROMPT.md`: the prompt for running a phase

## Layout
- `client/`: React 18 + TS + Vite 5, shadcn/ui, Tailwind, React Query, react-router v6. Dev on :8080.
- `server/`: Express 5 + TS + Mongoose 8. Dev on :5000.
- There is no root package.json; run commands inside each app.
- In production the server also serves `client/dist` (one Render service); see `docs/ARCHITECTURE.md` §8.

## Commands
```
cd server && npm run dev      # API (nodemon + ts-node)
cd server && npm test         # Vitest + Supertest + mongodb-memory-server
cd server && npm run seed     # reset local DB with demo site/users/visitors
cd server && npm run backup    # save MONGODB_URI to server/backups/ (read-only)
cd client && npm run dev      # web app
cd client && npm test && npm run lint && npm run build
cd client && npm run test:e2e              # builds, then Playwright, one test at a time
cd client && npm run test:e2e:quick -- auth  # one spec, on the last build (rebuild after client changes)
```

## Conventions
- Build on existing code; fix in place, no wholesale rewrites.
- Server layering: routes → `validate(zod)` → thin controller → service → model. Responses `{ success, data, meta? }`; pagination `meta.total`.
- Roles: `admin | receptionist | host`. Enforce with `restrictTo` on every route; hosts are scoped to their own data server-side.
- Client HTTP only via `src/lib/api.ts`; forms with react-hook-form + zod; toasts with sonner; icons with lucide.
- Email only through the `EmailProvider` interface (`console` in dev/test). Email failures never fail a request.
- Times are stored in UTC and displayed in the site's timezone.
- Never commit `.env` files. `server/.env` is for local development; `server/.env.production` is only for importing into Render, and the app does not read it. The client needs none. When adding a variable, add it to both files, to Render and to the Env list in `docs/ARCHITECTURE.md`.
- No personal data in URLs, QR codes or logs.
- When a phase changes an endpoint, field or env var, update `docs/ARCHITECTURE.md` and tick `docs/ROADMAP.md`.
