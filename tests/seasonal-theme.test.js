import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  SEASONAL_WINDOWS,
  madridDateKey,
  seasonalThemeForDate,
  seasonalThemeForDateKey,
  resolveSeasonalTheme,
} from "../seasonal-theme.js";
import { layout } from "../api/seo-lib.js";
import { seasonalIconFiles } from "../scripts/generate-seasonal-icons.mjs";

test("ventanas estacionales exactas y vuelta automática a normal", () => {
  const cases = [
    ["2026-12-23", "normal"],
    ["2026-12-24", "navidad"],
    ["2026-12-28", "navidad"],
    ["2026-12-29", "ano-nuevo"],
    ["2027-01-01", "ano-nuevo"],
    ["2027-01-02", "reyes"],
    ["2027-01-06", "reyes"],
    // Pablo: después, volver a la web normal sin esos detalles.
    ["2027-01-07", "normal"],
    ["2027-06-15", "normal"],
  ];
  for (const [key, id] of cases) {
    assert.equal(seasonalThemeForDateKey(key).id, id, key);
  }
});

test("el cambio de tema es a medianoche de Madrid, no del visitante", () => {
  // 23:30 UTC del 23/12 ya es 24/12 en Madrid: Navidad.
  assert.equal(madridDateKey(new Date("2026-12-23T23:30:00Z")), "2026-12-24");
  assert.equal(seasonalThemeForDate(new Date("2026-12-23T23:30:00Z")).id, "navidad");
  // 23:30 UTC del 06/01 ya es 07/01 en Madrid: web normal otra vez.
  assert.equal(madridDateKey(new Date("2027-01-06T23:30:00Z")), "2027-01-07");
  assert.equal(seasonalThemeForDate(new Date("2027-01-06T23:30:00Z")).id, "normal");
});

test("el tema normal no lleva ningún detalle estacional", () => {
  const normal = seasonalThemeForDateKey("2027-01-07");
  assert.equal(normal.favicon, null);
  assert.equal(normal.greeting, "");
  assert.deepEqual(normal.stripWords, []);
  assert.equal(normal.appleTouchIcon, "/apple-touch-icon.png");
  assert.equal(normal.manifest, null);
});

test("forzar tema solo funciona en preview/local, nunca en producción", () => {
  const date = new Date("2026-12-24T12:00:00Z");
  assert.equal(
    resolveSeasonalTheme({ date, hostname: "kulto-store-abc-kulto25.vercel.app", search: "?temporada=reyes" }).id,
    "reyes"
  );
  assert.equal(
    resolveSeasonalTheme({ date, hostname: "localhost", search: "?temporada=normal" }).id,
    "normal"
  );
  assert.equal(
    resolveSeasonalTheme({ date, hostname: "kulto-store.es", search: "?temporada=reyes" }).id,
    "navidad"
  );
  assert.equal(
    resolveSeasonalTheme({ date, hostname: "www.kulto-store.es", search: "?temporada=normal" }).id,
    "navidad"
  );
});

test("cada tema tiene favicon, manifest y PNG generados en el build", () => {
  const generated = new Map(seasonalIconFiles());
  for (const theme of SEASONAL_WINDOWS) {
    for (const asset of [theme.favicon, theme.manifest]) {
      assert.ok(existsSync(new URL(`../public${asset}`, import.meta.url)), asset);
    }
    for (const name of [
      theme.appleTouchIcon.slice(1),
      `icon-${theme.id}-192.png`,
      `icon-${theme.id}-512.png`,
      `icon-maskable-${theme.id}-512.png`,
    ]) {
      const png = generated.get(name);
      assert.ok(png, name);
      assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], name);
    }
    const manifest = JSON.parse(
      readFileSync(new URL(`../public${theme.manifest}`, import.meta.url), "utf8")
    );
    assert.ok(manifest.icons.every((icon) => icon.src.includes(theme.id)));
  }
});

test("el script inline de index.html replica las mismas ventanas", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  for (const theme of SEASONAL_WINDOWS) {
    assert.ok(
      html.includes(`["${theme.id}", "${theme.start}", "${theme.end}"`),
      theme.id
    );
  }
});

test("el HTML SEO sirve favicon estacional sin tocar canonical", () => {
  const base = {
    title: "Camisetas personalizadas | KULTO STORE",
    description: "x",
    canonical: "https://kulto-store.es/camisetas-personalizadas",
    body: "<h1>Camisetas</h1>",
  };
  const navidad = layout({ ...base, season: seasonalThemeForDateKey("2026-12-24") });
  assert.match(navidad, /data-season="navidad"/);
  assert.match(navidad, /rel="icon" href="\/favicon-navidad\.svg"/);
  assert.match(navidad, /Feliz Navidad/);
  assert.match(navidad, /rel="canonical" href="https:\/\/kulto-store\.es\/camisetas-personalizadas"/);

  const normal = layout({ ...base, season: seasonalThemeForDateKey("2027-01-07") });
  assert.match(normal, /data-season="normal"/);
  assert.match(normal, /rel="icon" href="\/icon-192\.png"/);
  assert.doesNotMatch(normal, /Feliz|Felices/);
  assert.match(normal, /rel="canonical" href="https:\/\/kulto-store\.es\/camisetas-personalizadas"/);
});

test("favicon por defecto (/favicon.ico y /favicon.svg) sigue la temporada", async () => {
  const { faviconRedirect } = await import("../middleware.js");
  const navidad = new Date("2026-12-24T12:00:00Z");
  assert.equal(faviconRedirect("/favicon.svg", navidad), "/favicon-navidad.svg");
  assert.equal(faviconRedirect("/favicon.ico", navidad), "/icon-navidad-192.png");
  assert.equal(
    faviconRedirect("/favicon.svg", new Date("2026-12-31T12:00:00Z")),
    "/favicon-ano-nuevo.svg"
  );
  assert.equal(
    faviconRedirect("/favicon.ico", new Date("2027-01-05T12:00:00Z")),
    "/icon-reyes-192.png"
  );
  // Fuera de ventana: icono K normal, sin detalle estacional.
  const normal = new Date("2027-01-07T12:00:00Z");
  assert.equal(faviconRedirect("/favicon.svg", normal), "/favicon-normal.svg");
  assert.equal(faviconRedirect("/favicon.ico", normal), "/icon-192.png");
  assert.ok(existsSync(new URL("../public/favicon-normal.svg", import.meta.url)));
  // Ninguna otra ruta se toca.
  assert.equal(faviconRedirect("/camisetas-personalizadas", navidad), null);
  assert.equal(faviconRedirect("/", navidad), null);
});

test("la animación de carrito es visible sobre blanco y dura ~2s", () => {
  const css = readFileSync(new URL("../src/seasonal.css", import.meta.url), "utf8");
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  // Duración suficiente para apreciarse (antes 1,15s y no se veía).
  assert.match(css, /kulto-season-particle 1\.95s/);
  assert.match(css, /kulto-season-motif-pop 1\.9s/);
  assert.match(app, /setCartBurst\(\(b\) => \(b && b\.id === burst\.id \? null : b\)\), 2300\)/);
  // Partículas grandes (16-30px) y motivo ancla junto al carrito.
  assert.match(app, /size: 16 \+ \(\(i \* 29\) % 15\)/);
  assert.match(app, /kulto-season-burst-motif/);
  // Sin copos blancos puros sobre la tienda blanca; contraste con contorno.
  assert.doesNotMatch(app, /"#ffffff", "#bee1ff"/);
  assert.match(app, /#7fb6d9/);
  assert.match(css, /drop-shadow/);
  // Sigue sin bloquear compra y respeta reduced-motion.
  assert.match(css, /\.kulto-season-burst\{[^}]*pointer-events:none/);
  assert.match(css, /prefers-reduced-motion: reduce\)\{\s*\.kulto-season-burst\{ display:none/);
});

test("el gorro va encima del logo, no flotando a la derecha", () => {
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../src/seasonal.css", import.meta.url), "utf8");
  assert.match(app, /kulto-season-logo-wrap/);
  assert.match(app, /kulto-season-logo-hat/);
  assert.doesNotMatch(app, /kulto-season-badge/);
  // Asentado sobre la última letra: absoluto, solapando arriba a la derecha.
  assert.match(css, /\.kulto-season-logo-hat\{[^}]*position:absolute; top:-14px; right:-11px/);
  assert.match(css, /@media \(max-width:480px\)\{\s*\.kulto-season-logo-hat/);
});

test("drawer con velo desenfocado, spinner al añadir y progreso suave", () => {
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../src/storefront.css", import.meta.url), "utf8");
  assert.match(app, /kulto-cart-backdrop/);
  assert.match(app, /kulto-cart-panel/);
  assert.match(css, /backdrop-filter:blur\(6px\)/);
  assert.match(css, /@keyframes kulto-cart-slide/);
  assert.match(app, /kulto-add-spinner/);
  assert.match(css, /@keyframes kulto-add-spin/);
  // La barra de envío gratis ya existía con importe restante; ahora anima.
  assert.match(app, /Te faltan \$\{formatPrice\(settings\.freeShippingThreshold - subtotal\)\} para envío gratis/);
  assert.match(css, /\.kulto-cart-progress-fill\{[^}]*transition:width \.55s/);
  assert.match(css, /prefers-reduced-motion: reduce\)\{\s*\.kulto-cart-backdrop/);
});
