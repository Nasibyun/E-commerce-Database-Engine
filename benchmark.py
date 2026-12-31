"""Measure all eight queries with temporary index changes in a disposable lab."""
import json
import os
import re
from pathlib import Path
from statistics import median

import psycopg2


def measure(cur, query):
    explain = "EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) " + query
    cur.execute(explain)  # warm-up
    samples = []
    for _ in range(5):
        cur.execute(explain)
        samples.append(cur.fetchone()[0][0])
    times = [p["Execution Time"] for p in samples]
    return {"median_ms": median(times), "samples_ms": times,
            "plan": samples[times.index(median(times))]["Plan"]}


def main():
    source = Path(__file__).with_name("optimization_queries.sql").read_text()
    queries = re.findall(r"^EXPLAIN ANALYZE\s+([^;]+);", source, re.M)
    indexes = re.findall(r"^CREATE INDEX IF NOT EXISTS [^;]+;", source, re.M)
    if len(queries) != 8 or not indexes:
        raise RuntimeError("Unexpected optimization_queries.sql format")
    db = psycopg2.connect(os.getenv("DATABASE_URL", ""))
    try:
        cur = db.cursor()
        cur.execute("SET LOCAL lock_timeout = '2s'")
        cur.execute("SET LOCAL statement_timeout = '120s'")
        cur.execute("SELECT count(*) FROM orders")
        count = cur.fetchone()[0]
        if not count:
            raise RuntimeError("Generate orders before benchmarking")
        for index in indexes:
            cur.execute("SELECT to_regclass(%s)", (index.split()[5],))
            if cur.fetchone()[0]:
                raise RuntimeError("Use a fresh lab without the candidate indexes")
        report = {"orders": count, "server": db.server_version}
        report["before"] = [measure(cur, q) for q in queries]
        for index in indexes:
            cur.execute(index)
        report["after"] = [measure(cur, q) for q in queries]
        print(json.dumps(report, indent=2))
    finally:
        db.rollback()  # release locks and discard all candidate indexes
        db.close()


if __name__ == "__main__":
    main()
