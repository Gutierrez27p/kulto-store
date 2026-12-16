import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

process.env.VITE_SUPABASE_URL = "https://example.supabase.co";
process.env.VITE_SUPABASE_ANON_KEY = "local-public-test-key";
const { default: page } = await import("../api/seo-pages.js");

function reply() {
  const headers = {};
  return { headers, statusCode: 200, body: "", setHeader(k, v) { headers[k] = v; return this; },
    status(code) { this.statusCode = code; return this; },
    end(body = "") { this.body = body; return this; } };
}

for (const [slug, heading] of [["privacidad", "Política de privacidad"], ["aviso-legal", "Aviso legal"], ["condiciones", "Condiciones de compra"]]) {
  test(`legal page /${slug} renders without invented contact data`, async () => {
    const res = reply();
    await page({ method: "GET", query: { kind: "legal", page: slug } }, res);
    assert.equal(res.statusCode, 200);
    assert.match(res.body, new RegExp(heading));
    assert.match(res.body, new RegExp(`rel="canonical" href="https://kulto-store.es/${slug}"`));
    assert.doesNotMatch(res.body, /[\w.+-]+@[\w-]+\.[\w.]+/);
    assert.doesNotMatch(res.body, /\b[6789]\d{8}\b/);
    assert.doesNotMatch(res.body, /\bNIF\b|\bCIF\b/);
  });
}

test("conditions: made to order after preview, no returns except defect or our error", async () => {
  const res = reply();
  await page({ method: "GET", query: { kind: "legal", page: "condiciones" } }, res);
  assert.match(res.body, /se produce a pedido/);
  assert.match(res.body, /vista previa/);
  assert.match(res.body, /no aceptamos cambios ni devoluciones/);
  assert.match(res.body, /defectuosa, dañada o distinta de lo encargado/);
  assert.doesNotMatch(res.body, /14 días|10 días/);
});

test("unknown legal page is 404", async () => {
  const res = reply();
  await page({ method: "GET", query: { kind: "legal", page: "no-existe" } }, res);
  assert.equal(res.statusCode, 404);
});

test("vercel rewrites expose the legal routes", () => {
  const vercel = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  const sources = vercel.rewrites.map((r) => r.source);
  for (const path of ["/privacidad", "/aviso-legal", "/condiciones", "/producto/:id", "/categoria/:slug"]) {
    assert.ok(sources.includes(path), path);
  }
});
