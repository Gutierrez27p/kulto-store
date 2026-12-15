#!/usr/bin/env bash
# Isolated PostgreSQL CI only. Independent sessions contend for one unit.
set -euo pipefail
[[ "${PGDATABASE:-}" == checkout_test && "${PGHOST:-}" == 127.0.0.1 ]]
PSQL=(psql -X -v ON_ERROR_STOP=1 -q)
"${PSQL[@]}" <<'SQL'
DO $guard$
BEGIN
 IF current_database()<>'checkout_test' OR EXISTS(SELECT 1 FROM public.kulto_kv) THEN RAISE EXCEPTION 'Disposable empty database required'; END IF;
END;
$guard$;
INSERT INTO public.kulto_kv(key,value) VALUES ('kulto:settings','{}'),('kulto:product:race','{"id":"race","stock":1}');
SQL
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
# Capture identical pre-transaction catalog snapshots for both sessions.
snapshot=$("${PSQL[@]}" -Atc "select jsonb_object_agg(key,value) from public.kulto_kv")
run_purchase() {
 local id=$1 proof=$2 req=$3
 "${PSQL[@]}" -v id="$id" -v proof="$proof" -v request="$req" -v snapshot="$snapshot" <<'SQL'
BEGIN;
SET LOCAL ROLE service_role;
SET LOCAL statement_timeout='15s';
SELECT public.kulto_create_private_guest_order_v5(
 jsonb_build_object('id',:'id','customerEmail','ci@example.invalid','status','pendiente','paymentStatus','pendiente','total',15,'items','[{"productId":"race","qty":1}]'::jsonb),
 repeat(:'proof',64),repeat(:'request',64),:'snapshot'::jsonb,'[{}]'::jsonb);
SELECT pg_sleep(0.5);
COMMIT;
SQL
}
set +e
run_purchase KULTO-261215-AAAA a b >"$work/a" 2>&1 & first=$!
run_purchase KULTO-261215-BBBB c d >"$work/b" 2>&1 & second=$!
wait "$first"; s1=$?
wait "$second"; s2=$?
set -e
if ! { [[ "$s1" == 0 && "$s2" != 0 ]] || [[ "$s1" != 0 && "$s2" == 0 ]]; }; then cat "$work/a" "$work/b"; exit 1; fi
if [[ "$s1" != 0 ]]; then grep -q 'Catalog changed' "$work/a"; else grep -q 'Catalog changed' "$work/b"; fi
"${PSQL[@]}" <<'SQL'
DO $test$
BEGIN
 IF (SELECT value::jsonb->>'stock' FROM public.kulto_kv WHERE key='kulto:product:race') IS DISTINCT FROM '0' THEN RAISE EXCEPTION 'Incorrect remaining stock'; END IF;
 IF (SELECT count(*) FROM public.kulto_kv WHERE key LIKE 'kulto:order:%')<>1 THEN RAISE EXCEPTION 'Concurrent duplicate order'; END IF;
 IF (SELECT count(*) FROM public.kulto_kv WHERE key LIKE 'kulto:private:checkout-proof:%')<>1 THEN RAISE EXCEPTION 'Concurrent duplicate receipt'; END IF;
 IF (SELECT count(*) FROM public.kulto_kv WHERE key LIKE 'kulto:private:stock-reservation:%')<>1 THEN RAISE EXCEPTION 'Concurrent duplicate reservation'; END IF;
 IF (SELECT jsonb_array_length(value::jsonb) FROM public.kulto_kv WHERE key='kulto:order-index') IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'Order index inconsistent'; END IF;
END;
$test$;
TRUNCATE public.kulto_kv;
SQL
