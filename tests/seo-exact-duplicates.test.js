import test from "node:test";
import assert from "node:assert/strict";

// Fixtures only, no real catalog reads: exact-duplicate grouping, canonical,
// sitemap exclusion, card dedupe and uppercase normalization.
process.env.VITE_SUPABASE_URL = "https://example.supabase.co";
process.env.VITE_SUPABASE_ANON_KEY = "local-public-test-key";
const lib = await import("../api/seo-lib.js");
const { default: page } = await import("../api/seo-pages.js");
const { default: sitemap } = await import("../api/seo-sitemap.js");
const { lowercaseSeoRedirect } = await import("../middleware.js");

const base = {
  name: "Camisetas Premium Oversize_01", category: "Camisetas", subcategory: "Oversize",
  extraCategories: ["Sudaderas"], price: 18, stock: 5,
  photoPool: ["https://images.example.com/oversize01.webp"],
  colors: [{ name: "Blanco" }, { name: "Negro" }], sizes: ["S", "M", "L"],
  description: "Oversize premium", tags: {},
};
const primary = { ...base, id: "p_primary1", createdAt: "2026-01-01T00:00:00Z" };
const secondary = { ...base, id: "p_secondary1", createdAt: "2026-06-01T00:00:00Z" };
const otherPhoto = { ...base, id: "p_otherphoto", createdAt: "2026-07-01T00:00:00Z",
  photoPool: ["https://images.example.com/otra.webp"] };
const otherPrice = { ...base, id: "p_otherprice", createdAt: "2026-07-01T00:00:00Z", price: 21 };
const missingColors = { ...base, id: "p_nocolors", createdAt: "2026-07-01T00:00:00Z", colors: [] };
const products = [secondary, otherPhoto, primary, otherPrice, missingColors];

const data = {
  "kulto:product-index": JSON.stringify(products.map(p => p.id)),
  "kulto:categories": JSON.stringify(["Camisetas", "Sudaderas"]),
  "kulto:settings": JSON.stringify({ shippingFlatRate: 3.5, freeShippingThreshold: 50,
    depositPercent: 50, personalizedBasePrice: 20, banners: [] }),
  ...Object.fromEntries(products.map(p => ["kulto:product:" + p.id, JSON.stringify(p)])),
};
function mockFetch(url) {
  const selector = new URL(url).searchParams.get("key") || "";
  const requested = [...selector.matchAll(/"([^"]+)"/g)].map(m => m[1]);
  return Promise.resolve({ ok: true, json: async () =>
    requested.filter(k => k in data).map(k => ({ key: k, value: data[k] })) });
}
function reply() {
  const headers = {};
  return { headers, statusCode: 200, body: "", setHeader(k, v) { headers[k] = v; return this; },
    status(c) { this.statusCode = c; return this; }, end(b = "") { this.body = b; return this; } };
}
async function run(fn) {
  const o = globalThis.fetch; globalThis.fetch = mockFetch;
  try { return await fn(); } finally { globalThis.fetch = o; }
}

test("grupo exacto sí; foto/precio distinto o campo clave ausente, no", () => {
  assert.equal(lib.exactDuplicateKey(primary), lib.exactDuplicateKey(secondary));
  assert.notEqual(lib.exactDuplicateKey(primary), lib.exactDuplicateKey(otherPhoto));
  assert.notEqual(lib.exactDuplicateKey(primary), lib.exactDuplicateKey(otherPrice));
  assert.equal(lib.exactDuplicateKey(missingColors), null);
  const primaries = lib.exactDuplicatePrimaries(products);
  assert.equal(primaries.get(secondary.id).id, primary.id); // más antigua
  assert.equal(primaries.get(primary.id).id, primary.id);
  assert.equal(primaries.has(otherPhoto.id), false);
  assert.equal(primaries.has(otherPrice.id), false);
  assert.equal(primaries.has(missingColors.id), false);
  assert.equal(lib.canonicalProductFor(secondary, products).id, primary.id);
  assert.equal(lib.canonicalProductFor(otherPhoto, products).id, otherPhoto.id);
});

test("primaria determinista: desempate por ID sin fechas", () => {
  const a = { ...base, id: "p_zzzz", createdAt: undefined };
  const b = { ...base, id: "p_aaaa", createdAt: undefined };
  assert.equal(lib.exactDuplicatePrimaries([a, b]).get(a.id).id, "p_aaaa");
});

test("ficha secundaria accesible (200) canonicalizando a la primaria", async () => {
  await run(async () => {
    const res = reply();
    await page({ method: "GET", query: { kind: "product",
      id: "camiseta-oversize-personalizada-oversize-premium-01-p_secondary1" } }, res);
    assert.equal(res.statusCode, 200);
    assert.match(res.body, /rel="canonical" href="https:\/\/kulto-store\.es\/producto\/camiseta-oversize-personalizada-oversize-premium-01-p_primary1"/);
    // La compra sigue apuntando a la propia ficha secundaria.
    assert.match(res.body, /\?producto=p_secondary1/);
    // Relacionados sin la copia exacta (ni primaria ni secundaria).
    assert.doesNotMatch(res.body, /p_primary1"[^>]*>\s*<img/);
  });
});

test("sitemap sin secundaria exacta, con primaria y copias distintas", async () => {
  await run(async () => {
    const res = reply();
    await sitemap({ method: "GET" }, res);
    assert.equal(res.statusCode, 200);
    assert.match(res.body, /p_primary1/);
    assert.doesNotMatch(res.body, /p_secondary1/);
    assert.match(res.body, /p_otherphoto/);
    assert.match(res.body, /p_otherprice/);
    assert.match(res.body, /p_nocolors/);
  });
});

test("tarjetas SEO sin duplicar el grupo exacto", async () => {
  await run(async () => {
    const res = reply();
    await page({ method: "GET", query: { kind: "category", slug: "camisetas" } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal((res.body.match(/p_primary1/g) || []).length >= 1, true);
    assert.doesNotMatch(res.body, /p_secondary1/);
    assert.match(res.body, /p_otherphoto/);
  });
});

test("mayúsculas: rutas SEO conocidas 301 a minúscula, resto intacto", async () => {
  assert.equal(lowercaseSeoRedirect("/CAMISETAS-PERSONALIZADAS"), "/camisetas-personalizadas");
  assert.equal(lowercaseSeoRedirect("/Camisetas-Oversize"), "/camisetas-oversize");
  assert.equal(lowercaseSeoRedirect("/ENVIOS"), "/envios");
  assert.equal(lowercaseSeoRedirect("/CATEGORIA/Sudaderas"), "/categoria/sudaderas");
  assert.equal(lowercaseSeoRedirect("/Coleccion/Cromados"), "/coleccion/cromados");
  // Producto: slug a minúscula conservando el caso exacto del ID.
  assert.equal(lowercaseSeoRedirect("/PRODUCTO/Camiseta-X-p_AbC123"), "/producto/camiseta-x-p_AbC123");
  assert.equal(lowercaseSeoRedirect("/producto/camiseta-x-p_AbC123"), null);
  assert.equal(lowercaseSeoRedirect("/camisetas-personalizadas"), null);
  assert.equal(lowercaseSeoRedirect("/"), null);
  assert.equal(lowercaseSeoRedirect("/admin"), null);
  assert.equal(lowercaseSeoRedirect("/ADMIN"), null);
  assert.equal(lowercaseSeoRedirect("/api/seo-pages"), null);
  assert.equal(lowercaseSeoRedirect("/ruta-inventada"), null);
  // Segunda red en el handler si el prefijo llega en minúscula.
  await run(async () => {
    const cat = reply();
    await page({ method: "GET", query: { kind: "category", slug: "SUDADERAS" } }, cat);
    assert.equal(cat.statusCode, 301);
    assert.match(cat.headers.Location, /\/categoria\/sudaderas$/);
    const landing = reply();
    await page({ method: "GET", query: { kind: "landing", page: "CAMISETAS-PERSONALIZADAS" } }, landing);
    assert.equal(landing.statusCode, 301);
    assert.match(landing.headers.Location, /\/camisetas-personalizadas$/);
  });
});
