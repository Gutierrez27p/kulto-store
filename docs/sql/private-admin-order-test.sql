BEGIN;
DO $test$
DECLARE id text:='KULTO-261215-AAAA'; ord jsonb; failed boolean;
BEGIN
 IF EXISTS(SELECT 1 FROM public.kulto_kv) THEN RAISE EXCEPTION 'Disposable empty database required'; END IF;
 IF has_function_privilege('anon','public.kulto_admin_order_action(text,text,jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.kulto_admin_order_action(text,text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Public admin mutation'; END IF;
 INSERT INTO public.kulto_kv(key,value) VALUES ('kulto:order:'||id,'{"id":"KULTO-261215-AAAA","status":"pendiente","payment":{"percent":30},"paymentStatus":"pendiente","total":20,"items":[]}');
 failed:=false;
 BEGIN
  PERFORM public.kulto_admin_order_action(id,'status','"completado"');
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM<>'Payment needs review' THEN RAISE; END IF; failed:=true;
 END;
 IF NOT failed THEN RAISE EXCEPTION 'Unpaid order completed'; END IF;
 ord:=public.kulto_admin_order_action(id,'paymentStatus','"sena"');
 IF ord->>'paymentStatus'<>'sena' THEN RAISE EXCEPTION 'Deposit not recorded'; END IF;
 failed:=false;
 BEGIN
  PERFORM public.kulto_admin_order_action(id,'paymentStatus','"pendiente"');
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM<>'Payment needs review' THEN RAISE; END IF; failed:=true;
 END;
 IF NOT failed THEN RAISE EXCEPTION 'Deposit silently downgraded'; END IF;
 ord:=public.kulto_admin_order_action(id,'paymentStatus','"pagado"');
 ord:=public.kulto_admin_order_action(id,'localStatus','"entregado"');
 IF ord->>'status'<>'completado' OR ord->>'paymentStatus'<>'pagado' OR ord->'total'<>'20'::jsonb THEN RAISE EXCEPTION 'Order mutation corrupted financial fields'; END IF;
 ord:=public.kulto_admin_order_action(id,'archive','true');
 IF ord->'archived'<>'true'::jsonb THEN RAISE EXCEPTION 'Archive not recorded'; END IF;
 failed:=false;
 BEGIN
  PERFORM public.kulto_admin_order_action(id,'trackingNumber','"javascript:alert(1)"');
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM<>'Invalid tracking number' THEN RAISE; END IF; failed:=true;
 END;
 IF NOT failed THEN RAISE EXCEPTION 'Unsafe tracking accepted'; END IF;
END;
$test$;
ROLLBACK;
