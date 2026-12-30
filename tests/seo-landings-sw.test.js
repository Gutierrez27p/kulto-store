import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { LANDINGS, layout } from "../api/seo-lib.js";

// Regresión 2026-12-30: el fallback de navegación del service worker PWA
// respondía a las landings SEO con el index.html cacheado, así que en el
// navegador se veía la portada repetida en cada landing aunque el servidor
// servía su contenido propio. Las rutas SEO deben ir siempre a la red.
test("el service worker no intercepta las rutas SEO servidas por el servidor", async () => {
  const config = await readFile(new URL("../vite.config.js", import.meta.url), "utf8");
  assert.match(config, /navigateFallbackDenylist/);
  for (const landing of LANDINGS) {
    assert.ok(
      config.includes(landing.path.slice(1)),
      `falta ${landing.path} en navigateFallbackDenylist`
    );
  }
  for (const prefix of ["producto", "categoria", "coleccion", "sitemap", "api"]) {
    assert.ok(config.includes(prefix), `falta ${prefix} en navigateFallbackDenylist`);
  }
});

test("cada landing se sirve con su título, canonical y H1 propios", () => {
  for (const landing of LANDINGS) {
    const html = layout({
      title: landing.title,
      description: landing.description,
      canonical: "https://kulto-store.es" + landing.path,
      body: "<h1>" + landing.h1 + "</h1>",
      ogType: "website",
    });
    assert.ok(html.includes("<title>" + landing.title + "</title>"), landing.path);
    assert.ok(
      html.includes('<link rel="canonical" href="https://kulto-store.es' + landing.path + '">'),
      landing.path
    );
    assert.ok(html.includes("<h1>" + landing.h1 + "</h1>"), landing.path);
    assert.ok(!html.includes("STREETWEAR SIN"), landing.path);
  }
});
