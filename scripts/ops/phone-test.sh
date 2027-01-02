#!/bin/bash
# The real production setup on your own computer, for a phone on the same Wi-Fi. Sample data only.
#   npm run phone:up     start, or update after a git pull
#   npm run phone:down   stop, and delete its database
# Steps for the phone: docs/PHONE-TEST.md
set -euo pipefail
cd "$(dirname "$0")/../.."
work=$PWD/.phone-test
export COMPOSE_PROJECT_NAME=welltalk-phone COMPOSE_FILE=compose.production.yaml:docker/phone-test/compose.yaml
export COMPOSE_ENV_FILES=$work/env
case ${1:-} in
up)
  # Found once and kept: when the Wi-Fi gives this computer another number, every link changes too.
  ip=${PHONE_TEST_IP:-$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || hostname -I 2>/dev/null | awk '{ print $1 }' || true)}
  [ -n "$ip" ] || { echo "No Wi-Fi address found. Connect, or set PHONE_TEST_IP." >&2; exit 1; }
  if [ ! -f "$work/env" ]; then
    mkdir -p "$work"
    scripts/ops/new-server.sh "$ip" "$work/backups" >/dev/null
  fi
  if ! grep -qx "SITE_ADDRESS=$ip" "$work/env"; then
    sed -i.old "s/^SITE_ADDRESS=.*/SITE_ADDRESS=$ip/" "$work/env" && rm "$work/env.old"
    echo "This computer has a new address. Links made earlier no longer work."
  fi
  if [ ! -f "$work/backups/backup-public.pem" ]; then
    BACKUP_KEY_PASS=only-sample-data scripts/ops/backup-key.sh "$work/backups" >/dev/null 2>&1
  fi
  CHECK_INSECURE=1 scripts/ops/deploy.sh
  echo
  echo "On the phone and on this computer open: https://$ip"
  docker compose run --rm tools npm run -s director:create -- --name "Sample Director" \
    --email director@example.com --institute "Sample institute" ||
    echo "The Director has signed in already: director@example.com"
  ;;
down)
  [ -f "$work/env" ] || { echo "Nothing to remove."; exit 0; }
  docker compose --profile tools down -v --remove-orphans
  rm -rf "$work"
  echo "Stopped. Its sample database is deleted."
  ;;
*)
  echo "Use: scripts/ops/phone-test.sh up | down" >&2
  exit 1
  ;;
esac
