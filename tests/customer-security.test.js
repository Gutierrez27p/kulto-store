import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { escapeEmailHtml, secureSixDigitCode } from "../src/email-safety.js";

test("email HTML escapes customer content and dangerous attributes", () => {
  const raw = `<img src=x onerror="alert('x')">&`;
  assert.equal(escapeEmailHtml(raw), "&lt;img src=x onerror=&quot;alert(&#39;x&#39;)&quot;&gt;&amp;");
  assert.equal(escapeEmailHtml(null), "");
  assert.equal(escapeEmailHtml(5), "5");
});

test("legacy six-digit codes use cryptographically strong randomness", () => {
  for (let i = 0; i < 50; i++) {
    const code = secureSixDigitCode();
    assert.match(code, /^[1-9][0-9]{5}$/);
    assert.ok(+code >= 100_000 && +code <= 999_999);
  }
});

test("legacy visitor registration, verification and reset are closed during containment", () => {
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  const handlers = ["handleRegisterCustomer","handleVerifyEmail","handleResendVerification","handleRequestPasswordReset","handleResetPassword"];
  for (const name of handlers) {
    const start = app.indexOf("const "+name+" =");
    assert.ok(start >= 0, name);
    const end = app.indexOf("\n  const ",start+1);
    const handler = app.slice(start,end);
    assert.match(handler,/return \{ok:false,error:/,name);
    assert.doesNotMatch(handler,/persistCustomer\(|storageSet\(|setCustomer\(|sendEmail\(/,name);
  }
  const login=app.slice(app.indexOf("const handleLoginCustomer ="),app.indexOf("const handleLogoutCustomer ="));
  assert.match(login,/supabase\.auth\.signInWithPassword/);
  assert.match(login,/supabase\.auth\.getUser/);
  assert.match(login,/isConfirmedOwner/);
  assert.doesNotMatch(login,/loadCustomer\(|hashPassword\(/);
});
test("checkout refuses to confirm unpersisted orders and keeps retry identity", () => {
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  const persistence = app.slice(app.indexOf("async function persistOrder("),app.indexOf("async function updateOrder("));
  assert.match(persistence,/if \(!saved\.ok\) throw/);
  assert.match(persistence,/if \(!indexed\.ok\) throw/);
  const checkout=app.slice(app.indexOf("const handleCheckout ="),app.indexOf("const handleSaveProduct ="));
  assert.match(checkout,/checkoutLock\.current/);
  assert.match(checkout,/pendingOrderRef\.current/);
  assert.match(checkout,/Tu carrito se conserva/);
  const privateStart=checkout.indexOf("if (PRIVATE_CHECKOUT_UI)");
  const legacyStart=checkout.indexOf("// El pedido ya NO depende",privateStart);
  assert.ok(privateStart>=0 && legacyStart>privateStart);
  const privateFlow=checkout.slice(privateStart,legacyStart);
  const legacyFlow=checkout.slice(legacyStart);
  for(const [flow,confirmation] of [[privateFlow,"await privateCheckoutAttemptRef.current.confirm()"],[legacyFlow,"await persistOrder(order)"]]){
    assert.ok(flow.indexOf(confirmation)>=0);
    assert.ok(flow.indexOf("setCart([])")>flow.indexOf(confirmation));
  }
  assert.ok(legacyFlow.indexOf("sendEmail({")>legacyFlow.indexOf("await persistOrder(order)"));
  assert.doesNotMatch(privateFlow,/persistOrder\(|sendEmail\(/);
  assert.match(privateFlow,/prior\?\.submitted/);
  assert.match(privateFlow,/Tu carrito se conserva/);
});
test("email templates escape contact, customer, and product fields", () => {
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  const emails = app.slice(app.indexOf("function emailShell("), app.indexOf("// Calls the serverless function in /api/analyze-product.js"));
  for (const expression of [
    "escapeEmailHtml(storeName)", "escapeEmailHtml(data.name)",
    "escapeEmailHtml(data.email)", "escapeEmailHtml(data.subject)",
    "escapeEmailHtml(data.message)", "escapeEmailHtml(replyText)",
    "escapeEmailHtml(it.name)", "escapeEmailHtml(order.comment)",
    "escapeEmailHtml(formatAddress(order.address))",
  ]) assert.ok(emails.includes(expression), expression);
});

test("bulk order deletion has explicit confirmation, not a hardcoded admin PIN", () => {
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(app, /ADMIN_PASSWORD/);
  const start = app.indexOf("function AdminOrders(");
  const end = app.indexOf("\nfunction ", start + 1);
  assert.ok(start >= 0 && end > start);
  const section = app.slice(start, end);
  assert.match(section, /BORRAR \$\{selectedInView\.length\}/);
  assert.match(section, /eliminación irreversible/);
});
