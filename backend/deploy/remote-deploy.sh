#!/usr/bin/env bash
# Runs ON THE VPS (called by GitHub Actions after copying the build into /var/www/pampr/api).
# In-place deploy: install runtime deps when the lockfile changed, (re)start PM2, health-check.
# Secrets live in /var/www/pampr/api/.env (created by hand once; never uploaded).
set -euo pipefail

APP_DIR=/var/www/pampr/api
HEALTH_URL=http://127.0.0.1:3001/health
cd "$APP_DIR"

if [ ! -f .env ]; then
  echo "❌ $APP_DIR/.env is missing. Create it on the VPS first (see backend .env.example)."
  exit 1
fi

LOCK_HASH="$(sha256sum package-lock.json | cut -d' ' -f1)"
if [ -d node_modules ] && [ "$(cat .lock-hash 2>/dev/null || true)" = "$LOCK_HASH" ]; then
  echo "♻ Dependencies unchanged"
else
  echo "📦 Installing runtime dependencies"
  npm ci --omit=dev --no-audit --no-fund
  echo "$LOCK_HASH" > .lock-hash
fi

pm2 startOrReload deploy/ecosystem.config.cjs --update-env

for _ in $(seq 1 30); do
  if curl -fsS "$HEALTH_URL" >/dev/null 2>&1; then
    pm2 save
    echo "✅ API deployed"
    exit 0
  fi
  sleep 1
done

echo "❌ API failed its health check."
pm2 logs pampr-api --lines 50 --nostream || true
exit 1
