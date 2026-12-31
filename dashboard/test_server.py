"""Run in the dashboard directory with PGUSER=strata on a fresh lab."""

from uuid import uuid4
from fastapi.testclient import TestClient
from server import app, snapshot

with TestClient(app) as startup:
    assert startup.get("/").status_code == 200
client = TestClient(app)
before = snapshot()
assert before["stock"][0] == 76
with client.websocket_connect(
    "/api/feed", headers={"origin": "http://testserver"}
) as ws:
    assert ws.receive_json()["stock"] == before["stock"]
item = dict(customer=3, quantity=2, product=0, key=str(uuid4()))


def post(body):
    return client.post("/api/orders", json=body)


first = post(item).json()
assert first["data"]["stock"][0] == 74
assert post(item).json()["id"] == first["id"]
assert post(dict(item, quantity=3)).status_code == 409
assert post(dict(item, key=str(uuid4()), quantity=99)).status_code == 409
for _ in range(2):
    assert (
        post(dict(id=first["id"], status="Cancelled")).json()["data"]["stock"][0] == 76
    )
sale = client.post("/api/race", json=dict(buyers=100, stock=10)).json()
assert sum(sale["results"]) == 10 and sale["remaining"] == 0
assert snapshot()["stock"] == before["stock"]
print(
    "PASS: feed, retries, conflicts, shortages, cancellation, 100 buyers, store isolation"
)

from server import CATALOG, session

assert len(CATALOG) == len(before["stock"]) == 60
with session() as c:
    c.execute("""SELECT p.sku,p.product_name,cat.category_name,p.unit_price,i.quantity
               FROM products p JOIN inventory i USING(product_id)
               JOIN categories cat USING(category_id)
               WHERE warehouse_id=1 ORDER BY p.product_id""")
    assert c.fetchall() == [
        (f"S{i}", p["name"], p["category"], p["price"], p["stock"])
        for i, p in enumerate(CATALOG, 1)
    ]
new_item = post(dict(item, product=59, key=str(uuid4())))
assert new_item.status_code == 200
assert new_item.json()["data"]["stock"][59] == before["stock"][59] - 2
assert (
    post(dict(id=new_item.json()["id"], status="Cancelled")).json()["data"]["stock"]
    == before["stock"]
)
assert post(dict(item, product=60, key=str(uuid4()))).status_code == 422
assert (
    post(dict(item, product=before["stock"].index(0), key=str(uuid4()))).status_code
    == 409
)
print(
    "PASS: 60 matching catalog rows, last product checkout, cancellation and stock limits"
)
