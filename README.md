# E-commerce database engine

A PostgreSQL 16 order system with warehouse inventory, retry-safe checkout and a streaming read replica. The main experiment puts 16 independent database sessions in a race for the last unit of stock.

[Checkout SQL](checkout.sql) · [Concurrency tests](tests/checkout.py) · [Query plans](case_study.md) · [Replication](REPLICATION.md) · [Recovery](recovery_plan.md)

## StrataDB dashboard

[Open the setup guide](dashboard/README.md) for the interactive browser sandbox and the local PostgreSQL lab. Try 100 buyers competing for 10 units, cancel an order, compare eight query plans or watch WAL replay. The dashboard uses React, TypeScript, FastAPI and WebSockets.

## Try a checkout

Use a fresh Docker Compose project with the repository as the working directory. Copy `.env.example` to `.env` and set distinct, random `POSTGRES_PASSWORD` and `REPLICATION_PASSWORD` values. Keep the default user and database for these commands.

```sh
docker compose up -d --wait
docker compose exec -T db psql -X -U postgres -d ecommerce_dba -v ON_ERROR_STOP=1 -f - < demo.sql
```

In PowerShell, use `Get-Content demo.sql | docker compose exec -T db psql -X -U postgres -d ecommerce_dba -v ON_ERROR_STOP=1`.

The demo buys two ₹149.50 notebooks, retries the same request and cancels it. Both calls return the same order ID. The order total is ₹299.00, stock goes from two to zero and back to two, and history shows **PLACED → CONFIRMED → CANCELLED**. The demo rolls back its rows. Sequence numbers still advance.

## What happens inside the transaction

```mermaid
flowchart TD
    A[Validate and sort cart] --> B{New customer and key pair?}
    B -->|No| C{Same cart and warehouse?}
    C -->|Yes| D[Return original order ID]
    C -->|No| E[Reject request]
    B -->|Yes| F[Read catalog prices and decrement stock in product order]
    F -->|Shortage| G[Roll back entire order]
    F -->|Available| H[Store line prices and order total]
```

- **Retries.** A partial unique index on customer and UUID serializes competing submissions. The cart accepts 1–100 distinct product IDs with positive integer quantities. Reordering the cart preserves its identity.
- **Inventory.** Each update checks available stock as it takes the row lock. SQLSTATE `P1001` indicates a shortage. A failure on the last line reverses earlier deductions. Use the default READ COMMITTED isolation level.
- **Fulfillment.** Orders progress from PLACED to CONFIRMED, SHIPPED and DELIVERED. Cancellation locks the order and restores stock once, before shipment. Repeating the current status is harmless. Historical imports lack reservation metadata and cannot release inventory.
- **Permissions.** Grant the NOLOGIN role `app_rw` to a trusted backend. It can read the catalog and call the two functions. The backend authenticates customers and authorizes fulfillment actions. Analysts see active customer demographics and daily gross orders. Audit events retain selected fields and the session login.
- **Scope.** Checkout reserves one warehouse per order. Payment settlement, refunds, automatic failover and user authentication are outside the live checkout path. Synthetic payments and returns support analysis.

## Verify the engine

Use Bash, Python 3.12 and PostgreSQL 16 client tools. Set `PGPASSWORD` in your shell to the primary password. The scripts use libpq environment variables. Leave `DATABASE_URL` unset when following this example.

```sh
export PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres PGDATABASE=ecommerce_dba
python -m pip install -r requirements.txt
tests/run.sh
tests/replication.sh
```

The integration suite requires an administrator in a disposable lab cluster. It creates two temporary databases, checks concurrent transactions, permissions, audit records and invalid inputs, then compares six tables after a dump and restore. The standby check waits for WAL replay and expects SQLSTATE 25006 on a write. [CI](.github/workflows/postgres.yml) also exercises Compose initialization and synthetic data.

## Measure query performance

Run once on a fresh primary. The generator commits in batches. Start with a new lab database if generation is interrupted. Imported orders describe historical activity independently of the current inventory snapshot.

```sh
python generate_data.py --customers 1000 --products 150 --orders 12000
psql -X -v ON_ERROR_STOP=1 -f tests/invariants.sql -c "VACUUM ANALYZE"
python benchmark.py > plans.json
```

The benchmark runs all eight queries before and after building the candidate indexes. It warms each query once, records five execution times and saves the median plan with buffer statistics. It rolls back the indexes. Use an isolated lab because index builds can block writers. Running [optimization_queries.sql](optimization_queries.sql) directly **keeps** the indexes.

One local PostgreSQL 16.2 run with 12,000 orders and 24,497 lines produced these medians. Timings vary with contention, cache state and planner choices.

| Query | Baseline (ms) | Candidate indexes (ms) |
|---|---:|---:|
| Customer lifetime value | 9.716 | 6.836 |
| Low inventory | 0.814 | 0.389 |
| Monthly category revenue | 25.561 | 38.024 |
| Stalled orders | 4.085 | 3.636 |
| Payment share | 3.280 | 5.137 |
| Signup cohorts | 15.796 | 16.047 |
| Category returns | 56.773 | 55.120 |
| Warehouse utilization | 0.997 | 0.905 |

Three queries ran slower on this sample. Compare the actual plans before adopting an index. The [original 600,000-order study](case_study.md) used a different workload. [Monitoring SQL](monitoring_queries.sql) covers blocking sessions, WAL lag, relation sizes and maintenance.

## Existing installations

Docker runs initialization files only for an empty data directory. Use a separate Compose project and unused ports for evaluation. Stop older containers with conflicting names first. Keep existing volumes. The base schema now aborts on existing tables.

For an original schema, test [checkout.sql](checkout.sql) on a restored copy before applying it once as the owner. The fresh-install role script does **not** migrate legacy grants or audit tables. Review old login passwords, the previous superuser role, inherited permissions, default grants and custom policies separately before switching an application to the new API.

Built by [Nasib](https://github.com/Nasibyun) · NIT Kurukshetra · [Portfolio](https://nasibyun.vercel.app)
