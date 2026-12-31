-- Validate the synthetic fixture before measuring it.
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM orders) THEN
        RAISE EXCEPTION 'Empty fixture';
    END IF;
    IF EXISTS (
        SELECT FROM orders o
        LEFT JOIN (SELECT order_id, sum(line_total) AS amount FROM order_items GROUP BY order_id) l USING(order_id)
        LEFT JOIN (SELECT order_id, sum(amount) AS amount FROM payments GROUP BY order_id) p USING(order_id)
        WHERE o.total_amount IS DISTINCT FROM l.amount OR o.total_amount IS DISTINCT FROM p.amount
    ) THEN
        RAISE EXCEPTION 'Order, payment and line amounts disagree';
    END IF;
    IF EXISTS (
        SELECT FROM orders o LEFT JOIN order_status_history h USING(order_id)
        GROUP BY o.order_id
        HAVING count(*) FILTER (WHERE h.status='PLACED') <> 1
            OR (array_agg(h.status ORDER BY changed_at DESC,history_id DESC))[1] IS DISTINCT FROM o.status
    ) THEN
        RAISE EXCEPTION 'Invalid order timeline';
    END IF;
END $$;
