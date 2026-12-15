-- Draft: contact submission and immutable idempotency receipt; no activation here.
BEGIN;
CREATE POLICY "server only contact proof receipts" ON public.kulto_kv AS RESTRICTIVE FOR ALL TO anon,authenticated
 USING(lower(key) NOT LIKE 'kulto:private:contact-proof:%') WITH CHECK(lower(key) NOT LIKE 'kulto:private:contact-proof:%');
CREATE OR REPLACE FUNCTION public.kulto_create_verified_contact(p_proof_hash text,p_request_hash text,p_ticket jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $fn$
DECLARE proof_key text; ticket_key text; idx jsonb; existing jsonb; ticket jsonb; id text;
BEGIN
 IF p_proof_hash IS NULL OR p_proof_hash !~ '^[a-f0-9]{64}$' OR p_request_hash IS NULL OR p_request_hash !~ '^[a-f0-9]{64}$'
  OR jsonb_typeof(p_ticket) IS DISTINCT FROM 'object'
  OR length(coalesce(p_ticket->>'name','')) NOT BETWEEN 1 AND 120
  OR length(coalesce(p_ticket->>'email','')) NOT BETWEEN 3 AND 200
  OR length(coalesce(p_ticket->>'message','')) NOT BETWEEN 1 AND 3000
  OR coalesce(p_ticket->>'subject','') NOT IN ('Consulta general','Estado de mi pedido','Cambios y devoluciones','Talles y medidas','Otro') THEN
  RAISE EXCEPTION 'Invalid contact ticket';
 END IF;
 LOCK TABLE public.kulto_kv IN ROW EXCLUSIVE MODE;
 IF NOT public.kulto_assert_private_checkout_ready() OR NOT EXISTS(
  SELECT 1 FROM pg_catalog.pg_policy p WHERE p.polrelid='public.kulto_kv'::regclass
  AND p.polname='contact records restricted to verified owner' AND NOT p.polpermissive AND p.polcmd='*'
  AND p.polqual IS NOT NULL AND p.polwithcheck IS NOT NULL
  AND p.polroles @> ARRAY[(SELECT oid FROM pg_catalog.pg_roles WHERE rolname='anon'),(SELECT oid FROM pg_catalog.pg_roles WHERE rolname='authenticated')]
 ) THEN RAISE EXCEPTION 'Private contact cutover not ready'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(190624,30);
 proof_key:='kulto:private:contact-proof:'||p_proof_hash;
 SELECT value::jsonb INTO existing FROM public.kulto_kv WHERE key=proof_key FOR UPDATE;
 IF FOUND THEN
  IF existing->>'requestHash' IS DISTINCT FROM p_request_hash THEN RAISE EXCEPTION 'Contact request mismatch'; END IF;
  RETURN existing;
 END IF;
 id:='ctc-'||left(p_proof_hash,32);
 ticket_key:='kulto:contact:'||id;
 ticket:=jsonb_build_object('id',id,'name',p_ticket->>'name','email',p_ticket->>'email','subject',p_ticket->>'subject','message',p_ticket->>'message',
 'createdAt',floor(extract(epoch from now())*1000),'status','pendiente','changeDecision','','discountPercent',NULL,'discountCode',NULL,'adminReply','','repliedAt',NULL);
 SELECT value::jsonb INTO idx FROM public.kulto_kv WHERE key='kulto:contact-index' FOR UPDATE;
 IF NOT FOUND THEN idx:='[]'; END IF;
 IF jsonb_typeof(idx) IS DISTINCT FROM 'array' OR idx ? id THEN RAISE EXCEPTION 'Invalid contact index'; END IF;
 INSERT INTO public.kulto_kv(key,value,updated_at) VALUES(ticket_key,ticket::text,now());
 INSERT INTO public.kulto_kv(key,value,updated_at) VALUES('kulto:contact-index',(idx||jsonb_build_array(id))::text,now())
 ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at;
 existing:=jsonb_build_object('id',id,'requestHash',p_request_hash,'createdAt',now());
 INSERT INTO public.kulto_kv(key,value,updated_at) VALUES(proof_key,existing::text,now());
 RETURN existing;
END;
$fn$;
REVOKE ALL ON FUNCTION public.kulto_create_verified_contact(text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.kulto_create_verified_contact(text,text,jsonb) TO service_role;
COMMIT;
