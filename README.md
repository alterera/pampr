# Pampr

pnpm workspaces + Turborepo. Needs Node 24 and pnpm 10.

| Path | What | Deployed to |
|---|---|---|
| `apps/api` | NestJS API | VPS (Docker), by GitHub Actions |
| `apps/web` | Next.js app | Vercel |
| `apps/landing` | Next.js marketing site | Vercel |
| `packages/contracts` | API types shared by `api` and `web` | – |
| `packages/tsconfig` | Shared TypeScript config | – |

```bash
pnpm install
pnpm dev          # or dev:api, dev:web, dev:landing
pnpm build        # also: lint, typecheck, test
```

## Local setup

Needs a PostgreSQL 17 on `localhost:5432` with a database and user named `pampr` (password `dev`).

```bash
cp apps/api/.env.example apps/api/.env.local     # then fill in BETTER_AUTH_SECRET and the R2 values
pnpm --filter @pampr/api exec prisma migrate deploy
cd apps/api && node scripts/create-dev-user.mjs you@example.org a-password
```

Use development keys only, never the production `.env`. Emails are printed in the API log.
