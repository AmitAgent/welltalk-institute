#!/bin/bash
# On the server: puts the code in this folder live. For the first start and for every update after `git pull`.
#   scripts/ops/deploy.sh
# Order: backup, build, migrate, start, check. It stops at the first thing that fails. Nothing is changed before the
# backup is complete.
set -euo pipefail
cd "$(dirname "$0")/../.."
export COMPOSE_FILE=${COMPOSE_FILE:-compose.production.yaml} COMPOSE_ENV_FILES=${COMPOSE_ENV_FILES:-.env.production}
[ -f "$COMPOSE_ENV_FILES" ] || { echo "No $COMPOSE_ENV_FILES. Run scripts/ops/new-server.sh first." >&2; exit 1; }
setting() { sed -n "s/^$1=//p" "$COMPOSE_ENV_FILES" | tail -1; }
step=start
trap '[ $? = 0 ] || echo "STOPPED at: $step. See \"When an update goes wrong\" in docs/HOSTING.md." >&2' EXIT

step="backup"
if [ -n "$(docker compose ps -aq db)" ]; then
  docker compose up -d --wait db
  # A database without tables has nothing to lose: an earlier first start stopped halfway.
  tables=$(docker compose exec -T db psql -XAtqU postgres -d welltalk -c "select count(*) from pg_tables where schemaname = 'public'")
  if [ "$tables" != 0 ]; then
    if [ ! -f "$(setting BACKUP_FOLDER)/backup-public.pem" ]; then
      echo "There is no backup-public.pem in the backup folder, so no backup can be made. Nothing was changed." >&2
      exit 1
    fi
    docker compose exec -T db bash /ops/backup.sh welltalk /backups /backups/backup-public.pem
  fi
fi
step="build"
docker compose --profile tools build -q
step="migrate"
docker compose run --rm tools npm run -s db:migrate
step="start"
docker compose up -d --wait --quiet-pull
step="check from outside"
# The first certificate can take a minute. CHECK_INSECURE is for a certificate this machine signed itself.
url=${CHECK_URL:-https://$(setting SITE_ADDRESS)}/api/health
for _ in $(seq 30); do
  if curl -s ${CHECK_INSECURE:+-k} --max-time 5 "$url" | grep -q '"ok"'; then
    echo "Live: $(git log -1 --format='%h %s' 2>/dev/null || echo 'this code')"
    exit 0
  fi
  sleep 2
done
echo "$url does not say ok." >&2
exit 1
