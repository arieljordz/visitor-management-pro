# Build Prompt

Paste the block below into a new coding-agent session (for example Claude Code) at the repo root. Run it once per phase; it picks the next unfinished phase itself.

---

```text
You are completing the Visitor Management Pro app in this repository.

READ FIRST, in this order, and treat them as the source of truth:
1. CLAUDE.md
2. docs/PRD.md          (what the product does)
3. docs/ARCHITECTURE.md (stack, data model, API, auth, deployment)
4. docs/ROADMAP.md      (phases, checklists, acceptance criteria)

YOUR TASK THIS SESSION
- Find the FIRST phase in docs/ROADMAP.md that still has unchecked items. Work on that phase only.
- Before writing code, read the existing files you will touch and briefly state your plan for the phase.
- Build on the existing code. Fix things in place; do not rewrite whole modules or swap libraries
  unless ARCHITECTURE.md says to.
- If the docs are ambiguous or conflict with the code, follow the docs, note the conflict, and
  pick the smallest reasonable option. If a decision would change the product (PRD) or the
  architecture, stop and ask instead of guessing.

RULES
- Never commit secrets. Env values live only in local .env files and the hosting dashboards;
  document new variable NAMES in docs/ARCHITECTURE.md (there are no .env.example files).
- Server: routes → validate(zod) → controller (thin) → service → model. Responses use
  { success, data, meta? }; errors use { success:false, message, errors? }. Role checks on every route.
- Client: use src/lib/api.ts for all HTTP, React Query for server state, react-hook-form + zod
  for forms, sonner for toasts, shadcn/ui components, lucide icons. Migrate legacy code you touch.
- Email always goes through the EmailProvider interface; an email failure must never fail a request.
- No personal data in URLs, QR codes or logs. QR codes encode only the opaque qrToken.
- Keep commits small and focused, one logical change each, with clear messages.

DEFINITION OF DONE FOR THE PHASE
1. Every checklist item in the phase is implemented.
2. Tests are written for the new endpoints and flows, and `npm test` passes in server/ and client/.
3. `npm run build` passes in both apps, and `npm run lint` shows no new errors.
4. You manually verified each acceptance criterion (run the apps, use the seed data, read the
   console email output) and reported how you verified it.
5. docs/ROADMAP.md is updated: tick the completed items, and add notes for anything deferred.
   Update ARCHITECTURE.md if an endpoint, field or env var changed.
6. Everything is committed. Then stop and summarise: what was built, how it was verified,
   any open issues, and which phase is next.

Do not start the next phase in the same session.
```

---

## Tips
- Phase 0 needs the owner to rotate credentials first (see ROADMAP Phase 0).
- To redo or continue a specific phase, add a line to the prompt: `Work on Phase N.`
- For a review pass after a phase, ask the agent to review the phase's diff against its acceptance criteria before moving on.
