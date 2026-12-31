import { Gallery, Counter } from "./Gallery";
import { Inventory } from "./Inventory";
import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  ShoppingBag,
  Boxes,
  Activity,
  Terminal,
  Database,
  ScrollText,
  PanelLeft,
  ChevronRight,
  ChevronDown,
  Bell,
  CalendarDays,
  Download,
  ArrowUpRight,
  ArrowDownRight,
  ArrowRight,
  IndianRupee,
  Package,
  Plus,
  Search,
  X,
  Layers,
  GitBranch,
  CircleHelp,
  RotateCcw,
  ReceiptText,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Line,
  ComposedChart,
} from "recharts";
import {
  day,
  fmt,
  timeOf,
  money,
  products,
  names,
  paths,
  image,
  key,
  load,
  api,
  csv,
  randomKey,
  sample,
  type Data,
  type Order,
} from "./store";
import { Lab } from "./Lab";
import sources from "./sources.json";
import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/manrope/index.css";
import "./style.css";
const pages = [
  "Overview",
  "Orders",
  "Inventory",
  "Concurrency",
  "Transactions",
  "Query playground",
  "Replication",
  "Audit logs",
];
const icons = [
  LayoutDashboard,
  ShoppingBag,
  Boxes,
  Activity,
  GitBranch,
  Terminal,
  Database,
  ScrollText,
];
const captions = [
  "Monitor your store and database performance.",
  "Inspect purchases and manage fulfillment.",
  "Track available units across the catalog.",
  "Test what happens when buyers compete for limited stock.",
  "Place an order and inspect each database operation.",
  "Compare execution plans measured on PostgreSQL 16.2.",
  "Check WAL replay and connections to the primary.",
  "Review the latest order changes, newest first.",
];
const palette = ["#642444", "#9d617e", "#46213b", "#af7291"];
const label = (v: number) =>
  v >= 10000000
    ? (v / 10000000).toFixed(1) + "Cr"
    : v >= 100000
      ? (v / 100000).toFixed(1) + "L"
      : v >= 1000
        ? Math.round(v / 1000) + "k"
        : Math.round(v);
function Spark({ values, i }: { values: number[]; i: number }) {
  return (
    <div className="spark">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={values.map((y) => ({ y }))}
          margin={{ top: 4, left: 1, right: 2, bottom: 1 }}
        >
          <defs>
            <linearGradient id={"s" + i} x1="0" x2="0" y1="0" y2="1">
              <stop stopColor={palette[i]} stopOpacity=".22" />
              <stop offset="1" stopColor={palette[i]} stopOpacity="0" />
            </linearGradient>
          </defs>
          <YAxis hide domain={["dataMin", "dataMax"]} />
          <Area
            dataKey="y"
            isAnimationActive={false}
            type="monotone"
            strokeWidth={1.8}
            stroke={palette[i]}
            fill={"url(#s" + i + ")"}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
function App() {
  const [gallery, openGallery] = useState<{
    first: number;
    list: number[];
  } | null>(null);
  const preview = (first: number, list = products.map((_, i) => i)) => {
    show("");
    openGallery({ first, list });
  };
  const [page, setPage] = useState(
    Math.max(0, pages.indexOf(decodeURIComponent(location.hash.slice(1)))),
  );
  const [data, set] = useState<Data>(load),
    [conn, connect] = useState("Sandbox"),
    [open, toggle] = useState(false),
    [compact, collapse] = useState(false);
  const [range, setRange] = useState(30),
    [modal, show] = useState(""),
    [selected, select] = useState(0),
    [metric, chart] = useState(0),
    [notice, tell] = useState(""),
    [busy, wait] = useState(false);
  const [filter, filterBy] = useState("All"),
    [search, find] = useState(""),
    [offset, skip] = useState(0),
    [item, pick] = useState(0),
    [qty, count] = useState(1),
    [customer, buy] = useState(0);
  const [trace, log] = useState<string[]>([]),
    request = useRef(randomKey());
  const [read, mark] = useState(Number(localStorage.getItem("read")) || 0);
  const go = (i: number) => {
    location.hash = pages[i];
    setPage(i);
    toggle(false);
    show("");
    find("");
    filterBy("All");
    skip(0);
    window.scrollTo(0, 0);
  };
  useEffect(() => {
    const hash = () => {
      setPage(
        Math.max(0, pages.indexOf(decodeURIComponent(location.hash.slice(1)))),
      );
      show("");
      openGallery(null);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        show("");
        toggle(false);
      }
    };
    window.addEventListener("hashchange", hash);
    window.addEventListener("keydown", esc);
    if (import.meta.env.VITE_ENGINE === "postgres") {
      connect("Connecting");
      const ws = new WebSocket(
        location.origin.replace(/^http/, "ws") + "/api/feed",
      );
      ws.onmessage = (e) => {
        const d = JSON.parse(e.data);
        d.orders.forEach((o: any) => (o.buyer = names[o.buyer]));
        set(d);
        connect("PostgreSQL");
      };
      ws.onclose = () => connect("Disconnected");
      return () => ws.close();
    }
  }, []);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => tell(""), 3500);
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    request.current = randomKey();
  }, [item, qty, customer]);
  const update = (d: Data) => {
    if (!d.live) localStorage.setItem(key, JSON.stringify(d));
    set(d);
  };
  const change = async (status = "Placed", order?: Order) => {
    if (busy) return;
    wait(true);
    try {
      if (conn !== "Sandbox" && !data.live)
        throw Error("Waiting for PostgreSQL");
      const p = order?.product ?? item,
        q = order?.quantity ?? qty;
      const delta = status === "Cancelled" ? q : order ? 0 : -q;
      if (!Number.isInteger(q) || q < 1 || q > 500)
        throw Error("Enter a quantity between 1 and 500");
      let id = order?.id ?? data.orders[0].id + 1;
      if (data.live) {
        const result = await api(
          "orders",
          order
            ? { id, status }
            : { product: p, quantity: q, customer, key: request.current },
        );
        id = result.id;
        result.data.orders.forEach((o: any) => (o.buyer = names[o.buyer]));
        update(result.data);
      } else {
        const d = load();
        if (
          order &&
          !paths[d.orders.find((o) => o.id === id)!.status].includes(status)
        )
          throw Error("Order has changed. Refresh and retry.");
        if (d.stock[p] + delta < 0) throw Error("Insufficient stock");
        d.stock[p] += delta;
        if (order) d.orders.find((o) => o.id === id)!.status = status;
        else {
          id = d.orders[0].id + 1;
          d.orders.unshift({
            id,
            product: p,
            buyer: names[customer],
            quantity: q,
            total: products[p][2] * q,
            time: Date.now(),
            status,
          });
        }
        d.events.unshift({
          id,
          time: Date.now(),
          status,
          detail: q + " × " + products[p][0],
        });
        update(d);
      }
      request.current = randomKey();
      log([
        "BEGIN",
        order ? "Lock order #" + id : "Validate cart and lock inventory",
        delta ? "Update stock by " + delta : "Validate fulfillment state",
        "Record #" + id + " · " + status,
        "COMMIT",
      ]);
      tell("Order #" + id + " · " + status);
      select(id);
      show("");
    } catch (e) {
      tell((e as Error).message);
      log(["BEGIN", (e as Error).message, "ROLLBACK"]);
    } finally {
      wait(false);
    }
  };
  const end = Date.now();
  const recent = data.orders.filter((o) => o.time > end - day * range);
  const old = data.orders.filter(
    (o) => o.time <= end - day * range && o.time > end - day * range * 2,
  );
  const stats = (rows: Order[]) => {
    let total = 0,
      active = 0,
      units = 0;
    for (const o of rows)
      if (o.status !== "Cancelled") {
        total += o.total;
        active++;
        units += o.quantity;
      }
    return [total, rows.length, active ? Math.round(total / active) : 0, units];
  };
  const values = stats(recent),
    prev = stats(old);
  const days = Array.from({ length: range }, (_, i) => {
    const t = end - day * (range - i - 1);
    const current = stats(
        recent.filter((o) => o.time > t - day && o.time <= t),
      ),
      previous = stats(
        old.filter(
          (o) => o.time > t - (range + 1) * day && o.time <= t - range * day,
        ),
      );
    return {
      x: fmt(t),
      current,
      previous,
      now: current[metric],
      prior: previous[metric],
    };
  });
  const metrics = [
    "Total revenue",
    "Total orders",
    "Avg. order value",
    "Units sold",
  ];
  const amount = (i: number, n: number) =>
    i % 2 === 0 ? money(n) : n.toLocaleString("en-IN");
  const productRows = products
    .map(([name, category, price], i) => {
      const sales = stats(recent.filter((o) => o.product === i));
      return { name, category, price, i, sales: sales[0], units: sales[3] };
    })
    .sort((a, b) => b.sales - a.sales);
  const rows = (page === 0 ? recent : data.orders).filter(
    (o) =>
      (page === 0 || filter === "All" || filter === o.status) &&
      (page === 0 ||
        [o.buyer, products[o.product][0], "#" + o.id]
          .join(" ")
          .toLowerCase()
          .includes(search.toLowerCase())),
  );
  const exportRows = () =>
    csv(
      [
        [
          "Order",
          "Customer",
          "Product",
          "Quantity",
          "Amount INR",
          "Status",
          "Time",
        ],
        ...rows.map((o) => [
          o.id,
          o.buyer,
          products[o.product][0],
          o.quantity,
          o.total,
          o.status,
          new Date(o.time).toISOString(),
        ]),
      ],
      "strata-orders",
    );
  const detail = data.orders.find((o) => o.id === selected);
  const order = (o: Order) => {
    select(o.id);
    show("Order details");
  };
  const choose = (i: number) => {
    pick(i);
    count(1);
    log([]);
    go(4);
  };
  const orderTable = (
    <section className="card table">
      <div className="row">
        <h2>{page === 0 ? "Recent orders" : "Orders (" + rows.length + ")"}</h2>
        {page === 0 ? (
          <button className="link" onClick={() => go(1)}>
            View all <ArrowRight />
          </button>
        ) : (
          <button className="btn" onClick={exportRows}>
            <Download />
            Export
          </button>
        )}
      </div>
      {page === 1 && (
        <div className="row tools">
          <label className="input">
            <Search />
            <input
              placeholder="Search orders, products, customers"
              value={search}
              onChange={(e) => {
                find(e.target.value);
                skip(0);
              }}
            />
          </label>
          <select
            aria-label="Order status"
            value={filter}
            onChange={(e) => {
              filterBy(e.target.value);
              skip(0);
            }}
          >
            {["All", ...Object.keys(paths)].map((s) => (
              <option key={s} value={s}>
                {s === "All" ? "All statuses" : s}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {[
                "Order ID",
                "Customer",
                "Product",
                "Amount",
                "Status",
                "Date",
                "",
              ].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(page ? offset : 0, page ? offset + 10 : 5).map((o) => (
              <tr key={o.id} onClick={() => order(o)}>
                <td>
                  <button className="link">#{o.id}</button>
                </td>
                <td>{o.buyer}</td>
                <td>
                  <div className="flex">
                    <img src={image(o.product)} />
                    {products[o.product][0]}
                  </div>
                </td>
                <td>{money(o.total)}</td>
                <td>
                  <span className={"badge " + o.status}>{o.status}</span>
                </td>
                <td>
                  {fmt(o.time)}, {timeOf(o.time)}
                </td>
                <td>
                  <ChevronRight />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p className="empty">No orders match your search.</p>}
      {page === 1 && (
        <div className="row tools">
          <button
            className="btn"
            disabled={!offset}
            onClick={() => skip(offset - 10)}
          >
            Previous
          </button>
          <small>
            Page {1 + offset / 10} of {Math.max(1, Math.ceil(rows.length / 10))}
          </small>
          <button
            className="btn"
            disabled={offset + 10 >= rows.length}
            onClick={() => skip(offset + 10)}
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
  return (
    <div className={(open ? "open " : "") + (compact ? "compact" : "")}>
      {open && <div className="veil mobile" onClick={() => toggle(false)} />}
      <aside>
        <button className="logo" onClick={() => go(0)}>
          <Layers strokeWidth={2.6} />
          StrataDB
        </button>
        <nav>
          {pages.map((name, i) => {
            const Icon = icons[i];
            return (
              <React.Fragment key={name}>
                {[0, 3, 6].includes(i) && (
                  <h4>
                    {i === 0
                      ? "Workspace"
                      : i === 3
                        ? "Database lab"
                        : "Monitoring"}
                  </h4>
                )}
                <button
                  className={page === i ? "active" : ""}
                  onClick={() => go(i)}
                >
                  <Icon />
                  {name}
                </button>
              </React.Fragment>
            );
          })}
        </nav>
        <div className="below">
          <button onClick={() => show("About StrataDB")}>
            <CircleHelp />
            Help & resources
          </button>
          <button
            className="profile"
            onClick={() => show("Workspace settings")}
          >
            <b className="avatar">N</b>
            <span>
              Nasib<small>Workspace admin</small>
            </span>
            <ChevronDown />
          </button>
        </div>
      </aside>
      <main>
        <header>
          <div className="flex">
            <button
              aria-label="Toggle sidebar"
              onClick={() =>
                innerWidth <= 900 ? toggle(!open) : collapse(!compact)
              }
            >
              <PanelLeft />
            </button>
            <i />
            <span className="crumb">Workspace</span>
            <ChevronRight className="crumb" />
            <strong>{pages[page]}</strong>
          </div>
          <div className="flex">
            <button className="mode" onClick={() => show("Workspace settings")}>
              <em />
              {conn}
            </button>
            <i />
            <button
              className="bell"
              aria-label="Notifications"
              onClick={() => {
                show("Notifications");
                mark(end);
                localStorage.setItem("read", String(end));
              }}
            >
              <Bell />
              {data.events[0]?.time > read && <b />}
            </button>
          </div>
        </header>
        <article key={page} className={page === 0 ? "overview" : ""}>
          <div className="row heading">
            <div>
              <h1>{pages[page]}</h1>
              <p>{captions[page]}</p>
            </div>
            {page === 0 ? (
              <div className="flex actions">
                <label className="btn select">
                  <CalendarDays />
                  Last {range} days <ChevronDown />
                  <select
                    aria-label="Date range"
                    value={range}
                    onChange={(e) => setRange(+e.target.value)}
                  >
                    {[7, 14, 30].map((n) => (
                      <option value={n} key={n}>
                        Last {n} days
                      </option>
                    ))}
                  </select>
                </label>
                <button className="btn primary" onClick={exportRows}>
                  <Download />
                  Export
                </button>
              </div>
            ) : page === 1 || page === 2 ? (
              <button className="btn primary" onClick={() => choose(0)}>
                <Plus />
                New order
              </button>
            ) : null}
          </div>
          {page === 0 && (
            <>
              <div className="metrics">
                {metrics.map((m, i) => {
                  const Icon = [IndianRupee, ShoppingBag, ReceiptText, Package][
                      i
                    ],
                    change = prev[i] ? (values[i] / prev[i] - 1) * 100 : 0,
                    Direction = change >= 0 ? ArrowUpRight : ArrowDownRight;
                  return (
                    <button
                      className="card metric"
                      aria-pressed={metric === i}
                      onPointerMove={(e) => {
                        const b = e.currentTarget.getBoundingClientRect();
                        e.currentTarget.style.setProperty(
                          "--x",
                          e.clientX - b.left + "px",
                        );
                        e.currentTarget.style.setProperty(
                          "--y",
                          e.clientY - b.top + "px",
                        );
                      }}
                      key={m}
                      onClick={() => chart(i)}
                    >
                      <div className="flex">
                        <span>
                          <Icon />
                        </span>
                        {m}
                      </div>
                      <h3>
                        <Counter value={values[i]} currency={i % 2 === 0} />
                      </h3>
                      <div className="flex trend">
                        <b className={change < 0 ? "negative" : ""}>
                          <Direction />
                          {Math.abs(change).toFixed(1)}%
                        </b>{" "}
                        vs prev. {range}d
                      </div>
                      {i !== 0 && (
                        <Spark values={days.map((d) => d.current[i])} i={i} />
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="grid">
                <section className="card graph">
                  <div className="row">
                    <h2>
                      {
                        [
                          "Revenue overview",
                          "Order volume",
                          "Average order value",
                          "Units sold",
                        ][metric]
                      }
                    </h2>
                    <label className="btn select mini">
                      {["Revenue", "Orders", "Avg. value", "Units"][metric]}
                      <ChevronDown />
                      <select
                        aria-label="Chart metric"
                        value={metric}
                        onChange={(e) => chart(+e.target.value)}
                      >
                        {metrics.map((m, i) => (
                          <option key={m} value={i}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="legend flex">
                    <span />
                    Current period
                    <span />
                    Previous period
                  </div>
                  <div className="plot" key={metric + "-" + range}>
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart
                        data={days}
                        margin={{ right: 20, top: 10, bottom: 0, left: 0 }}
                      >
                        <defs>
                          <linearGradient id="fill" x1="0" x2="0" y1="0" y2="1">
                            <stop stopColor="#8c385b" stopOpacity=".25" />
                            <stop
                              offset="1"
                              stopColor="#8c385b"
                              stopOpacity=".015"
                            />
                          </linearGradient>
                        </defs>
                        <CartesianGrid
                          vertical={false}
                          strokeDasharray="4 4"
                          stroke="#e9e6ec"
                        />
                        <XAxis
                          dataKey="x"
                          tickLine={false}
                          axisLine={false}
                          minTickGap={22}
                          tickMargin={10}
                          interval="preserveStartEnd"
                        />
                        <YAxis
                          tickLine={false}
                          axisLine={false}
                          tickFormatter={(v) =>
                            (metric % 2 === 0 ? "₹" : "") + label(v)
                          }
                          width={64}
                          tickMargin={9}
                        />
                        <Tooltip
                          formatter={(v, n) => [amount(metric, Number(v)), n]}
                          contentStyle={{ borderRadius: 12, fontSize: 12 }}
                        />
                        <Line
                          name="Previous period"
                          type="monotone"
                          dataKey="prior"
                          stroke="#c6aaba"
                          strokeDasharray="5 5"
                          strokeWidth={2}
                          dot={false}
                          isAnimationActive={false}
                        />
                        <Area
                          name="Current period"
                          type="monotone"
                          dataKey="now"
                          stroke="#732a4c"
                          strokeWidth={2.8}
                          fill="url(#fill)"
                          isAnimationActive={false}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </section>
                <section className="card top">
                  <div className="row">
                    <h2>Top products</h2>
                    <button className="link" onClick={() => go(2)}>
                      View all <ArrowRight />
                    </button>
                  </div>
                  {productRows.slice(0, 5).map((p) => (
                    <button
                      key={p.i}
                      className="product"
                      onClick={() => {
                        preview(
                          p.i,
                          productRows.map((row) => row.i),
                        );
                      }}
                    >
                      <img
                        className={!data.stock[p.i] ? "dull" : ""}
                        src={image(p.i)}
                        alt=""
                      />
                      <span>
                        {p.name}
                        <small>{p.units} sold</small>
                      </span>
                      <b>{money(p.sales)}</b>
                    </button>
                  ))}
                </section>
              </div>
            </>
          )}
          {(page === 1 || page === 0) && orderTable}
          {page === 2 && (
            <Inventory stock={data.stock} choose={choose} preview={preview} />
          )}
          {page === 4 && (
            <div className="grid">
              <section className="card pad">
                <h2>Checkout</h2>
                <label>
                  Customer
                  <select
                    value={customer}
                    onChange={(e) => buy(+e.target.value)}
                  >
                    {names.map((n, i) => (
                      <option value={i} key={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Product
                  <select value={item} onChange={(e) => pick(+e.target.value)}>
                    {products.map(([n], i) => (
                      <option value={i} key={n} disabled={!data.stock[i]}>
                        {n} ·{" "}
                        {data.stock[i] ? money(products[i][2]) : "Sold out"}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Quantity · {data.stock[item]} available
                  <input
                    type="number"
                    min="1"
                    max="500"
                    value={qty || ""}
                    onChange={(e) => count(+e.target.value)}
                  />
                </label>
                <div className="row">
                  <h2>{money(products[item][2] * qty)}</h2>
                  <button
                    className="btn primary"
                    disabled={busy}
                    onClick={() => change()}
                  >
                    Place order <ArrowRight />
                  </button>
                </div>
              </section>
              <section className="card pad">
                <h2>Transaction trace</h2>
                {trace.length ? (
                  trace.map((t, i) => (
                    <p className="step" key={i}>
                      {i + 1}. {t}
                    </p>
                  ))
                ) : (
                  <p>
                    Place an order to follow the stock update and commit. Try
                    ordering more than the available stock to see a rollback.
                  </p>
                )}
                {trace.at(-1) === "COMMIT" && (
                  <button
                    className="link"
                    onClick={() => show("Order details")}
                  >
                    Manage order <ArrowRight />
                  </button>
                )}
              </section>
            </div>
          )}
          {page === 7 && (
            <section className="card pad">
              <div className="row">
                <h2>Order activity</h2>
                <button
                  className="btn"
                  onClick={() =>
                    csv(
                      [
                        ["Time", "Order", "Status", "Details"],
                        ...data.events.map((e) => [
                          new Date(e.time).toISOString(),
                          e.id,
                          e.status,
                          e.detail,
                        ]),
                      ],
                      "strata-log",
                    )
                  }
                >
                  Export
                </button>
              </div>
              {data.events.slice(0, 100).map((e, i) => (
                <button
                  key={i}
                  className="product"
                  onClick={() => {
                    select(e.id);
                    show("Order details");
                  }}
                >
                  <ScrollText />
                  <span>
                    #{e.id} · {e.status}
                    <small>{e.detail}</small>
                  </span>
                  <small>
                    {fmt(e.time)} · {timeOf(e.time)}
                  </small>
                </button>
              ))}
            </section>
          )}
          {[3, 5, 6].includes(page) && (
            <Lab key={page} page={page} data={data} />
          )}
        </article>
      </main>
      {gallery && (
        <Gallery
          {...gallery}
          stock={data.stock}
          close={() => openGallery(null)}
          order={choose}
        />
      )}
      {modal && (
        <div className="veil" onClick={() => show("")}>
          <section
            role="dialog"
            aria-label={modal}
            className="card pad dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="row">
              <h2>{modal}</h2>
              <button aria-label="Close" onClick={() => show("")}>
                <X />
              </button>
            </div>
            {modal === "Order details" && detail && (
              <>
                <div className="product">
                  <img src={image(detail.product)} />
                  <span>
                    #{detail.id} · {detail.buyer}
                    <small>
                      {detail.quantity} × {products[detail.product][0]}
                    </small>
                  </span>
                  <b>{money(detail.total)}</b>
                </div>
                {data.events
                  .filter((e) => e.id === detail.id)
                  .reverse()
                  .map((e, i) => (
                    <p key={i} className="step">
                      {e.status} · {fmt(e.time)} {timeOf(e.time)}
                    </p>
                  ))}
                <div className="flex">
                  {paths[detail.status].map((s) => (
                    <button
                      key={s}
                      disabled={busy}
                      className={"btn " + (s === "Cancelled" ? "" : "primary")}
                      onClick={() => change(s, detail)}
                    >
                      {
                        {
                          Confirmed: "Confirm",
                          Shipped: "Ship",
                          Delivered: "Deliver",
                          Cancelled: "Cancel order",
                        }[s]
                      }
                    </button>
                  ))}
                </div>
              </>
            )}
            {modal === "Notifications" && (
              <>
                {data.stock.map((q, i) =>
                  q < 20 ? (
                    <button
                      className="product"
                      key={i}
                      onClick={() => {
                        preview(i);
                      }}
                    >
                      <Package />
                      {products[i][0]} · {q} left
                    </button>
                  ) : null,
                )}
                {data.events.slice(0, 4).map((e, i) => (
                  <button
                    key={i}
                    className="product"
                    onClick={() => {
                      select(e.id);
                      show("Order details");
                    }}
                  >
                    <ShoppingBag />
                    <span>
                      #{e.id} · {e.status}
                      <small>{e.detail}</small>
                    </span>
                    <ChevronRight />
                  </button>
                ))}
              </>
            )}
            {modal === "Workspace settings" && (
              <>
                <h3>{conn}</h3>
                <p>
                  {data.live
                    ? "Connected to the local PostgreSQL demo database."
                    : conn === "Sandbox"
                      ? "Synthetic orders are saved in this browser. Reset to restore the example store."
                      : "Reload to reconnect to the database."}
                </p>
                {conn === "Sandbox" && (
                  <button
                    className="btn"
                    onClick={() => show("Reset sandbox?")}
                  >
                    <RotateCcw />
                    Reset sandbox
                  </button>
                )}
              </>
            )}
            {modal === "Reset sandbox?" && (
              <>
                <p>Clear your local changes and restore the sample orders?</p>
                <button
                  className="btn primary"
                  onClick={() => {
                    update(sample());
                    go(0);
                  }}
                >
                  Reset sandbox
                </button>
              </>
            )}
            {modal === "About StrataDB" && (
              <>
                <p>
                  StrataDB is a commerce database lab by Nasib. Select any
                  metric to compare periods. Revenue excludes cancellations. In
                  Orders, click an ID to manage fulfillment.
                </p>
                <a
                  href="https://github.com/Nasibyun/E-commerce-Database-Engine/tree/feature/strata-dashboard"
                  target="_blank"
                >
                  Project on GitHub ↗
                </a>
                <h3>Photography credits</h3>
                {sources.map((url, i) => (
                  <p key={i}>
                    <a href={url} target="_blank">
                      {products[i]?.[0] || "Burgundy silk"} ↗
                    </a>
                  </p>
                ))}
              </>
            )}
          </section>
        </div>
      )}
      {notice && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
