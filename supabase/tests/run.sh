#!/usr/bin/env bash
# Applies the migrations to a throwaway PostgreSQL database with a stand-in for the auth
# schema of Supabase, then runs the checks. It needs psql, createdb and dropdb, and a server
# the PG* environment variables point to (PostgreSQL 15 or later).
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
db="kora_migration_check"
psql_db() { psql -X -q -v ON_ERROR_STOP=1 -d "$db" "$@"; }

dropdb --if-exists "$db"
createdb "$db"
trap 'dropdb --if-exists "$db"' EXIT

psql_db -f "$here/stub-auth.sql"

# An account that existed before the migrations, to check that it gets what new ones get.
psql_db -c "insert into auth.users (id, email, raw_user_meta_data)
            values ('00000000-0000-0000-0000-0000000000aa', 'old@example.com',
                    '{\"full_name\": \"Old User\"}')"

for migration in "$here"/../migrations/*.sql; do
  psql_db -f "$migration"
done

psql_db -f "$here/helpers.sql"
for check in "$here"/*.test.sql; do
  psql_db -f "$check"
done

echo "ALL OK"
