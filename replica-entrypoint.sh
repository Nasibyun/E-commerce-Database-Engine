#!/bin/bash
set -euo pipefail
: "${PGDATA:?}" "${REPLICATION_PASSWORD:?}" "${PRIMARY_HOST:?}"
install -d -m 700 -o postgres -g postgres "$PGDATA"
if [[ ! -s "$PGDATA/PG_VERSION" ]]; then
    # Keep incomplete clones away from the server's data directory.
    staging=$(mktemp -d "$(dirname "$PGDATA")/clone.XXXXXXXX")
    trap 'rm -rf "$staging"' EXIT
    chown postgres:postgres "$staging"
    PGPASSWORD="$REPLICATION_PASSWORD" gosu postgres pg_basebackup \
        -h "$PRIMARY_HOST" -U replicator -D "$staging" -Fp -Xs -R -c fast
    rmdir "$PGDATA"
    mv "$staging" "$PGDATA"
fi
[[ -f "$PGDATA/standby.signal" ]] || { echo "Refusing to boot writable replica" >&2; exit 1; }
exec gosu postgres postgres -D "$PGDATA"
