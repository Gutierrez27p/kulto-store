import test from "node:test";
import assert from "node:assert/strict";

// No real calls to Supabase: test the public SEO endpoints against a small catalog.
process.env.VITE_SUPABASE_URL = "https://example.supabase.co";
process.env.VITE_SUPABASE_ANON_KEY = "local-public-test-key";
const lib = await import("../api/seo-lib.js");
const { default: page } = await import("../api/seo-pages.js");
const { default: sitemap } = await import("../api/seo-sitemap.js");

const product = { id:"p_test123",name:"Camiseta Test",category:"Camisetas",
  price:16.5,stock:3,sku:"TEST-001",photoPool:["https://images.example.com/mockup.webp"],tags:{} };
const data = {
  "kulto:product-index": JSON.stringify([product.id]),
  "kulto:categories": JSON.stringify(["Camisetas","Sudaderas con capucha"]),
  "kulto:settings": JSON.stringify({ shippingFlatRate: 3.5, freeShippingThreshold: 50, banners: [], shippingRegionPrices: { "Cataluña": 4, "Islas Baleares": 7.5 } }),
  ["kulto:product:"+product.id]: JSON.stringify(product)
};
function mockFetch(url) {
  const selector = new URL(url).searchParams.get("key") || "";
  const requested = [...selector.matchAll(/"([^"]+)"/g)].map(match=>match[1]);
  return Promise.resolve({ok:true,json:async()=>requested.filter(k=>k in data).map(k=>({key:k,value:data[k]}))});
}
function reply() {
  const headers={};
  return { headers, statusCode:200, body:"",setHeader(k,v){headers[k]=v;return this;},
    status(code){this.statusCode=code;return this;},
    end(body=""){this.body=body;return this;} };
}
test("IDs and URLs don't allow path injection", () => {
  assert.equal(lib.safeId("p_test123"),true);
  assert.equal(lib.safeId("../secret"),false);
  assert.equal(lib.slug("Sudaderas con capucha"),"sudaderas-con-capucha");
  assert.match(lib.xml("<>&\""),/&lt;&gt;&amp;&quot;/);
});
test("public product has canonical metadata and correct offer",async()=>{
  const original=globalThis.fetch;globalThis.fetch=mockFetch;
  try {
    const res=reply();
    const old=reply();
    await page({method:"GET",query:{kind:"product",id:product.id}},old);
    assert.equal(old.statusCode,301);
    await page({method:"GET",query:{kind:"product",id:"camiseta-personalizada-camiseta-test-p_test123"}},res);
    assert.equal(res.statusCode,200);
    assert.match(res.body,/Camiseta Test/);
    assert.match(res.body,/16\.50/);
    assert.match(res.body,/https:\/\/kulto-store\.es\/producto\/camiseta-personalizada-camiseta-test-p_test123/);
    assert.match(res.body,/"@type":"Product"/);
  } finally {globalThis.fetch=original;}
});
test("unpublished product returns noindex and 404",async()=>{
  const original=globalThis.fetch;globalThis.fetch=mockFetch;
  try {
    const res=reply();
    await page({method:"GET",query:{kind:"product",id:"p_unknown"}},res);
    assert.equal(res.statusCode,404);
    assert.match(res.body,/noindex/);
  } finally {globalThis.fetch=original;}
});
test("sitemap includes live products and categories",async()=>{
  const original=globalThis.fetch;globalThis.fetch=mockFetch;
  try {
    const res=reply();
    await sitemap({method:"GET"},res);
    assert.equal(res.statusCode,200);
    assert.match(res.body,/\/producto\/camiseta-personalizada-camiseta-test-p_test123/);
    assert.match(res.body,/\/categoria\/camisetas/);
    // Categoría sin prendas: fuera del sitemap (candidata a soft-404).
    assert.doesNotMatch(res.body,/\/categoria\/sudaderas-con-capucha/);
  } finally {globalThis.fetch=original;}
});

test("public shipping page reflects current regional rates", async () => {
  const original=globalThis.fetch; globalThis.fetch=mockFetch;
  try {
    const res=reply();
    await page({method:"GET",query:{kind:"shipping"}},res);
    assert.equal(res.statusCode,200);
    assert.match(res.body,/Envíos y gastos de entrega/);
    assert.match(res.body,/Cataluña/);
    assert.match(res.body,/4,00 €/);
    assert.match(res.body,/7,50 €/);
    assert.match(res.body,/50,00 €/);
    assert.match(res.body,/rel="canonical" href="https:\/\/kulto-store.es\/envios"/);
    assert.doesNotMatch(res.body,/mail secreto|teléfono privado/i);
  } finally {globalThis.fetch=original;}
});
test("sitemap includes shipping information", async () => {
  const original=globalThis.fetch; globalThis.fetch=mockFetch;
  try {
    const res=reply();
    await sitemap({method:"GET"},res);
    assert.equal(res.statusCode,200);
    assert.match(res.body,/<loc>https:\/\/kulto-store.es\/envios<\/loc>/);
  } finally {globalThis.fetch=original;}
});
