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
