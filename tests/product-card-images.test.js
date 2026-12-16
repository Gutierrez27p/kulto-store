import test from "node:test";
import assert from "node:assert/strict";
import { productCardImageCandidates, nextProductCardImage } from "../src/product-card-images.js";

test("la foto principal coincide con la de producción: galería en la posición actual", () => {
  const product = { photoPool: ["pool.jpg"], mockup: { cover: "mockup.jpg" }, cardImage: "card.jpg" };
  const candidates = productCardImageCandidates(product, { images: ["a.jpg", "b.jpg"], idx: 1 });
  assert.equal(candidates[0], "b.jpg");
});

test("sin galería, la principal es photoPool y después mockup, como en producción", () => {
  assert.equal(productCardImageCandidates({ photoPool: ["pool.jpg"], mockup: { cover: "m.jpg" } })[0], "pool.jpg");
  assert.equal(productCardImageCandidates({ mockup: { cover: "m.jpg" } })[0], "m.jpg");
});

test("si la principal falla se prueba la siguiente de la galería y luego las alternativas", () => {
  const product = { photoPool: ["pool.jpg"], mockup: { cover: "mockup.jpg" }, cardImage: "card.jpg", designs: [{ image: "design.png" }] };
  const candidates = productCardImageCandidates(product, { images: ["a.jpg", "b.jpg"], idx: 0 });
  assert.deepEqual(candidates, ["a.jpg", "b.jpg", "pool.jpg", "mockup.jpg", "card.jpg", "design.png"]);
  assert.equal(nextProductCardImage(candidates, ["a.jpg"]), "b.jpg");
  assert.equal(nextProductCardImage(candidates, ["a.jpg", "b.jpg", "pool.jpg"]), "mockup.jpg");
  assert.equal(nextProductCardImage(candidates, candidates), null);
});

test("foto de referencia: la principal sigue siendo el fallback de producción", () => {
  const product = { photoPool: ["pool.jpg"] };
  const candidates = productCardImageCandidates(product, { images: ["a.jpg"], idx: 0, referenceOnly: true });
  assert.equal(candidates[0], "pool.jpg");
  assert.equal(nextProductCardImage(candidates, ["pool.jpg"]), "a.jpg");
});

test("candidatas vacías o repetidas se descartan", () => {
  const candidates = productCardImageCandidates(
    { photoPool: ["", "  ", "pool.jpg", "pool.jpg"], cardImage: null },
    { images: [null, "pool.jpg"] },
  );
  assert.deepEqual(candidates, ["pool.jpg"]);
  assert.deepEqual(productCardImageCandidates(null), []);
  assert.equal(nextProductCardImage([], []), null);
});
