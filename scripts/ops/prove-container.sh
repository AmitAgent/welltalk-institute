#!/bin/bash
# Starts the whole production setup on this machine with throwaway passwords, checks it from outside, and removes it.
#   npm run container:prove
set -euo pipefail
cd "$(dirname "$0")/../.."
work=$(mktemp -d)
port=${PROOF_PORT:-3443}
export COMPOSE_PROJECT_NAME=welltalk-proof COMPOSE_ENV_FILES=$work/env
export COMPOSE_FILE=$PWD/compose.production.yaml:$work/override.yaml CHECK_INSECURE=1 CHECK_URL=https://localhost:$port
# For "localhost" Caddy signs its own certificate. Only one port is opened, and only to this machine.
cat >"$work/override.yaml" <<YAML
services:
  web:
    ports: !override ["127.0.0.1:$port:443"]
YAML
dc() { docker compose "$@"; }
finish() {
  code=$?
  [ $code = 0 ] || dc logs --tail 30 >&2 || true
  dc --profile tools down -v --remove-orphans >/dev/null 2>&1 || true
  rm -rf "$work"
  exit $code
}
trap finish EXIT
fail() { echo "FAILED: $1" >&2; exit 1; }
site="https://localhost:$port"
ask() { curl -sk --max-time 10 "$@"; }

scripts/ops/new-server.sh localhost "$work/backups" >/dev/null
chmod 777 "$work/backups"
if scripts/ops/new-server.sh localhost "$work/backups" >/dev/null 2>&1; then fail "passwords were made twice"; fi
scripts/ops/deploy.sh >"$work/out" 2>&1 || { cat "$work/out" >&2; fail "it did not start"; }
echo "ok  one command makes the settings, one puts it live, and all report healthy"
[ "$(dc exec -T app id -u)" = 1000 ] || fail "the app runs as root"
dc exec -T app sh -c 'touch /app/x' 2>/dev/null && fail "the app can change its own files"
if dc exec -T app env | grep -qE 'OWNER|ADMIN'; then fail "the app knows the owner's password"; fi
if docker image inspect welltalk-proof-app --format '{{json .Config.Env}}' | grep -qE 'SECRET|DATABASE'; then
  fail "a setting is inside the image"
fi
echo "ok  the app is a normal user, cannot change its files and does not know the owner's password"
dc run --rm tools npm run -s director:create -- --name "Sample Director" --email director@example.com \
  --institute "Sample institute" >"$work/link"
grep -q "https://localhost/invitation#" "$work/link" || fail "first Director"
echo "ok  one command creates the first Director"
ask "$site/api/health" | grep -q '"ok"' || fail "health"
ask -D "$work/head" "$site/sign-in" >"$work/page"
for want in "content-security-policy: .*nonce-" "strict-transport-security: max-age=15768000" "x-frame-options: DENY" \
  "x-content-type-options: nosniff" "permissions-policy: .*microphone=()"; do
  grep -qi "^$want" "$work/head" || fail "header $want"
done
if grep -qi "^x-powered-by" "$work/head"; then fail "it says what it runs on"; fi
nonce=$(sed -n "s/.*'nonce-\([^']*\)'.*strict.*/\1/p" "$work/head")
if grep -o '<script[^>]*>' "$work/page" | grep -vqF "nonce=\"$nonce\""; then fail "a script without the nonce"; fi
echo "ok  security headers, and every script carries this answer's nonce"
head -c 13000000 /dev/zero >"$work/big"
code=$(ask -o /dev/null -w '%{http_code}' -H "Expect:" --data-binary "@$work/big" "$site/sign-in" || true)
[ "$code" = 413 ] || fail "13 MB was answered with $code"
echo "ok  a request that is too large is refused"
if dc logs app web | grep -q "director@example.com"; then fail "an email is in the log"; fi
if scripts/ops/deploy.sh >"$work/out" 2>&1 || ! grep -q "no backup can be made" "$work/out"; then
  fail "an update without a backup"
fi
echo "ok  an update is refused when no backup can be made"
export BACKUP_KEY_PASS=proof
scripts/ops/backup-key.sh "$work/key" >/dev/null 2>&1
cp "$work/key/backup-public.pem" "$work/backups/"
chmod 644 "$work/backups/backup-public.pem"
scripts/ops/deploy.sh >"$work/out" 2>&1 || { cat "$work/out" >&2; fail "update"; }
grep -q "^Wrote /backups/" "$work/out" || fail "the update made no backup"
echo "ok  an update makes a backup first"
scripts/ops/fetch-backups.sh "$work/backups" "$work/copy" | grep -q "^Newest: welltalk-.* 1 kept" || fail "copy"
dc exec -T db sh -c 'touch -d 2026-01-01 /backups/*.backup'
if scripts/ops/fetch-backups.sh "$work/backups" "$work/copy" 2>/dev/null; then fail "an old backup was not noticed"; fi
echo "ok  backups are copied to another place, and an old one is noticed"
backup=$(ls "$work"/copy/*.backup)
before=$(dc exec -T db psql -XqU postgres -d welltalk -f /ops/fingerprint.sql | sort)
if scripts/ops/restore-server.sh "$backup" "$work/key/backup-private.pem" </dev/null >"$work/out" 2>&1 ||
  ! grep -q "not empty" "$work/out"; then
  fail "a running database was not protected"
fi
# The server is lost: its database is gone. The settings and the copy of the backup are left.
dc down -v >/dev/null 2>&1
scripts/ops/restore-server.sh "$backup" "$work/key/backup-private.pem" </dev/null >"$work/out" 2>&1 ||
  { cat "$work/out" >&2; fail "restore"; }
grep -q "People: 1," "$work/out" || fail "the Director is not in the restored database"
[ "$before" = "$(dc exec -T db psql -XqU postgres -d welltalk -f /ops/fingerprint.sql | sort)" ] ||
  fail "the restored database is different"
if dc exec -T db ls /dev/shm/key.pem >/dev/null 2>&1; then fail "the private key was left behind"; fi
scripts/ops/deploy.sh >"$work/out" 2>&1 || { cat "$work/out" >&2; fail "start after the restore"; }
ask "$site/api/health" | grep -q '"ok"' || fail "health after the restore"
echo "ok  a lost server comes back from the copy: same rows, rules and rights, and it is live again"
echo "Proved."
