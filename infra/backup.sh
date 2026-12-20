#!/bin/sh
set -eu
umask 077
: "${BACKUP_DIR:?choose a protected backup directory}"
: "${BACKUP_RECIPIENT:?supply the age public recipient}"
: "${PGSERVICE:?use a restricted PostgreSQL service configuration}"
mkdir -p "$BACKUP_DIR"
tmp=$(mktemp -d)
trap 'rm -f "$tmp/dump"; rmdir "$tmp"' EXIT
pg_dump -Fc --no-owner --file="$tmp/dump"
pg_restore --list "$tmp/dump" >/dev/null
target="$BACKUP_DIR/janasetu-$(date -u +%Y%m%dT%H%M%SZ).dump.age"
age -r "$BACKUP_RECIPIENT" -o "$target" "$tmp/dump"
sha256sum "$target" > "$target.sha256"
