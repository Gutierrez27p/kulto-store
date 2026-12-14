-- Run with psql in a disposable, empty database only.
\set ON_ERROR_STOP on
BEGIN;
DO $$
BEGIN
 IF to_regclass('public.kulto_kv') IS NOT NULL THEN
  RAISE EXCEPTION 'Refusing to run fixture against existing kulto_kv';
 END IF;
END $$;
CREATE TABLE public.kulto_kv(key text PRIMARY KEY,value text NOT NULL,updated_at timestamptz);
COMMIT;
-- The proposal manages its own transaction. Supabase roles must already exist.
\ir order-atomic-proposal.sql
BEGIN;
DO $$
DECLARE
 a jsonb := '{"id":"KULTO-261214-T001","items":[{"qty":1}]}'::jsonb;
 b jsonb := '{"id":"KULTO-261214-T002","items":[{"qty":2}]}'::jsonb;
 idx jsonb;
 rejected boolean;
BEGIN
 IF public.kulto_persist_order_atomic(a) <> a->>'id' THEN RAISE EXCEPTION 'Wrong ID'; END IF;
 PERFORM public.kulto_persist_order_atomic(a);
 PERFORM public.kulto_persist_order_atomic(b);
 SELECT value::jsonb INTO idx FROM public.kulto_kv WHERE key='kulto:order-index';
 IF idx IS DISTINCT FROM '["KULTO-261214-T002","KULTO-261214-T001"]'::jsonb THEN
  RAISE EXCEPTION 'Missing or duplicate IDs: %',idx;
 END IF;
 rejected := false;
 BEGIN
  PERFORM public.kulto_persist_order_atomic(a || '{"items":[{"qty":99}]}'::jsonb);
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM <> 'Order identifier already used' THEN RAISE; END IF;
  rejected := true;
 END;
 IF NOT rejected THEN RAISE EXCEPTION 'Conflicting retry accepted'; END IF;
 IF (SELECT value::jsonb FROM public.kulto_kv WHERE key='kulto:order:KULTO-261214-T001') IS DISTINCT FROM a THEN
  RAISE EXCEPTION 'Original order modified';
 END IF;
 IF NOT public.kulto_remove_order_atomic(a->>'id') THEN RAISE EXCEPTION 'Existing order not deleted'; END IF;
 IF public.kulto_remove_order_atomic(a->>'id') THEN RAISE EXCEPTION 'Repeated deletion falsely reported success'; END IF;
 IF EXISTS(SELECT 1 FROM public.kulto_kv WHERE key='kulto:order:KULTO-261214-T001')
 OR (SELECT value::jsonb FROM public.kulto_kv WHERE key='kulto:order-index') IS DISTINCT FROM '["KULTO-261214-T002"]'::jsonb
 OR (SELECT value::jsonb FROM public.kulto_kv WHERE key='kulto:order:KULTO-261214-T002') IS DISTINCT FROM b THEN
  RAISE EXCEPTION 'Deletion damaged order index or unrelated order';
 END IF;
 IF has_function_privilege('anon','public.kulto_remove_order_atomic(text)','EXECUTE')
 OR has_function_privilege('authenticated','public.kulto_remove_order_atomic(text)','EXECUTE')
 OR NOT has_function_privilege('service_role','public.kulto_remove_order_atomic(text)','EXECUTE') THEN
  RAISE EXCEPTION 'Unexpected deletion permissions';
 END IF;
 UPDATE public.kulto_kv SET value='{}' WHERE key='kulto:order-index';
 rejected := false;
 BEGIN
  PERFORM public.kulto_remove_order_atomic(b->>'id');
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM <> 'Invalid order index' THEN RAISE; END IF;
  rejected := true;
 END;
 IF NOT rejected OR (SELECT value::jsonb FROM public.kulto_kv WHERE key='kulto:order:KULTO-261214-T002') IS DISTINCT FROM b THEN
  RAISE EXCEPTION 'Deletion with malformed index damaged order';
 END IF;
 rejected := false;
 BEGIN
  PERFORM public.kulto_persist_order_atomic('{"id":"KULTO-261214-T003","items":[]}'::jsonb);
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM <> 'Invalid order index' THEN RAISE; END IF;
  rejected := true;
 END;
 IF NOT rejected OR EXISTS(SELECT 1 FROM public.kulto_kv WHERE key='kulto:order:KULTO-261214-T003') THEN
  RAISE EXCEPTION 'Malformed index did not prevent partial order';
 END IF;
 IF has_function_privilege('anon','public.kulto_persist_order_atomic(jsonb)','EXECUTE')
 OR has_function_privilege('authenticated','public.kulto_persist_order_atomic(jsonb)','EXECUTE')
 OR NOT has_function_privilege('service_role','public.kulto_persist_order_atomic(jsonb)','EXECUTE') THEN
  RAISE EXCEPTION 'Unexpected execution permissions';
 END IF;
END $$;
ROLLBACK;
-- Separate two-session test remains required: hold a transaction after calling
-- the function in session A, call with a different ID in session B, commit A,
-- then commit B and assert both IDs occur once. Also test concurrent deletion
-- after migrating the deletion writer. Destroy the disposable database afterward.
