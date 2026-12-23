import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

process.env.VITE_SUPABASE_URL = "https://example.supabase.co";
process.env.VITE_SUPABASE_ANON_KEY = "local-public-test-key";
const lib = await import("../api/seo-lib.js");
const { default: page } = await import("../api/seo-pages.js");
const { default: sitemap } = await import("../api/seo-sitemap.js");

const products = [
  { id:"p_anime02", name:"Anime_02", category:"Camisetas Oversize", price:18, stock:5, photoPool:["https://images.example.com/anime.webp"], tags:{} },
  { id:"p_hoodie1", name:"Cromo_06", category:"Sudaderas", price:25.99, stock:2, photoPool:["https://images.example.com/cromo.webp"], tags:{} },
  { id:"p_oversize01", name:"Camisetas Premium Oversize_01", category:"Camisetas", subcategory:"Oversize", extraCategories:["Sudaderas"], price:18, stock:5, photoPool:["https://images.example.com/oversize01.webp"], tags:{} },
];
const data = {
  "kulto:product-index": JSON.stringify(products.map(p=>p.id)),
  "kulto:categories": JSON.stringify(["Camisetas","Camisetas Oversize","Sudaderas"]),
  "kulto:settings": JSON.stringify({ shippingFlatRate:3.5, freeShippingThreshold:50, depositPercent:50,
    personalizedBasePrice:20, payBizum:"+34600000000", contactEmail:"secreto@example.com",
    banners:[{ id:"b1", title:"Cromados", subtitle:"Diseños cromados streetwear.", image:"https://images.example.com/banner.webp", ctaGroup:"Cromados", active:true }] }),
  ...Object.fromEntries(products.map(p=>["kulto:product:"+p.id, JSON.stringify(p)])),
};
function mockFetch(url) {
  const selector = new URL(url).searchParams.get("key") || "";
  const requested = [...selector.matchAll(/"([^"]+)"/g)].map(m=>m[1]);
  return Promise.resolve({ok:true,json:async()=>requested.filter(k=>k in data).map(k=>({key:k,value:data[k]}))});
}
function reply() {
  const headers={};
  return { headers, statusCode:200, body:"", setHeader(k,v){headers[k]=v;return this;},
    status(c){this.statusCode=c;return this;}, end(b=""){this.body=b;return this;} };
}
async function run(fn) { const o=globalThis.fetch; globalThis.fetch=mockFetch; try { return await fn(); } finally { globalThis.fetch=o; } }

test("nombres visibles y URLs legibles de producto", () => {
  assert.equal(lib.displayProductName(products[0]), "Anime Spirit 02");
  assert.equal(lib.productPath(products[0]), "/producto/camiseta-oversize-personalizada-anime-spirit-02-p_anime02");
  assert.equal(lib.parseProductParam("p_anime02"), "p_anime02");
  assert.equal(lib.parseProductParam("camiseta-x-p_anime02"), "p_anime02");
  assert.equal(lib.parseProductParam("../secret"), null);
});

test("URL antigua redirige 301 a la legible y la nueva responde con SEO completo", async () => {
  await run(async () => {
    const old = reply();
    await page({method:"GET",query:{kind:"product",id:"p_anime02"}}, old);
    assert.equal(old.statusCode, 301);
    assert.match(old.headers.Location, /\/producto\/camiseta-oversize-personalizada-anime-spirit-02-p_anime02$/);
    const res = reply();
    await page({method:"GET",query:{kind:"product",id:"camiseta-oversize-personalizada-anime-spirit-02-p_anime02"}}, res);
    assert.equal(res.statusCode, 200);
    assert.match(res.body, /Anime Spirit 02/);
    assert.match(res.body, /personalizada en España/);
    assert.match(res.body, /18,00 €/);
    assert.match(res.body, /BreadcrumbList/);
    assert.doesNotMatch(res.body, /Anime_02/);
  });
});

test("landings de búsqueda y Barcelona/Sabadell con FAQ y productos reales", async () => {
  await run(async () => {
    for (const slugPage of ["camisetas-personalizadas","sudaderas-personalizadas","camisetas-oversize","ropa-personalizada-barcelona","ropa-personalizada-sabadell"]) {
      const res = reply();
      await page({method:"GET",query:{kind:"landing",page:slugPage}}, res);
      assert.equal(res.statusCode, 200, slugPage);
      assert.match(res.body, /FAQPage/);
      assert.match(res.body, /50 % por Bizum o transferencia/);
      assert.match(res.body, /3-5 días laborables/);
      assert.match(res.body, /envío gratis desde 50,00 €/i);
      assert.doesNotMatch(res.body, /secreto@example\.com|\+34600000000/);
    }
    const bcn = reply();
    await page({method:"GET",query:{kind:"landing",page:"ropa-personalizada-barcelona"}}, bcn);
    assert.match(bcn.body, /Eixample/); assert.match(bcn.body, /Poblenou/); assert.match(bcn.body, /Badalona/);
    assert.match(bcn.body, /tienda online/i);
  });
});

test("colección y categoría con fotos, FAQ y schema", async () => {
  await run(async () => {
    const col = reply();
    await page({method:"GET",query:{kind:"collection",slug:"cromados"}}, col);
    assert.equal(col.statusCode, 200);
    assert.match(col.body, /Cromados/); assert.match(col.body, /ItemList/);
    const cat = reply();
    await page({method:"GET",query:{kind:"category",slug:"camisetas-oversize"}}, cat);
    assert.equal(cat.statusCode, 200);
    assert.match(cat.body, /anime\.webp/); assert.match(cat.body, /FAQPage/);
  });
});

test("sitemap con landings, colecciones y URLs legibles", async () => {
  await run(async () => {
    const res = reply();
    await sitemap({method:"GET"}, res);
    assert.equal(res.statusCode, 200);
    for (const u of ["/camisetas-personalizadas","/ropa-personalizada-barcelona","/ropa-personalizada-sabadell","/coleccion/cromados","anime-spirit-02-p_anime02"])
      assert.match(res.body, new RegExp(u.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")));
  });
});

test("portada: og:image, Twitter grande, sameAs y hueco Search Console", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /og:image/); assert.match(html, /summary_large_image/);
  assert.match(html, /instagram\.com\/kulto25/); assert.match(html, /google-site-verification/);
  assert.match(html, /\/ropa-personalizada-barcelona/);
  const vercel = readFileSync(new URL("../vercel.json", import.meta.url), "utf8");
  assert.match(vercel, /coleccion\/:slug/); assert.match(vercel, /ropa-personalizada-barcelona/);
});

test("indexación: sitemap con lastmod, relacionados y enlaces internos", async () => {
  await run(async () => {
    const res = reply();
    await sitemap({method:"GET"}, res);
    assert.match(res.headers["Cache-Control"], /stale-while-revalidate=86400/);
    const product = reply();
    await page({method:"GET",query:{kind:"product",id:"camiseta-oversize-personalizada-anime-spirit-02-p_anime02"}}, product);
    assert.match(product.body, /Explorar KULTO/);
    assert.match(product.body, /\/categoria\/camisetas-oversize/);
    assert.match(product.body, /\/coleccion\/cromados/);
  });
  assert.equal(lib.productLastmod({createdAt:"2026-12-01T10:00:00Z"}), "2026-12-01");
  assert.match(lib.productDescription({name:"Anime_02",category:"Camisetas Oversize",price:18,colors:[{name:"Blanco"}],sizes:["S","M"]}), /colores: Blanco; tallas: S, M/);
  const vercel = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.equal(vercel.trailingSlash, false);
  const pages = readFileSync(new URL("../api/seo-pages.js", import.meta.url), "utf8");
  assert.doesNotMatch(pages, /respondHtml\(res,503[\s\S]*?noindex/);
});

test("sudaderas: diseño también listado se ve y no desaparece de camisetas", async () => {
  await run(async () => {
    const landing = reply();
    await page({method:"GET",query:{kind:"landing",page:"sudaderas-personalizadas"}}, landing);
    assert.equal(landing.statusCode, 200);
    assert.match(landing.body, /Oversize Premium 01/);
    assert.match(landing.body, /También disponible en sudadera/);
    assert.match(landing.body, /auto-fill/);
    assert.match(landing.body, /max-width:320px/);
    const category = reply();
    await page({method:"GET",query:{kind:"category",slug:"sudaderas"}}, category);
    assert.equal(category.statusCode, 200);
    assert.match(category.body, /Oversize Premium 01/);
    assert.match(category.body, /También disponible en sudadera/);
    for (const slugPage of ["camisetas-personalizadas","camisetas-oversize"]) {
      const res = reply();
      await page({method:"GET",query:{kind:"landing",page:slugPage}}, res);
      assert.match(res.body, /Oversize Premium 01/, slugPage);
    }
  });
});
