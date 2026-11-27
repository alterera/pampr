#!/usr/bin/env bash
# Runs ON THE VPS (called by GitHub Actions after copying the build into /var/www/pampr/api).
# In-place deploy: install runtime deps when the lockfile changed, (re)start PM2, health-check.
# Secrets live in /var/www/pampr/api/.env (created by hand once; never uploaded).
set -euo pipefail

APP_DIR=/var/www/pampr/api
HEALTH_URL=http://127.0.0.1:3001/health

# Non-interactive SSH skips ~/.bashrc, so Node installed via nvm/fnm/volta is not on PATH.
export PATH="$HOME/.local/bin:/usr/local/bin:$PATH"
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
if [ -s "$NVM_DIR/nvm.sh" ]; then
  set +u; . "$NVM_DIR/nvm.sh"; nvm use --silent default >/dev/null 2>&1 || true; set -u
fi
# Fallback when nvm has no "default" alias: use the newest installed version.
if ! command -v node >/dev/null 2>&1 && [ -d "$NVM_DIR/versions/node" ]; then
  NODE_BIN="$(ls -1d "$NVM_DIR"/versions/node/*/bin 2>/dev/null | sort -V | tail -n 1)"
  [ -n "$NODE_BIN" ] && export PATH="$NODE_BIN:$PATH"
fi
[ -d "$HOME/.local/share/fnm" ] && export PATH="$HOME/.local/share/fnm:$PATH" && eval "$(fnm env 2>/dev/null)" || true
[ -d "$HOME/.volta/bin" ] && export PATH="$HOME/.volta/bin:$PATH"

for cmd in node npm pm2 curl; do
  command -v "$cmd" >/dev/null 2>&1 || { echo "❌ '$cmd' not found on the VPS for user $(whoami). PATH=$PATH"; exit 1; }
done
echo "Using node $(node -v), npm $(npm -v), pm2 $(pm2 -v)"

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
