#!/bin/bash
# Puts the uploaded files of one backup into an EMPTY folder.
#   restore-files.sh <name-files.backup> <backup-private.pem> <empty folder>
set -euo pipefail
file=${1:?Use: restore-files.sh <name-files.backup> <backup-private.pem> <empty folder>}
key=${2:?Which private key?}
folder=${3:?Which empty folder?}
if [ ! -d "$folder" ] || [ -n "$(ls -A "$folder")" ]; then
  echo "Refused: this is not an empty folder. Nothing was changed." >&2
  exit 1
fi
umask 077
plain=$(mktemp)
trap 'rm -f "$plain"' EXIT
if ! openssl cms -decrypt -binary -inform DER -in "$file" -inkey "$key" \
  ${BACKUP_KEY_PASS:+-passin env:BACKUP_KEY_PASS} -out "$plain"; then
  echo "Refused: the key is wrong or the backup is damaged. Nothing was changed." >&2
  exit 1
fi
tar -C "$folder" -xpf "$plain"
echo "Restored the files into $folder."
