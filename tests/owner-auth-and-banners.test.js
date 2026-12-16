import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ownerAuthErrorMessage,
  ownerVerificationErrorMessage,
  isConfirmedOwnerUser,
} from "../src/owner-auth-errors.js";

const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
const storefront = readFileSync(new URL("../src/storefront.css", import.meta.url), "utf8");

test("owner login: Supabase error cause is translated, not hidden", () => {
  const credentials = ownerAuthErrorMessage({ code: "invalid_credentials", status: 400, message: "Invalid login credentials" });
  assert.match(credentials, /contraseña no coincide o la cuenta admin@kulto\.com no existe/);
  assert.match(credentials, /Authentication → Users/);
  assert.match(credentials, /código invalid_credentials/);

  const unconfirmed = ownerAuthErrorMessage({ code: "email_not_confirmed", status: 400 });
  assert.match(unconfirmed, /no está confirmado|todavía no está confirmado/);
  assert.match(unconfirmed, /Authentication → Users/);

  const limited = ownerAuthErrorMessage({ code: "over_request_rate_limit", status: 429 });
  assert.match(limited, /Espera unos minutos/);

  const network = ownerAuthErrorMessage({ name: "AuthRetryableFetchError", message: "Failed to fetch", status: 0 });
  assert.match(network, /No se ha podido contactar con Supabase Auth/);
  assert.match(network, /VITE_SUPABASE_URL/);

  const config = ownerAuthErrorMessage({ message: "Invalid API key", status: 401 });
  assert.match(config, /Preview sean las mismas que en Production/);

  // El mensaje crudo del servidor no se filtra tal cual.
  const raw = ownerAuthErrorMessage({ code: "unexpected", status: 400, message: "secret detail for someone@example.com" });
  assert.doesNotMatch(raw, /secret detail|someone@example\.com/);
});

test("owner verification: unconfirmed or wrong account is explained", () => {
  assert.match(
    ownerVerificationErrorMessage({ id: "1", email: "admin@kulto.com", email_confirmed_at: null }),
    /no consta como confirmado/,
  );
  assert.match(
    ownerVerificationErrorMessage({ id: "1", email: "otra@kulto.com", email_confirmed_at: "2026-01-01" }),
    /no es la del propietario/,
  );
  assert.equal(isConfirmedOwnerUser({ id: "1", email: "Admin@Kulto.com", email_confirmed_at: "2026-01-01" }), true);
  assert.equal(isConfirmedOwnerUser({ id: "1", email: "admin@kulto.com", confirmed_at: "2026-01-01" }), true);
  assert.equal(isConfirmedOwnerUser({ id: "1", email: "admin@kulto.com" }), false);
  assert.equal(isConfirmedOwnerUser({ id: "1", email: "admin@kulto.com", email_confirmed_at: "2026-01-01", is_anonymous: true }), false);
});

test("owner login handler uses translated errors and keeps the security gate", () => {
  const login = app.slice(app.indexOf("const handleLoginCustomer ="), app.indexOf("const handleLogoutCustomer ="));
  assert.match(login, /ownerAuthErrorMessage\(signIn\.error,ADMIN_EMAIL\)/);
  assert.match(login, /ownerVerificationErrorMessage/);
  assert.match(login, /supabase\.auth\.signInWithPassword/);
  assert.match(login, /supabase\.auth\.getUser/);
  assert.doesNotMatch(login, /No se pudo iniciar sesión de propietario en Supabase Auth\."/);
  assert.doesNotMatch(login, /loadCustomer\(|hashPassword\(/);
});

test("custom banner: dark background with white text, never white on grey", () => {
  assert.match(storefront, /\.kulto-editorial-custom\{[^}]*background-color:#141414/);
  assert.match(storefront, /\.kulto-editorial-custom h2\{color:#ffffff !important\}/);
  assert.match(storefront, /\.kulto-editorial-custom p\{color:#f2f2f2\}/);
  assert.match(storefront, /\.kulto-seasonal-promo-head h2\{color:#ffffff !important\}/);
});

test("product card: size row always reserves its height so prices align", () => {
  assert.match(app, /className="kulto-product-sizes" aria-hidden=\{!sizeText\}/);
  assert.match(storefront, /\.kulto-product-sizes\{[^}]*min-height:1\.4em/);
});

test("collection banners: original rounded tiles, hover description, red CTA", () => {
  assert.match(storefront, /\.kulto-editorial-extra \.kulto-banner-tile\{[^}]*border-radius:22px/);
  assert.match(storefront, /\.kulto-banner-tile\{[^}]*--bone:#f3efe6/);
  assert.match(storefront, /\.kulto-banner-tile h3\{[^}]*color:#f3efe6 !important/);
  assert.match(storefront, /\.kulto-banner-tile:hover \.kulto-tile-desc/);
  assert.match(storefront, /\.kulto-banner-tile \.kulto-btn\{[^}]*background:#e8452c/);
  // Destinos intactos: el banner sigue llevando al catálogo/grupo/wizard.
  assert.match(app, /banner\.ctaAction === "group" && banner\.ctaGroup\) onGoCatalog\(banner\.ctaGroup\)/);
});

test("collection banners: info hidden at rest, press-and-hold on mobile", () => {
  // En reposo la información no ocupa la tarjeta, tampoco sin ratón.
  assert.doesNotMatch(storefront, /@media\(hover:none\)\{[\s\S]*?\.kulto-tile-desc\{[^}]*grid-template-rows:1fr/);
  assert.match(storefront, /@media\(max-width:767px\)\{[\s\S]*?\.kulto-tile-desc\{\s*grid-template-rows:0fr;opacity:0/);
  // Hover, foco de teclado y pulsación mantenida la suben desde abajo.
  assert.match(storefront, /\.kulto-banner-tile:hover \.kulto-tile-desc,[\s\S]*?\.kulto-banner-tile:focus-within \.kulto-tile-desc,[\s\S]*?\.kulto-banner-tile\.is-info-visible \.kulto-tile-desc\{\s*grid-template-rows:1fr;opacity:1/);
  // Gesto: temporizador de mantenimiento, toque corto navega y el clic
  // posterior a soltar tras mantener queda suprimido.
  assert.match(app, /const BANNER_HOLD_MS = 380;/);
  assert.match(app, /e\.pointerType === "mouse"/);
  assert.match(app, /setInfoVisible\(true\)/);
  assert.match(app, /suppressClickUntilRef\.current = Date\.now\(\) \+ 600;/);
  assert.match(app, /if \(Date\.now\(\) < suppressClickUntilRef\.current\)/);
  assert.match(app, /onPointerCancel: endHold/);
  assert.match(app, /onContextMenu:/);
  // La información cabe entera: clamp con puntos suspensivos, sin scroll interno.
  assert.match(storefront, /\.kulto-tile-desc-text\{[\s\S]*?-webkit-line-clamp:6/);
});
