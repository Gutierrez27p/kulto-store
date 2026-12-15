BEGIN;
DO $test$
DECLARE r jsonb; duplicate jsonb; ticket jsonb:='{"name":"Test","email":"a@example.invalid","subject":"Consulta general","message":"Test message"}'; failed boolean:=false;
BEGIN
 IF current_database()<>'checkout_test' OR EXISTS(SELECT 1 FROM public.kulto_kv) THEN RAISE EXCEPTION 'Disposable empty database required'; END IF;
 IF has_function_privilege('anon','public.kulto_create_verified_contact(text,text,jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.kulto_create_verified_contact(text,text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Public contact RPC'; END IF;
 r:=public.kulto_create_verified_contact(repeat('a',64),repeat('b',64),ticket);
 duplicate:=public.kulto_create_verified_contact(repeat('a',64),repeat('b',64),ticket);
 IF r IS DISTINCT FROM duplicate OR (SELECT count(*) FROM public.kulto_kv WHERE key LIKE 'kulto:contact:%')<>1 THEN RAISE EXCEPTION 'Contact retry duplicated'; END IF;
 BEGIN
  PERFORM public.kulto_create_verified_contact(repeat('a',64),repeat('c',64),ticket);
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM<>'Contact request mismatch' THEN RAISE; END IF; failed:=true;
 END;
 IF NOT failed THEN RAISE EXCEPTION 'Changed contact accepted'; END IF;
END;
$test$;
SET LOCAL ROLE anon;
DO $test$
BEGIN
 IF EXISTS(SELECT 1 FROM public.kulto_kv WHERE lower(key) LIKE 'kulto:contact%') THEN RAISE EXCEPTION 'Contact data leaked'; END IF;
 BEGIN
  INSERT INTO public.kulto_kv(key,value) VALUES('kulto:contact:forged','{}');
  RAISE EXCEPTION 'Anonymous contact insert accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END;
$test$;
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','383af8c8-2f8c-47e3-a4b3-2297aaa16a95',true);
SELECT set_config('request.jwt.claims','{"is_anonymous":false}',true);
DO $test$
BEGIN
 IF (SELECT count(*) FROM public.kulto_kv WHERE key LIKE 'kulto:contact:%')<>1 THEN RAISE EXCEPTION 'Owner cannot read contact'; END IF;
 IF EXISTS(SELECT 1 FROM public.kulto_kv WHERE key LIKE 'kulto:private:contact-proof:%') THEN RAISE EXCEPTION 'Contact proof disclosed'; END IF;
END;
$test$;
RESET ROLE;
ROLLBACK;
