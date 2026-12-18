# Pampr API

NestJS + Prisma. From the repo root, run `pnpm install`, then `pnpm dev:api`.

Copy `.env.example` to `.env.local` and fill it in first.

| Command | Does |
|---|---|
| `pnpm --filter @pampr/api test` | Unit tests |
| `pnpm --filter @pampr/api test:e2e` | E2E tests. They create throwaway schemas in the database `DIRECT_URL` points to |
| `pnpm --filter @pampr/api generate` | Regenerate the Prisma client |
| `docker build -f apps/api/Dockerfile --target api -t pampr-api:current .` | Build the production image |
