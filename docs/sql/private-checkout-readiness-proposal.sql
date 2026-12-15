-- Install before cutover. Merely enabling Vercel flags is insufficient.
BEGIN;
CREATE OR REPLACE FUNCTION public.kulto_assert_private_checkout_ready()
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $fn$
DECLARE n integer;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_catalog.pg_class WHERE oid='public.kulto_kv'::regclass AND relrowsecurity) THEN RETURN false; END IF;
 SELECT count(*) INTO n FROM pg_catalog.pg_policy p
 WHERE p.polrelid='public.kulto_kv'::regclass AND NOT p.polpermissive
 AND p.polroles @> ARRAY[(SELECT oid FROM pg_catalog.pg_roles WHERE rolname='anon'),(SELECT oid FROM pg_catalog.pg_roles WHERE rolname='authenticated')]
 AND ((p.polname='order records visible only to verified owner' AND p.polcmd='r' AND p.polqual IS NOT NULL)
 OR (p.polname='order records inserted only by server' AND p.polcmd='a' AND p.polwithcheck IS NOT NULL)
 OR (p.polname='order records updated only by server' AND p.polcmd='w' AND p.polqual IS NOT NULL AND p.polwithcheck IS NOT NULL)
 OR (p.polname='order records deleted only by server' AND p.polcmd='d' AND p.polqual IS NOT NULL));
 RETURN n=4;
END;
$fn$;
REVOKE ALL ON FUNCTION public.kulto_assert_private_checkout_ready() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.kulto_assert_private_checkout_ready() TO service_role;
CREATE OR REPLACE FUNCTION public.kulto_create_private_guest_order_v5(p_order jsonb,p_proof_hash text,p_request_hash text,p_catalog jsonb,p_artwork jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $fn$
BEGIN
 -- Hold a table lock conflicting with policy DDL throughout the transaction.
 LOCK TABLE public.kulto_kv IN ROW EXCLUSIVE MODE;
 IF NOT public.kulto_assert_private_checkout_ready() THEN
  RAISE EXCEPTION 'Private checkout cutover not ready';
 END IF;
 RETURN public.kulto_create_private_guest_order_v4(p_order,p_proof_hash,p_request_hash,p_catalog,p_artwork);
END;
$fn$;
REVOKE ALL ON FUNCTION public.kulto_create_private_guest_order_v5(jsonb,text,text,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.kulto_create_private_guest_order_v5(jsonb,text,text,jsonb,jsonb) TO service_role;
COMMIT;
-- This structural gate is defense in depth, not a substitute for real role tests.
