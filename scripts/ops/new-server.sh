#!/bin/bash
# Once, on a new server, in the folder with the code: writes .env.production with new random passwords.
#   scripts/ops/new-server.sh <web address, for example app.example.org> [backup folder]
# It starts nothing. Next: scripts/ops/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
address=${1:?Use: scripts/ops/new-server.sh <web address without https://> [backup folder]}
backups=${2:-/srv/welltalk/backups}
file=${COMPOSE_ENV_FILES:-.env.production}
[[ $address =~ ^[A-Za-z0-9.-]+$ ]] || { echo "Only the address, without https:// and without a slash." >&2; exit 1; }
if [ -e "$file" ]; then
  echo "$file exists already. Nothing was changed: new passwords would not match the database." >&2
  exit 1
fi
docker compose version >/dev/null || { echo "Install Docker with Compose first." >&2; exit 1; }
secret() { openssl rand -hex 24; }
id=$(openssl rand -hex 16)
umask 077
mkdir -p "$backups"
cat >"$file" <<ENV
SITE_ADDRESS=$address
POSTGRES_ADMIN_PASSWORD=$(secret)
DB_OWNER_PASSWORD=$(secret)
DB_APP_PASSWORD=$(secret)
AUTH_SECRET=$(secret)
INSTITUTE_ID=${id:0:8}-${id:8:4}-4${id:13:3}-8${id:17:3}-${id:20:12}
BACKUP_FOLDER=$backups
ENV
echo "Wrote $file. Keep a copy in a password manager, not in chat or email: a restore needs the same AUTH_SECRET."
echo "Put backup-public.pem into $backups, then run scripts/ops/deploy.sh"
