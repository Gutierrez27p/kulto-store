-- Draft: one moderated review per completed, verified private order.
BEGIN;
CREATE POLICY "server only review claims" ON public.kulto_kv AS RESTRICTIVE FOR ALL TO anon,authenticated
 USING(lower(key) NOT LIKE 'kulto:private:review-claim:%') WITH CHECK(lower(key) NOT LIKE 'kulto:private:review-claim:%');
CREATE OR REPLACE FUNCTION public.kulto_submit_verified_review(p_id text,p_email text,p_name text,p_rating integer,p_text text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $fn$
DECLARE ord jsonb; trusted jsonb; idx jsonb; marker text; rid text; prior jsonb; review jsonb; names jsonb; products jsonb;
BEGIN
 IF p_id IS NULL OR p_id !~ '^KULTO-[0-9]{6}-[A-Z0-9]{4}$' OR p_email IS NULL OR length(p_email)>200
 OR length(coalesce(btrim(p_name),'')) NOT BETWEEN 1 AND 80
 OR length(coalesce(btrim(p_text),'')) NOT BETWEEN 1 AND 2000 OR p_rating IS NULL OR p_rating NOT BETWEEN 1 AND 5 THEN
  RAISE EXCEPTION 'Invalid review';
 END IF;
 LOCK TABLE public.kulto_kv IN ROW EXCLUSIVE MODE;
 IF NOT public.kulto_assert_private_checkout_ready() OR NOT EXISTS(
  SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid='public.kulto_kv'::regclass
   AND polname='reviews public only when approved' AND NOT polpermissive
 ) OR NOT EXISTS(
  SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid='public.kulto_kv'::regclass
   AND polname='reviews writes owner only' AND NOT polpermissive
 ) THEN RAISE EXCEPTION 'Review cutover not ready'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(190624,28);
 SELECT value::jsonb INTO trusted FROM public.kulto_kv WHERE key='kulto:private:order-notification:'||p_id;
 SELECT value::jsonb INTO ord FROM public.kulto_kv WHERE key='kulto:order:'||p_id FOR UPDATE;
 IF trusted->>'orderId' IS DISTINCT FROM p_id OR ord->>'id' IS DISTINCT FROM p_id
 OR lower(btrim(trusted->>'customerEmail')) IS DISTINCT FROM lower(btrim(p_email))
 OR lower(btrim(ord->>'customerEmail')) IS DISTINCT FROM lower(btrim(p_email))
 OR ord->>'status' IS DISTINCT FROM 'completado' THEN RAISE EXCEPTION 'Review unavailable'; END IF;
 marker:='kulto:private:review-claim:'||p_id;
 SELECT value::jsonb INTO prior FROM public.kulto_kv WHERE key=marker FOR UPDATE;
 IF FOUND THEN RETURN jsonb_build_object('alreadySubmitted',true); END IF;
 rid:='rev-'||pg_catalog.gen_random_uuid()::text;
 SELECT coalesce(jsonb_agg(DISTINCT item->>'name') FILTER(WHERE item->>'name' IS NOT NULL),'[]'::jsonb),
 coalesce(jsonb_agg(DISTINCT item->>'productId') FILTER(WHERE item->>'productId' IS NOT NULL),'[]'::jsonb)
 INTO names,products FROM jsonb_array_elements(ord->'items') AS t(item);
 review:=jsonb_build_object('id',rid,'name',btrim(p_name),'rating',p_rating,'text',btrim(p_text),'photo',NULL,
 'source','customer','status','pendiente','items',names,'productIds',products,'date',now());
 SELECT value::jsonb INTO idx FROM public.kulto_kv WHERE key='kulto:review-index' FOR UPDATE;
 IF NOT FOUND THEN idx:='[]'; END IF;
 IF jsonb_typeof(idx) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid review index'; END IF;
 INSERT INTO public.kulto_kv(key,value,updated_at) VALUES('kulto:review:'||rid,review::text,now()),(marker,jsonb_build_object('reviewId',rid,'createdAt',now())::text,now());
 INSERT INTO public.kulto_kv(key,value,updated_at) VALUES('kulto:review-index',(idx||jsonb_build_array(rid))::text,now())
 ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at;
 RETURN jsonb_build_object('alreadySubmitted',false);
END;
$fn$;
REVOKE ALL ON FUNCTION public.kulto_submit_verified_review(text,text,text,integer,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.kulto_submit_verified_review(text,text,text,integer,text) TO service_role;
-- Owner review moderation uses the same lock as submission. Keep claim on deletion.
CREATE OR REPLACE FUNCTION public.kulto_admin_review_action(p_id text,p_action text,p_direction integer DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $fn$
DECLARE idx jsonb; rev jsonb; pos integer; dest integer; temp jsonb;
BEGIN
 IF p_id IS NULL OR p_id !~ '^rev[-_][A-Za-z0-9_-]{1,100}$' THEN RAISE EXCEPTION 'Invalid review id'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(190624,28);
 SELECT value::jsonb INTO rev FROM public.kulto_kv WHERE key='kulto:review:'||p_id FOR UPDATE;
 IF NOT FOUND OR rev->>'id' IS DISTINCT FROM p_id THEN RAISE EXCEPTION 'Review not found'; END IF;
 IF p_action='approve' THEN
  UPDATE public.kulto_kv SET value=(rev - 'orderId' - 'customerEmail' || '{"status":"aprobada"}'::jsonb)::text,updated_at=now() WHERE key='kulto:review:'||p_id;
  RETURN true;
 END IF;
 SELECT value::jsonb INTO idx FROM public.kulto_kv WHERE key='kulto:review-index' FOR UPDATE;
 IF jsonb_typeof(idx) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid review index'; END IF;
 IF p_action='delete' THEN
  DELETE FROM public.kulto_kv WHERE key='kulto:review:'||p_id;
  idx:=idx-p_id;
 ELSIF p_action='reorder' AND p_direction IN (-1,1) THEN
  SELECT (n-1)::integer INTO pos FROM jsonb_array_elements_text(idx) WITH ORDINALITY AS t(id,n) WHERE id=p_id;
  dest:=pos+p_direction;
  IF pos IS NULL OR dest<0 OR dest>=jsonb_array_length(idx) THEN RETURN false; END IF;
  temp:=idx->dest;
  idx:=jsonb_set(jsonb_set(idx,ARRAY[dest::text],idx->pos),ARRAY[pos::text],temp);
 ELSE RAISE EXCEPTION 'Unsupported review action'; END IF;
 UPDATE public.kulto_kv SET value=idx::text,updated_at=now() WHERE key='kulto:review-index';
 RETURN true;
END;
$fn$;
REVOKE ALL ON FUNCTION public.kulto_admin_review_action(text,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.kulto_admin_review_action(text,text,integer) TO service_role;
COMMIT;
