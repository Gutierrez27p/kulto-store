-- Review in an isolated database before deploying. Not a migration to run automatically.
-- Requires kulto_kv.key to be unique. This is a service-only building block;
-- it does NOT replace server-side authentication, price and variant validation.
BEGIN;
CREATE OR REPLACE FUNCTION public.kulto_persist_order_atomic(p_order jsonb)
RETURNS text
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $fn$
DECLARE
  v_id text := p_order->>'id';
  v_existing text;
  v_index jsonb;
BEGIN
  IF v_id IS NULL OR v_id !~ '^KULTO-[0-9]{6}-[A-Z0-9]{4}$'
     OR jsonb_typeof(p_order->'items') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid order';
  END IF;
  -- Serialize writers using this function, including initial index creation.
  PERFORM pg_catalog.pg_advisory_xact_lock(190624, 28);
  INSERT INTO public.kulto_kv(key,value,updated_at)
  VALUES ('kulto:order-index','[]',now())
  ON CONFLICT (key) DO NOTHING;
  SELECT value::jsonb INTO v_index FROM public.kulto_kv
    WHERE key='kulto:order-index' FOR UPDATE;
  IF jsonb_typeof(v_index) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid order index';
  END IF;
  SELECT value INTO v_existing FROM public.kulto_kv
    WHERE key='kulto:order:'||v_id FOR UPDATE;
  IF FOUND THEN
    IF v_existing::jsonb IS DISTINCT FROM p_order THEN
      RAISE EXCEPTION 'Order identifier already used';
    END IF;
  ELSE
    INSERT INTO public.kulto_kv(key,value,updated_at)
      VALUES ('kulto:order:'||v_id,p_order::text,now());
  END IF;
  IF NOT (v_index ? v_id) THEN
    UPDATE public.kulto_kv SET value=(jsonb_build_array(v_id)||v_index)::text,
      updated_at=now() WHERE key='kulto:order-index';
  END IF;
  RETURN v_id;
END;
$fn$;
REVOKE ALL ON FUNCTION public.kulto_persist_order_atomic(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kulto_persist_order_atomic(jsonb) TO service_role;
COMMIT;
-- Deployment gate: all order/index writers (including deletion) must migrate
-- to compatible transactions; legacy browser writes bypass this lock.
-- Test concurrent distinct orders, identical retries, conflicting retries,
-- rollback on malformed index, and denied anonymous execution.

-- Compatible deletion for the future authenticated admin server.
BEGIN;
CREATE OR REPLACE FUNCTION public.kulto_remove_order_atomic(p_id text)
RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $fn$
DECLARE v_index jsonb; v_deleted boolean;
BEGIN
  IF p_id IS NULL OR p_id !~ '^KULTO-[0-9]{6}-[A-Z0-9]{4}$' THEN
    RAISE EXCEPTION 'Invalid order identifier';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(190624,28);
  SELECT value::jsonb INTO v_index FROM public.kulto_kv
    WHERE key='kulto:order-index' FOR UPDATE;
  IF v_index IS NOT NULL AND jsonb_typeof(v_index) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid order index';
  END IF;
  DELETE FROM public.kulto_kv WHERE key='kulto:order:'||p_id;
  v_deleted := FOUND;
  IF v_index IS NOT NULL THEN
    UPDATE public.kulto_kv SET value=(v_index-p_id)::text,updated_at=now()
      WHERE key='kulto:order-index';
  END IF;
  RETURN v_deleted;
END;
$fn$;
REVOKE ALL ON FUNCTION public.kulto_remove_order_atomic(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kulto_remove_order_atomic(text) TO service_role;
COMMIT;
