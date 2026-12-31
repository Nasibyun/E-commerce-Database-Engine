"""Run in the dashboard directory with PGUSER=strata on a fresh lab."""

from uuid import uuid4
from fastapi.testclient import TestClient
from server import app, snapshot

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
