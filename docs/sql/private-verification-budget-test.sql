BEGIN;
DO $test$
DECLARE p text:=repeat('a',64); c text:=repeat('b',64); i integer;
BEGIN
 IF EXISTS(SELECT 1 FROM public.kulto_kv) THEN RAISE EXCEPTION 'Disposable empty database required'; END IF;
 IF has_function_privilege('anon','public.kulto_claim_verify_attempt(text,text,text)','EXECUTE') OR has_function_privilege('authenticated','public.kulto_claim_verify_attempt(text,text,text)','EXECUTE') THEN RAISE EXCEPTION 'Public OTP quota access'; END IF;
 FOR i IN 1..5 LOOP
  IF NOT public.kulto_claim_verify_attempt('send',p,NULL) THEN RAISE EXCEPTION 'Valid send blocked'; END IF;
  IF NOT public.kulto_claim_verify_attempt('check',p,c) THEN RAISE EXCEPTION 'Valid check blocked'; END IF;
 END LOOP;
 IF public.kulto_claim_verify_attempt('send',p,NULL) OR public.kulto_claim_verify_attempt('check',p,c) THEN RAISE EXCEPTION 'Limit exceeded'; END IF;
 IF NOT public.kulto_claim_verify_attempt('consume',p,c) OR public.kulto_claim_verify_attempt('consume',p,c) THEN RAISE EXCEPTION 'Challenge reuse'; END IF;
 IF public.kulto_claim_verify_attempt('check',p,c) THEN RAISE EXCEPTION 'Consumed challenge checked'; END IF;
 IF public.kulto_claim_verify_attempt('consume',p,repeat('c',64)) THEN RAISE EXCEPTION 'Unattempted challenge consumed'; END IF;
END;
$test$;
ROLLBACK;
