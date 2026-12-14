-- Applied in production through remove_public_photo_delete_policy and
-- remove_public_photo_update_policy. Partial containment: public INSERT remains.
-- Existing public image reads are unchanged. Existing-image replacement and
-- thumbnail regeneration require an authorized path; do not restore open writes.
DROP POLICY IF EXISTS "public delete photos" ON storage.objects;
DROP POLICY IF EXISTS "public update photos" ON storage.objects;
SELECT policyname, cmd, roles FROM pg_policies WHERE schemaname='storage' AND tablename='objects' ORDER BY policyname;
