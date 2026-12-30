import test from "node:test";
import assert from "node:assert/strict";
import { buildFeed, feedXml, feedExclusion, feedGender } from "../api/merchant-feed-lib.js";

const base = {
  id: "p_abc123", name: "Anime Spirit 03", category: "Camisetas oversize",
  subcategory: "Anime", price: 18, stock: 50,
  cardImage: "https://example.com/anime03.jpg",
  sizes: ["S", "M", "L"],
  colors: [
    { name: "Negro", images: ["https://example.com/negro.jpg"] },
    { name: "Blanco Vintage" },
  ],
};

test("variantes reales talla×color con item_group_id y foto de color", () => {
  const { items, summary } = buildFeed([base]);
  assert.equal(summary.includedProducts, 1);
  assert.equal(items.length, 6);
  assert.ok(items.every(i => i.itemGroupId === "p_abc123"));
  assert.ok(items.filter(i => i.color === "Negro").every(i => i.image === "https://example.com/negro.jpg"));
  assert.ok(items.every(i => i.availability === "in_stock" && i.price === "18.00 EUR" && i.brand === "KULTO"));
  assert.equal(new Set(items.map(i => i.id)).size, 6);
});

test("sin foto, sin precio o stock inválido queda fuera con motivo", () => {
  assert.equal(feedExclusion({ ...base, cardImage: null, colors: [] }), "sin_foto_publica");
  assert.equal(feedExclusion({ ...base, price: 0 }), "precio_no_valido");
  assert.equal(feedExclusion({ ...base, stock: "x" }), "stock_no_valido");
  const { summary } = buildFeed([{ ...base, id: "p_sinfoto", cardImage: null, colors: [] }]);
  assert.equal(summary.excluded.sin_foto_publica, 1);
  assert.equal(summary.includedProducts, 0);
});

test("stock cero entra como out_of_stock, no se inventa disponibilidad", () => {
  const { items, summary } = buildFeed([{ ...base, stock: 0 }]);
  assert.ok(items.every(i => i.availability === "out_of_stock"));
  assert.equal(summary.outOfStockProducts, 1);
});

test("oferta real va como sale_price y el precio regular se mantiene", () => {
  const { items } = buildFeed([{ ...base, tags: { oferta: true }, salePrice: 15 }]);
  assert.ok(items.every(i => i.price === "18.00 EUR" && i.salePrice === "15.00 EUR"));
});

test("sin tallas ni colores entra incompleto y se cuenta como tal", () => {
  const { items, summary } = buildFeed([{ ...base, sizes: [], colors: [] }]);
  assert.equal(items.length, 1);
  assert.equal(items[0].complete, false);
  assert.equal(summary.incompleteProducts, 1);
});

test("género por categoría conservador y dato explícito manda", () => {
  assert.equal(feedGender({ category: "Girls", name: "Girls 08" }), "female");
  assert.equal(feedGender({ category: "Camisetas oversize", name: "Oversize 01" }), "unisex");
  assert.equal(feedGender({ category: "Girls", merchantGender: "unisex" }), "unisex");
});

test("XML válido en formato RSS g: con escape y sin envío inventado", () => {
  const xmlText = feedXml(buildFeed([{ ...base, name: "Anime & Spirit <03>" }]).items);
  assert.match(xmlText, /<rss version="2\.0" xmlns:g="http:\/\/base\.google\.com\/ns\/1\.0">/);
  assert.match(xmlText, /<g:price>18\.00 EUR<\/g:price>/);
  assert.match(xmlText, /<g:identifier_exists>false<\/g:identifier_exists>/);
  assert.ok(!xmlText.includes("<g:shipping>"));
  assert.ok(!xmlText.includes("Anime & Spirit <03>"));
});
