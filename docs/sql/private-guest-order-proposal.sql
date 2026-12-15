-- Draft, not applied: one-use checkout proof and atomic persistence.
-- Requires the service-only kulto_persist_order_atomic(jsonb) from
-- order-atomic-proposal.sql. Never grant this function to browser roles.
BEGIN;
CREATE OR REPLACE FUNCTION public.kulto_create_private_guest_order_v3(
  p_order jsonb,p_proof_hash text,p_request_hash text,p_catalog jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $fn$
DECLARE proof_key text; existing text; previous jsonb; order_id text; receipt jsonb;
  line jsonb; requested record; current_value text; product jsonb; stock numeric; item_count integer;
BEGIN
  IF p_proof_hash IS NULL OR p_proof_hash !~ '^[a-f0-9]{64}$'
     OR p_request_hash IS NULL OR p_request_hash !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'Invalid proof';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(190624,28);
  proof_key := 'kulto:private:checkout-proof:'||p_proof_hash;
  SELECT value INTO existing FROM public.kulto_kv WHERE key=proof_key FOR UPDATE;
  IF FOUND THEN
    previous := existing::jsonb;
    IF previous->>'requestHash' IS DISTINCT FROM p_request_hash THEN
      RAISE EXCEPTION 'Proof already used for a different order';
    END IF;
    RETURN previous;
  END IF;
  IF jsonb_typeof(p_order->'total') IS DISTINCT FROM 'number' OR (p_order->>'total')::numeric < 0 THEN
    RAISE EXCEPTION 'Invalid total';
  END IF;
  -- Lock the exact catalog snapshot validated by the server, including settings.
  -- If an admin or another checkout changed it, reject rather than charge stale prices.
  IF jsonb_typeof(p_order->'items') IS DISTINCT FROM 'array'
    OR jsonb_typeof(p_catalog) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Invalid checkout snapshot';
  END IF;
  item_count := jsonb_array_length(p_order->'items');
  IF item_count < 1 OR item_count > 100 THEN RAISE EXCEPTION 'Invalid cart'; END IF;
  FOR line IN SELECT value FROM jsonb_array_elements(p_order->'items') LOOP
    IF jsonb_typeof(line->'productId') IS DISTINCT FROM 'string'
      OR length(line->>'productId') NOT BETWEEN 1 AND 120
      OR jsonb_typeof(line->'qty') IS DISTINCT FROM 'number'
      OR (line->>'qty')::numeric NOT BETWEEN 1 AND 100
      OR trunc((line->>'qty')::numeric) <> (line->>'qty')::numeric THEN
      RAISE EXCEPTION 'Invalid order line';
    END IF;
  END LOOP;
  SELECT value INTO current_value FROM public.kulto_kv
    WHERE key='kulto:settings' FOR UPDATE;
  IF NOT FOUND OR current_value IS DISTINCT FROM (p_catalog->>'kulto:settings') THEN
    RAISE EXCEPTION 'Catalog changed';
  END IF;
  -- Group quantities across all sizes/colors of the same product.
  -- The existing catalog stores aggregate product stock, not physical variant stock.
  FOR requested IN
    SELECT item->>'productId' AS product_id, sum((item->>'qty')::numeric) AS quantity
    FROM jsonb_array_elements(p_order->'items') AS t(item)
    GROUP BY item->>'productId' ORDER BY item->>'productId'
  LOOP
    SELECT value INTO current_value FROM public.kulto_kv
      WHERE key='kulto:product:'||requested.product_id FOR UPDATE;
    IF NOT FOUND OR current_value IS DISTINCT FROM (p_catalog->>('kulto:product:'||requested.product_id)) THEN
      RAISE EXCEPTION 'Catalog changed';
    END IF;
    product := current_value::jsonb;
    IF product->>'id' IS DISTINCT FROM requested.product_id
      OR product->'hidden' = 'true'::jsonb
      OR jsonb_typeof(product->'stock') NOT IN ('number','string')
      OR coalesce(product->>'stock','') !~ '^[0-9]+([.]0+)?
  receipt := jsonb_build_object('requestHash',p_request_hash,'orderId',order_id,'total',p_order->'total');
  INSERT INTO public.kulto_kv(key,value,updated_at)
  VALUES (proof_key,receipt::text,now());
  RETURN receipt;
END;
$fn$;
REVOKE ALL ON FUNCTION public.kulto_create_private_guest_order_v3(jsonb,text,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kulto_create_private_guest_order_v3(jsonb,text,text,jsonb) TO service_role;
COMMIT;
-- Release gate: coordinate admin inventory changes and disable legacy stock writers;
-- implement idempotent restock on cancellation before activation.
-- Restrict the order namespace to owner/service role, migrate
-- all writers, validate proof expiry before RPC, rate-limit OTP and verify
-- rollback and retry semantics. Keep proof records at least through proof TTL.
 THEN
      RAISE EXCEPTION 'Invalid stock';
    END IF;
    stock := (product->>'stock')::numeric;
    IF stock < requested.quantity THEN RAISE EXCEPTION 'Insufficient stock'; END IF;
    UPDATE public.kulto_kv SET
      value=jsonb_set(product,'{stock}',to_jsonb(stock-requested.quantity),false)::text,
      updated_at=now()
      WHERE key='kulto:product:'||requested.product_id;
  END LOOP;
  -- All stock writes, order, index and proof receipt roll back together on error.
  order_id := public.kulto_persist_order_atomic(p_order);
  receipt := jsonb_build_object('requestHash',p_request_hash,'orderId',order_id,'total',p_order->'total');
  INSERT INTO public.kulto_kv(key,value,updated_at)
  VALUES (proof_key,receipt::text,now());
  RETURN receipt;
END;
$fn$;
REVOKE ALL ON FUNCTION public.kulto_create_private_guest_order_v3(jsonb,text,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kulto_create_private_guest_order_v3(jsonb,text,text,jsonb) TO service_role;
COMMIT;
-- Release gate: restrict the order namespace to owner/service role, migrate
-- all writers, validate proof expiry before RPC, rate-limit OTP and verify
-- rollback and retry semantics. Keep proof records at least through proof TTL.
