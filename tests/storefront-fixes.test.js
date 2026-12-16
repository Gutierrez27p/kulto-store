import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { peninsularText, displayProductName } from "../src/peninsular-text.js";
import { firstCategoryImage, firstProductImage } from "../src/home-category-covers.js";

const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");

test("flip cards never mirror text: no 3D rotateY/backface faces", () => {
  assert.doesNotMatch(app, /kulto-flip-back\{ transform:rotateY/);
  assert.doesNotMatch(app, /backface-visibility/);
  assert.match(app, /\.kulto-flip-inner\.is-flipped \.kulto-flip-back\{ display:flex !important; \}/);
});

test("category cover searches every catalog image field", () => {
  assert.equal(firstProductImage({ colors: [{}, { backImage: "back.jpg" }] }), "back.jpg");
  assert.equal(firstProductImage({ mockup: { cover: "cover.jpg" } }), "cover.jpg");
  assert.equal(firstCategoryImage([{ name: "sin foto" }, { photoPool: ["pool.jpg"] }]), "pool.jpg");
  assert.equal(firstCategoryImage([{ photoPool: ["  "] }]), null);
});

test("product display names are legible and attractive without touching data", () => {
  assert.equal(displayProductName({ name: "Anime_02" }), "Anime Spirit 02");
  assert.equal(displayProductName({ name: "Cromo_06" }), "Chrome Wave 06");
  assert.equal(displayProductName({ name: "Camisetas Premium Oversize_01" }), "Oversize Premium 01");
  assert.equal(displayProductName({ name: "Born Of Shadows" }), "Born of Shadows");
  assert.equal(displayProductName({ name: "Diseño propio" }), "Diseño propio");
  assert.equal(displayProductName({ designs: [{ name: "Oriental_03" }] }), "Tokyo Lines 03");
});

test("stored settings text is shown in peninsular Spanish", () => {
  assert.equal(
    peninsularText("Camisetas, oversize ,sudaderas. Elegí tu talle y subí tu diseño. Tenés 10 días."),
    "Camisetas, oversize, sudaderas. Elige tu talla y sube tu diseño. Tienes 10 días."
  );
});

test("customer UI has no voseo imperatives left", () => {
  const customer = app.split("\n").filter((line, i) => {
    if (line.trimStart().startsWith("//") || line.trimStart().startsWith("*")) return false;
    const n = i + 1;
    return n <= 1445 || (n >= 1604 && n <= 9161) || n >= 18857;
  }).join("\n");
  assert.doesNotMatch(customer, /\b(Elegí|Instalá|Tenés|Buscá|querés|podés|talles|celular)\b/);
});

test("official Instagram is @kulto25 even if old settings say otherwise", () => {
  assert.match(app, /const INSTAGRAM_URL = "https:\/\/www\.instagram\.com\/kulto25"/);
  assert.match(app, /socialInstagram: INSTAGRAM_URL/);
  assert.doesNotMatch(app, /instagram\.com\/kulto_store/);
});

test("footer links to real legal pages", () => {
  for (const href of ["/privacidad", "/aviso-legal", "/condiciones"]) {
    assert.match(app, new RegExp(`href="${href}"`));
  }
});
