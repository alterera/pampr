# Pampr API. Build from the repo root:
#   docker build -f apps/api/Dockerfile --target api     -t pampr-api:current .
#   docker build -f apps/api/Dockerfile --target migrate -t pampr-api-migrate:current .
# No secrets are baked in: configuration comes from the container environment.

FROM node:24-bookworm-slim AS base
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY packages/contracts/package.json packages/contracts/

# Runtime dependencies only
FROM base AS prod-deps
RUN pnpm install --frozen-lockfile --prod --ignore-scripts --filter @pampr/api

FROM base AS build
RUN pnpm install --frozen-lockfile --ignore-scripts --filter @pampr/api...
# Exact locked versions of the two packages the migrate image needs. It installs with npm, so the security
# overrides from pnpm-workspace.yaml are repeated here.
RUN cd apps/api && node -e "const v=n=>JSON.parse(require('fs').readFileSync('node_modules/'+n+'/package.json')).version;require('fs').writeFileSync('/migrate-package.json',JSON.stringify({private:true,dependencies:{prisma:v('prisma'),dotenv:v('dotenv')},overrides:{'cross-spawn':'^7.1.1',effect:'^3.22.1'}}))"
COPY packages/contracts packages/contracts
COPY apps/api apps/api
# `prisma generate` doesn't connect; prisma.config.ts just needs a value.
RUN pnpm --filter @pampr/contracts build \
 && DIRECT_URL=postgresql://user:pass@localhost:5432/postgres pnpm --filter @pampr/api generate \
 && pnpm --filter @pampr/api build

# One-off container that applies pending migrations (needs DIRECT_URL)
FROM node:24-bookworm-slim AS migrate
LABEL app=pampr-api
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /migrate-package.json ./package.json
RUN npm install --no-audit --no-fund
COPY apps/api/prisma.config.ts ./
COPY apps/api/prisma ./prisma
USER node
CMD ["npx", "prisma", "migrate", "deploy"]

FROM node:24-bookworm-slim AS api
LABEL app=pampr-api
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3001
WORKDIR /repo/apps/api
COPY --from=prod-deps /repo/node_modules /repo/node_modules
COPY --from=prod-deps /repo/apps/api/node_modules ./node_modules
COPY --from=build /repo/apps/api/dist ./dist
# Photos for dist/scripts/seed-companions.js
COPY apps/api/seed ./seed
COPY apps/api/package.json ./
USER node
EXPOSE 3001
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "dist/main.js"]
