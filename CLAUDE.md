# Pampr monorepo

pnpm workspaces + Turborepo. Use `pnpm`, never `npm`. Run tasks from the root: `pnpm dev`, `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`.

- `apps/api/`: NestJS, Prisma, PostgreSQL, Better Auth and Cloudflare R2. Deployed to a VPS as a Docker container.
- `apps/web/`: Next.js app. Deployed to Vercel. Also read `apps/web/AGENTS.md` before editing it.
- `apps/landing/`: Next.js marketing site. Deployed to Vercel.
- `packages/contracts/`: API response types shared by `apps/api` and `apps/web`. Change a response shape here and in the API together.
- `packages/ui/`: `theme.css`, the colours, type and glass shared by `apps/web` and `apps/landing`.
- `packages/tsconfig/`: base TypeScript config for the Next.js apps.

Versions used by both Next.js apps live in the `catalog` in `pnpm-workspace.yaml`.

## Project documents

These live at the repo root. All except this file and `README.md` are gitignored, so a fresh clone doesn't have them.

| File | Read it for |
|---|---|
| `PAMPR_PROJECT_VISION.md` | What Pampr is, the business model and the rules. Read it before product work |
| `PAMPR_BUILD_STATUS.md` | What is built, where it runs, known gaps |
| `PAMPR_NEXT_CHANGES_PLAN.md` | What to do next |
| `ARCHITECTURE.md` | How the code fits together. Read it before any code change |
| `DEPLOYMENT.md` | Servers, domains, environment variables, launch steps |

When work changes what is built or what is next, update the status and next-changes files in the same turn. Edit in place; don't add dated history.

## Product rules that must not change without asking

- Premium is the main product: 7 days, 1 month or 3 months, paid once through Cashfree, never renewing. Each purchase includes tokens, and Premium members can buy more. Tokens open private content packs and nothing else; free users can’t get or buy them.
- Live rooms show real viewers and real chat only, and say that the character is AI and the video is recorded.
- The app is an 18+ AI companion chat: characters, private chat, shorts in series, private content and live rooms. The landing site, sign-in, emails and link previews stay non-explicit.
- The API enforces every limit and price.

## Working rules

- A push to `main` deploys to the live test site. Push only when asked.
- Write migrations by hand and apply them with `prisma migrate deploy`.
- The deploy doesn't run the API's e2e tests. Run `pnpm --filter @pampr/api test:e2e` before pushing API changes.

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
