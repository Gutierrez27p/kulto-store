# Private checkout release checklist

## Installed in Supabase
Migration `install_private_checkout_server_functions_inactive` installed the eight service-only functions from tested commit b2113f516725115a14172d2b3a37d6057687d5ec and the server-only policies for notifications, artwork budgets and verification. The existing private artwork bucket and checkout ledger restrictions are active. All eight functions were verified as SECURITY INVOKER, executable by service_role and not executable by anon/authenticated. The readiness gate migration added two more service-only functions. The order access cutover policies and permanent deletion function were deliberately not installed. Do not replay already applied proposals.

The contact and review migration added three more service-only functions (13 total), all verified inaccessible to browser roles.

## Application
The private checkout feature is still disabled. Nine new HTTP operations are dispatched by a single Vercel function; old paths are rewritten to it. This avoids the Hobby plan function-count limit while preserving the original per-operation authentication and validation.

Required configuration (values must be entered directly in the dashboard, never committed or shared in chat):
- Default production transport: short-lived Vercel OIDC, exact team/project/production validation in Supabase Edge Function; no service key transfer. Direct SUPABASE_SERVICE_ROLE_KEY is optional for isolated staging. Supabase Edge Functions `kulto-vercel-identity` and `kulto-private-backend` are deployed. The authenticated preview identity probe returned HTTP 200; production-only backend operations remain gated by the RLS cutover. Check `/api/private-checkout?operation=backend-health` before activation.
- KULTO_OWNER_USER_ID (already configured in Vercel)
- KULTO_ORDER_NOTIFICATION_EMAIL (already configured for production)
- RESEND_API_KEY (already configured for production)
- RESEND_FROM_EMAIL (verify a sender/domain that can send to actual customers)
- KULTO_PRIVATE_CHECKOUT_ENABLED and VITE_PRIVATE_CHECKOUT_ENABLED remain disabled until a coordinated cutover.

## Before activating
1. Confirm the latest GitHub CI and Vercel preview are successful. Test the actual HTTP rewrites, verified owner and non-owner sessions, private storage, and real notification delivery in a protected staging environment with isolated data and credentials. Do not use real customer data for test orders.
2. Independent-session concurrency test passed. Verify test failed payment/cancellation, recovery after browser reload, and the full two personalization flows. Check admin stock editing cannot overwrite a concurrent reservation.
3. Audit any historical orders and their verified ownership; database metadata showed zero individual order rows at the last production check. Recheck immediately before cutover.
4. Existing customer registration/rewards are still in containment. The new flow supports guest orders and validated unrestricted coupons only. Verified text-only review submission and moderation are implemented; review images and historical approved reviews need migration. Manual financial amendments, refunds and permanent erasure need explicit compatible workflows; do not silently enable or discard these features.
5. Private mode restricts generic email to verified owner and uses dedicated verified contact route. Install the contact and review proposals and their cutover policies before activation; test contact, owner email, and legacy writer retirement. Restrict direct public order reads/writes using the reviewed cutover proposal only when the old purchase flow cannot run. Avoid a deployment that serves the new private API while order rows are publicly accessible.
6. Establish orphan-artwork/counter retention, monitoring and a recovery process for unsent notifications. Confirm the owner understands that archived and cancelled orders remain in the history.
7. Stage, verify, then coordinate the feature flags and RLS cutover. Roll back to a safe maintenance state rather than restoring public reads of private orders.

Supabase advisor still reports leaked password protection disabled; review Auth password security settings separately.

This checklist is a release gate, not evidence that production checkout has been switched.
