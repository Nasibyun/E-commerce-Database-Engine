"""Loopback-only lab. Run one ASGI worker against the disposable fixture."""

import asyncio
from contextlib import asynccontextmanager
import json
import threading
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager, closing
from typing import Literal
from uuid import UUID, uuid4
from pathlib import Path

import psycopg2 as pg
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.middleware.trustedhost import TrustedHostMiddleware

CATALOG = json.loads((Path(__file__).parent / "src/catalog.json").read_text())


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Never map old warehouse rows to a replacement catalog.
    with session() as c:
        c.execute(
            "SELECT product_id,product_name,unit_price FROM products ORDER BY product_id"
        )
        expected = [(i, p["name"], p["price"]) for i, p in enumerate(CATALOG, 1)]
        if c.fetchall() != expected:
            raise RuntimeError(
                "Catalog mismatch. Start a fresh strata-studio lab as shown in dashboard/README.md."
            )
    yield


app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)
app.add_middleware(
    TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"]
)
sale = threading.Lock()


@app.middleware("http")
async def local_only(request: Request, call_next):
    if request.method == "POST" and (
        request.headers.get("content-type") != "application/json"
        or request.headers.get("sec-fetch-site", "same-origin") != "same-origin"
    ):
        return JSONResponse({"detail": "Same-origin JSON required"}, status_code=403)
    return await call_next(request)


@contextmanager
def session():
    with closing(
        pg.connect(
            "", connect_timeout=4, options="-c statement_timeout=8000 -c timezone=UTC"
        )
    ) as db:
        with db, db.cursor() as cur:
            yield cur


def snapshot():
    with session() as c:
        c.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
        c.execute("""SELECT o.order_id,i.product_id-1,i.quantity,o.customer_id-1,
                     initcap(o.status),extract(epoch from o.order_date)*1000,o.total_amount
                     FROM orders o JOIN order_items i USING(order_id)
                     WHERE warehouse_id=1 ORDER BY order_date DESC,o.order_id DESC""")
        orders = [
            dict(
                id=i,
                product=p,
                quantity=q,
                buyer=b,
                status=s,
                time=int(t),
                total=int(v),
            )
            for i, p, q, b, s, t, v in c.fetchall()
        ]
        c.execute(
            """SELECT h.order_id,extract(epoch from h.changed_at)*1000,initcap(h.status),
                     i.quantity || ' × ' || p.product_name FROM order_status_history h
                     JOIN orders USING(order_id) JOIN order_items i USING(order_id)
                     JOIN products p USING(product_id) WHERE warehouse_id=1
                     ORDER BY h.changed_at DESC,h.history_id DESC"""
        )
        events = [
            dict(id=i, time=int(t), status=s, detail=d) for i, t, s, d in c.fetchall()
        ]
        c.execute(
            "SELECT quantity FROM inventory WHERE warehouse_id=1 ORDER BY product_id"
        )
        stock = [r[0] for r in c.fetchall()]
        c.execute("""SELECT pg_current_wal_lsn()::text,pg_stat_get_db_numbackends(oid)
                     FROM pg_database WHERE datname=current_database()""")
        lsn, clients = c.fetchone()
        c.execute("""SELECT state,replay_lsn::text,
                   greatest(0,pg_wal_lsn_diff(pg_current_wal_lsn(),replay_lsn))::bigint
                   FROM pg_stat_replication LIMIT 1""")
        state, replay, lag = c.fetchone() or ("Offline", None, None)
        return dict(
            live=True,
            orders=orders,
            stock=stock,
            events=events,
            replica=dict(state=state, replay=replay, lag=lag, lsn=lsn, clients=clients),
        )


@app.websocket("/api/feed")
async def feed(ws: WebSocket):
    if ws.headers.get("origin") != "http://" + ws.headers["host"]:
        await ws.close()
        return
    await ws.accept()
    try:
        while True:
            await ws.send_json(await asyncio.to_thread(snapshot))
            await asyncio.sleep(5)
    except WebSocketDisconnect:
        pass


class Purchase(BaseModel, extra="forbid"):
    product: int = Field(ge=0, lt=len(CATALOG))
    quantity: int = Field(ge=1, le=500)
    customer: int = Field(ge=0, le=15)
    key: UUID


class Transition(BaseModel, extra="forbid"):
    id: int = Field(gt=0)
    status: Literal["Confirmed", "Shipped", "Delivered", "Cancelled"]


def checkout(c, customer, warehouse, product, quantity, key):
    cart = json.dumps([dict(product_id=product, quantity=quantity)])
    c.execute("SELECT checkout(%s,%s,%s,%s)", (customer, warehouse, str(key), cart))
    return c.fetchone()[0]


@app.post("/api/orders")
def change(order: Purchase | Transition):
    try:
        with session() as c:
            if isinstance(order, Purchase):
                oid = checkout(
                    c,
                    order.customer + 1,
                    1,
                    order.product + 1,
                    order.quantity,
                    order.key,
                )
            else:
                oid = order.id
                c.execute(
                    "SELECT customer_id FROM orders WHERE order_id=%s AND warehouse_id=1",
                    (oid,),
                )
                buyer = c.fetchone()
                if not buyer:
                    raise HTTPException(404, "Unknown order")
                c.execute(
                    "SELECT transition_order(%s,%s,%s)",
                    (buyer[0], oid, order.status.upper()),
                )
    except pg.Error as e:
        if e.pgcode in ("P1001", "22023"):
            raise HTTPException(409, e.diag.message_primary) from e
        raise
    return dict(id=oid, data=snapshot())


class Race(BaseModel):
    buyers: int = Field(ge=2, le=100)
    stock: int = Field(ge=1, le=50)


@app.post("/api/race")
def race(config: Race):
    if not sale.acquire(blocking=False):
        raise HTTPException(409, "A sale is already running")
    try:
        with session() as c:
            c.execute("SELECT set_race_stock(%s)", (config.stock,))

        def attempt(i):
            try:
                with session() as c:
                    checkout(c, 17 + i, 2, 1, 1, uuid4())
                return True
            except pg.Error as e:
                if e.pgcode != "P1001":
                    raise
                return False

        with ThreadPoolExecutor(max_workers=16) as pool:
            results = list(pool.map(attempt, range(config.buyers)))
        with session() as c:
            c.execute(
                "SELECT quantity FROM inventory WHERE warehouse_id=2 AND product_id=1"
            )
            remaining = c.fetchone()[0]
        if remaining != config.stock - sum(results):
            raise HTTPException(500, "Inventory reconciliation failed")
        return dict(results=results, remaining=remaining)
    finally:
        sale.release()


app.mount("/", StaticFiles(directory="dist", html=True))
