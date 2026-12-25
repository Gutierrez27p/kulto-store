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
    assert.ok(existsSync(new URL(`../public${theme.manifest}`, import.meta.url)), theme.manifest);
    // Favicon y logo estacionales: generados en el build desde los logos
    // de Pablo (base64), no versionados como binarios.
    for (const name of [theme.favicon.slice(1), theme.logo.slice(1)]) {
      const asset = generated.get(name);
      assert.ok(asset && asset.length > 1000, name);
    }
    for (const name of [
      theme.appleTouchIcon.slice(1),
      `icon-${theme.id}-512.webp`,
    ]) {
      const asset = generated.get(name);
      assert.ok(asset, name);
      if (name.endsWith(".png")) {
        assert.deepEqual([...asset.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], name);
      } else {
        assert.equal(asset.subarray(0, 4).toString("ascii"), "RIFF", name);
        assert.equal(asset.subarray(8, 12).toString("ascii"), "WEBP", name);
      }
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
  assert.match(navidad, /rel="icon" href="\/favicon-navidad\.png"/);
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
  assert.equal(faviconRedirect("/favicon.svg", navidad), "/favicon-navidad.png");
  assert.equal(faviconRedirect("/favicon.ico", navidad), "/favicon-navidad.png");
  assert.equal(
    faviconRedirect("/favicon.svg", new Date("2026-12-31T12:00:00Z")),
    "/favicon-ano-nuevo.png"
  );
  assert.equal(
    faviconRedirect("/favicon.ico", new Date("2027-01-05T12:00:00Z")),
    "/favicon-reyes.png"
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

test("el logo estacional de Pablo sustituye al de siempre, sin gorro superpuesto", () => {
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../src/seasonal.css", import.meta.url), "utf8");
  // Cabecera: imagen de temporada (K con gorro/corona ya puesta encima).
  assert.match(app, /season\.logo/);
  assert.match(app, /kulto-season-logo-img/);
  assert.doesNotMatch(app, /kulto-season-logo-hat/);
  // Sin el brightness(0) del logo normal: convertía la imagen en un
  // cuadrado negro sólido (captura de Pablo, 25/12).
  assert.match(css, /header\.kulto-shop \.kulto-header-logo\.kulto-season-logo-img\{[^}]*filter:none/);
  assert.doesNotMatch(css, /mix-blend-mode:multiply/);
  // Cada ventana trae su logo y el normal ninguno (vuelta al de siempre).
  for (const theme of SEASONAL_WINDOWS) {
    assert.equal(theme.logo, `/logo-${theme.id}.png`, theme.id);
  }
  assert.equal(seasonalThemeForDateKey("2027-01-07").logo, null);
});

test("nieve sutil de temporada sin molestar la lectura", () => {
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../src/seasonal.css", import.meta.url), "utf8");
  assert.match(app, /SeasonalSnowfall/);
  assert.match(app, /season\.id === "normal"/);
  // Sin capturar clics, copos pequeños/lentos y apagada en reduced-motion.
  assert.match(css, /\.kulto-season-snow\{[^}]*pointer-events:none/);
  assert.match(css, /@keyframes kulto-season-snowfall/);
  assert.match(css, /kulto-season-snow-ano-nuevo/);
  assert.match(css, /kulto-season-snow-reyes/);
  assert.match(css, /\.kulto-season-snow\{ display:none !important; \}/);
  assert.match(css, /@media \(max-width:640px\)\{[\s\S]*?nth-child\(n\+21\)\{ display:none; \}/);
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

test("logos y favicons estacionales son PNG con alfa real (sin fondo)", async () => {
  const { SEASONAL_LOGO_ASSETS } = await import("../scripts/seasonal-logo-assets.mjs");
  const { inflateSync } = await import("node:zlib");
  for (const theme of SEASONAL_WINDOWS) {
    for (const kind of ["logo", "favicon"]) {
      const buf = Buffer.from(SEASONAL_LOGO_ASSETS[`${kind}-${theme.id}.png`], "base64");
      assert.equal(buf.subarray(1, 4).toString(), "PNG", `${kind}-${theme.id}`);
      const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
      assert.equal(buf[25], 6, `${kind}-${theme.id}: color type RGBA`);
      // Descomprime IDAT y deshace filtros PNG para mirar el alfa real.
      const idat = [];
      for (let o = 8; o < buf.length;) {
        const len = buf.readUInt32BE(o), type = buf.subarray(o + 4, o + 8).toString();
        if (type === "IDAT") idat.push(buf.subarray(o + 8, o + 8 + len));
        o += 12 + len;
      }
      const raw = inflateSync(Buffer.concat(idat));
      const stride = w * 4 + 1, px = Buffer.alloc(w * h * 4);
      for (let y = 0; y < h; y++) {
        const f = raw[y * stride];
        for (let x = 0; x < w * 4; x++) {
          const v = raw[y * stride + 1 + x];
          const a = x >= 4 ? px[y * w * 4 + x - 4] : 0;
          const b = y > 0 ? px[(y - 1) * w * 4 + x] : 0;
          const c = x >= 4 && y > 0 ? px[(y - 1) * w * 4 + x - 4] : 0;
          let p = 0;
          if (f === 1) p = a; else if (f === 2) p = b; else if (f === 3) p = (a + b) >> 1;
          else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
          px[y * w * 4 + x] = (v + p) & 255;
        }
      }
      const alphaAt = (x, y) => px[(y * w + x) * 4 + 3];
      assert.equal(alphaAt(0, 0), 0, `${kind}-${theme.id} esquina transparente`);
      assert.equal(alphaAt(w - 1, h - 1), 0, `${kind}-${theme.id} esquina transparente`);
      let opaque = 0;
      for (let i = 3; i < px.length; i += 4) if (px[i] > 200) opaque++;
      assert.ok(opaque > w * h * 0.1, `${kind}-${theme.id}: la K sigue visible`);
    }
  }
});
