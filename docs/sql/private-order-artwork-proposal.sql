-- Draft: link an already verified private artwork manifest to the order in
-- the same transaction as stock reservation and receipt. No Storage API calls
-- are made here. Caller must verify object existence, ownership and metadata.
BEGIN;
CREATE POLICY "server only order notification records" ON public.kulto_kv
 AS RESTRICTIVE FOR ALL TO anon, authenticated
 USING (lower(key) NOT LIKE 'kulto:private:order-notification:%')
 WITH CHECK (lower(key) NOT LIKE 'kulto:private:order-notification:%');
CREATE OR REPLACE FUNCTION public.kulto_create_private_guest_order_v4(
  p_order jsonb,p_proof_hash text,p_request_hash text,p_catalog jsonb,p_artwork jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $fn$
DECLARE receipt jsonb; order_id text; manifest_key text; previous text;
  slots jsonb; entry record; ref jsonb; path text; n integer := 0;
  total_bytes numeric := 0; bytes numeric; marked_items jsonb;
BEGIN
  IF p_proof_hash IS NULL OR p_proof_hash !~ '^[a-f0-9]{64}$'
    OR jsonb_typeof(p_order->'items') IS DISTINCT FROM 'array'
    OR jsonb_typeof(p_artwork) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid artwork manifest';
  END IF;
  IF jsonb_array_length(p_artwork) <> jsonb_array_length(p_order->'items')
    OR jsonb_array_length(p_artwork) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Artwork line count mismatch';
  END IF;
  FOR slots IN SELECT value FROM jsonb_array_elements(p_artwork) LOOP
    IF jsonb_typeof(slots) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'Invalid artwork slots';
    END IF;
    FOR entry IN SELECT key,value FROM jsonb_each(slots) LOOP
      IF entry.key NOT IN ('designImage','previewImageFront','previewImageBack','previewImageSleeveLeft','previewImageSleeveRight')
        OR jsonb_typeof(entry.value) IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'Invalid artwork slot';
      END IF;
      ref := entry.value;
      path := ref->>'path';
      IF ref->>'bucket' IS DISTINCT FROM 'kulto-private-artwork'
        OR path IS NULL
        OR path !~ ('^checkout/'||p_proof_hash||'/[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}[.](png|jpg|webp)$')
        OR coalesce(ref->>'sha256','') !~ '^[a-f0-9]{64}$'
        OR jsonb_typeof(ref->'size') IS DISTINCT FROM 'number'
        OR coalesce(ref->>'mime','') NOT IN ('image/png','image/jpeg','image/webp')
        OR (ref->>'mime'='image/png' AND right(path,4)<>'.png')
        OR (ref->>'mime'='image/jpeg' AND right(path,4)<>'.jpg')
        OR (ref->>'mime'='image/webp' AND right(path,5)<>'.webp') THEN
        RAISE EXCEPTION 'Invalid artwork reference';
      END IF;
      bytes := (ref->>'size')::numeric;
      IF bytes NOT BETWEEN 1 AND 3145728 OR trunc(bytes)<>bytes THEN
        RAISE EXCEPTION 'Invalid artwork size';
      END IF;
      n := n+1;
      total_bytes := total_bytes+bytes;
      IF n>20 OR total_bytes>20971520 THEN RAISE EXCEPTION 'Artwork budget exceeded'; END IF;
    END LOOP;
  END LOOP;
  -- v3 acquires the shared transaction lock. Any exception here also rolls
  -- back its stock changes and its receipt. Old v3 orders cannot be backfilled
  -- with a different order ID on a retry.
  -- Publish only the names of the available slots in the order, never paths or URLs.
  SELECT jsonb_agg((line.item - 'privateArtworkSlots') || jsonb_build_object(
    'privateArtworkSlots', (SELECT coalesce(jsonb_agg(slot ORDER BY slot),'[]'::jsonb) FROM jsonb_object_keys(art.item) AS s(slot))
  ) ORDER BY line.idx) INTO marked_items
  FROM jsonb_array_elements(p_order->'items') WITH ORDINALITY AS line(item,idx)
  JOIN jsonb_array_elements(p_artwork) WITH ORDINALITY AS art(item,idx) ON art.idx=line.idx;
  receipt := public.kulto_create_private_guest_order_v3(jsonb_set(p_order,'{items}',marked_items),p_proof_hash,p_request_hash,p_catalog);
  order_id := receipt->>'orderId';
  manifest_key := 'kulto:private:order-artwork:'||order_id;
  SELECT value INTO previous FROM public.kulto_kv WHERE key=manifest_key FOR UPDATE;
  IF FOUND THEN
    IF previous::jsonb IS DISTINCT FROM jsonb_build_object('orderId',order_id,'proofHash',p_proof_hash,'items',p_artwork) THEN
      RAISE EXCEPTION 'Artwork manifest mismatch';
    END IF;
  ELSE
    IF order_id IS DISTINCT FROM p_order->>'id' THEN
      RAISE EXCEPTION 'Missing original artwork manifest';
    END IF;
    INSERT INTO public.kulto_kv(key,value,updated_at)
      VALUES (manifest_key,jsonb_build_object('orderId',order_id,'proofHash',p_proof_hash,'items',p_artwork)::text,now());
  END IF;
  -- Freeze a minimal notification snapshot in the same transaction. The
  -- public order row is not a trusted source for mail recipients or totals.
  IF order_id = p_order->>'id' THEN
    INSERT INTO public.kulto_kv(key,value,updated_at)
      VALUES ('kulto:private:order-notification:'||order_id,
        jsonb_build_object('orderId',order_id,'customerEmail',p_order->'customerEmail',
          'total',p_order->'total','createdAt',now())::text,now())
      ON CONFLICT(key) DO NOTHING;
  END IF;
  RETURN receipt;
END;
$fn$;
REVOKE ALL ON FUNCTION public.kulto_create_private_guest_order_v4(jsonb,text,text,jsonb,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kulto_create_private_guest_order_v4(jsonb,text,text,jsonb,jsonb) TO service_role;
COMMIT;
-- Release gates: real storage validation, checkout endpoint, rate limits,
-- private order RLS, and browser integration must be completed before use.
