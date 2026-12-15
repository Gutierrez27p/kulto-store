-- CUTOVER ONLY: do not run while legacy checkout, admin updates or tracking
-- use direct browser KV access. Keep the existing public catalog policies.
-- The owner SELECT condition matches the already verified owner identity.
-- All order mutations must use reviewed server RPCs, including cancellation,
-- payment status, tracking updates, archiving and deletion.
BEGIN;
CREATE POLICY "order records visible only to verified owner"
 ON public.kulto_kv AS RESTRICTIVE FOR SELECT TO anon, authenticated
 USING (
  (lower(key) <> 'kulto:order-index' AND lower(key) NOT LIKE 'kulto:order:%')
  OR ((SELECT auth.uid()) = '383af8c8-2f8c-47e3-a4b3-2297aaa16a95'::uuid
      AND (SELECT auth.jwt()->>'is_anonymous') IS DISTINCT FROM 'true')
 );
CREATE POLICY "order records inserted only by server"
 ON public.kulto_kv AS RESTRICTIVE FOR INSERT TO anon, authenticated
 WITH CHECK (lower(key) <> 'kulto:order-index' AND lower(key) NOT LIKE 'kulto:order:%');
CREATE POLICY "order records updated only by server"
 ON public.kulto_kv AS RESTRICTIVE FOR UPDATE TO anon, authenticated
 USING (lower(key) <> 'kulto:order-index' AND lower(key) NOT LIKE 'kulto:order:%')
 WITH CHECK (lower(key) <> 'kulto:order-index' AND lower(key) NOT LIKE 'kulto:order:%');
CREATE POLICY "order records deleted only by server"
 ON public.kulto_kv AS RESTRICTIVE FOR DELETE TO anon, authenticated
 USING (lower(key) <> 'kulto:order-index' AND lower(key) NOT LIKE 'kulto:order:%');
CREATE POLICY "contact records restricted to verified owner"
 ON public.kulto_kv AS RESTRICTIVE FOR ALL TO anon,authenticated
 USING ((lower(key)<>'kulto:contact-index' AND lower(key) NOT LIKE 'kulto:contact:%')
 OR ((SELECT auth.uid())='383af8c8-2f8c-47e3-a4b3-2297aaa16a95'::uuid AND (SELECT auth.jwt()->>'is_anonymous') IS DISTINCT FROM 'true'))
 WITH CHECK ((lower(key)<>'kulto:contact-index' AND lower(key) NOT LIKE 'kulto:contact:%')
 OR ((SELECT auth.uid())='383af8c8-2f8c-47e3-a4b3-2297aaa16a95'::uuid AND (SELECT auth.jwt()->>'is_anonymous') IS DISTINCT FROM 'true'));
-- Review index contains opaque IDs only. Pending review rows are owner-only.
CREATE POLICY "reviews public only when approved" ON public.kulto_kv AS RESTRICTIVE FOR SELECT TO anon,authenticated
 USING (lower(key) NOT LIKE 'kulto:review:%' OR
 ((SELECT auth.uid())='383af8c8-2f8c-47e3-a4b3-2297aaa16a95'::uuid AND (SELECT auth.jwt()->>'is_anonymous') IS DISTINCT FROM 'true')
 OR CASE WHEN value IS JSON OBJECT THEN value::jsonb->>'status'='aprobada' AND NOT(value::jsonb ? 'orderId') AND NOT(value::jsonb ? 'customerEmail') ELSE false END);
CREATE POLICY "reviews writes owner only" ON public.kulto_kv AS RESTRICTIVE FOR ALL TO anon,authenticated
 USING (lower(key) NOT LIKE 'kulto:review:%' AND lower(key)<>'kulto:review-index' OR
 ((SELECT auth.uid())='383af8c8-2f8c-47e3-a4b3-2297aaa16a95'::uuid AND (SELECT auth.jwt()->>'is_anonymous') IS DISTINCT FROM 'true')
 OR (lower(key)='kulto:review-index' OR (lower(key) LIKE 'kulto:review:%' AND CASE WHEN value IS JSON OBJECT THEN value::jsonb->>'status'='aprobada' AND NOT(value::jsonb ? 'orderId') AND NOT(value::jsonb ? 'customerEmail') ELSE false END)))
 WITH CHECK (lower(key) NOT LIKE 'kulto:review:%' AND lower(key)<>'kulto:review-index' OR
 ((SELECT auth.uid())='383af8c8-2f8c-47e3-a4b3-2297aaa16a95'::uuid AND (SELECT auth.jwt()->>'is_anonymous') IS DISTINCT FROM 'true'));
-- FOR ALL alone would permit deletion of visible rows, so restrict mutations separately.
CREATE POLICY "reviews update owner only" ON public.kulto_kv AS RESTRICTIVE FOR UPDATE TO anon,authenticated
 USING (lower(key) NOT LIKE 'kulto:review:%' AND lower(key)<>'kulto:review-index' OR
 ((SELECT auth.uid())='383af8c8-2f8c-47e3-a4b3-2297aaa16a95'::uuid AND (SELECT auth.jwt()->>'is_anonymous') IS DISTINCT FROM 'true'));
CREATE POLICY "reviews delete owner only" ON public.kulto_kv AS RESTRICTIVE FOR DELETE TO anon,authenticated
 USING (lower(key) NOT LIKE 'kulto:review:%' AND lower(key)<>'kulto:review-index' OR
 ((SELECT auth.uid())='383af8c8-2f8c-47e3-a4b3-2297aaa16a95'::uuid AND (SELECT auth.jwt()->>'is_anonymous') IS DISTINCT FROM 'true'));
COMMIT;
-- Release gates:
-- 1. Verified owner UUID and RLS enabled, service-role bypass confirmed.
-- 2. Private checkout, receipt recovery, email rate limits, authorized admin
--    mutations, review flow and tracking verified in staging.
-- 3. Audit historical orders. Do not infer verified ownership from legacy KV.
-- 4. Coordinate frontend cutover and old API retirement; do not activate early.
-- 5. Verify anon and non-owner cannot read or modify records; owner can read
--    but cannot mutate directly; product reads remain available.
