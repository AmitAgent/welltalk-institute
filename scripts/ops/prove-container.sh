#!/bin/bash
# Starts the whole production setup on this machine with throwaway passwords, checks it from outside, and removes it.
#   npm run container:prove
set -euo pipefail
cd "$(dirname "$0")/../.."
work=$(mktemp -d)
port=${PROOF_PORT:-3443}
secret() { openssl rand -hex 24; }
cat >"$work/env" <<ENV
SITE_ADDRESS=localhost
POSTGRES_ADMIN_PASSWORD=$(secret)
DB_OWNER_PASSWORD=$(secret)
DB_APP_PASSWORD=$(secret)
AUTH_SECRET=$(secret)
INSTITUTE_ID=00000000-0000-4000-8000-0000000000c0
BACKUP_FOLDER=$work/backups
ENV
# For "localhost" Caddy signs its own certificate. Only one port is opened, and only to this machine.
cat >"$work/override.yaml" <<YAML
services:
  web:
    ports: !override ["127.0.0.1:$port:443"]
YAML
mkdir "$work/backups"
chmod 777 "$work/backups"
dc() { docker compose -p welltalk-proof -f compose.production.yaml -f "$work/override.yaml" --env-file "$work/env" "$@"; }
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

dc --profile tools build -q
dc up -d --wait --quiet-pull >/dev/null 2>&1 || fail "it did not start"
echo "ok  database, app and HTTPS start, and all report healthy"
[ "$(dc exec -T app id -u)" = 1000 ] || fail "the app runs as root"
dc exec -T app sh -c 'touch /app/x' 2>/dev/null && fail "the app can change its own files"
if dc exec -T app env | grep -qE 'OWNER|ADMIN'; then fail "the app knows the owner's password"; fi
if docker image inspect welltalk-proof-app --format '{{json .Config.Env}}' | grep -qE 'SECRET|DATABASE'; then
  fail "a setting is inside the image"
fi
echo "ok  the app is a normal user, cannot change its files and does not know the owner's password"
dc run --rm tools npm run -s db:migrate | grep -q "up to date" || fail "migrate"
dc run --rm tools npm run -s director:create -- --name "Sample Director" --email director@example.com \
  --institute "Sample institute" >"$work/link"
grep -q "https://localhost/invitation#" "$work/link" || fail "first Director"
dc exec -T app sh -c 'mkdir -p /files/proof && echo sample > /files/proof/one' || fail "it cannot keep an uploaded file"
# The parts that are read from their folder and not packed by the build: PDF writer, Hindi font, PDF reader.
dc exec -T app node -e '
  const PDF = require("pdfkit");
  const pdf = new PDF({ font: "src/assets/fonts/NotoSansDevanagari_400Regular.ttf" });
  const parts = [];
  pdf.on("data", (part) => parts.push(part)).on("end", async () => {
    const reader = await import("/app/node_modules/pdfjs-dist/legacy/build/pdf.mjs");
    const file = await reader.getDocument({ data: new Uint8Array(Buffer.concat(parts)), verbosity: 0 }).promise;
    const { items } = await (await file.getPage(1)).getTextContent();
    process.exit(items.map((item) => item.str).join("").includes("शब्दावली") ? 0 : 1);
  });
  pdf.text("शब्दावली").end();' >/dev/null 2>&1 || fail "PDFs cannot be written or read in the image"
echo "ok  it can keep uploaded files, and write and read a PDF with Hindi"
echo "ok  one command migrates, one creates the first Director"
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
BACKUP_KEY_PASS=proof scripts/ops/backup-key.sh "$work/key" >/dev/null 2>&1
cp "$work/key/backup-public.pem" "$work/backups/"
chmod 644 "$work/backups/backup-public.pem"
dc exec -T db bash /ops/backup.sh welltalk /backups /backups/backup-public.pem /files | grep -q "files.backup" || fail "backup"
echo "ok  a backup can be made"
echo "Proved."
