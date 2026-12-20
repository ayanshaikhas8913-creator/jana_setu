#!/bin/sh
set -eu
umask 077
: "${RESTORE_SERVICE:?use an isolated empty recovery database}"
: "${AGE_IDENTITY:?path to recovery key}"
export PGSERVICE="$RESTORE_SERVICE"
sha256sum -c "$1.sha256"
test "$(psql -Atc "SELECT count(*) FROM pg_tables WHERE schemaname LIKE 'city_%'")" = "0"
tmp=$(mktemp -d)
trap 'rm -f "$tmp/dump"; rmdir "$tmp"' EXIT
age -d -i "$AGE_IDENTITY" -o "$tmp/dump" "$1"
pg_restore --exit-on-error --single-transaction --no-owner --dbname="service=$RESTORE_SERVICE" "$tmp/dump"
psql -Atc "SELECT schemaname,tablename FROM pg_tables WHERE schemaname LIKE 'city_%' ORDER BY 1,2"
