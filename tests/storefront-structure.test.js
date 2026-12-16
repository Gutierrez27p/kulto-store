import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/storefront.css", import.meta.url), "utf8");

test("product card: quick-add bar over image, no loose Ver ficha link", () => {
  assert.match(app, /className="kulto-quick-bar"/);
  assert.match(app, /Añadir rápido/);
  assert.match(app, /kulto-product-badge-sale/);
  assert.match(app, /kulto-product-sizes/);
  assert.doesNotMatch(app, />Ver ficha</);
  assert.match(css, /@media\(hover:hover\) and \(min-width:768px\)/);
});

test("catalog: sticky toolbar, chips, count and grid density", () => {
  assert.match(app, /kulto-catalog-toolbar/);
  assert.match(app, /kulto-chip-row/);
  assert.match(app, /gridDensity/);
  assert.match(app, /is-density-\$\{gridDensity\}/);
  assert.match(css, /\.kulto-catalog-toolbar\{position:sticky/);
  assert.match(css, /\.kulto-catalog-grid\.is-density-4/);
});

test("product page: rectangular size grid, info list and mobile sticky buy bar", () => {
  assert.match(app, /kulto-size-grid/);
  assert.match(app, /TrustSteps/);
  assert.match(app, /Así funciona/);
  assert.match(app, /kulto-pdp-stickybar/);
  assert.match(app, /Si llega defectuosa, lo arreglamos/);
  assert.match(css, /\.kulto-size-btn\.is-selected/);
});

test("home rails and cart free-shipping progress", () => {
  assert.match(app, /kulto-product-rail/);
  assert.match(app, /kulto-cart-progress/);
  assert.match(app, /Finalizar pedido/);
  assert.match(css, /scroll-snap-type:x mandatory/);
});
