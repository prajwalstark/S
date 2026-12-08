#!/usr/bin/env bash
# Runs the database security suite against a throwaway database on a plain
# PostgreSQL server (no Docker needed). Configure with PG* env vars, e.g.
#   PGHOST=localhost PGPORT=5432 PGUSER=postgres npm run test:db
set -euo pipefail
cd "$(dirname "$0")/.."

DB="${TEST_DB_NAME:-secret_santa_test}"
PSQL=(psql -v ON_ERROR_STOP=1 -q -X)

"${PSQL[@]}" -d postgres -c "drop database if exists ${DB};" -c "create database ${DB};" >/dev/null
run() { "${PSQL[@]}" -d "$DB" -f "$1" >/dev/null; }

run supabase/tests/fixtures/roles.sql
run supabase/tests/fixtures/auth_shim.sql
run supabase/tests/fixtures/storage_shim.sql
for f in supabase/migrations/*.sql; do
  echo "→ applying $(basename "$f")"
  run "$f"
done

echo "→ running security.test.sql"
"${PSQL[@]}" -d "$DB" -f supabase/tests/security.test.sql 2>&1 | sed -e 's/^psql:[^:]*:[0-9]*: NOTICE:  /  /'
status=${PIPESTATUS[0]}
"${PSQL[@]}" -d postgres -c "drop database if exists ${DB};" >/dev/null
exit "$status"
