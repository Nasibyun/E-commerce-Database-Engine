# StrataDB

A React and TypeScript dashboard for the PostgreSQL checkout engine. Prices are in INR. The overview compares rolling 7, 14 or 30 day windows. Gross order value excludes cancellations. The average uses non-cancelled orders as its denominator.

## Browser sandbox

From this directory, use Node 24 and run `npm ci` followed by `npm run dev`. The production command is `npm run build`. Publish the resulting `dist` folder at the origin root. Set the project root to `dashboard` for static hosts.

Sandbox data stays in local storage. Select Sandbox → Reset sandbox to start over. The flash sale simulates a randomized queue and replication shows a labeled snapshot. Both builds display the eight recorded SQL plans from a 12,000-order benchmark. Refresh the plans with `python benchmark.py > dashboard/public/plans.json` from a separate, populated benchmark database at the repository root.

## Live PostgreSQL lab

Use Docker Compose from the **repository root**. Copy `.env.example` to `.env` and set three unique random passwords for POSTGRES_PASSWORD, REPLICATION_PASSWORD and DASHBOARD_PASSWORD. Select unused database ports if another stack is running.

```sh
docker compose -p strata-studio -f docker-compose.yml -f compose.dashboard.yml up --build -d --wait
```

Open [localhost:8000](http://localhost:8000). The header shows PostgreSQL when connected. To stop and preserve the lab, run the same command with `down` in place of `up --build -d --wait`.

- Use a fresh dedicated project and empty volumes. The SQL fixture assumes fresh sequences and creates 60 days of synthetic transactions. Avoid running generate_data.py in this database.
- The bundled FastAPI app is a single-operator lab with no sign-in. Keep it bound to loopback. Never connect it to customer data or expose the API to the internet.
- WebSocket snapshots refresh every five seconds. Order mutations call checkout and transition_order. The activity view reads order status history. Prices, buyer IDs and product positions correspond to the fixed seed catalog.
- Flash sales use warehouse 2, reset its inventory and run up to 100 checkout attempts across 16 workers. These orders remain in the lab database and are excluded from the storefront. Use one API worker.
- For a smoke test against a newly initialized lab, set libpq variables PGHOST, PGPORT, PGDATABASE, PGUSER=strata and PGPASSWORD to the dashboard credentials. Inside dashboard, install `python -m pip install -r requirements.txt httpx`, build the UI, and run `python test_server.py`. This writes and cancels one order, checks retry behavior and runs an isolated sale. Use a fresh fixture before testing.

## Studio collection

The 60-item collection uses eight categories and twelve cards per page. Search by name or exact SKU (S1 through S60), filter by availability and export the matching rows. Click a photo to browse the filtered collection with the arrow keys. Escape closes the gallery. System reduced-motion settings disable animations.

The new collection replaces the earlier sample products. Its sandbox uses a separate storage key so existing sample orders remain untouched. For Docker, stop the old stack without deleting its volumes and start the dedicated strata-studio project as shown above. Do not point the new catalog at an old database. Product names and prices changed.

## Photography

Original source pages for the 60 catalog photographs and the silk texture are listed in [sources.json](src/sources.json) and Help & resources. WebP copies have at least 720 pixels on the short edge. Product names and prices are illustrative. Confirm image rights before public distribution or substitute licensed photography.
