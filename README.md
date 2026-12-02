# Visitor Management Pro

Pre-registration, front-desk check-in/out, host arrival notifications, printable QR badges and visit reports for an organization's sites.

> Status: in development. See [docs/ROADMAP.md](docs/ROADMAP.md) for progress.

## Stack
- **Client:** React 18, TypeScript, Vite, shadcn/ui, Tailwind, TanStack Query (deployed on Vercel)
- **Server:** Node, Express 5, TypeScript, Mongoose (deployed on Render)
- **Database:** MongoDB Atlas

## Local setup
1. Copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env`, then fill in the values.
2. Start MongoDB locally, or point `MONGODB_URI` at Atlas.
3. In `server/`: `npm install`, then `npm run seed`, then `npm run dev`
4. In `client/`: `npm install`, then `npm run dev`, and open http://localhost:8080

## Documentation
- [Product requirements](docs/PRD.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Roadmap](docs/ROADMAP.md)
- [Build prompt for coding agents](docs/BUILD_PROMPT.md)
