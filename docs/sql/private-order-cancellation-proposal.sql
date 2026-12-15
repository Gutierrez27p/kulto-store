-- Draft only. Install in a disposable database before any production rollout.
-- Cancel only new orders with a reservation ledger, before fulfillment or payment.
-- Paid/part-paid orders require a separate refund workflow; never refund automatically.
BEGIN;
CREATE OR REPLACE FUNCTION public.kulto_cancel_reserved_order(p_id text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $fn$
DECLARE ledger_key text; order_key text; raw text; ledger jsonb; ord jsonb;
  requested record; product jsonb; stock numeric; line jsonb;
BEGIN
  IF p_id IS NULL OR p_id !~ '^KULTO-[0-9]{6}-[A-Z0-9]{4}$' THEN
    RAISE EXCEPTION 'Invalid order identifier';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(190624,28);
  ledger_key := 'kulto:private:stock-reservation:'||p_id;
  order_key := 'kulto:order:'||p_id;
  SELECT value INTO raw FROM public.kulto_kv WHERE key=ledger_key FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'No verified reservation'; END IF;
  ledger := raw::jsonb;
  SELECT value INTO raw FROM public.kulto_kv WHERE key=order_key FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;
  ord := raw::jsonb;
  IF ledger->>'orderId' IS DISTINCT FROM p_id OR ord->>'id' IS DISTINCT FROM p_id THEN
    RAISE EXCEPTION 'Reservation mismatch';
  END IF;
  IF ledger->>'state'='released' AND ord->>'status'='cancelado' THEN
    RETURN jsonb_build_object('id',p_id,'status','cancelado','alreadyCancelled',true);
  END IF;
  IF ledger->>'state' IS DISTINCT FROM 'reserved'
    OR ord->>'status' IS DISTINCT FROM 'pendiente'
    OR coalesce(ord->>'localStatus','realizado') <> 'realizado'
    OR coalesce(ord->>'trackingNumber','') <> ''
    OR coalesce(ord->>'paymentStatus','') NOT IN ('pendiente','no_aplica') THEN
    RAISE EXCEPTION 'Manual review required';
  END IF;
  IF jsonb_typeof(ledger->'items') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid reservation'; END IF;
  IF jsonb_array_length(ledger->'items') NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Invalid reservation'; END IF;
  FOR line IN SELECT value FROM jsonb_array_elements(ledger->'items') LOOP
    IF jsonb_typeof(line->'productId') IS DISTINCT FROM 'string'
      OR length(line->>'productId') NOT BETWEEN 1 AND 120
      OR jsonb_typeof(line->'qty') IS DISTINCT FROM 'number'
      OR (line->>'qty')::numeric NOT BETWEEN 1 AND 100
      OR trunc((line->>'qty')::numeric) <> (line->>'qty')::numeric THEN
      RAISE EXCEPTION 'Invalid reservation line';
    END IF;
  END LOOP;
  FOR requested IN
    SELECT item->>'productId' AS product_id,sum((item->>'qty')::numeric) AS quantity
    FROM jsonb_array_elements(ledger->'items') AS t(item)
    GROUP BY item->>'productId' ORDER BY item->>'productId'
  LOOP
    SELECT value INTO raw FROM public.kulto_kv WHERE key='kulto:product:'||requested.product_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Reserved product missing'; END IF;
    product := raw::jsonb;
    IF product->>'id' IS DISTINCT FROM requested.product_id
      OR coalesce(product->>'stock','') !~ '^[0-9]+([.]0+)?$' THEN
      RAISE EXCEPTION 'Invalid stock';
    END IF;
    stock := (product->>'stock')::numeric;
    UPDATE public.kulto_kv SET value=jsonb_set(product,'{stock}',to_jsonb(stock+requested.quantity),false)::text,
      updated_at=now() WHERE key='kulto:product:'||requested.product_id;
  END LOOP;
  UPDATE public.kulto_kv SET value=(ord||jsonb_build_object('status','cancelado','cancelledAt',now()))::text,
    updated_at=now() WHERE key=order_key;
  UPDATE public.kulto_kv SET value=(ledger||jsonb_build_object('state','released','releasedAt',now()))::text,
    updated_at=now() WHERE key=ledger_key;
  RETURN jsonb_build_object('id',p_id,'status','cancelado','alreadyCancelled',false);
END;
$fn$;
REVOKE ALL ON FUNCTION public.kulto_cancel_reserved_order(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kulto_cancel_reserved_order(text) TO service_role;
COMMIT;
-- Release gates: authorized owner endpoint, all legacy writers disabled,
-- verified payment/fulfillment state, refund handling, integration tests.
