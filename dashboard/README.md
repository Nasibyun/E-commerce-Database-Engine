# StrataDB

A React and TypeScript dashboard for the PostgreSQL checkout engine. Prices are in INR. The overview compares rolling 7, 14 or 30 day windows. Gross order value excludes cancellations. The average uses non-cancelled orders as its denominator.

## Browser sandbox

From this directory, use Node 24 and run `npm ci` followed by `npm run dev`. The production command is `npm run build`. Publish the resulting `dist` folder at the origin root. Set the project root to `dashboard` for static hosts.

Sandbox data stays in local storage. Select Sandbox → Reset sandbox to start over. The flash sale simulates a randomized queue and replication shows a labeled snapshot. Both builds display the eight recorded SQL plans from a 12,000-order benchmark. Refresh the plans with `python benchmark.py > dashboard/public/plans.json` from a separate, populated benchmark database at the repository root.

## Live PostgreSQL lab

Use Docker Compose from the **repository root**. Copy `.env.example` to `.env` and set three unique random passwords for POSTGRES_PASSWORD, REPLICATION_PASSWORD and DASHBOARD_PASSWORD. Select unused database ports if another stack is running.

```sh
docker compose -p strata-lab -f docker-compose.yml -f compose.dashboard.yml up --build -d --wait
```

Open [localhost:8000](http://localhost:8000). The header shows PostgreSQL when connected. To stop and preserve the lab, run the same command with `down` in place of `up --build -d --wait`.

- Use a fresh dedicated project and empty volumes. The SQL fixture assumes fresh sequences and creates 60 days of synthetic transactions. Avoid running generate_data.py in this database.
- The bundled FastAPI app is a single-operator lab with no sign-in. Keep it bound to loopback. Never connect it to customer data or expose the API to the internet.
- WebSocket snapshots refresh every five seconds. Order mutations call checkout and transition_order. The activity view reads order status history. Prices, buyer IDs and product positions correspond to the fixed seed catalog.
- Flash sales use warehouse 2, reset its inventory and run up to 100 checkout attempts across 16 workers. These orders remain in the lab database and are excluded from the storefront. Use one API worker.
- For a smoke test against a newly initialized lab, set libpq variables PGHOST, PGPORT, PGDATABASE, PGUSER=strata and PGPASSWORD to the dashboard credentials. Inside dashboard, install `python -m pip install -r requirements.txt httpx`, build the UI, and run `python test_server.py`. This writes and cancels one order, checks retry behavior and runs an isolated sale. Use a fresh fixture before testing.

## Photography

The 60 product thumbnails and silk texture are Pinterest search previews. The pins are linked in [sources.json](src/sources.json) and Help & resources. No pictures were generated. Verify reuse permissions or replace these samples with licensed assets before public distribution. Keep the existing file names and formats.

## Inventory upgrade

The catalog has 60 products across eight categories, with 12 per page. Search by name or exact SKU (S1 through S60), filter by category or stock status and export all matching rows. Low stock means 1–19 units. The existing sandbox appends the extra stock entries without changing past orders. Use Reset sandbox only if you want newly generated order history across all products.

For an existing five-item Docker lab, back up the database, then run these commands from the repository root. They use the lab's configured database and owner. The migration verifies known product IDs, appends the new items and preserves existing stock and orders.

```sh
docker compose -p strata-lab -f docker-compose.yml -f compose.dashboard.yml exec -T db sh -c 'psql -X -1 -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f -' < dashboard/catalog/expand.sql
docker compose -p strata-lab -f docker-compose.yml -f compose.dashboard.yml up --build -d --wait
```

A fresh Docker lab loads the full catalog automatically. Keep src/catalog.json, catalog/expand.sql and the product photos in sync. The backend smoke test checks every SKU, name, price, category and initial quantity against PostgreSQL.
