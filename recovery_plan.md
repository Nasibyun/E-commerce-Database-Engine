# Logical recovery drill

Use the connection variables from the README and PostgreSQL 16 client utilities. The administrator must be able to create databases. Protect the dump as sensitive data.

## Automated test

Run `tests/run.sh` against a disposable lab. The test writes a custom-format dump of its checkout fixtures, restores it in a separate database with a single transaction and compares sorted rows for customers, orders, inventory, order items, status history and audit events. It removes only its temporary databases and files.

## Recover a lab copy

Choose an unused destination and a new backup filename. Run these commands from Bash on the same cluster so that existing owner and group roles are available.

```sh
set -euo pipefail
umask 077
backup_dir=$(mktemp -d)
archive="$backup_dir/shop.dump"
target="shop_review_$(date +%s)"
pg_dump -Fc -f "$archive" "$PGDATABASE"
pg_restore --list "$archive" > "$backup_dir/contents.txt"
createdb -T template0 "$target"
pg_restore --single-transaction --exit-on-error -d "$target" "$archive"
psql -X -v ON_ERROR_STOP=1 -d "$target" -c "ANALYZE" -f demo.sql
echo "Review $target and protect the backup in $backup_dir"
```

Compare counts and financial totals against a consistent source snapshot. Verify role grants, application access, history and representative checkouts. Keep the original database intact during validation. A new cluster also needs the referenced roles provisioned separately.

A logical dump recovers its snapshot. Changes made after that snapshot need another recovery source. Continuous WAL archiving, off-host retention, restore scheduling and production cutover are separate operational work.
