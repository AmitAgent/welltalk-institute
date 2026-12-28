#!/bin/bash
# Makes the two halves of the backup key, once, on YOUR computer and not on the server.
#   scripts/ops/backup-key.sh <folder>
# backup-public.pem goes on the server: it can only lock backups. backup-private.pem opens them: keep it, and the
# passphrase you type, away from the server in two safe places. Without them no backup can ever be opened.
set -euo pipefail
folder=${1:?Use: scripts/ops/backup-key.sh <folder>}
if [ -e "$folder/backup-private.pem" ]; then
  echo "There is a key in this folder already. Nothing was changed." >&2
  exit 1
fi
umask 077
mkdir -p "$folder"
part=$(mktemp -d "$folder/new.XXXXXX")
trap 'rm -rf "$part"' EXIT
# BACKUP_KEY_PASS is only for tests. Without it openssl asks.
openssl req -x509 -newkey rsa:3072 -sha256 -days 7300 -subj "/CN=WellTalk backup" \
  ${BACKUP_KEY_PASS:+-passout env:BACKUP_KEY_PASS} \
  -keyout "$part/backup-private.pem" -out "$part/backup-public.pem"
mv "$part/backup-private.pem" "$part/backup-public.pem" "$folder/"
echo "Wrote backup-private.pem (keep it off the server) and backup-public.pem (for the server)."
