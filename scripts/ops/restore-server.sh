#!/bin/bash
# Brings WellTalk back from a backup on a NEW server, or on your own computer as a rehearsal.
#   scripts/ops/restore-server.sh <file.backup> <backup-private.pem>
# Needs the code and the .env.production of the lost server: with another AUTH_SECRET two-factor codes no longer work.
# It refuses a database that is not empty, so it can never replace a running one.
set -euo pipefail
file=${1:?Use: scripts/ops/restore-server.sh <file.backup> <backup-private.pem>}
key=${2:?Which private key?}
for one in "$file" "$key"; do [ -r "$one" ] || { echo "Cannot read $one" >&2; exit 1; }; done
file=$(cd "$(dirname "$file")" && pwd)/$(basename "$file")
key=$(cd "$(dirname "$key")" && pwd)/$(basename "$key")
cd "$(dirname "$0")/../.."
export COMPOSE_FILE=${COMPOSE_FILE:-compose.production.yaml} COMPOSE_ENV_FILES=${COMPOSE_ENV_FILES:-.env.production}
started=$SECONDS
docker compose up -d --wait --quiet-pull db
# The key is only ever in the container's memory, and removed at the end.
clean() { docker compose exec -T db rm -f /dev/shm/key.pem /tmp/one.backup; }
trap clean EXIT
docker compose exec -T db sh -c 'umask 077; cat >/dev/shm/key.pem' <"$key"
docker compose exec -T db sh -c 'umask 077; cat >/tmp/one.backup' <"$file"
# openssl asks for the passphrase. BACKUP_KEY_PASS is only for tests.
docker compose exec $([ -t 0 ] || echo -T) -e BACKUP_KEY_PASS db bash /ops/restore.sh /tmp/one.backup /dev/shm/key.pem welltalk
clean
trap - EXIT
docker compose exec -T db psql -XAtqU postgres -d welltalk -c \
  "select 'People: ' || (select count(*) from memberships) || ', activities: ' || (select count(*) from activities) || ', shared feedback: ' || (select count(*) from feedback_shares)"
echo "Restored in $((SECONDS - started)) seconds. Now run scripts/ops/deploy.sh, and sign in to check."
