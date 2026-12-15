-- Synthetic auth/RLS integration test; NEVER execute on Supabase production.
\set ON_ERROR_STOP on
DO $guard$
BEGIN
 IF current_database() <> 'checkout_test' OR EXISTS(SELECT 1 FROM public.kulto_kv) THEN
  RAISE EXCEPTION 'Disposable CI database required';
 END IF;
END;
$guard$;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb
$$;
GRANT USAGE ON SCHEMA auth TO anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.kulto_kv TO anon,authenticated,service_role;
ALTER ROLE service_role BYPASSRLS;
ALTER TABLE public.kulto_kv ENABLE ROW LEVEL SECURITY;
CREATE POLICY "synthetic public baseline" ON public.kulto_kv FOR ALL USING(true) WITH CHECK(true);
DO $test$
BEGIN
 IF public.kulto_assert_private_checkout_ready() THEN RAISE EXCEPTION 'Readiness accepted public order access'; END IF;
 BEGIN
  PERFORM public.kulto_create_private_guest_order_v5('{}',repeat('a',64),repeat('b',64),'{}','[]');
  RAISE EXCEPTION 'Checkout accepted missing policies';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM<>'Private checkout cutover not ready' THEN RAISE; END IF;
 END;
END;
$test$;
\ir private-order-access-cutover-proposal.sql
DO $test$
BEGIN
 IF NOT public.kulto_assert_private_checkout_ready() THEN RAISE EXCEPTION 'Readiness rejected installed policies'; END IF;
 IF has_function_privilege('anon','public.kulto_create_private_guest_order_v5(jsonb,text,text,jsonb,jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.kulto_create_private_guest_order_v5(jsonb,text,text,jsonb,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Public access to gated checkout'; END IF;
END;
$test$;
BEGIN;
INSERT INTO public.kulto_kv(key,value) VALUES ('kulto:order:KULTO-261215-AAAA','{}'),('kulto:order-index','[]'),('kulto:product:test','{}');
SET LOCAL ROLE anon;
DO $test$
BEGIN
 IF (SELECT count(*) FROM public.kulto_kv)<>1 THEN RAISE EXCEPTION 'Anonymous order disclosure or catalog breakage'; END IF;
 IF EXISTS(SELECT 1 FROM public.kulto_kv WHERE lower(key) LIKE 'kulto:order%') THEN RAISE EXCEPTION 'Anonymous order disclosure'; END IF;
 BEGIN
  INSERT INTO public.kulto_kv(key,value) VALUES ('KULTO:ORDER:KULTO-261215-BBBB','{}');
  RAISE EXCEPTION 'Anonymous order insert accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END;
$test$;
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
DO $test$
BEGIN
 IF (SELECT count(*) FROM public.kulto_kv)<>1 THEN RAISE EXCEPTION 'Non-owner order disclosure'; END IF;
END;
$test$;
SELECT set_config('request.jwt.claim.sub','383af8c8-2f8c-47e3-a4b3-2297aaa16a95',true);
SELECT set_config('request.jwt.claims','{"is_anonymous":true}',true);
DO $test$
BEGIN
 IF (SELECT count(*) FROM public.kulto_kv)<>1 THEN RAISE EXCEPTION 'Anonymous owner session disclosed orders'; END IF;
END;
$test$;
SELECT set_config('request.jwt.claims','{"is_anonymous":false}',true);
DO $test$
DECLARE affected integer;
BEGIN
 IF (SELECT count(*) FROM public.kulto_kv)<>3 THEN RAISE EXCEPTION 'Owner read unavailable'; END IF;
 UPDATE public.kulto_kv SET value='{"changed":true}' WHERE key='kulto:order:KULTO-261215-AAAA';
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>0 THEN RAISE EXCEPTION 'Owner direct order update accepted'; END IF;
 DELETE FROM public.kulto_kv WHERE key='kulto:order-index';
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>0 THEN RAISE EXCEPTION 'Owner direct order deletion accepted'; END IF;
 BEGIN
  INSERT INTO public.kulto_kv(key,value) VALUES ('kulto:order:KULTO-261215-CCCC','{}');
  RAISE EXCEPTION 'Owner direct order insert accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END;
$test$;
RESET ROLE;
SET LOCAL ROLE service_role;
DO $test$
DECLARE affected integer;
BEGIN
 UPDATE public.kulto_kv SET value='{"changed":true}' WHERE key='kulto:order:KULTO-261215-AAAA';
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>1 THEN RAISE EXCEPTION 'Server mutation unavailable'; END IF;
END;
$test$;
RESET ROLE;
ROLLBACK;
