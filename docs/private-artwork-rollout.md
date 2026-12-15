# Private customer artwork rollout

The Supabase migration `private_customer_artwork_bucket` created the private bucket `kulto-private-artwork` with a 5 MiB limit and PNG/JPEG/WebP MIME allowlist. A restrictive storage.objects policy named "private artwork server only" excludes this bucket for anon and authenticated roles for all operations. Existing catalog storage was left unchanged.

Server helpers in src/server-private-artwork.js screen image signatures, limit each binary payload to 3 MiB, use proof-scoped random object keys and return object references, not public URLs. Signed owner links expire after 60 seconds. Helpers are not public endpoints. Signature screening is not a full image decoder.

## Release gates
- Verify server credential configuration and owner authorization using Supabase Auth.
- Implement authenticated, rate-limited uploads with full image decode, dimension limits and a per-checkout file/byte budget. Do not fetch arbitrary remote URLs.
- Check stored object metadata, proof ownership and existence before attaching references to a verified order. Ensure private order records cannot be read or changed by browser roles.
- Integrate both existing personalization flows and administrator previews; do not silently discard submitted artwork or fall back to the public catalog bucket.
- Implement orphan cleanup and retention policy using the Storage API, not direct storage.objects deletes.
- Test access with real anonymous, authenticated and owner sessions; signed URLs must be issued only after authorizing a specific order.
- Audit historical orders and any public artwork references before migrating or deleting anything. Never move or delete catalog images based on filename alone.
- Keep checkout feature flag disabled until all release gates are satisfied.
