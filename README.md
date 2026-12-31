# StrataDB

**A concurrency-safe PostgreSQL transaction engine and interactive database engineering laboratory.**

StrataDB explores how real-world database systems handle concurrent transactions, inventory consistency, idempotent requests, query optimization, streaming replication, and disaster recovery.

Built around an e-commerce workload, the project goes beyond traditional CRUD applications to investigate database correctness under contention and failure.

![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791?style=flat-square&logo=postgresql&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?style=flat-square&logo=python&logoColor=white)
![React](https://img.shields.io/badge/React-61DAFB?style=flat-square&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white)

[Interactive Dashboard](dashboard/README.md) ·
[Transaction Engine](checkout.sql) ·
[Concurrency Tests](tests/checkout.py) ·
[Performance Study](case_study.md) ·
[Replication](REPLICATION.md) ·
[Recovery](recovery_plan.md)

---
## Live Demo

Vercel : [https://itstrata.vercel.app/](https://itstrata.vercel.app/)

## Overview

What happens when 16 independent database sessions compete for the last available unit of a product?

Can a checkout request be retried without creating duplicate orders?

Can a failed transaction restore every previous inventory deduction?

StrataDB investigates these problems through transactional SQL, row-level locking, database constraints, reproducible experiments, and an interactive visualization dashboard.

| Engineering Metric | Value |
|---|---:|
| Concurrent database sessions in core experiment | 16 |
| Interactive contention scenario | 100 buyers |
| Query optimization experiments | 8 |
| Original performance study | 600,000 orders |
| Replication strategy | PostgreSQL WAL streaming |
| Transaction isolation | READ COMMITTED |

## Interactive Database Laboratory

The StrataDB dashboard makes database internals observable through interactive experiments.

- **Concurrency Lab** — Explore competing buyers and limited inventory.
- **Transaction Lifecycle** — Observe checkout, retries, fulfillment, and cancellation.
- **Query Performance** — Compare execution plans and indexing strategies.
- **Replication Monitor** — Explore WAL streaming and standby replay.
- **Inventory Consistency** — Understand how transactional locking prevents overselling.

The dashboard uses React, TypeScript, FastAPI, and WebSockets.

It includes a browser sandbox and a local PostgreSQL-backed laboratory.

[Dashboard setup and documentation](dashboard/README.md)

## System Architecture

```mermaid
flowchart TD
    A[React + TypeScript Dashboard]
    A --> B[Browser Sandbox]
    A --> C[FastAPI Backend]
    C --> D[Transaction Engine]
    D --> E[(PostgreSQL Primary)]
    E --> F[WAL Streaming]
    F --> G[(Read Replica)]
    E --> H[Audit and Monitoring]
    E --> I[Backup and Recovery]
```

## Core Engineering Features

### Concurrency-Safe Checkout

Inventory deductions use conditional updates and row-level locking to prevent overselling under concurrent requests.

Products are processed in a consistent order to reduce deadlock risk.

If any item has insufficient inventory, the entire transaction rolls back.

### Idempotent Transactions

A partial unique index on customer identity and request UUID serializes competing submissions.

- Identical requests return the original order ID.
- Reordered carts preserve their identity.
- Conflicting payloads using the same key are rejected.
- Each cart supports 1–100 distinct products.

### Order Lifecycle

Orders follow a controlled state machine.

```mermaid
stateDiagram-v2
    [*] --> PLACED
    PLACED --> CONFIRMED
    CONFIRMED --> SHIPPED
    SHIPPED --> DELIVERED
    PLACED --> CANCELLED
    CONFIRMED --> CANCELLED
```

Cancellation restores reserved inventory exactly once.

Repeated status updates are harmless, and invalid state transitions are rejected.

### Streaming Replication

A PostgreSQL standby receives and replays WAL records from the primary database.

The replication tests verify replay consistency and rejection of write operations on the standby.

### Security and Auditing

- Role-based access control
- Restricted application permissions
- Read-only analytical access
- Transaction and fulfillment audit records
- Separation of application and administrative privileges

### Backup and Recovery

Database recovery is validated through dump-and-restore experiments that compare six tables between the original and restored databases.

## Transaction Execution

```mermaid
flowchart TD
    A[Checkout Request] --> B[Validate and Normalize Cart]
    B --> C{Existing Request Key?}

    C -->|Yes| D{Matching Payload?}
    D -->|Yes| E[Return Existing Order]
    D -->|No| F[Reject Request]

    C -->|No| G[Read Prices and Lock Inventory]
    G --> H{Sufficient Stock?}
    H -->|No| I[Rollback Transaction]
    H -->|Yes| J[Deduct Inventory]
    J --> K[Persist Order and Line Items]
    K --> L[Commit Transaction]
```

The checkout engine uses PostgreSQL transactions as the source of correctness rather than relying exclusively on application-level validation.

## Performance Engineering

StrataDB evaluates eight analytical queries using execution plans, buffer statistics, and candidate indexes.

The following results were recorded on PostgreSQL 16.2 using 12,000 orders and 24,497 order lines.

| Query | Baseline | Indexed | Change |
|---|---:|---:|---:|
| Customer lifetime value | 9.716 ms | 6.836 ms | -29.6% |
| Low inventory | 0.814 ms | 0.389 ms | -52.2% |
| Monthly category revenue | 25.561 ms | 38.024 ms | +48.8% |
| Stalled orders | 4.085 ms | 3.636 ms | -11.0% |
| Payment share | 3.280 ms | 5.137 ms | +56.6% |
| Signup cohorts | 15.796 ms | 16.047 ms | +1.6% |
| Category returns | 56.773 ms | 55.120 ms | -2.9% |
| Warehouse utilization | 0.997 ms | 0.905 ms | -9.2% |

Negative percentages indicate reduced execution time.

Each query is warmed once and measured across five executions. The median execution plan is recorded with buffer statistics.

Three queries became slower after indexing, demonstrating that additional indexes do not automatically improve database performance.

Results depend on workload distribution, cache state, contention, and query planner decisions.

[Detailed performance study](case_study.md) ·
[Benchmark implementation](benchmark.py) ·
[Monitoring queries](monitoring_queries.sql)

## Getting Started

### Prerequisites

- Docker and Docker Compose
- Python 3.12
- PostgreSQL 16 client tools
- Node.js and npm for the dashboard

### 1. Clone the repository

```bash
git clone https://github.com/Nasibyun/StrataDB.git
cd StrataDB
```

### 2. Configure the environment

```bash
cp .env.example .env
```

Set distinct, random values for `POSTGRES_PASSWORD` and
`REPLICATION_PASSWORD`.

Keep the default database and user when following the examples below.

### 3. Start the database infrastructure

```bash
docker compose up -d --wait
```

### 4. Execute the checkout demonstration

```bash
docker compose exec -T db psql -X -U postgres \
  -d ecommerce_dba -v ON_ERROR_STOP=1 -f - < demo.sql
```

For PowerShell:

```powershell
Get-Content demo.sql | docker compose exec -T db psql -X -U postgres -d ecommerce_dba -v ON_ERROR_STOP=1
```

The demonstration purchases two notebooks priced at ₹149.50 each, retries the request, and cancels the order.

| Operation | Inventory |
|---|---:|
| Initial stock | 2 |
| Successful checkout | 0 |
| Duplicate request | 0 |
| Cancellation | 2 |

Both checkout requests return the same order ID.

The demonstration rolls back its rows after execution, although sequence numbers continue to advance.

### 5. Start the dashboard

```bash
cd dashboard
npm install
npm run dev
```

For backend configuration and the PostgreSQL-backed laboratory, refer to the [dashboard documentation](dashboard/README.md).

## Testing and Validation

The integration suite covers:

- Concurrent checkout requests
- Inventory consistency
- Duplicate request handling
- Transaction rollback
- Invalid inputs
- Order state transitions
- Application permissions
- Audit records
- Backup and restore consistency
- WAL replay and standby write protection

Configure the PostgreSQL connection:

```bash
export PGHOST=127.0.0.1
export PGPORT=5432
export PGUSER=postgres
export PGDATABASE=ecommerce_dba
```

Set `PGPASSWORD` to the primary database password and leave
`DATABASE_URL` unset.

```bash
python -m pip install -r requirements.txt

tests/run.sh
tests/replication.sh
```

Run these tests against a disposable laboratory cluster with administrative access.

[Continuous Integration](.github/workflows/postgres.yml)

## Reproduce the Benchmarks

Run against a fresh primary database.

```bash
python generate_data.py \
  --customers 1000 \
  --products 150 \
  --orders 12000
```

```bash
psql -X -v ON_ERROR_STOP=1 \
  -f tests/invariants.sql \
  -c "VACUUM ANALYZE"
```

```bash
python benchmark.py > plans.json
```

The benchmark rolls back candidate indexes after measurement.

Running `optimization_queries.sql` directly retains the indexes.

Use an isolated database because index creation can block writers.

## Repository Guide

| Component | Purpose |
|---|---|
| `checkout.sql` | Transaction and fulfillment engine |
| `demo.sql` | Reproducible checkout demonstration |
| `dashboard/` | Interactive database laboratory |
| `tests/` | Integration and concurrency validation |
| `generate_data.py` | Synthetic workload generation |
| `benchmark.py` | Query performance measurement |
| `optimization_queries.sql` | Candidate indexing strategies |
| `monitoring_queries.sql` | Database observability |
| `REPLICATION.md` | Streaming replication documentation |
| `recovery_plan.md` | Backup and recovery procedures |
| `case_study.md` | Performance engineering study |

## Design Decisions and Limitations

StrataDB intentionally focuses on database correctness,
concurrency control, and performance engineering.

- Checkout reserves inventory from one warehouse per order.
- Payment settlement and refunds are outside the live checkout path.
- Customer authentication is delegated to the application layer.
- Automatic failover is not implemented.
- Historical imports do not reserve current inventory.
- Historical orders without reservation metadata cannot release stock.

Docker initialization requires an empty data directory.

For existing installations, preserve existing volumes and validate
schema changes on a restored database before migration. Review
legacy grants, roles, audit tables, and security policies separately.

## Author

**Nasib**

B.Tech Information Technology · NIT Kurukshetra

[GitHub](https://github.com/Nasibyun) ·
[Portfolio](https://nasibyun.vercel.app) ·
[LinkedIn](https://www.linkedin.com/in/nasibyun/)

---

*Exploring database correctness, concurrency, and performance through reproducible engineering experiments.*
