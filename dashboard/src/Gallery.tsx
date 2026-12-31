import { useState, useRef, useEffect } from "react";
import { ArrowLeft, ArrowRight, X, Plus } from "lucide-react";
import { image, money, products } from "./store";

export function Counter({
  value,
  currency,
}: {
  value: number;
  currency: boolean;
}) {
  const [current, set] = useState(() =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ? value : 0,
  );
  const last = useRef(current);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      last.current = value;
      set(value);
      return;
    }
    const start = performance.now(),
      from = last.current;
    let frame = 0;
    const animate = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - start) / 760));
      last.current = Math.round(from + (value - from) * (1 - (1 - k) ** 4));
      set(last.current);
      if (k < 1) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  const format = (n: number) =>
    currency ? money(n) : n.toLocaleString("en-IN");
  return (
    <output aria-live="off" aria-label={format(value)}>
      {format(current)}
    </output>
  );
}

type Props = {
  first: number;
  list: number[];
  stock: number[];
  order: (i: number) => void;
  close: () => void;
};
export function Gallery({ first, list, stock, order, close }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [pos, set] = useState(list.indexOf(first));
  const touch = useRef(0);
  const index = list[pos],
    q = stock[index];
  const [name, category, price] = products[index];
  const step = (direction: number) =>
    set((i) => (i + direction + list.length) % list.length);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="gallery-name"
      className="gallery"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      onCancel={close}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") step(-1);
        if (e.key === "ArrowRight") step(1);
      }}
    >
      <div className="viewer">
        <div
          className="stage"
          onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
          onTouchEnd={(e) => {
            const delta = touch.current - e.changedTouches[0].clientX;
            if (Math.abs(delta) > 60) step(Math.sign(delta));
          }}
        >
          <img
            key={index}
            src={image(index)}
            alt={name}
            className={!q ? "dull" : ""}
          />
          <button
            className="circle close"
            aria-label="Close image"
            onClick={close}
          >
            <X />
          </button>
          {list.length > 1 && (
            <>
              <button
                className="circle back"
                aria-label="Previous product"
                onClick={() => step(-1)}
              >
                <ArrowLeft />
              </button>
              <button
                className="circle next"
                aria-label="Next product"
                onClick={() => step(1)}
              >
                <ArrowRight />
              </button>
              <span className="position">
                {pos + 1} / {list.length}
              </span>
            </>
          )}
        </div>
        <div className="row caption">
          <div aria-live="polite">
            <small>
              {category} · S{index + 1}
            </small>
            <h2 id="gallery-name">{name}</h2>
            <p>
              {money(price)} · {q ? q + " available" : "Sold out"}
            </p>
          </div>
          <button
            className="btn primary"
            disabled={!q}
            onClick={() => {
              close();
              order(index);
            }}
          >
            {q ? (
              <>
                <Plus />
                New order
              </>
            ) : (
              "Sold out"
            )}
          </button>
        </div>
      </div>
    </dialog>
  );
}
