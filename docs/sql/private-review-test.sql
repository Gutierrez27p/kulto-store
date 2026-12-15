BEGIN;
DO $test$
DECLARE r jsonb; rid text; failed boolean:=false;
BEGIN
 IF current_database()<>'checkout_test' OR EXISTS(SELECT 1 FROM public.kulto_kv) THEN RAISE EXCEPTION 'Disposable empty database required'; END IF;
 INSERT INTO public.kulto_kv(key,value) VALUES
 ('kulto:order:KULTO-261215-AAAA','{"id":"KULTO-261215-AAAA","customerEmail":"a@example.invalid","status":"completado","items":[{"name":"Camiseta","productId":"p"}]}'),
 ('kulto:private:order-notification:KULTO-261215-AAAA','{"orderId":"KULTO-261215-AAAA","customerEmail":"a@example.invalid"}');
 BEGIN
  PERFORM public.kulto_submit_verified_review('KULTO-261215-AAAA','b@example.invalid','Test',5,'Nice');
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM<>'Review unavailable' THEN RAISE; END IF; failed:=true;
 END;
 IF NOT failed THEN RAISE EXCEPTION 'Wrong review owner'; END IF;
 r:=public.kulto_submit_verified_review('KULTO-261215-AAAA','a@example.invalid','Test',5,'Nice');
 IF r->>'alreadySubmitted'<>'false' THEN RAISE EXCEPTION 'Review missing'; END IF;
 r:=public.kulto_submit_verified_review('KULTO-261215-AAAA','a@example.invalid','Test',5,'Nice');
 IF r->>'alreadySubmitted'<>'true' THEN RAISE EXCEPTION 'Duplicate review'; END IF;
 SELECT value::jsonb->>'reviewId' INTO rid FROM public.kulto_kv WHERE key='kulto:private:review-claim:KULTO-261215-AAAA';
 IF (SELECT value::jsonb->>'status' FROM public.kulto_kv WHERE key='kulto:review:'||rid)<>'pendiente' THEN RAISE EXCEPTION 'Unmoderated review'; END IF;
 IF has_function_privilege('anon','public.kulto_submit_verified_review(text,text,text,integer,text)','EXECUTE') OR has_function_privilege('authenticated','public.kulto_admin_review_action(text,text,integer)','EXECUTE') THEN RAISE EXCEPTION 'Public review RPC'; END IF;
END;
$test$;
SET LOCAL ROLE anon;
DO $test$
BEGIN
 IF EXISTS(SELECT 1 FROM public.kulto_kv WHERE key LIKE 'kulto:review:%') THEN RAISE EXCEPTION 'Pending review public'; END IF;
END;
$test$;
RESET ROLE;
SELECT public.kulto_admin_review_action((SELECT value::jsonb->>'reviewId' FROM public.kulto_kv WHERE key='kulto:private:review-claim:KULTO-261215-AAAA'),'approve',NULL);
SET LOCAL ROLE anon;
DO $test$
DECLARE n integer;
BEGIN
 IF (SELECT count(*) FROM public.kulto_kv WHERE key LIKE 'kulto:review:%')<>1 THEN RAISE EXCEPTION 'Approved review hidden'; END IF;
 UPDATE public.kulto_kv SET value='{}' WHERE key LIKE 'kulto:review:%';
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>0 THEN RAISE EXCEPTION 'Anonymous modified review'; END IF;
 DELETE FROM public.kulto_kv WHERE key LIKE 'kulto:review:%';
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>0 THEN RAISE EXCEPTION 'Anonymous deleted review'; END IF;
END;
$test$;
RESET ROLE;
ROLLBACK;
