-- Run ONLY against a disposable database with an EMPTY kulto_kv table
-- after installing both SQL proposals. Never run on production.
-- This test rolls back all fixtures; it tests sequential contention semantics.
-- A separate two-connection concurrency test is still required.
BEGIN;
DO $test$
DECLARE
  snapshot jsonb; refreshed jsonb; receipt jsonb; duplicate_receipt jsonb;
  order1 jsonb := '{"id":"KULTO-261215-AAAA","total":30,"items":[{"productId":"test-a","qty":1},{"productId":"test-a","qty":1}]}'::jsonb;
  order2 jsonb := '{"id":"KULTO-261215-BBBB","total":45,"items":[{"productId":"test-a","qty":1},{"productId":"test-b","qty":2}]}'::jsonb;
  failed boolean; remaining numeric;
BEGIN
  IF EXISTS(SELECT 1 FROM public.kulto_kv) THEN
    RAISE EXCEPTION 'Disposable empty database required';
  END IF;
  IF has_function_privilege('anon','public.kulto_create_private_guest_order_v3(jsonb,text,text,jsonb)','EXECUTE')
    OR has_function_privilege('authenticated','public.kulto_create_private_guest_order_v3(jsonb,text,text,jsonb)','EXECUTE') THEN
    RAISE EXCEPTION 'Browser roles must not execute checkout RPC';
  END IF;
  INSERT INTO public.kulto_kv(key,value,updated_at) VALUES
    ('kulto:settings','{}',now()),
    ('kulto:product:test-a','{"id":"test-a","stock":"3"}',now()),
    ('kulto:product:test-b','{"id":"test-b","stock":1}',now());
  SELECT jsonb_object_agg(key,value) INTO snapshot FROM public.kulto_kv;
  receipt := public.kulto_create_private_guest_order_v3(order1,repeat('a',64),repeat('b',64),snapshot);
  IF receipt->>'orderId' IS DISTINCT FROM 'KULTO-261215-AAAA' THEN RAISE EXCEPTION 'Missing receipt'; END IF;
  duplicate_receipt := public.kulto_create_private_guest_order_v3(order1,repeat('a',64),repeat('b',64),snapshot);
  IF duplicate_receipt IS DISTINCT FROM receipt THEN RAISE EXCEPTION 'Retry changed receipt'; END IF;
  SELECT (value::jsonb->>'stock')::numeric INTO remaining FROM public.kulto_kv WHERE key='kulto:product:test-a';
  IF remaining IS DISTINCT FROM 1::numeric THEN RAISE EXCEPTION 'Incorrect aggregate stock or duplicate decrement'; END IF;
  failed := false;
  BEGIN
    PERFORM public.kulto_create_private_guest_order_v3(order2,repeat('c',64),repeat('d',64),snapshot);
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Catalog changed' THEN RAISE; END IF;
    failed := true;
  END;
  IF NOT failed THEN RAISE EXCEPTION 'Stale snapshot accepted'; END IF;
  SELECT jsonb_object_agg(key,value) INTO refreshed FROM public.kulto_kv WHERE key='kulto:settings' OR key LIKE 'kulto:product:%';
  failed := false;
  BEGIN
    PERFORM public.kulto_create_private_guest_order_v3(order2,repeat('c',64),repeat('d',64),refreshed);
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Insufficient stock' THEN RAISE; END IF;
    failed := true;
  END;
  IF NOT failed THEN RAISE EXCEPTION 'Insufficient stock accepted'; END IF;
  SELECT (value::jsonb->>'stock')::numeric INTO remaining FROM public.kulto_kv WHERE key='kulto:product:test-a';
  IF remaining IS DISTINCT FROM 1::numeric THEN RAISE EXCEPTION 'Partial stock write was not rolled back'; END IF;
  IF EXISTS(SELECT 1 FROM public.kulto_kv WHERE key IN ('kulto:order:KULTO-261215-BBBB','kulto:private:checkout-proof:'||repeat('c',64))) THEN
    RAISE EXCEPTION 'Failed checkout persisted';
  END IF;
  IF (SELECT value::jsonb FROM public.kulto_kv WHERE key='kulto:order-index') IS DISTINCT FROM '["KULTO-261215-AAAA"]'::jsonb THEN
    RAISE EXCEPTION 'Order index inconsistent';
  END IF;
END;
$test$;
ROLLBACK;
