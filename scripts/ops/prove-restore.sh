#!/bin/bash
# Proves that a backup can be restored: backs up a LOCAL sample database, restores it into a new throwaway PostgreSQL
# container, and compares every row, rule and right. Also tries a damaged file, a wrong key and a full database.
#   npm run backup:prove [-- welltalk_test]
set -euo pipefail
source=${1:-welltalk_test}
case $source in welltalk_test | welltalk_e2e) ;; *)
  echo "Only welltalk_test or welltalk_e2e." >&2
  exit 1
  ;;
esac
cd "$(dirname "$0")/../.."
work=$(mktemp -d)
new="welltalk-restore-proof-$$"
trap 'docker rm -fv "$new" >/dev/null 2>&1 || true; rm -rf "$work"' EXIT
export BACKUP_KEY_PASS=only-for-this-proof
mkdir "$work/backups" "$work/other"
chmod 777 "$work" "$work/backups"
scripts/ops/backup-key.sh "$work" >/dev/null 2>&1
scripts/ops/backup-key.sh "$work/other" >/dev/null 2>&1
started=$SECONDS

docker run -d --name "$new" -v "$PWD/scripts/ops:/ops:ro" -v "$work:/work" \
  -v "$PWD/docker/production/init.sh:/docker-entrypoint-initdb.d/init.sh:ro" \
  -e POSTGRES_PASSWORD=throwaway -e DB_OWNER_PASSWORD=throwaway -e DB_APP_PASSWORD=throwaway \
  -e BACKUP_KEY_PASS postgres:16 >/dev/null
for _ in $(seq 60); do
  docker exec "$new" pg_isready -q -h 127.0.0.1 -U postgres && break
  sleep 1
done

db=$(docker compose ps -q db)
# The files are copied, because the local database container does not have the scripts.
inside=/tmp/welltalk-proof-$$
docker exec "$db" mkdir -p "$inside"
docker cp -q scripts/ops/. "$db:$inside"
docker cp -q "$work/backup-public.pem" "$db:$inside/key.pem"
# Two sample files, one of them not text, stand for the uploaded ones.
mkdir -p "$work/files/one"
printf '%%PDF- sample file' >"$work/files/one/a"
head -c 300000 /dev/urandom >"$work/files/one/b"
docker cp -q "$work/files" "$db:$inside/uploads"
docker exec "$db" bash -c "chown -R postgres $inside; bash $inside/backup.sh $source $inside $inside/key.pem $inside/uploads" >/dev/null
docker exec "$db" psql -XqU postgres -d "$source" -f "$inside/fingerprint.sql" | sort >"$work/before"
docker exec "$db" bash -c "cat $inside/welltalk-*-files.backup" >"$work/files.backup"
docker exec "$db" bash -c "rm $inside/welltalk-*-files.backup; cat $inside/welltalk-*.backup" >"$work/one.backup"
docker exec "$db" rm -r "$inside"

restore() { docker exec "$new" bash /ops/restore.sh "$@"; }
if cat "$work/one.backup" "$work/files.backup" | grep -aqE 'sample|example\.com|CREATE TABLE'; then
  echo "FAILED: the backup can be read without the key." >&2
  exit 1
fi
must_refuse() {
  if restore "$@" >"$work/out" 2>&1 || ! grep -q Refused "$work/out"; then
    echo "FAILED: this should have been refused." >&2
    cat "$work/out" >&2
    exit 1
  fi
}
# One changed byte in the middle.
python3 - "$work/one.backup" "$work/damaged.backup" <<'PY'
import sys
data = bytearray(open(sys.argv[1], "rb").read())
data[len(data) // 2] ^= 1
open(sys.argv[2], "wb").write(data)
PY
must_refuse /work/damaged.backup /work/backup-private.pem welltalk
echo "ok  a damaged backup is refused"
must_refuse /work/one.backup /work/other/backup-private.pem welltalk
echo "ok  the wrong key is refused"
restore /work/one.backup /work/backup-private.pem welltalk
docker exec "$new" psql -XqU postgres -d welltalk -f /ops/fingerprint.sql | sort >"$work/after"
if ! diff "$work/before" "$work/after" >"$work/diff"; then
  echo "FAILED: the restored database is different." >&2
  head -20 "$work/diff" >&2
  exit 1
fi
rows=$(grep '^[a-z_.]*|[0-9]*|[0-9a-f]\{32\}$' "$work/after" | awk -F'|' '{ rows += $2; tables++ } END { print rows " rows in " tables " tables" }')
echo "ok  restored and compared: $rows, and every rule, right, trigger and constraint"
must_refuse /work/one.backup /work/backup-private.pem welltalk
echo "ok  a database that is not empty is refused"
docker exec "$new" bash -c 'mkdir /tmp/files && bash /ops/restore-files.sh /work/files.backup /work/backup-private.pem /tmp/files' >/dev/null
docker cp -q "$new:/tmp/files" "$work/files-after"
diff -r "$work/files" "$work/files-after" || { echo "FAILED: the files are different." >&2; exit 1; }
if docker exec "$new" bash /ops/restore-files.sh /work/files.backup /work/backup-private.pem /tmp/files 2>/dev/null; then
  echo "FAILED: a full folder should have been refused." >&2
  exit 1
fi
echo "ok  uploaded files restored, the same byte for byte"
echo "Proved in $((SECONDS - started)) seconds."
