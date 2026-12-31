-- Run as the installer. Changes roll back so the demo can be repeated.
BEGIN;
INSERT INTO customers(first_name,last_name,email,city,state)
VALUES ('Demo','Buyer',gen_random_uuid()::text || '@example.org','Panipat','Haryana')
RETURNING customer_id AS buyer \gset
INSERT INTO categories(category_name) VALUES ('Demo ' || gen_random_uuid())
RETURNING category_id AS cat \gset
INSERT INTO warehouses(warehouse_name,city,state) VALUES ('North','Panipat','Haryana')
RETURNING warehouse_id AS wh \gset
INSERT INTO products(sku,product_name,category_id,unit_price)
VALUES (left(gen_random_uuid()::text, 28),'Notebook',:cat,149.50)
RETURNING product_id AS product \gset
INSERT INTO inventory(product_id,warehouse_id,quantity) VALUES (:product,:wh,2);
SELECT gen_random_uuid() AS key,
       jsonb_build_array(jsonb_build_object('product_id',:product,'quantity',2)) AS cart \gset
SET LOCAL ROLE app_rw;
SELECT checkout(:buyer,:wh,:'key',:'cart') AS id \gset
SELECT :id AS original, checkout(:buyer,:wh,:'key',:'cart') AS retry,
       quantity AS remaining FROM inventory WHERE product_id=:product;
SELECT transition_order(:buyer,:id,'CONFIRMED');
SELECT transition_order(:buyer,:id,'CANCELLED');
RESET ROLE;
SELECT o.order_id, o.total_amount, i.quantity AS restored_stock,
       array_agg(h.status ORDER BY h.history_id) AS timeline
FROM orders o JOIN order_status_history h USING (order_id)
JOIN inventory i ON i.warehouse_id=o.warehouse_id AND i.product_id=:product
WHERE o.order_id=:id GROUP BY o.order_id, i.quantity;
ROLLBACK;
