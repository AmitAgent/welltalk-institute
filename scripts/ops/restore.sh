#!/bin/bash
# Puts one backup into an EMPTY database. It refuses a database that has any table.
#   restore.sh <file.backup> <backup-private.pem> <empty database>
# The roles welltalk_owner and welltalk_app must exist. Runs in the same places as backup.sh.
set -euo pipefail
file=${1:?Use: restore.sh <file.backup> <backup-private.pem> <empty database>}
key=${2:?Which private key?}
database=${3:?Which empty database?}
export PGUSER=${PGUSER:-postgres}
tables=$(psql -XAtw -d "$database" -c "select count(*) from pg_class c join pg_namespace n on n.oid = relnamespace where relkind in ('r', 'p') and nspname not in ('pg_catalog', 'information_schema')")
if [ "$tables" != 0 ]; then
  echo "Refused: this database is not empty. Nothing was changed." >&2
  exit 1
fi
umask 077
plain=$(mktemp)
trap 'rm -f "$plain"' EXIT
# Opened completely first: openssl says only at the end whether the file was changed or damaged.
if ! openssl cms -decrypt -binary -inform DER -in "$file" -inkey "$key" \
  ${BACKUP_KEY_PASS:+-passin env:BACKUP_KEY_PASS} -out "$plain"; then
  echo "Refused: the key is wrong or the backup is damaged. Nothing was changed." >&2
  exit 1
fi
pg_restore --exit-on-error --single-transaction --no-password -d "$database" "$plain"
echo "Restored into $database."
