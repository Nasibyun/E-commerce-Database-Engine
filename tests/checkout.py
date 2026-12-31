"""Integration tests against a fresh disposable database. Use tests/run.sh."""
import json
import threading
import unittest
import uuid
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from decimal import Decimal

import psycopg2 as pg

CART = [{"product_id": 1, "quantity": 1}]
PAIR = CART + [{"product_id": 2, "quantity": 2}]
BUY = "SELECT checkout(1, 1, %s, %s)"
MOVE = "SELECT transition_order(1, %s, %s)"


def query(statement, *args, role="app_rw", barrier=None):
    with closing(pg.connect("", options="-c statement_timeout=8000")) as db, db, db.cursor() as cur:
        if role:
            cur.execute("SET LOCAL ROLE " + role)
        if barrier:
            barrier.wait(timeout=15)
        cur.execute(statement, args)
        if cur.description:
            return cur.fetchone()[0]


def admin(statement, *args):
    return query(statement, *args, role=None)


def race(statement, params):
    barrier = threading.Barrier(len(params))

    def run(args):
        try:
            return query(statement, *args, barrier=barrier)
        except pg.Error as exc:
            if exc.pgcode == "P1001":
                return "sold out"
            raise

    with ThreadPoolExecutor(len(params)) as pool:
        return list(pool.map(run, params))


def request(cart=CART, key=None):
    return key or str(uuid.uuid4()), json.dumps(cart)


class Engine(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        admin("""
            INSERT INTO customers(first_name,last_name,email,is_active)
            VALUES ('Test','Buyer','buyer@example.org',true),('Off','Line','off@example.org',false);
            INSERT INTO warehouses(warehouse_name,city,state) VALUES ('A','Panipat','Haryana');
            INSERT INTO categories(category_name) VALUES ('Books');
            INSERT INTO products(sku,product_name,category_id,unit_price)
            VALUES ('a','Book A',1,10.99),('b','Book B',1,4.50);
            INSERT INTO inventory(product_id,warehouse_id,quantity) VALUES (1,1,1),(2,1,2);
        """)

    def setUp(self):
        admin("UPDATE inventory SET quantity=product_id")

    def stock(self):
        return admin("SELECT array_agg(quantity ORDER BY product_id) FROM inventory")

    def test_last_unit(self):
        results = race(BUY, [request() for _ in range(16)])
        self.assertEqual(results.count("sold out"), 15)
        self.assertEqual(self.stock(), [0, 2])

    def test_reversed_carts(self):
        admin("UPDATE inventory SET quantity=product_id*4")
        params = [request(PAIR if i % 2 else PAIR[::-1]) for i in range(16)]
        winners = [order for order in race(BUY, params) if order != "sold out"]
        self.assertEqual(len(winners), 4)
        self.assertEqual(len(set(winners)), 4)
        self.assertEqual(self.stock(), [0, 0])

    def test_customer_scope(self):
        order = query(BUY, *request())
        with self.assertRaises(pg.errors.NoDataFound):
            query("SELECT transition_order(2,%s,'CANCELLED')", order)
        self.assertEqual(self.stock(), [0, 2])
        self.assertEqual(admin("SELECT status FROM orders WHERE order_id=%s", order), "PLACED")

    def test_historical_orders(self):
        order = admin("INSERT INTO orders(customer_id) VALUES(1) RETURNING order_id")
        admin("INSERT INTO order_items(order_id,product_id,quantity,unit_price) VALUES(%s,1,1,4)", order)
        with self.assertRaises(pg.errors.NoDataFound):
            query(MOVE, order, "CANCELLED")
        self.assertEqual(self.stock(), [1, 2])

    def test_retry_and_cancel(self):
        key, body = request(PAIR)
        ids = race(BUY, [(key, body), request(PAIR[::-1], key)] * 8)
        self.assertEqual(len(set(ids)), 1)
        order = ids[0]
        self.assertEqual(self.stock(), [0, 0])
        self.assertEqual(admin("SELECT total_amount FROM orders WHERE order_id=%s", order), Decimal("19.99"))
        with self.assertRaises(pg.errors.InvalidParameterValue):
            query(BUY, *request(CART, key))
        self.assertEqual(race(MOVE, [(order, "CANCELLED")] * 8), ["CANCELLED"] * 8)
        self.assertEqual(query(BUY, key, body), order)
        self.assertEqual(self.stock(), [1, 2])
        self.assertEqual(admin("SELECT array_agg(status ORDER BY history_id) FROM order_status_history WHERE order_id=%s", order), ["PLACED", "CANCELLED"])

    def test_rollback(self):
        before = admin("SELECT count(*) FROM orders")
        with self.assertRaises(pg.Error) as caught:
            query(BUY, *request(CART + [{"product_id": 2, "quantity": 3}]))
        self.assertEqual(caught.exception.pgcode, "P1001")
        self.assertEqual(self.stock(), [1, 2])
        self.assertEqual(admin("SELECT count(*) FROM orders"), before)

    def test_lifecycle(self):
        order = query(BUY, *request())
        with self.assertRaises(pg.errors.InvalidParameterValue):
            query(MOVE, order, "DELIVERED")
        for status in ["CONFIRMED", "SHIPPED", "DELIVERED"]:
            self.assertEqual(query(MOVE, order, status), status)
        with self.assertRaises(pg.errors.InvalidParameterValue):
            query(MOVE, order, "CANCELLED")
        self.assertEqual(self.stock(), [0, 2])
        self.assertEqual(admin("SELECT new_data->>'status' FROM audit_log WHERE table_name='orders' AND row_id=%s ORDER BY audit_id DESC LIMIT 1", order), "DELIVERED")

    def test_validation(self):
        for cart in [None, [], CART * 2, [{"product_id": 1, "quantity": 0}],
                     [{"product_id": 1, "quantity": 1.5}], [dict(CART[0], unit_price=0)]]:
            with self.subTest(cart=cart), self.assertRaises(pg.errors.InvalidParameterValue):
                query(BUY, *request(cart))
        with self.assertRaises(pg.errors.RaiseException):
            query("SELECT checkout(2,1,%s,%s)", *request())
        self.assertEqual(self.stock(), [1, 2])

    def test_roles(self):
        self.assertEqual(query("SELECT count(customer_id) FROM customers", role="analyst_ro"), 1)
        for role, sql in [("app_rw", "UPDATE inventory SET quantity=42"),
                          ("app_rw", "DELETE FROM orders"),
                          ("analyst_ro", "SELECT email FROM customers"),
                          ("analyst_ro", "SELECT * FROM v_customer_ltv"),
                          ("analyst_ro", "SELECT * FROM audit_log")]:
            with self.subTest(sql=sql), self.assertRaises(pg.errors.InsufficientPrivilege):
                query(sql, role=role)


if __name__ == "__main__":
    unittest.main(verbosity=2)
