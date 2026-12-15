-- Draft, not applied: one-use checkout proof and atomic persistence.
-- Requires the service-only kulto_persist_order_atomic(jsonb) from
-- order-atomic-proposal.sql. Never grant this function to browser roles.
BEGIN;
CREATE OR REPLACE FUNCTION public.kulto_create_private_guest_order_v2(
  p_order jsonb,p_proof_hash text,p_request_hash text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $fn$
DECLARE proof_key text; existing text; previous jsonb; order_id text; receipt jsonb;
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
  order_id := public.kulto_persist_order_atomic(p_order);
  receipt := jsonb_build_object('requestHash',p_request_hash,'orderId',order_id,'total',p_order->'total');
  INSERT INTO public.kulto_kv(key,value,updated_at)
  VALUES (proof_key,receipt::text,now());
  RETURN receipt;
END;
$fn$;
REVOKE ALL ON FUNCTION public.kulto_create_private_guest_order_v2(jsonb,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kulto_create_private_guest_order_v2(jsonb,text,text) TO service_role;
COMMIT;
-- Release gate: restrict the order namespace to owner/service role, migrate
-- all writers, validate proof expiry before RPC, rate-limit OTP and verify
-- rollback and retry semantics. Keep proof records at least through proof TTL.
