import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
const admin = readFileSync(new URL("../src/admin.css", import.meta.url), "utf8");
const start = app.indexOf("function AdminProductForm");
const end = app.indexOf("const TEMPLATE_ZONE_DEFS", start);
const form = app.slice(start, end);

test("product editor: Wallapop-style five steps for create and edit", () => {
  assert.match(form, /const TOTAL_STEPS = 5;/);
  assert.match(form, /const showStep = \(n\) => step === n;/);
  for (const label of ["Fotos", "Lo básico", "Prenda y variantes", "Diseño", "Publicación"]) {
    assert.match(form, new RegExp(`label: "${label}"`));
  }
  // Step tabs are tappable and carry a summary of what is inside.
  assert.match(form, /kulto-product-steps/);
  assert.match(form, /onClick=\{\(\) => setStep\(s\.n\)\}/);
  assert.match(form, /summary: draft\.photoPool\.length/);
  assert.match(form, /colores|color\$\{draft\.colors\.length/);
  // Photos come first.
  assert.ok(form.indexOf("1 · Fotos") < form.indexOf("2 · Lo básico"));
  assert.ok(form.indexOf("2 · Lo básico") < form.indexOf("3 · Prenda y variantes"));
  assert.ok(form.indexOf("3 · Prenda y variantes") < form.indexOf("4 · Diseño y personalización"));
  assert.ok(form.indexOf("4 · Diseño y personalización") < form.indexOf("5 · Publicación y extras"));
});

test("product editor: sticky bar, preview and friendly validation", () => {
  assert.match(form, /kulto-product-editor-bar/);
  assert.match(form, /Publicar producto/);
  assert.match(form, /Guardar producto/);
  assert.match(form, /kulto-product-preview/);
  assert.match(form, /Así se verá en la tienda/);
  assert.match(form, /missingBasics/);
  assert.match(form, /para publicar\. Te lo dejo en «Lo básico»/);
  assert.match(admin, /\.kulto-product-editor-bar\{position:sticky;bottom:0/);
  assert.match(admin, /@media\(min-width:1024px\)\{[^}]*\.kulto-product-editor-layout\{display:grid/);
});

test("product editor: no existing option was dropped", () => {
  for (const marker of [
    "Rellenar nombre, categoría y descripción con IA",
    "Mostrar el nombre en la tienda",
    "Tela / composición",
    "Grupo / temática",
    "Nueva categoría",
    "Subcategoría dentro de",
    "garmentTypes",
    "Vincular con otro estilo",
    "También listar en otras categorías",
    "Duplicar este diseño en otras categorías",
    "Puntos de fidelización",
    "Código de referencia",
    "Más vendido",
    "Tendencia",
    "Solo para personalizar",
    "Precio de oferta",
    "Tallas que maneja esta prenda",
    "WomanSizesPicker",
    "KidSizesPicker",
    "Guía de tallas (opcional)",
    "Cómo se ven las fotos",
    "imageBackground",
    "AdminMockupEditor",
    "autoRecolor",
    "Colores (opcional)",
    "Generar colores automáticamente",
    "Colores guardados",
    "Añadir por número de Roly",
    "ZONE_UPLOAD_DEFS",
    "Permitir que el cliente suba su propio diseño",
    "Diseños propios para sublimar",
    "Opciones avanzadas",
  ]) {
    assert.ok(form.includes(marker), `missing option: ${marker}`);
  }
});
