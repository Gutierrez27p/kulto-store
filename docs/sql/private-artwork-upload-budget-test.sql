-- Run only against the isolated CI database.
BEGIN;
DO $test$
DECLARE p text := repeat('a',64); e text := repeat('b',64); i integer;
 global_key text := 'kulto:private:artwork-upload:global:'||to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD');
BEGIN
 IF EXISTS(SELECT 1 FROM public.kulto_kv) THEN RAISE EXCEPTION 'Disposable empty database required'; END IF;
 IF has_function_privilege('anon','public.kulto_claim_artwork_upload(text,text,integer)','EXECUTE')
 OR has_function_privilege('authenticated','public.kulto_claim_artwork_upload(text,text,integer)','EXECUTE') THEN
   RAISE EXCEPTION 'Browser roles must not execute quota RPC';
 END IF;
 FOR i IN 1..20 LOOP
   IF NOT public.kulto_claim_artwork_upload(p,e,1) THEN RAISE EXCEPTION 'Valid attempt rejected'; END IF;
 END LOOP;
 IF public.kulto_claim_artwork_upload(p,e,1) THEN RAISE EXCEPTION 'Proof count exceeded'; END IF;
 IF (SELECT value::jsonb->>'count' FROM public.kulto_kv WHERE key=global_key) IS DISTINCT FROM '20' THEN
   RAISE EXCEPTION 'Rejected request charged other scopes';
 END IF;
 FOR i IN 1..6 LOOP
   IF NOT public.kulto_claim_artwork_upload(repeat('c',64),e,3145728) THEN RAISE EXCEPTION 'Valid bytes rejected'; END IF;
 END LOOP;
 IF public.kulto_claim_artwork_upload(repeat('c',64),e,3145728) THEN RAISE EXCEPTION 'Proof bytes exceeded'; END IF;
 INSERT INTO public.kulto_kv(key,value) VALUES ('kulto:private:checkout-proof:'||repeat('d',64),'{}');
 IF public.kulto_claim_artwork_upload(repeat('d',64),e,1) THEN RAISE EXCEPTION 'Consumed proof accepted'; END IF;
 UPDATE public.kulto_kv SET value='{"count":60,"bytes":100}' WHERE key='kulto:private:artwork-upload:email:'||to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD')||':'||e;
 IF public.kulto_claim_artwork_upload(repeat('e',64),e,1) THEN RAISE EXCEPTION 'Email quota exceeded'; END IF;
 UPDATE public.kulto_kv SET value='{"count":200,"bytes":100}' WHERE key=global_key;
 IF public.kulto_claim_artwork_upload(repeat('e',64),repeat('f',64),1) THEN RAISE EXCEPTION 'Global quota exceeded'; END IF;
 FOR i IN 1..30 LOOP
   IF NOT public.kulto_claim_artwork_processing(p,e) THEN RAISE EXCEPTION 'Processing attempt rejected too soon'; END IF;
 END LOOP;
 IF public.kulto_claim_artwork_processing(p,e) OR public.kulto_claim_artwork_processing(repeat('d',64),e) THEN RAISE EXCEPTION 'Processing quota or consumed proof bypass'; END IF;
END;
$test$;
ROLLBACK;
