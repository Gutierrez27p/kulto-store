import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
// Solo el carrito/checkout: el resto de la app tiene sus propios campos.
const cartStart = app.indexOf("function CartDrawer");
const cart = app.slice(cartStart, app.indexOf("\nfunction ", cartStart + 10));

// Conversión 2026-12-31: el email parecía opcional («te avisamos si tu
// carrito queda pendiente») pero es obligatorio para confirmar, el botón
// quedaba deshabilitado sin decir qué faltaba y ningún campo del carrito
// ofrecía autocompletado en el móvil.

test("checkout: el email se presenta como necesario, no como aviso opcional", () => {
  assert.match(cart, /placeholder="Tu email \(para confirmar el pedido\)"/);
  assert.match(cart, /Te enviamos un código de confirmación a este correo\. No hace falta tener cuenta\./);
  assert.doesNotMatch(cart, /te avisamos si tu carrito queda pendiente/);
});

test("checkout: autocompletado móvil en datos y dirección", () => {
  for (const token of ["name", "email", "tel", "street-address", "address-level2", "postal-code", "country-name"]) {
    assert.match(cart, new RegExp(`autoComplete="${token}"`), token);
  }
  assert.match(cart, /inputMode="email"/);
  assert.match(cart, /inputMode="tel"/);
  assert.match(cart, /inputMode="numeric"/);
});

test("checkout: el botón explica qué falta en vez de quedar gris en silencio", () => {
  assert.doesNotMatch(cart, /disabled=\{sending \|\| !canCheckout\}/);
  assert.match(cart, /disabled=\{sending\}/);
  assert.match(cart, /Para finalizar te falta \{checkoutMissing\.join\(" y "\)\}\./);
  assert.match(cart, /un email válido/);
  assert.match(cart, /la dirección de envío completa/);
  // Al tocarlo lleva al primer campo que falta.
  assert.match(cart, /emailInputRef\.current/);
  assert.match(cart, /streetInputRef\.current/);
});
