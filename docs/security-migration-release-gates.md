# Checkout and data access migration — release gates

Status: implementation in progress; do not apply restrictive production policies until the replacement paths are verified.

## Access boundaries

The storefront currently calls the shared KV table directly. A browser email, local session, customer record, or permissions array stored in that table is not proof of identity or authorization while anonymous writes remain possible.

- Public catalog: provide explicit read-only product, category, group, design and public settings projections. Do not expose raw KV values indiscriminately: drafts, supplier costs, customer/order/contact records, promotion usage and administrative permissions require private handling.
- Customer: use a verified identity and return only that customer's permitted records. A checkout email proof is not an administrator or account session. Order lookup must require ownership or an independent scoped credential.
- Administrator: verify identity server-side and provision permissions independently of the legacy publicly writable records. Enforce each permission in the server action. Reauthenticate legacy administrators; do not automatically grant privileges based on the old customer email or stored role.
- Checkout: derive catalog, variant rules, prices, promotions, points, shipping, payment and stock from protected data. Treat the browser payload as untrusted. Persist order, inventory and reward/coupon changes consistently; validate retries and prevent replay. Notifications must follow successful persistence.
- Storage: public catalog imagery may remain publicly readable; write/delete operations require authorization. Customer artwork requires a separate private, bounded, order-scoped upload flow and decoded image validation.

## Release sequence

1. Back up the database and storage; review exposure of personal data and credentials. Establish clean trusted admin identities and audit the existing records.
2. Build and verify public read projections plus authenticated customer/admin routes in an isolated environment. Verify every current feature against them.
3. Integrate the server quote, scoped email verification, personalized artwork, discounts, points and transactional persistence. Test concurrency, duplicate requests, price changes, stock and unauthorized access.
4. Test storage policies, account recovery, customer order lookup, product editing, publication and uploads with anonymous/customer/admin identities.
5. Coordinate client/API rollout and revoke legacy anonymous private reads/writes. Do not leave a public fallback that bypasses server checks. Verify production from an external anonymous session and a least-privileged account.
6. Monitor error rates and ordering. Any rollback must retain private data protection; do not restore indiscriminate public access.

## Current building blocks

- `src/server-order-validation.js`: validates a subset of line types against a trusted catalog.
- `src/server-checkout-quote.js`: validates lines and calculates seasonal offers and shipping; not a final order total when other promotions, rewards or payment rules apply.
- `src/server-artwork-preflight.js`: bounded PNG/JPEG envelope checks, not a full decoder.
- `docs/sql/order-atomic-proposal.sql`: tested order/index transaction proposal, not full inventory/payment/reward atomicity.
- `api/verify-email.js`: signed checkout email proof; rate limiting, one-time consumption and account authorization must be addressed before it protects final order creation.

Do not deploy the proposed transaction or expose a new privileged endpoint as a substitute for these release gates.
