#!/bin/bash
# Executed on first boot of the primary, after the SQL migrations.
set -euo pipefail
: "${REPLICATION_PASSWORD:?Set REPLICATION_PASSWORD}"
psql -X -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\getenv repl_password REPLICATION_PASSWORD
SET log_statement = 'none';
CREATE ROLE replicator WITH REPLICATION LOGIN PASSWORD :'repl_password';
SQL
echo 'host replication replicator all scram-sha-256' >> "$PGDATA/pg_hba.conf"
