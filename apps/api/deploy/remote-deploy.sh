#!/usr/bin/env bash
# Runs ON THE VPS (called by GitHub Actions). Usage: remote-deploy.sh <api-image> <migrate-image>
# Pull the images, apply migrations, swap the container, health-check, roll back on failure.
# Secrets live in /var/www/pampr/api/.env (created by hand once; never uploaded).
set -euo pipefail

API_IMAGE="${1:?api image missing}"
MIGRATE_IMAGE="${2:?migrate image missing}"
APP_DIR="${APP_DIR:-/var/www/pampr/api}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3001/health}"
cd "$APP_DIR"

[ -f .env ] || { echo "❌ $APP_DIR/.env is missing. Create it on the VPS first (see apps/api/.env.example)."; exit 1; }
docker info >/dev/null 2>&1 || { echo "❌ $(whoami) can't use Docker. Run: sudo usermod -aG docker $(whoami)"; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "❌ The Docker Compose plugin is not installed."; exit 1; }

healthy() {
  for _ in $(seq 1 40); do
    curl -fsS "$HEALTH_URL" >/dev/null 2>&1 && return 0
    sleep 1
  done
  return 1
}

docker network inspect pampr >/dev/null 2>&1 || docker network create pampr >/dev/null

echo "📦 Pulling images"
docker pull -q "$API_IMAGE"
docker pull -q "$MIGRATE_IMAGE"

# Migrations run before the swap: if they fail, the running version is left alone.
docker tag "$MIGRATE_IMAGE" pampr-api-migrate:current
if grep -qE '^DIRECT_URL=.' .env; then
  echo "🗄  Applying migrations"
  docker compose run --rm -T migrate </dev/null
else
  echo "DIRECT_URL not set in .env: skipping migrations"
fi

# First Docker deploy only: the old PM2 process still holds port 3001.
export PATH="$HOME/.local/bin:/usr/local/bin:$PATH"
if ! command -v pm2 >/dev/null 2>&1 && [ -s "${NVM_DIR:-$HOME/.nvm}/nvm.sh" ]; then
  set +eu; . "${NVM_DIR:-$HOME/.nvm}/nvm.sh" >/dev/null 2>&1; set -eu
fi
HAD_PM2=0
if command -v pm2 >/dev/null 2>&1 && pm2 describe pampr-api >/dev/null 2>&1; then
  echo "🔁 Stopping the old PM2 process"
  pm2 stop pampr-api >/dev/null
  HAD_PM2=1
fi

PREVIOUS="$(docker image inspect -f '{{.Id}}' pampr-api:current 2>/dev/null || true)"
[ -z "$PREVIOUS" ] || docker tag "$PREVIOUS" pampr-api:previous
docker tag "$API_IMAGE" pampr-api:current

if docker compose up -d api && healthy; then
  if [ "$HAD_PM2" = 1 ]; then pm2 delete pampr-api >/dev/null && pm2 save --force >/dev/null; fi
  # Drop the registry tags; :current and :previous keep the images we need.
  docker rmi "$API_IMAGE" "$MIGRATE_IMAGE" >/dev/null 2>&1 || true
  docker image prune -f --filter label=app=pampr-api >/dev/null || true
  echo "✅ API deployed"
  exit 0
fi

echo "❌ The new version failed its health check. Last logs:"
docker compose logs --tail 50 api || true
if [ -n "$PREVIOUS" ]; then
  echo "↩ Rolling back to the previous image"
  docker tag "$PREVIOUS" pampr-api:current
  docker compose up -d api || true
  if healthy; then echo "Previous version is running again."; else echo "❌ The previous version is not healthy either."; fi
else
  docker compose down || true
  if [ "$HAD_PM2" = 1 ]; then echo "↩ Restarting the old PM2 process"; pm2 start pampr-api >/dev/null; fi
fi
exit 1
