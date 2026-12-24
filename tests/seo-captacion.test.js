import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

process.env.VITE_SUPABASE_URL = "https://example.supabase.co";
process.env.VITE_SUPABASE_ANON_KEY = "local-public-test-key";
const lib = await import("../api/seo-lib.js");
const { default: page, diverseSample } = await import("../api/seo-pages.js");
const { default: sitemap } = await import("../api/seo-sitemap.js");
const { lowercaseSeoRedirect } = await import("../middleware.js");

// Catálogo con muchas copias de la misma familia, como el real.
const products = [];
for (let i = 1; i <= 14; i++) products.push({ id: "p_over" + i, name: "Camisetas Premium Oversize_" + String(i).padStart(2, "0"),
  category: "Camisetas", subcategory: "Oversize", price: 18, stock: 5,
  photoPool: ["https://images.example.com/over" + i + ".webp"], tags: {} });
for (let i = 1; i <= 6; i++) products.push({ id: "p_anime" + i, name: "Anime_0" + i,
  category: "Camisetas", price: 16, stock: 5,
  photoPool: ["https://images.example.com/anime" + i + ".webp"], tags: {} });
for (const [fam, label] of [["cromo", "Cromo"], ["oriental", "Oriental"], ["woman", "Woman"], ["born", "Born of Shadows"]])
  for (let i = 1; i <= 4; i++) products.push({ id: "p_" + fam + i, name: label + "_0" + i,
    category: "Camisetas", price: 16, stock: 5,
    photoPool: ["https://images.example.com/" + fam + i + ".webp"], tags: {} });
const data = {
  "kulto:product-index": JSON.stringify(products.map(p => p.id)),
  "kulto:categories": JSON.stringify(["Camisetas", "Tote Bags"]),
  "kulto:settings": JSON.stringify({ shippingFlatRate: 3.5, freeShippingThreshold: 50, depositPercent: 50,
    personalizedBasePrice: 20, banners: [{ id: "b1", title: "Anime", subtitle: "Colección anime.",
      image: "https://images.example.com/anime.webp", ctaGroup: "Anime", active: true }] }),
  ...Object.fromEntries(products.map(p => ["kulto:product:" + p.id, JSON.stringify(p)])),
};
function mockFetch(url) {
  const selector = new URL(url).searchParams.get("key") || "";
  const requested = [...selector.matchAll(/"([^"]+)"/g)].map(m => m[1]);
  return Promise.resolve({ ok: true, json: async () => requested.filter(k => k in data).map(k => ({ key: k, value: data[k] })) });
}
function reply() {
  const headers = {};
  return { headers, statusCode: 200, body: "", setHeader(k, v) { headers[k] = v; return this; },
    status(c) { this.statusCode = c; return this; }, end(b = "") { this.body = b; return this; } };
}
async function run(fn) { const o = globalThis.fetch; globalThis.fetch = mockFetch; try { return await fn(); } finally { globalThis.fetch = o; } }

test("landings: rutas, títulos y descripciones únicos y contenido propio", () => {
  const paths = lib.LANDINGS.map(l => l.path);
  assert.equal(new Set(paths).size, paths.length);
  assert.equal(new Set(lib.LANDINGS.map(l => l.title)).size, paths.length);
  assert.equal(new Set(lib.LANDINGS.map(l => l.description)).size, paths.length);
  assert.ok(paths.includes("/camisetas-personalizadas-con-foto"));
  assert.ok(paths.includes("/regalos-personalizados"));
  for (const landing of lib.LANDINGS) {
    const words = (landing.intro + " " + landing.sections.map(s => s.h2 + " " + s.body.join(" ")).join(" ")).split(/\s+/).length;
    assert.ok(words >= 220, landing.path + " contenido insuficiente: " + words);
    assert.ok(landing.sections.length >= 3, landing.path);
    assert.ok((landing.faq || []).length >= 2, landing.path);
  }
  // Sin doorway por barrio: Barcelona y Sabadell son las únicas locales.
  assert.equal(paths.filter(p => p.includes("barcelona") || p.includes("sabadell")).length, 2);
});

test("cada landing tiene rewrite en vercel.json y normalización de mayúsculas", () => {
  const vercel = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  const sources = vercel.rewrites.map(r => r.source);
  for (const landing of lib.LANDINGS) {
    assert.ok(sources.includes(landing.path), landing.path);
    assert.equal(lowercaseSeoRedirect(landing.path.toUpperCase()), landing.path);
    assert.equal(lowercaseSeoRedirect(landing.path), null);
  }
  const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  for (const landing of lib.LANDINGS) assert.ok(index.includes('href="' + landing.path + '"'), landing.path);
});

test("muestra diversa: máximo 2 por familia y rotación por landing", () => {
  const picked = diverseSample(products, 12, "/camisetas-personalizadas");
  const bases = picked.map(p => lib.slug(lib.displayProductName(p)).replace(/-\d+$/, ""));
  const counts = {};
  for (const b of bases) counts[b] = (counts[b] || 0) + 1;
  assert.ok(Object.values(counts).every(c => c <= 2), JSON.stringify(counts));
  const other = diverseSample(products, 12, "/regalos-personalizados").map(p => p.id);
  assert.notDeepEqual(picked.map(p => p.id), other);
});

test("landings nuevas y reforzadas responden con secciones, FAQ propia y enlaces internos", async () => {
  await run(async () => {
    const foto = reply();
    await page({ method: "GET", query: { kind: "landing", page: "camisetas-personalizadas-con-foto" } }, foto);
    assert.equal(foto.statusCode, 200);
    assert.match(foto.body, /Qué foto funciona mejor/);
    assert.match(foto.body, /href="https:\/\/kulto-store\.es\/regalos-personalizados"/);
    assert.match(foto.body, /canonical" href="https:\/\/kulto-store\.es\/camisetas-personalizadas-con-foto"/);
    const regalos = reply();
    await page({ method: "GET", query: { kind: "landing", page: "regalos-personalizados" } }, regalos);
    assert.equal(regalos.statusCode, 200);
    assert.match(regalos.body, /cumpleaños/i);
    assert.match(regalos.body, /una semana de antelación/);
    const bcn = reply();
    await page({ method: "GET", query: { kind: "landing", page: "ropa-personalizada-barcelona" } }, bcn);
    assert.match(bcn.body, /Sudaderas personalizadas en Barcelona/);
    assert.match(bcn.body, /Camisetas personalizadas en Barcelona/);
    const sab = reply();
    await page({ method: "GET", query: { kind: "landing", page: "ropa-personalizada-sabadell" } }, sab);
    assert.match(sab.body, /Sudaderas personalizadas en Sabadell/);
    // Tarjetas de la landing sin repetir familia más de 2 veces.
    const names = [...bcn.body.matchAll(/<strong>([^<]+)<\/strong>/g)].map(m => m[1].replace(/ \d+$/, "")).filter(n => !n.includes("€"));
    const counts = {};
    for (const n of names) counts[n] = (counts[n] || 0) + 1;
    assert.ok(Object.values(counts).every(c => c <= 2), JSON.stringify(counts));
  });
});

test("colección con editorial propio y categoría vacía fuera de sitemap y noindex", async () => {
  await run(async () => {
    const col = reply();
    await page({ method: "GET", query: { kind: "collection", slug: "anime" } }, col);
    assert.equal(col.statusCode, 200);
    assert.match(col.body, /inspiración anime/);
    const empty = reply();
    await page({ method: "GET", query: { kind: "category", slug: "tote-bags" } }, empty);
    assert.equal(empty.statusCode, 200);
    assert.match(empty.body, /noindex,follow/);
    const res = reply();
    await sitemap({ method: "GET" }, res);
    assert.match(res.body, /camisetas-personalizadas-con-foto/);
    assert.match(res.body, /regalos-personalizados/);
    assert.match(res.body, /categoria\/camisetas/);
    assert.doesNotMatch(res.body, /categoria\/tote-bags/);
  });
});
