-- Draft only. Server-only upload budget, shared across Vercel instances.
-- Charge attempted uploads before writing bytes; failures consume budget too.
-- Email hash must derive from verified normalized email, never client input.
BEGIN;
CREATE POLICY "server only artwork upload budgets" ON public.kulto_kv
 AS RESTRICTIVE FOR ALL TO anon, authenticated
 USING (lower(key) NOT LIKE 'kulto:private:artwork-upload:%')
 WITH CHECK (lower(key) NOT LIKE 'kulto:private:artwork-upload:%');

CREATE OR REPLACE FUNCTION public.kulto_claim_artwork_upload(
 p_proof_hash text,p_email_hash text,p_bytes integer
) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $fn$
DECLARE day_key text; scope_keys text[]; max_counts integer[];
 max_bytes bigint[]; counter_key text; raw text; old_value jsonb;
 counts bigint[] := ARRAY[]::bigint[]; sizes bigint[] := ARRAY[]::bigint[];
 old_count bigint; old_bytes bigint; i integer;
BEGIN
 IF p_proof_hash IS NULL OR p_proof_hash !~ '^[a-f0-9]{64}$'
 OR p_email_hash IS NULL OR p_email_hash !~ '^[a-f0-9]{64}$'
 OR p_bytes IS NULL OR p_bytes NOT BETWEEN 1 AND 3145728 THEN
   RAISE EXCEPTION 'Invalid upload budget request';
 END IF;
 -- Use the same lock as checkout so an already consumed proof cannot upload.
 PERFORM pg_catalog.pg_advisory_xact_lock(190624,28);
 IF EXISTS(SELECT 1 FROM public.kulto_kv WHERE key='kulto:private:checkout-proof:'||p_proof_hash) THEN
   RETURN false;
 END IF;
 day_key := to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD');
 scope_keys := ARRAY[
   'kulto:private:artwork-upload:proof:'||p_proof_hash,
   'kulto:private:artwork-upload:email:'||day_key||':'||p_email_hash,
   'kulto:private:artwork-upload:global:'||day_key
 ];
 max_counts := ARRAY[20,60,200];
 max_bytes := ARRAY[20971520,62914560,209715200]::bigint[];
 FOR i IN 1..3 LOOP
   counter_key := scope_keys[i];
   SELECT value INTO raw FROM public.kulto_kv WHERE key=counter_key FOR UPDATE;
   old_value := CASE WHEN FOUND THEN raw::jsonb ELSE '{"count":0,"bytes":0}'::jsonb END;
   IF jsonb_typeof(old_value->'count') IS DISTINCT FROM 'number'
      OR jsonb_typeof(old_value->'bytes') IS DISTINCT FROM 'number'
      OR coalesce(old_value->>'count','') !~ '^[0-9]+$'
      OR coalesce(old_value->>'bytes','') !~ '^[0-9]+$' THEN
     RAISE EXCEPTION 'Invalid upload budget';
   END IF;
   old_count := (old_value->>'count')::bigint;
   old_bytes := (old_value->>'bytes')::bigint;
   IF old_count >= max_counts[i] OR old_bytes > max_bytes[i]-p_bytes THEN RETURN false; END IF;
   counts := array_append(counts,old_count+1);
   sizes := array_append(sizes,old_bytes+p_bytes);
 END LOOP;
 -- All scopes pass before changing any counter.
 FOR i IN 1..3 LOOP
   INSERT INTO public.kulto_kv(key,value,updated_at)
    VALUES(scope_keys[i],jsonb_build_object('count',counts[i],'bytes',sizes[i])::text,now())
    ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at;
 END LOOP;
 RETURN true;
END;
$fn$;
REVOKE ALL ON FUNCTION public.kulto_claim_artwork_upload(text,text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kulto_claim_artwork_upload(text,text,integer) TO service_role;
-- Cheap count-only gate before decoding; separate from actual storage budget.
CREATE OR REPLACE FUNCTION public.kulto_claim_artwork_processing(p_proof_hash text,p_email_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $fn$
DECLARE day_key text; keys text[]; limits integer[]:=ARRAY[30,90,300]; counts integer[]:=ARRAY[]::integer[]; n integer; i integer;
BEGIN
 IF p_proof_hash IS NULL OR p_proof_hash !~ '^[a-f0-9]{64}$' OR p_email_hash IS NULL OR p_email_hash !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invalid processing request'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(190624,28);
 IF EXISTS(SELECT 1 FROM public.kulto_kv WHERE key='kulto:private:checkout-proof:'||p_proof_hash) THEN RETURN false; END IF;
 day_key:=to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD');
 keys:=ARRAY['kulto:private:artwork-upload:processing:proof:'||p_proof_hash,'kulto:private:artwork-upload:processing:email:'||day_key||':'||p_email_hash,'kulto:private:artwork-upload:processing:global:'||day_key];
 FOR i IN 1..3 LOOP
  SELECT value::integer INTO n FROM public.kulto_kv WHERE key=keys[i] FOR UPDATE;
  IF NOT FOUND THEN n:=0; END IF;
  IF n<0 OR n>=limits[i] THEN RETURN false; END IF;
  counts:=array_append(counts,n+1);
 END LOOP;
 FOR i IN 1..3 LOOP
  INSERT INTO public.kulto_kv(key,value,updated_at) VALUES(keys[i],counts[i]::text,now())
  ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at;
 END LOOP;
 RETURN true;
END;
$fn$;
REVOKE ALL ON FUNCTION public.kulto_claim_artwork_processing(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.kulto_claim_artwork_processing(text,text) TO service_role;
COMMIT;
-- Separate release gates: proof validation and OTP throttling, full image decoding,
-- file ownership/existence checks, cleanup of orphaned objects and old counters.
-- Fixed UTC-day budgets are not rolling 24-hour windows.
