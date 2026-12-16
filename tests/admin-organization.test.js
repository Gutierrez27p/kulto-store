import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { categoryImageCandidates, productImageCandidates } from "../src/home-category-covers.js";

const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
const admin = readFileSync(new URL("../src/admin.css", import.meta.url), "utf8");
const storefront = readFileSync(new URL("../src/storefront.css", import.meta.url), "utf8");
const indexCss = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");

test("admin: subir producto tiene apartado propio con el permiso de productos", () => {
  assert.match(app, /tab === "subir-producto"/);
  assert.match(app, /Volver a Productos/);
  assert.match(app, /openProductEditor\(null\)/);
  assert.match(app, /openProductEditor\(p\)/);
  // No es una pestaña de permisos nueva: se rige por «productos».
  assert.match(app, /key === "subir-producto"\s*\n?\s*\? allowedTabs\.includes\("productos"\)/);
  assert.doesNotMatch(app, /\["subir-producto", "Subir producto"\]/);
  // Confirmación al guardar con salida a la lista o subir otro.
  assert.match(app, /productSavedNotice/);
  assert.match(app, /Subir otro producto/);
});

test("admin: la pestaña Productos se reparte en apartados sin perder bloques", () => {
  for (const label of ["Productos", "Subida masiva", "Diseños y prendas", "Categorías y grupos"]) {
    assert.match(app, new RegExp(`"${label}"`));
  }
  assert.match(app, /productSection === "masiva"/);
  assert.match(app, /productSection === "disenos"/);
  assert.match(app, /productSection === "categorias"/);
  assert.match(app, /productSection === "lista"/);
  // Cada bloque anterior sigue existiendo una sola vez en el panel.
  for (const block of ["<AdminFabricPanel", "<AdminPhotoInbox", "<AdminBulkProductUpload", "<AdminGarmentGenerator", "<AdminGroupManager", "<AdminCategoryManager", "Filtrar productos", "Subir cambios"]) {
    assert.ok(app.includes(block), block);
  }
  // El editor ya no vive dentro de la pestaña Productos.
  const productos = app.slice(app.indexOf('tab === "productos"'), app.indexOf('tab === "personalizar"'));
  assert.doesNotMatch(productos, /<AdminProductForm/);
});

test("admin: móvil a todo ancho sin desbordamiento horizontal", () => {
  assert.match(indexCss, /overflow-x: clip/);
  assert.match(admin, /\.kulto-admin\{width:100%;max-width:1400px;margin-inline:auto;overflow-x:clip/);
  assert.match(admin, /\.kulto-admin-subnav-item\{[^}]*min-height:48px/);
  assert.match(admin, /@media\(max-width:767px\)/);
});

test("editor: colores guardados con buscador y mockup en desplegable", () => {
  assert.match(app, /Buscar un color guardado/);
  assert.match(app, /Ver todos los colores/);
  assert.match(app, /visibleSavedColors/);
  assert.match(app, /Mockup avanzado/);
  assert.match(app, /Añadir por número de Roly/);
});

test("portada: candidatas de categoría con reintento antes del fallback", () => {
  const products = [
    { cardImage: "a.jpg", photoPool: ["b.jpg", "a.jpg"], colors: [{ images: ["c.jpg"], frontImage: "d.jpg" }] },
    { photoPool: ["e.jpg"], mockup: { cover: "f.jpg" }, designs: [{ image: "g.jpg" }] },
  ];
  // Primera candidata = foto de la tarjeta del producto (galería de
  // colores), igual que ProductCard; cardImage/photoPool son alternativas.
  assert.deepEqual(productImageCandidates(products[0]), ["c.jpg", "b.jpg", "a.jpg"]);
  // Configurada primero, luego primera foto de cada producto, luego el resto.
  assert.deepEqual(
    categoryImageCandidates({ camisetas: "cover.jpg" }, "camisetas", products),
    ["cover.jpg", "c.jpg", "e.jpg", "b.jpg", "a.jpg", "f.jpg", "g.jpg"]
  );
  assert.deepEqual(categoryImageCandidates({}, "personalizar", []), []);
  assert.match(app, /function CategoryCoverImage/);
  assert.match(app, /loading="eager"/);
  assert.match(app, /setFailed/);
});

test("cabecera clara: logo visible y banners móviles limpios", () => {
  assert.match(app, /kulto-header-logo/);
  assert.match(storefront, /header\.kulto-shop \.kulto-header-logo\{filter:brightness\(0\)\}/);
  assert.match(storefront, /\.kulto-banner-tile-card\{\s*aspect-ratio:4\/5;min-height:0 !important/);
  // Información oculta en reposo en móvil; sale al mantener pulsado.
  assert.match(storefront, /\.kulto-banner-tile\.is-info-visible \.kulto-tile-desc/);
  assert.match(storefront, /-webkit-line-clamp:6/);
});
