import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
const storefront = readFileSync(new URL("../src/storefront.css", import.meta.url), "utf8");
const admin = readFileSync(new URL("../src/admin.css", import.meta.url), "utf8");

test("home categories: identical tiles, fixed label, arrow never wraps", () => {
  assert.match(app, /kulto-editorial-cat-media/);
  assert.match(app, /kulto-editorial-cat-label/);
  assert.match(app, /kulto-editorial-cat-title/);
  assert.match(storefront, /\.kulto-editorial-cat-media\{[^}]*aspect-ratio:4\/5/);
  assert.match(storefront, /\.kulto-editorial-cat-media img\{[^}]*object-fit:cover/);
  assert.match(storefront, /\.kulto-editorial-cat-label\{[^}]*height:76px/);
  assert.match(storefront, /\.kulto-editorial-cat-title\{[^}]*white-space:nowrap/);
  assert.match(storefront, /\.kulto-editorial-cats\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  // No editorial mosaic: the first tile must not span extra cells.
  assert.doesNotMatch(storefront, /kulto-editorial-cat:first-child\{grid-column:span 2/);
});

test("admin: light modern shell, grouped nav and real summary", () => {
  assert.match(app, /import "\.\/admin\.css";/);
  assert.match(app, /className="kulto-admin /);
  assert.match(app, /kulto-admin-nav-group-title/);
  assert.match(app, /title: "Tienda"/);
  assert.match(app, /title: "Ventas"/);
  assert.match(app, /Pedidos pendientes/);
  assert.match(app, /kulto-admin-stats/);
  assert.match(app, /kulto-admin-nav-badge/);
  assert.match(admin, /\.kulto-admin\{[^}]*--ink:#f6f6f4/);
  assert.match(admin, /\.kulto-admin input/);
  assert.match(admin, /data-mode="light"\] \.kulto-admin\{filter:invert/);
});

test("admin copy: no Rioplatense voseo left in the admin screens", () => {
  const start = app.indexOf("function AdminProductForm");
  const end = app.indexOf("export default function App");
  const adminCode = app.slice(start, end);
  assert.doesNotMatch(adminCode, /\b(Tocá|Tenés|podés|marcá|escribí|acá|talles|remera|buzo)\b/);
});
