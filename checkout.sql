-- Additive migration for the original schema. Historical orders have no reservation.
BEGIN;
ALTER TABLE orders
    ADD COLUMN checkout_key uuid,
    ADD COLUMN warehouse_id integer REFERENCES warehouses,
    ADD COLUMN cart jsonb,
    ADD CONSTRAINT checkout_complete CHECK (
        num_nonnulls(checkout_key, warehouse_id, cart) IN (0,3)
    );
CREATE UNIQUE INDEX orders_checkout_once ON orders(customer_id, checkout_key)
    WHERE checkout_key IS NOT NULL;

-- Trusted service API. The caller authenticates and supplies the customer ID.
CREATE FUNCTION checkout(p_customer bigint, p_warehouse integer, p_key uuid, p_cart jsonb)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
    canonical jsonb;
    existing orders%ROWTYPE;
    id bigint;
    item record;
    price numeric;
    total numeric := 0;
BEGIN
    IF p_key IS NULL OR p_warehouse IS NULL OR jsonb_typeof(p_cart) IS DISTINCT FROM 'array'
       OR jsonb_array_length(p_cart) NOT BETWEEN 1 AND 100 THEN
        RAISE EXCEPTION 'Expected key, warehouse and 1–100 cart lines' USING ERRCODE = '22023';
    END IF;

    -- Reject unknown fields, fractional quantities and duplicate products.
    SELECT jsonb_agg(line ORDER BY (line->>'product_id')::bigint)
      INTO canonical
      FROM jsonb_array_elements(p_cart) AS t(line)
     WHERE jsonb_typeof(line->'product_id') = 'number'
       AND jsonb_typeof(line->'quantity') = 'number'
       AND line->>'product_id' ~ '^[1-9][0-9]*$'
       AND line->>'quantity' ~ '^[1-9][0-9]*$'
       AND line - 'product_id' - 'quantity' = '{}'::jsonb
    HAVING count(DISTINCT line->'product_id') = jsonb_array_length(p_cart);
    IF canonical IS NULL THEN
        RAISE EXCEPTION 'Invalid or repeated item' USING ERRCODE = '22023';
    END IF;

    -- The unique index serializes retries, including requests still in flight.
    INSERT INTO orders(customer_id, warehouse_id, checkout_key, cart, shipping_city, shipping_state)
        SELECT customer_id, p_warehouse, p_key, canonical, city, state
        FROM customers WHERE customer_id = p_customer
        ON CONFLICT (customer_id, checkout_key) WHERE checkout_key IS NOT NULL DO NOTHING
        RETURNING order_id INTO id;
    IF id IS NULL THEN
        SELECT * INTO STRICT existing FROM orders
         WHERE customer_id = p_customer AND checkout_key = p_key;
        IF existing.cart <> canonical OR existing.warehouse_id <> p_warehouse THEN
            RAISE EXCEPTION 'Checkout key reused with different input' USING ERRCODE = '22023';
        END IF;
        RETURN existing.order_id;
    END IF;

    PERFORM 1 FROM customers WHERE customer_id = p_customer AND is_active FOR SHARE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Inactive customer';
    END IF;
    FOR item IN SELECT * FROM jsonb_to_recordset(canonical)
        AS x(product_id bigint, quantity integer) ORDER BY product_id
    LOOP
        SELECT unit_price INTO STRICT price FROM products
            WHERE product_id = item.product_id AND is_active FOR SHARE;
        UPDATE inventory SET quantity = quantity - item.quantity
         WHERE warehouse_id = p_warehouse AND product_id = item.product_id
           AND quantity >= item.quantity;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Insufficient stock for product %', item.product_id USING ERRCODE = 'P1001';
        END IF;
        INSERT INTO order_items(order_id, product_id, quantity, unit_price)
            VALUES (id, item.product_id, item.quantity, price);
        total := total + price * item.quantity;
    END LOOP;
    UPDATE orders SET total_amount = total WHERE order_id = id;
    RETURN id;
END $$;

CREATE FUNCTION transition_order(p_customer bigint, p_order bigint, target text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
    current_order orders%ROWTYPE;
    item record;
BEGIN
    SELECT * INTO STRICT current_order FROM orders
     WHERE order_id = p_order AND customer_id = p_customer AND checkout_key IS NOT NULL
     FOR UPDATE;
    IF current_order.status = target THEN
        RETURN target;
    END IF;
    IF target IS NULL OR (current_order.status, target) NOT IN (
        ('PLACED','CONFIRMED'), ('PLACED','CANCELLED'), ('CONFIRMED','CANCELLED'),
        ('CONFIRMED','SHIPPED'), ('SHIPPED','DELIVERED')
    ) THEN
        RAISE EXCEPTION 'Invalid transition from % to %', current_order.status, target
            USING ERRCODE = '22023';
    END IF;
    IF target = 'CANCELLED' THEN
        FOR item IN SELECT product_id, quantity FROM order_items
            WHERE order_id = p_order ORDER BY product_id
        LOOP
            UPDATE inventory SET quantity = quantity + item.quantity
             WHERE product_id = item.product_id AND warehouse_id = current_order.warehouse_id;
            IF NOT FOUND THEN
                RAISE EXCEPTION 'Missing inventory row for product %', item.product_id;
            END IF;
        END LOOP;
    END IF;
    UPDATE orders SET status = target WHERE order_id = p_order;
    RETURN target;
END $$;
REVOKE ALL ON FUNCTION checkout(bigint,integer,uuid,jsonb),
    transition_order(bigint,bigint,text) FROM PUBLIC;
COMMIT;
