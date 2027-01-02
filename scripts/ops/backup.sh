#!/bin/bash
# Makes one encrypted backup of a database.
#   backup.sh <database> <folder> <backup-public.pem>
# Runs where pg_dump 16 and openssl 3 are, as a role that row-level security does not bind: in the database container,
# or with PGHOST, PGUSER and PGPASSWORD set. Nothing readable is ever written to the disk.
# Backups older than KEEP_DAYS (30) are deleted, but only after a new one is complete.
set -euo pipefail
database=${1:?Use: backup.sh <database> <folder> <backup-public.pem>}
folder=${2:?Which folder?}
key=${3:?Which public key?}
keep=${KEEP_DAYS:-30}
[[ $keep =~ ^[1-9][0-9]*$ ]] || { echo "KEEP_DAYS must be a whole number of days." >&2; exit 1; }
umask 077
name="$folder/welltalk-$(date -u +%Y%m%dT%H%M%SZ).backup"
part="$name.part"
trap 'rm -f "$part"' EXIT
PGUSER=${PGUSER:-postgres} pg_dump --format=custom --no-password "$database" |
  openssl cms -encrypt -binary -stream -aes-256-gcm -outform DER -out "$part" "$key"
[ "$(wc -c <"$part")" -gt 1000 ] || { echo "The backup is empty." >&2; exit 1; }
# Locked now, so the user who copies it to another place may read it. The folder itself is closed to others.
chmod 644 "$part"
mv "$part" "$name"
find "$folder" -maxdepth 1 -name 'welltalk-*.backup' -mtime "+$keep" -delete
echo "Wrote $name"
