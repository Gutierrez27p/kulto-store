import test from "node:test";
import assert from "node:assert/strict";
import { coverForHomeCategory } from "../src/home-category-covers.js";
test("manual family cover takes priority",()=>assert.equal(coverForHomeCategory({camisetas:"https://storage.example/a.webp"},"camisetas","existing.jpg"),"https://storage.example/a.webp"));
test("automatic product photo remains when cover not configured",()=>assert.equal(coverForHomeCategory({},"sudaderas","existing.jpg"),"existing.jpg"));
test("removing one cover does not affect another",()=>assert.equal(coverForHomeCategory({tote:"tote.jpg"},"camisetas","tee.jpg"),"tee.jpg"));
test("personalize is allowed without catalogue products",()=>assert.equal(coverForHomeCategory({personalizar:"cover.jpg"},"personalizar"),"cover.jpg"));

import { readFileSync } from "node:fs";
import { categoryImageCandidates, nextCategoryImage, productImageCandidates } from "../src/home-category-covers.js";
import { productCardImageCandidates } from "../src/product-card-images.js";

test("category cover photo is the same photo the product card shows", () => {
  const cases = [
    // Galería de colores manda, como en la tarjeta, aunque haya cardImage.
    { cardImage: "card.jpg", photoPool: ["pool.jpg"], colors: [{ images: ["color1.jpg", "color2.jpg"] }, { frontImage: "front.jpg" }] },
    // Sin fotos por color: photoPool, como en la tarjeta.
    { cardImage: "card.jpg", photoPool: ["pool.jpg"], mockup: { cover: "mock.jpg" }, colors: [{ name: "Negro" }] },
    // Solo mockup / solo cardImage / solo diseño.
    { mockup: { cover: "mock.jpg" } },
    { cardImage: "card.jpg", designs: [{ image: "design.jpg" }] },
    { colors: [{}, { backImage: "back.jpg" }] },
  ];
  for (const product of cases) {
    const combined = (product.colors || []).flatMap((c) =>
      c.images?.length ? c.images : [c.frontImage, c.backImage, c.sleeveLeftImage, c.sleeveRightImage].filter(Boolean));
    assert.equal(
      productImageCandidates(product)[0],
      productCardImageCandidates(product, { images: combined, idx: 0 })[0],
    );
  }
});

test("dead configured cover falls back to product photos, not the K. fallback", () => {
  const products = [
    { colors: [{ images: ["tee1.jpg", "tee2.jpg"] }] },
    { photoPool: ["pool.jpg"] },
  ];
  const candidates = categoryImageCandidates({ camisetas: "muerta.jpg" }, "camisetas", products);
  assert.deepEqual(candidates, ["muerta.jpg", "tee1.jpg", "pool.jpg", "tee2.jpg"]);
  // Simulación de errores de carga en orden: avanza candidata a candidata.
  const failed = [];
  assert.equal(nextCategoryImage(candidates, failed), "muerta.jpg");
  failed.push("muerta.jpg");
  assert.equal(nextCategoryImage(candidates, failed), "tee1.jpg");
  failed.push("tee1.jpg", "pool.jpg");
  assert.equal(nextCategoryImage(candidates, failed), "tee2.jpg");
  failed.push("tee2.jpg");
  assert.equal(nextCategoryImage(candidates, failed), null);
});

test("category fallback layer sits below the loaded photo", () => {
  const storefront = readFileSync(new URL("../src/storefront.css", import.meta.url), "utf8");
  // editorial.css da z-index:1 a todo span de la tarjeta; sin capas
  // explícitas el fallback gris tapaba la foto ya cargada en todas.
  assert.match(storefront, /\.kulto-editorial-cat-media img\{[^}]*z-index:1/);
  assert.match(storefront, /\.kulto-editorial-cat-media \.kulto-editorial-cat-fallback\{[^}]*z-index:0/);
});

test("mobile collection banners: original proportion, info only on hold", () => {
  const storefront = readFileSync(new URL("../src/storefront.css", import.meta.url), "utf8");
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  // Proporción 4/5 sobre la columna, sin la altura fija que recortaba.
  assert.match(storefront, /\.kulto-banner-tile-card\{\s*aspect-ratio:4\/5;min-height:0 !important;height:auto;/);
  assert.doesNotMatch(storefront, /\.kulto-banner-tile\{min-height:300px/);
  assert.match(app, /kulto-banner-tile kulto-banner-tile-card/);
  assert.match(app, /kulto-banner-tile kulto-banner-tile-wide/);
  // El :hover pegado de iOS no deja la descripción siempre visible.
  assert.match(storefront, /\.kulto-banner-tile:hover \.kulto-tile-desc\{\s*grid-template-rows:0fr;opacity:0/);
  assert.match(storefront, /\.kulto-banner-tile\.is-info-visible:hover \.kulto-tile-desc,[\s\S]*?grid-template-rows:1fr;opacity:1/);
  // Clamp con altura máxima coherente: ninguna línea parcial asoma.
  assert.match(storefront, /-webkit-line-clamp:5;[\s\S]*?max-height:calc\(5 \* 1\.45em \+ 24px\)/);
});
