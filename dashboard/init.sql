-- Only mounted in the dedicated dashboard Compose project on first boot.
\getenv dashboard_password DASHBOARD_PASSWORD
BEGIN;
SET LOCAL log_statement = 'none';
DO $$
BEGIN
  IF EXISTS (SELECT FROM products) OR EXISTS (SELECT FROM customers) OR EXISTS (SELECT FROM warehouses) THEN
    RAISE EXCEPTION 'Dashboard fixtures require a fresh lab';
  END IF;
END $$;
CREATE ROLE strata LOGIN PASSWORD :'dashboard_password' IN ROLE app_rw, pg_read_all_stats;
GRANT SELECT ON orders, order_items, order_status_history TO strata;
INSERT INTO warehouses(warehouse_name,city,state) VALUES
('Store','Panipat','Haryana'), ('Race','Panipat','Haryana');
INSERT INTO categories(category_name) VALUES ('Demo');
INSERT INTO products(sku,product_name,unit_price,category_id) VALUES
('S1','AirPods Max',24990,1), ('S2','Milano Leather Bag',12500,1),
('S3','New Balance 530',8999,1),('S4','Byredo Eau de Parfum',7200,1),
('S5','Essential Cotton Tee',1499,1);
INSERT INTO inventory(product_id,warehouse_id,quantity)
SELECT product_id,1,5000 FROM products;
INSERT INTO inventory(product_id,warehouse_id,quantity) VALUES (1,2,0);
INSERT INTO customers(first_name,last_name,email)
SELECT 'Demo',n::text, n||'@example.org' FROM generate_series(1,116) n;

-- Names for these synthetic customer IDs live in the browser.
SELECT setseed(0.17);
DO $$
DECLARE
  n int;
  oid bigint;
  p int;
  buyer int;
  stamp timestamp;
BEGIN
  FOR d IN REVERSE 59..0 LOOP
    n := 6 + floor(random()*22) + (59-d)/6;
    FOR j IN 1..n LOOP
      p := 1+floor(random()*5);
      buyer := 1+floor(random()*16);
      stamp := now()-make_interval(days=>d,mins=>n-j+1);
      oid := checkout(buyer,1,gen_random_uuid(),jsonb_build_array(jsonb_build_object('product_id',p,'quantity',1)));
      UPDATE orders SET order_date=stamp WHERE order_id=oid;
      IF random()<0.08 THEN
        PERFORM transition_order(buyer,oid,'CANCELLED');
      ELSIF d>0 OR j%4>0 THEN
        PERFORM transition_order(buyer,oid,'CONFIRMED');
        IF d>1 OR j%4>1 THEN
          PERFORM transition_order(buyer,oid,'SHIPPED');
          IF d>3 THEN PERFORM transition_order(buyer,oid,'DELIVERED'); END IF;
        END IF;
      END IF;
      UPDATE order_status_history SET changed_at=stamp+interval '1 second'*
        CASE status WHEN 'PLACED' THEN 0 WHEN 'CONFIRMED' THEN 1 WHEN 'SHIPPED' THEN 2 ELSE 3 END
      WHERE order_id=oid;
    END LOOP;
  END LOOP;
END $$;
UPDATE inventory SET quantity=(ARRAY[76,98,120,12,168])[product_id] WHERE warehouse_id=1;
CREATE FUNCTION set_race_stock(n int) RETURNS void LANGUAGE sql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $$
 UPDATE inventory SET quantity=n WHERE warehouse_id=2 AND product_id=1 AND n BETWEEN 1 AND 50;
$$;
REVOKE ALL ON FUNCTION set_race_stock(int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION set_race_stock(int) TO strata;
COMMIT;
