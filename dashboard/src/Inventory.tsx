import { useState } from "react";
import {
  Expand,
  Search,
  Plus,
  Download,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import { products, image, money, csv } from "./store";

const categories = Array.from(new Set(products.map((p) => p[1]))).sort();
const size = 12;
const availability = (q: number) =>
  q === 0 ? "Sold out" : q < 20 ? "Low stock" : "In stock";

export function Inventory({
  stock,
  choose,
  preview,
}: {
  stock: number[];
  choose: (i: number) => void;
  preview: (i: number, selection: number[]) => void;
}) {
  const [search, find] = useState("");
  const [category, select] = useState("");
  const [status, filter] = useState("");
  const [sort, order] = useState("");
  const [page, show] = useState(0);
  const reset = () => {
    find("");
    select("");
    filter("");
    order("");
    show(0);
  };
  const rows = products
    .map(([name, group, price], i) => ({
      name,
      group,
      price,
      i,
      q: stock[i],
      sku: "S" + (i + 1),
    }))
    .filter(
      (p) =>
        p.q !== undefined &&
        (!category || category === p.group) &&
        (!status || status === availability(p.q)) &&
        search
          .trim()
          .toLowerCase()
          .split(/\s+/)
          .every(
            (word) =>
              (p.name + " " + p.group).toLowerCase().includes(word) ||
              p.sku.toLowerCase() === word,
          ),
    )
    .sort((a, b) =>
      sort === "low"
        ? a.price - b.price
        : sort === "high"
          ? b.price - a.price
          : sort === "stock"
            ? a.q - b.q
            : sort === "name"
              ? a.name.localeCompare(b.name)
              : a.i - b.i,
    );
  const pages = Math.ceil(rows.length / size);
  const current = Math.max(0, Math.min(page, pages - 1));
  const move = (n: number) => {
    show(n);
    window.scrollTo(0, 0);
  };
  const exportList = () =>
    csv(
      [
        [
          "SKU",
          "Product",
          "Category",
          "Price INR",
          "Units available",
          "Availability",
        ],
        ...rows.map((p) => [
          p.sku,
          p.name,
          p.group,
          p.price,
          p.q,
          availability(p.q),
        ]),
      ],
      "strata-inventory",
    );
  return (
    <>
      <div className="filters">
        <label className="input">
          <Search />
          <input
            aria-label="Search inventory"
            placeholder="Search products or SKU"
            value={search}
            onChange={(e) => {
              find(e.target.value);
              show(0);
            }}
          />
          {search && (
            <button
              aria-label="Clear search"
              onClick={() => {
                find("");
                show(0);
              }}
            >
              <X />
            </button>
          )}
        </label>
        <select
          aria-label="Category"
          value={category}
          onChange={(e) => {
            select(e.target.value);
            show(0);
          }}
        >
          <option value="">All categories</option>
          {categories.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select
          aria-label="Availability"
          value={status}
          onChange={(e) => {
            filter(e.target.value);
            show(0);
          }}
        >
          <option value="">All stock</option>
          {["In stock", "Low stock", "Sold out"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select
          aria-label="Sort products"
          value={sort}
          onChange={(e) => {
            order(e.target.value);
            show(0);
          }}
        >
          <option value="">Featured</option>
          <option value="name">Name A–Z</option>
          <option value="low">Price ↑</option>
          <option value="high">Price ↓</option>
          <option value="stock">Lowest stock</option>
        </select>
      </div>
      <div className="row results">
        <div className="flex">
          <strong aria-live="polite">
            {rows.length} product{rows.length === 1 ? "" : "s"}
          </strong>
          {(category || status || search || sort) && (
            <button className="link" onClick={reset}>
              Clear filters
            </button>
          )}
        </div>
        <button className="link" disabled={!rows.length} onClick={exportList}>
          <Download />
          Export CSV
        </button>
      </div>
      {rows.length === 0 && (
        <section className="card empty">
          <h2>No products found</h2>
          <p>Try another search or clear the filters.</p>
        </section>
      )}
      <div className="catalog">
        {rows.slice(current * size, (current + 1) * size).map((p, position) => (
          <section
            className={"card piece" + (!p.q ? " depleted" : "")}
            key={p.i}
            style={{ animationDelay: position * 35 + "ms" }}
          >
            <button
              className="photo"
              aria-label={"Preview " + p.name}
              onClick={() =>
                preview(
                  p.i,
                  rows.map((row) => row.i),
                )
              }
            >
              <img
                src={image(p.i)}
                alt={p.name}
                loading={position < 4 ? "eager" : "lazy"}
                decoding="async"
              />
              <span className="magnify">
                <Expand />
              </span>
              {p.q < 20 && (
                <span className={"badge " + (!p.q ? "Cancelled" : "")}>
                  {availability(p.q)}
                </span>
              )}
            </button>
            <div className="row">
              <small>{p.group}</small>
              <small>{p.sku}</small>
            </div>
            <h2>{p.name}</h2>
            <div className="row price">
              <strong>{money(p.price)}</strong>
              <small>{p.q} available</small>
            </div>
            <button disabled={!p.q} className="btn" onClick={() => choose(p.i)}>
              {p.q ? (
                <>
                  <Plus /> New order
                </>
              ) : (
                "Sold out"
              )}
            </button>
          </section>
        ))}
      </div>
      {pages > 1 && (
        <div className="pagination flex">
          <button
            className="btn"
            aria-label="Previous page"
            disabled={current === 0}
            onClick={() => move(current - 1)}
          >
            <ChevronLeft />
          </button>
          {Array.from({ length: pages }, (_, n) => (
            <button
              key={n}
              aria-current={n === current ? "page" : undefined}
              onClick={() => move(n)}
              className={"btn " + (current === n ? "primary" : "")}
            >
              {n + 1}
            </button>
          ))}
          <button
            aria-label="Next page"
            disabled={current === pages - 1}
            className="btn"
            onClick={() => move(current + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </>
  );
}
