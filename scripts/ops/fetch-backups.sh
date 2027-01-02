#!/bin/bash
# On another computer, every day: copies the locked backups from the server, and complains when the newest is old.
#   scripts/ops/fetch-backups.sh <user@server:/srv/welltalk/backups> <local folder>
# The copies cannot be read without the private key. Nothing is deleted here when the server deletes its old ones.
set -euo pipefail
from=${1:?Use: scripts/ops/fetch-backups.sh <user@server:folder> <local folder>}
to=${2:?Which local folder?}
hours=${MAX_HOURS:-26}
umask 077
mkdir -p "$to"
rsync -t "$from"/welltalk-*.backup "$to"/
newest=$(ls -1 "$to"/welltalk-*.backup | sort | tail -1)
if [ -z "$(find "$newest" -mmin "-$((hours * 60))")" ]; then
  echo "WARNING: the newest backup is older than $hours hours: $(basename "$newest")" >&2
  exit 1
fi
echo "Newest: $(basename "$newest"), $(($(ls -1 "$to"/welltalk-*.backup | wc -l))) kept here."
