# Pampr monorepo

pnpm workspaces + Turborepo. Use `pnpm`, never `npm`. Run tasks from the root: `pnpm dev`, `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`.

- `apps/api/`: NestJS, Prisma, PostgreSQL, Better Auth and Cloudflare R2. Deployed to a VPS as a Docker container.
- `apps/web/`: Next.js app. Deployed to Vercel. Also read `apps/web/AGENTS.md` before editing it.
- `apps/landing/`: Next.js marketing site. Deployed to Vercel.
- `packages/contracts/`: API response types shared by `apps/api` and `apps/web`. Change a response shape here and in the API together.
- `packages/tsconfig/`: base TypeScript config for the Next.js apps.

Versions used by both Next.js apps live in the `catalog` in `pnpm-workspace.yaml`.

## Architecture Tracking Rule (strict)

`ARCHITECTURE.md` at the repo root is the live map of the system. It records the feature registry, how each frontend page connects to the backend, overlaps and leftover logic, and dead code. Keep it accurate. It is not a changelog: edit entries in place and never add dated history.

### 1. Before writing code
- Always read `ARCHITECTURE.md` first.
- Find the feature you are touching in **§1 Active Feature Registry**. Note its frontend files, backend files and data flow.
- Check **§2 Overlaps & Leftover Logic** for alerts that involve those files. Fix the alert, or make sure your change doesn't make it worse.
- If the code disagrees with `ARCHITECTURE.md`, trust the code and correct the document.

### 2. After any code edit
In the same turn as the edit, update `ARCHITECTURE.md` with:
- **New, moved, renamed or deleted file paths** (pages, components, hooks, API clients, routes, controllers, services, middleware, Prisma models and migrations).
- **Data flows that changed**, such as a new endpoint, a changed request or response shape, or a new DB write.
- **Status changes**: Working, Partial or Conflicting.
- **Line numbers** quoted in §2 or §3 that your edit moved.
- **Alerts you resolved**: delete them from §2. **Code you removed**: delete it from §3.

A task is not done while `ARCHITECTURE.md` still describes the old state.

### 3. Conflict detection when replacing a system
When a new system replaces an old one (for example, credits replaced by subscriptions):
- Search **both** `apps/web/` and `apps/api/`, plus `packages/contracts/`, and `apps/landing/` for copy. Include:
  - code, Prisma schema and migrations
  - environment variables and `.env.example`
  - tests
  - user-facing copy (FAQ, modals, marketing pages)
- Use the names the old system goes by. For credits: `credit`, `creditBalance`, `wallet`, `ledger`, `package`, `purchase`, `openPurchase`, `messageCost`, `unlockPrice`, `INSUFFICIENT_CREDITS`, `token`.
- For every leftover reference, do one of two things:
  - **Remove it**, then record the removal in `ARCHITECTURE.md`, or
  - **Log it** under §2 Overlaps & Leftover Logic, giving the exact file path, the line number and what collides.
- Never leave a half-migrated reference unremoved and unlogged.
