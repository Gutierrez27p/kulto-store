-- Run ONLY against a disposable database with an EMPTY kulto_kv table
-- after installing all three SQL proposals. Never run on production.
-- This test rolls back all fixtures; it tests sequential contention semantics.
-- A separate two-connection concurrency test is still required.
BEGIN;
DO $test$
DECLARE
  snapshot jsonb; refreshed jsonb; receipt jsonb; duplicate_receipt jsonb;
  order1 jsonb := '{"id":"KULTO-261215-AAAA","status":"pendiente","paymentStatus":"pendiente","total":30,"items":[{"productId":"test-a","qty":1},{"productId":"test-a","qty":1}]}'::jsonb;
  order2 jsonb := '{"id":"KULTO-261215-BBBB","total":45,"items":[{"productId":"test-a","qty":1},{"productId":"test-b","qty":2}]}'::jsonb;
  failed boolean; remaining numeric; cancellation jsonb;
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
  -- Editing an order's visible lines cannot inflate the original reserved quantity.
  UPDATE public.kulto_kv SET value=jsonb_set(value::jsonb,'{items}','[{"productId":"test-a","qty":100}]'::jsonb)::text
    WHERE key='kulto:order:KULTO-261215-AAAA';
  UPDATE public.kulto_kv SET value=jsonb_set(value::jsonb,'{paymentStatus}','"pagado"'::jsonb)::text
    WHERE key='kulto:order:KULTO-261215-AAAA';
  failed := false;
  BEGIN
    PERFORM public.kulto_cancel_reserved_order('KULTO-261215-AAAA');
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Manual review required' THEN RAISE; END IF;
    failed := true;
  END;
  IF NOT failed THEN RAISE EXCEPTION 'Paid order was cancelled automatically'; END IF;
  UPDATE public.kulto_kv SET value=jsonb_set(value::jsonb,'{paymentStatus}','"pendiente"'::jsonb)::text
    WHERE key='kulto:order:KULTO-261215-AAAA';
  cancellation := public.kulto_cancel_reserved_order('KULTO-261215-AAAA');
  IF cancellation->>'status' IS DISTINCT FROM 'cancelado' THEN RAISE EXCEPTION 'Cancellation failed'; END IF;
  cancellation := public.kulto_cancel_reserved_order('KULTO-261215-AAAA');
  IF cancellation->'alreadyCancelled' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'Duplicate cancellation not detected'; END IF;
  SELECT (value::jsonb->>'stock')::numeric INTO remaining FROM public.kulto_kv WHERE key='kulto:product:test-a';
  IF remaining IS DISTINCT FROM 3::numeric THEN RAISE EXCEPTION 'Stock restored incorrectly'; END IF;
  IF has_function_privilege('anon','public.kulto_cancel_reserved_order(text)','EXECUTE')
    OR has_function_privilege('authenticated','public.kulto_cancel_reserved_order(text)','EXECUTE') THEN
    RAISE EXCEPTION 'Browser roles must not execute cancellation RPC';
  END IF;
END;
$test$;
ROLLBACK;
