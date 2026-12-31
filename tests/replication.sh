#!/usr/bin/env bash
# Check a committed WAL position and confirm that a real write is rejected.
set -euo pipefail
: "${REPLICA_PORT:=5433}"
lsn=$(psql -XAt -v ON_ERROR_STOP=1 -c 'SELECT pg_current_wal_flush_lsn()')
standby() { psql -XAt -p "$REPLICA_PORT" -v ON_ERROR_STOP=1 "$@"; }
for attempt in {1..90}; do
    if [[ $(standby -c "SELECT pg_is_in_recovery() AND pg_last_wal_replay_lsn() >= '$lsn'") == t ]]; then
        if error=$(standby -v VERBOSITY=verbose -c 'BEGIN; DELETE FROM orders WHERE false; ROLLBACK;' 2>&1); then
            echo "Unexpected writable standby" >&2
            exit 1
        fi
        [[ "$error" == *25006* ]] || { echo "$error" >&2; exit 1; }
        echo "Standby replayed $lsn and rejected writes (25006)"
        exit 0
    fi
    sleep 1
done
echo "Timed out waiting for $lsn" >&2
exit 1
