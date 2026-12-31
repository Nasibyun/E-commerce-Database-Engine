# Streaming replication

On the first boot, the primary creates a replication login from the environment and enables SCRAM authentication for replication. Its health check waits for TCP startup. The standby uses a physical base backup and starts only when a standby signal exists. Subsequent boots reuse its volume.

```sh
docker compose ps
docker compose exec db psql -U postgres -d ecommerce_dba -c "SELECT state, sync_state, pg_wal_lsn_diff(pg_current_wal_lsn(),replay_lsn) AS bytes_behind FROM pg_stat_replication"
docker compose exec replica psql -U postgres -d ecommerce_dba -c "SELECT pg_is_in_recovery(), pg_last_wal_replay_lsn()"
```

Expect a streaming connection and recovery on the standby. Run `tests/replication.sh` with the connection settings from the README. Set `REPLICA_PORT` if you changed the default 5433.

Replication is asynchronous. Send checkout and immediate order lookups to the primary. The replica can serve reporting queries that tolerate lag. Keep separate backups because committed deletions replicate too.

## Troubleshooting

- Inspect `docker compose logs --tail 80 db replica`. A pre-existing primary volume skips initialization. Verify the replication role and authentication rule on that cluster before connecting a standby.
- Protect both volumes and the Docker environment. The generated connection information may include the replication credential. Changing the environment alone does not rotate an existing password.
- Without a replication slot or archive, a long outage can leave the standby missing required WAL. Preserve the old volume for diagnosis and clone a fresh standby into a new empty volume from the verified primary. Never use the primary volume for a replica.
- To run only the primary, use `docker compose up -d --wait db`. For optional pgAdmin, set its email and password before using the tools profile.
