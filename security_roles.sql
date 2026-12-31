-- Install after checkout.sql in a dedicated lab cluster.
BEGIN;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'analyst_ro') THEN
        CREATE ROLE analyst_ro NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_rw') THEN
        CREATE ROLE app_rw NOLOGIN;
    END IF;
END $$;
GRANT USAGE ON SCHEMA public TO analyst_ro, app_rw;
GRANT SELECT ON products, categories, warehouses, inventory TO analyst_ro, app_rw;
GRANT EXECUTE ON FUNCTION checkout(bigint,integer,uuid,jsonb),
    transition_order(bigint,bigint,text) TO app_rw;

ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
CREATE POLICY analyst_active_only ON customers FOR SELECT TO analyst_ro USING (is_active);
GRANT SELECT (customer_id, signup_date, city, state, is_active) ON customers TO analyst_ro;
GRANT SELECT ON v_daily_revenue TO analyst_ro;

-- Store selected fields without copying contact info or checkout keys.
CREATE TABLE audit_log (
    audit_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    table_name text NOT NULL,
    operation text NOT NULL,
    row_id bigint NOT NULL,
    old_data jsonb,
    new_data jsonb,
    changed_by text NOT NULL DEFAULT session_user,
    changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX idx_audit_log_table ON audit_log(table_name, row_id, changed_at);
CREATE FUNCTION audit_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
    before_row jsonb := to_jsonb(OLD);
    after_row jsonb := to_jsonb(NEW);
    fields text[] := CASE WHEN TG_TABLE_NAME = 'orders'
        THEN ARRAY['status','total_amount'] ELSE ARRAY['is_active'] END;
BEGIN
    INSERT INTO audit_log(table_name, operation, row_id, old_data, new_data)
    VALUES (TG_TABLE_NAME, TG_OP, (coalesce(after_row,before_row)->>TG_ARGV[0])::bigint,
        (SELECT jsonb_object_agg(key,value) FROM jsonb_each(before_row) WHERE key = ANY(fields)),
        (SELECT jsonb_object_agg(key,value) FROM jsonb_each(after_row) WHERE key = ANY(fields)));
    RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION audit_change() FROM PUBLIC;
CREATE TRIGGER trg_audit_customers AFTER INSERT OR UPDATE OR DELETE ON customers
    FOR EACH ROW EXECUTE FUNCTION audit_change('customer_id');
CREATE TRIGGER trg_audit_orders AFTER INSERT OR UPDATE OR DELETE ON orders
    FOR EACH ROW EXECUTE FUNCTION audit_change('order_id');
COMMIT;
