#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
unset DATABASE_URL
export PGDATABASE="checkout_test_${BASHPID}_$RANDOM"
restore="${PGDATABASE}_restore"
work=$(mktemp -d)
createdb "$PGDATABASE"
cleanup() {
    dropdb --if-exists "$PGDATABASE"
    if [[ -f "$work/created" ]]; then dropdb "$restore"; fi
    rm -rf "$work"
}
trap cleanup EXIT
sql() { psql -Xq -v ON_ERROR_STOP=1 "$@"; }
sql -f schema.sql -f checkout.sql -f security_roles.sql
python tests/checkout.py
pg_dump -Fc -f "$work/shop.dump"
createdb "$restore"
touch "$work/created"
pg_restore --exit-on-error --single-transaction -d "$restore" "$work/shop.dump"
snapshot="SELECT row_to_json(t)::text FROM %s t ORDER BY 1"
for table in customers orders inventory order_items order_status_history audit_log; do
    printf -v stmt "$snapshot" "$table"
    sql -Atc "$stmt" > "$work/original"
    sql -d "$restore" -Atc "$stmt" > "$work/restored"
    diff "$work/original" "$work/restored"
done
echo 'Restore verified across six tables'
sql -f optimization_queries.sql -f monitoring_queries.sql > "$work/plans"
