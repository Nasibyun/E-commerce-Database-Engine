import catalog from "./catalog.json";
export const products = catalog.map(
  (p) => [p.name, p.category, p.price] as const,
);
const initialStock = () => catalog.map((p) => p.stock);
export const names = [
  "Aarav Sharma",
  "Diya Patel",
  "Kabir Singh",
  "Aanya Rao",
  "Dev Mehta",
  "Neha Verma",
  "Ishaan Kapoor",
  "Zara Ali",
  "Priya Nair",
  "Rohan Joshi",
  "Aditi Shah",
  "Nikhil Jain",
  "Maya Das",
  "Tara Roy",
  "Arjun Malhotra",
  "Vikram Bose",
];
export const paths: Record<string, string[]> = {
  Placed: ["Confirmed", "Cancelled"],
  Confirmed: ["Shipped", "Cancelled"],
  Shipped: ["Delivered"],
  Delivered: [],
  Cancelled: [],
};
export type Order = {
  id: number;
  product: number;
  quantity: number;
  buyer: string;
  status: string;
  time: number;
  total: number;
};
export type Event = {
  time: number;
  id: number;
  status: string;
  detail: string;
};
export type Data = {
  orders: Order[];
  stock: number[];
  events: Event[];
  live?: boolean;
  replica?: {
    state: string;
    lag: number;
    lsn: string;
    replay: string;
    clients: number;
  };
};
export const day = 86400000;
export const fmt = (time: number) =>
  new Date(time).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });
export const money = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
export const timeOf = (n: number) =>
  new Date(n).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  });
export const image = (p: number) => "/products/" + catalog[p].file;
export const randomKey = () => crypto.randomUUID();
export const key = "strata-studio-v1";
export function sample(): Data {
  const orders: Order[] = [],
    events: Event[] = [];
  let seed = 38;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const now = Date.now();
  const counts = [
    9, 12, 16, 14, 22, 17, 13, 18, 20, 27, 25, 16, 18, 23, 21, 18, 16, 21, 28,
    31, 23, 20, 25, 22, 20, 28, 35, 30, 29, 36,
  ];
  for (let d = 59; d >= 0; d--) {
    const n = Math.round(counts[29 - (d % 30)] * (d >= 30 ? 0.84 : 1));
    for (let j = 0; j < n; j++) {
      const id = 14300 + orders.length,
        product = Math.floor(random() * products.length);
      const buyer = names[Math.floor(random() * names.length)],
        quantity = random() > 0.9 ? 2 : 1;
      const time = now - day * d - (n - j) * 90000;
      const status =
        d === 0
          ? [
              "Placed",
              "Shipped",
              "Confirmed",
              "Delivered",
              "Cancelled",
              "Confirmed",
              "Placed",
              "Delivered",
            ][(n - j - 1) % 8]
          : random() < 0.09
            ? "Cancelled"
            : d < 4
              ? "Shipped"
              : "Delivered";
      orders.unshift({
        id,
        product,
        buyer,
        quantity,
        time,
        status,
        total: quantity * products[product][2],
      });
      events.unshift({
        time,
        id,
        status,
        detail: quantity + " × " + products[product][0],
      });
    }
  }
  return { orders, events, stock: initialStock() };
}
export function load(): Data {
  const raw = localStorage.getItem(key);
  if (raw) {
    const saved: Data = JSON.parse(raw);
    if (saved.stock.length < products.length) {
      saved.stock.push(...initialStock().slice(saved.stock.length));
      localStorage.setItem(key, JSON.stringify(saved));
    }
    return saved;
  }
  const data = sample();
  localStorage.setItem(key, JSON.stringify(data));
  return data;
}
export async function api(path: string, payload?: unknown) {
  const res = await fetch(
    "/api/" + path,
    payload
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      : {},
  );
  if (!res.ok) throw Error((await res.json()).detail || "Request failed");
  return res.json();
}
export function csv(rows: (string | number)[][], name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(
      [
        rows
          .map((row) =>
            row
              .map((x) => '"' + String(x).replaceAll('"', '""') + '"')
              .join(","),
          )
          .join("\n"),
      ],
      { type: "text/csv" },
    ),
  );
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
