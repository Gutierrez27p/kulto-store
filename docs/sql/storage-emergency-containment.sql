-- Applied to production via Supabase migration remove_public_photo_delete_policy.
-- Partial containment only: public INSERT and UPDATE remain and must be replaced
-- by authorized upload routes. Do not restore unrestricted deletion.
DROP POLICY IF EXISTS "public delete photos" ON storage.objects;
-- Verify policy inventory without reading customer data or deleting objects.
SELECT policyname, cmd, roles FROM pg_policies WHERE schemaname='storage' AND tablename='objects' ORDER BY policyname;
