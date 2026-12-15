-- Draft: distributed OTP throttling. Server HMACs emails; never store OTPs or raw emails.
BEGIN;
CREATE POLICY "server only verification budgets" ON public.kulto_kv AS RESTRICTIVE FOR ALL TO anon,authenticated
 USING(lower(key) NOT LIKE 'kulto:private:verify:%') WITH CHECK(lower(key) NOT LIKE 'kulto:private:verify:%');
CREATE OR REPLACE FUNCTION public.kulto_claim_verify_attempt(p_action text,p_email_hash text,p_challenge_hash text DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $fn$
DECLARE window_key text; keys text[]; limits integer[]; current_count integer; counts integer[]:=ARRAY[]::integer[]; i integer;
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('send','check','consume')
 OR p_email_hash IS NULL OR p_email_hash !~ '^[a-f0-9]{64}$'
 OR (p_action<>'send' AND (p_challenge_hash IS NULL OR p_challenge_hash !~ '^[a-f0-9]{64}$')) THEN RAISE EXCEPTION 'Invalid verification request'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(190624,29);
 window_key:=floor(extract(epoch from now())/900)::bigint::text;
 IF p_action='consume' THEN
   IF NOT EXISTS(SELECT 1 FROM public.kulto_kv WHERE key='kulto:private:verify:challenge:'||p_challenge_hash)
     OR EXISTS(SELECT 1 FROM public.kulto_kv WHERE key='kulto:private:verify:used:'||p_challenge_hash) THEN RETURN false; END IF;
   INSERT INTO public.kulto_kv(key,value,updated_at) VALUES('kulto:private:verify:used:'||p_challenge_hash,'1',now());
   RETURN true;
 END IF;
 IF p_action='check' AND EXISTS(SELECT 1 FROM public.kulto_kv WHERE key='kulto:private:verify:used:'||p_challenge_hash) THEN RETURN false; END IF;
 keys:=ARRAY['kulto:private:verify:'||p_action||':global:'||window_key,'kulto:private:verify:'||p_action||':email:'||window_key||':'||p_email_hash];
 limits:=CASE WHEN p_action='send' THEN ARRAY[100,5] ELSE ARRAY[500,30] END;
 IF p_action='check' THEN keys:=array_append(keys,'kulto:private:verify:challenge:'||p_challenge_hash); limits:=array_append(limits,5); END IF;
 FOR i IN 1..array_length(keys,1) LOOP
  SELECT value::integer INTO current_count FROM public.kulto_kv WHERE key=keys[i] FOR UPDATE;
  IF NOT FOUND THEN current_count:=0; END IF;
  IF current_count<0 OR current_count>=limits[i] THEN RETURN false; END IF;
  counts:=array_append(counts,current_count+1);
 END LOOP;
 FOR i IN 1..array_length(keys,1) LOOP
  INSERT INTO public.kulto_kv(key,value,updated_at) VALUES(keys[i],counts[i]::text,now())
  ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at;
 END LOOP;
 RETURN true;
END;
$fn$;
REVOKE ALL ON FUNCTION public.kulto_claim_verify_attempt(text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.kulto_claim_verify_attempt(text,text,text) TO service_role;
COMMIT;
-- Old counters need a retention job; challenge records must live beyond OTP expiry.
