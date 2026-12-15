-- Draft, server-only administration of a committed order.
-- Use a narrow action, never a browser-supplied replacement order.
BEGIN;
CREATE OR REPLACE FUNCTION public.kulto_admin_order_action(p_id text,p_action text,p_value jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $fn$
DECLARE raw text; ord jsonb; val text; key_name text;
BEGIN
 IF p_id IS NULL OR p_id !~ '^KULTO-[0-9]{6}-[A-Z0-9]{4}$' THEN RAISE EXCEPTION 'Invalid order identifier'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(190624,28);
 key_name := 'kulto:order:'||p_id;
 SELECT value INTO raw FROM public.kulto_kv WHERE key=key_name FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;
 ord := raw::jsonb;
 IF ord->>'id' IS DISTINCT FROM p_id THEN RAISE EXCEPTION 'Invalid order'; END IF;
 IF p_action='cancel' THEN
   PERFORM public.kulto_cancel_reserved_order(p_id);
   SELECT value::jsonb INTO ord FROM public.kulto_kv WHERE key=key_name;
   RETURN ord;
 END IF;
 IF p_action='archive' AND jsonb_typeof(p_value)='boolean' THEN
   ord := ord||jsonb_build_object('archived',p_value);
 ELSE
   IF ord->>'status'='cancelado' THEN RAISE EXCEPTION 'Cancelled order is immutable'; END IF;
   val := p_value #>> '{}';
   CASE p_action
   WHEN 'status' THEN
     IF jsonb_typeof(p_value) IS DISTINCT FROM 'string' OR val NOT IN ('pendiente','completado') THEN RAISE EXCEPTION 'Invalid status'; END IF;
     IF val='completado' AND coalesce(ord->>'paymentStatus','pendiente') NOT IN ('pagado','no_aplica') THEN RAISE EXCEPTION 'Payment needs review'; END IF;
     ord := ord||jsonb_build_object('status',val);
     IF val='pendiente' AND ord->>'localStatus'='entregado' THEN ord := ord||jsonb_build_object('localStatus','terminado'); END IF;
   WHEN 'localStatus' THEN
     IF jsonb_typeof(p_value) IS DISTINCT FROM 'string' OR val NOT IN ('realizado','procesando','terminado','entregado') THEN RAISE EXCEPTION 'Invalid local status'; END IF;
     IF val='entregado' AND coalesce(ord->>'paymentStatus','pendiente') NOT IN ('pagado','no_aplica') THEN RAISE EXCEPTION 'Payment needs review'; END IF;
     ord := ord||jsonb_build_object('localStatus',val,'status',CASE WHEN val='entregado' THEN 'completado' ELSE 'pendiente' END);
   WHEN 'paymentStatus' THEN
     IF jsonb_typeof(p_value) IS DISTINCT FROM 'string' OR val NOT IN ('pendiente','sena','pagado') THEN RAISE EXCEPTION 'Invalid payment status'; END IF;
     IF jsonb_typeof(ord->'payment') IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Payment needs review'; END IF;
     IF (ord->>'paymentStatus'='pagado' AND val<>'pagado') OR (ord->>'paymentStatus'='sena' AND val='pendiente') THEN RAISE EXCEPTION 'Payment needs review'; END IF;
     ord := ord||jsonb_build_object('paymentStatus',val);
   WHEN 'localTracking' THEN
     IF jsonb_typeof(p_value) IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid delivery tracking'; END IF;
     ord := ord||jsonb_build_object('localTracking',p_value);
   WHEN 'trackingNumber' THEN
     IF jsonb_typeof(p_value) IS DISTINCT FROM 'string' OR length(val)>250 OR val ~ '[[:cntrl:]]'
       OR (val<>'' AND val !~ '^[A-Za-z0-9 -]{1,100}$' AND val !~ '^https://[^/@[:space:]]+([/][^[:space:]]*)?$') THEN RAISE EXCEPTION 'Invalid tracking number'; END IF;
     ord := ord||jsonb_build_object('trackingNumber',val);
   ELSE RAISE EXCEPTION 'Unsupported order action';
   END CASE;
 END IF;
 UPDATE public.kulto_kv SET value=ord::text,updated_at=now() WHERE key=key_name;
 RETURN ord;
END;
$fn$;
REVOKE ALL ON FUNCTION public.kulto_admin_order_action(text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.kulto_admin_order_action(text,text,jsonb) TO service_role;
COMMIT;
-- Paid cancellation/refunds, price amendments after confirmation and permanent
-- erasure require a separate audited workflow. Archiving retains order evidence.
