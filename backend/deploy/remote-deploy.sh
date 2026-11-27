#!/usr/bin/env bash
# Runs ON THE VPS (called by GitHub Actions after streaming a release).
#   bash remote-deploy.sh <release-dir>
# Installs runtime deps (or reuses the previous ones), links secrets, switches
# `current`, reloads PM2, health-checks, and rolls back automatically if unhealthy.
set -euo pipefail

BASE=/var/www/pampr/api
REL="$1"
HEALTH_URL=http://127.0.0.1:3001/health
KEEP=5

PREV="$(readlink -f "$BASE/current" 2>/dev/null || true)"
cd "$REL"

# Speed: if package-lock.json is unchanged, hard-link the previous release's
# node_modules (instant, no extra disk). Otherwise install from the npm cache.
LOCK_HASH="$(sha256sum package-lock.json | cut -d' ' -f1)"
if [ -n "$PREV" ] && [ -d "$PREV/node_modules" ] && [ "$(cat "$PREV/.lock-hash" 2>/dev/null || true)" = "$LOCK_HASH" ]; then
  echo "♻ Dependencies unchanged: reusing node_modules from $(basename "$PREV")"
  cp -al "$PREV/node_modules" "$REL/node_modules"
else
  echo "📦 Installing runtime dependencies"
  npm ci --omit=dev --prefer-offline --no-audit --no-fund
fi
echo "$LOCK_HASH" > .lock-hash

ln -sfn "$BASE/shared/.env" "$REL/.env"
ln -sfn "$REL" "$BASE/current"
pm2 startOrReload "$REL/deploy/ecosystem.config.cjs" --update-env

healthy=0
for _ in $(seq 1 30); do
  if curl -fsS "$HEALTH_URL" >/dev/null 2>&1; then healthy=1; break; fi
  sleep 1
done

if [ "$healthy" -ne 1 ]; then
  echo "❌ New API release failed its health check."
  if [ -n "$PREV" ] && [ -d "$PREV" ]; then
    echo "↩ Rolling back to $PREV"
    ln -sfn "$PREV" "$BASE/current"
    pm2 startOrReload "$PREV/deploy/ecosystem.config.cjs" --update-env
  fi
  pm2 logs pampr-api --lines 50 --nostream || true
  exit 1
fi

pm2 save
# Keep the newest $KEEP releases.
ls -1dt "$BASE"/releases/*/ | tail -n +$((KEEP + 1)) | xargs -r rm -rf
echo "✅ API deployed: $REL"
