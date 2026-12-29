#!/usr/bin/env bash
set -eu
export PUBLIC_ORIGIN="${RENDER_EXTERNAL_URL:?Missing Render URL}"
export DB_CA_PATH=.local/supabase-ca.crt
mkdir -p .local
printf '%s\n' "${DB_CA_PEM:?Missing database certificate}" > "$DB_CA_PATH"
unset DB_CA_PEM
exec node_modules/.bin/concurrently -k \
  "node --import tsx apps/api/main.ts" \
  "node infra/wait-for-api.mjs && exec node node_modules/next/dist/bin/next start apps/web -H 0.0.0.0 -p ${PORT:?Missing port}"
