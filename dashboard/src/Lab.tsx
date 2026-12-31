import { useEffect, useState } from "react";
import { Database, Server, Play, ArrowRight } from "lucide-react";
import { api, type Data } from "./store";
const queries = [
  "Customer lifetime value",
  "Low inventory",
  "Monthly category revenue",
  "Stalled orders",
  "Payment share",
  "Signup cohorts",
  "Category returns",
  "Warehouse utilization",
];
type Plan = {
  median_ms: number;
  samples_ms: number[];
  plan: Record<string, unknown>;
};
type Result = { before: Plan; after: Plan; sql: string };
export function Lab({ page, data }: { page: number; data: Data }) {
  const [plans, set] = useState<Result[]>([]),
    [q, choose] = useState(0),
    [buyers, buy] = useState(100),
    [stock, units] = useState(10),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const [results, show] = useState<boolean[]>([]),
    [after, flip] = useState(false),
    [progress, advance] = useState(0);
  useEffect(() => {
    if (page === 5)
      fetch("/plans.json")
        .then((r) => r.json())
        .then(set)
        .catch(() => fail("Unable to load the recorded plans."));
  }, [page]);
  useEffect(() => {
    if (progress >= results.length) return;
    const t = setTimeout(
      () =>
        advance(
          Math.min(results.length, progress + Math.ceil(results.length / 35)),
        ),
      30,
    );
    return () => clearTimeout(t);
  }, [progress, results]);
  async function run() {
    wait(true);
    fail("");
    show([]);
    advance(0);
    try {
      if (data.live) show((await api("race", { buyers, stock })).results);
      else {
        const tickets = Array.from({ length: buyers }, (_, i) => i);
        for (let i = buyers - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [tickets[i], tickets[j]] = [tickets[j], tickets[i]];
        }
        let left = stock;
        const output = Array<boolean>(buyers).fill(false);
        for (const t of tickets)
          if (left > 0) {
            output[t] = true;
            left--;
          }
        show(output);
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const wins = results.slice(0, progress).filter(Boolean).length;
  const r = data.replica;
  if (page === 6)
    return (
      <section className="card pad">
        <h2>Streaming replication</h2>
        <p>
          {data.live
            ? "PostgreSQL · updated every five seconds"
            : "Recorded test snapshot · PostgreSQL 16.2 · 2,000 synthetic orders"}
        </p>
        <div className="nodes">
          <div>
            <Server />
            <h3>Primary</h3>
            <p>Read / write</p>
            <code>{r?.lsn || "0/3708940"}</code>
          </div>
          <span>
            WAL <ArrowRight />
          </span>
          <div>
            <Database />
            <h3>Standby</h3>
            <p>{r?.state || "Read only"}</p>
            <code>{r ? r.replay || "Unavailable" : "0/3708940"}</code>
          </div>
        </div>
        <h3>
          Replay lag ·{" "}
          {r ? (r.replay ? r.lag + " bytes" : "unknown") : "0 bytes"}
        </h3>
        <p>
          {r
            ? r.clients + " primary connections"
            : "The standby replayed the primary log and rejected a write with SQLSTATE 25006. Run the Docker profile to monitor live replication."}
        </p>
      </section>
    );
  if (page === 5) {
    const plan = plans[q],
      side = plan?.[after ? "after" : "before"];
    return (
      <section className="card pad">
        <h2>Query plans</h2>
        <p>Recorded on 12,000 orders · median of five warm runs</p>
        <select
          aria-label="Query"
          value={q}
          onChange={(e) => choose(+e.target.value)}
        >
          {queries.map((name, i) => (
            <option key={name} value={i}>
              {name}
            </option>
          ))}
        </select>
        {plan ? (
          <>
            <pre>{plan.sql}</pre>
            <div className="flex wrap">
              {[false, true].map((b) => (
                <button
                  key={String(b)}
                  onClick={() => flip(b)}
                  className={"btn " + (b === after ? "primary" : "")}
                >
                  {b ? "With indexes" : "Baseline"} ·{" "}
                  {plan[b ? "after" : "before"].median_ms} ms
                </button>
              ))}
            </div>
            <p>{side.samples_ms.join(" / ")} ms</p>
            <details>
              <summary>
                EXPLAIN ANALYZE · {String(side.plan["Node Type"])}
              </summary>
              <pre>{JSON.stringify(side.plan, null, 2)}</pre>
            </details>
          </>
        ) : (
          <p>{error || "Loading benchmark…"}</p>
        )}
      </section>
    );
  }
  return (
    <div className="grid">
      <section className="card pad">
        <h2>Flash sale</h2>
        <p>
          {data.live
            ? "Isolated PostgreSQL checkout · 16 parallel workers"
            : "Browser simulation · shuffled buyers compete for one unit each"}
        </p>
        <label>
          Buyers · {buyers}
          <input
            type="range"
            min={2}
            max={100}
            value={buyers}
            disabled={busy}
            onChange={(e) => {
              buy(+e.target.value);
              show([]);
              advance(0);
            }}
          />
        </label>
        <label>
          Available units · {stock}
          <input
            type="range"
            min={1}
            max={50}
            value={stock}
            disabled={busy}
            onChange={(e) => {
              units(+e.target.value);
              show([]);
              advance(0);
            }}
          />
        </label>
        <button
          className="btn primary"
          disabled={busy || progress < results.length}
          onClick={run}
        >
          <Play />
          {busy ? "Running…" : "Run simulation"}
        </button>
        <p>{error}</p>
      </section>
      <section className="card pad">
        <h2>Checkout results</h2>
        <div className="tickets">
          {Array.from({ length: buyers }, (_, i) => (
            <span
              key={i}
              className={
                i < progress ? (results[i] ? "success" : "failed") : ""
              }
              title={"Buyer " + (i + 1)}
            />
          ))}
        </div>
        <p>
          {wins} purchased · {progress - wins} sold out
        </p>
        <h3>{stock - wins} units remaining</h3>
      </section>
    </div>
  );
}
