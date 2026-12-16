import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
const storefront = readFileSync(new URL("../src/storefront.css", import.meta.url), "utf8");
const editorial = readFileSync(new URL("../src/editorial.css", import.meta.url), "utf8");
const consent = readFileSync(new URL("../src/AnalyticsConsent.jsx", import.meta.url), "utf8");
const home = app.slice(app.indexOf("function Home("), app.indexOf("/*  Catalog"));

test("una sola voz visual: Archivo en tienda y sin selector claro/oscuro", () => {
  assert.match(app, /family=Archivo:ital,wght@/);
  assert.doesNotMatch(app, /Archivo Black|family=Inter/);
  assert.doesNotMatch(storefront + editorial, /font-family:Arial/);
  assert.doesNotMatch(app, /onToggleThemeMode|Activar modo claro|Activar modo oscuro/);
  assert.doesNotMatch(app + storefront, /data-mode="light"\]\{ filter:invert/);
  assert.match(app, /const themeMode = "dark";/);
});

test("sin invitación a instalar la app", () => {
  assert.doesNotMatch(app, /InstallAppBanner|beforeinstallprompt|Instala Kulto como app|Añadir a pantalla de inicio/);
});

test("flotantes fuera de móvil, acceso desde el pie", () => {
  assert.match(app, /hidden md:flex items-center font-semibold text-sm/);
  assert.match(app, /kulto:open-rewards/);
  assert.match(app, /kulto:open-privacy/);
  assert.match(consent, /kulto-privacy-float/);
  assert.match(consent, /kulto:open-privacy/);
});

test("portada corta: hero, categorías, raíl estrella, personalizar, colecciones, confianza", () => {
  assert.match(home, /EditorialHomeIntro/);
  assert.match(home, /Lo más <em>vendido<\/em>/);
  assert.match(home, /kulto-personal-star/);
  assert.match(home, /Tu idea\. Tu prenda\./);
  assert.match(home, /Colecciones/);
  assert.match(home, /kulto-editorial-trust/);
  assert.doesNotMatch(home, /aria-label="Novedades"|title="Tendencia"|title="En oferta"|CustomWorkCarousel|storefrontPromotion/);
});

test("personalizar estrella: 3 pasos y ejemplos reales", () => {
  assert.match(home, /Elige prenda, color y talla/);
  assert.match(home, /Sube tu diseño y míralo en la vista previa/);
  assert.match(home, /Lo producimos y te lo enviamos/);
  assert.match(home, /customWorkGallery/);
  assert.match(home, /Crear mi diseño/);
});

test("confianza antes del WhatsApp en ficha y carrito", () => {
  assert.match(app, /function TrustSteps/);
  assert.match(app, /Confirmas por WhatsApp/);
  assert.match(app, /50 % por Bizum o transferencia/);
  assert.match(app, /Producimos en 3-5 días laborables/);
  assert.match(app, /Reposición o reembolso si llega defectuosa/);
  assert.ok((app.match(/<TrustSteps settings=\{settings\} \/>/g) || []).length >= 3);
});

test("prueba social honesta: reseñas solo con 3 o más, Instagram si no", () => {
  assert.match(app, /approvedReviews\.length >= 3/);
  assert.match(app, /visible\.length < 3\) return null/);
  assert.doesNotMatch(app, /Todavía no tenemos reseñas/);
  assert.match(home, /@kulto25/);
  assert.match(home, /INSTAGRAM_URL/);
});

test("raíl estrella curado y foto consistente", () => {
  assert.match(home, /curatedScore/);
  assert.match(home, /productCardImageCandidates\(p\)\.length/);
  assert.match(storefront, /kulto-product-media\{background:#eceff1 !important\}/);
  assert.match(storefront, /kulto-editorial-cat-media img\{object-fit:cover;object-position:center\}/);
});

test("sin referencias rotas al quitar el selector de tema: fontStep sigue definido", () => {
  // Regresión página en blanco: al eliminar el selector claro/oscuro se
  // borró también el estado de tamaño de letra, pero Header seguía
  // recibiendo fontStep={fontStep} y App lanzaba ReferenceError al cargar.
  assert.match(app, /const FONT_SCALES = \[1, 1\.15, 1\.3, 1\.45\];/);
  assert.match(app, /const \[fontStep, setFontStep\] = useState/);
  assert.match(app, /fontStep=\{fontStep\}/);
  assert.match(app, /const decreaseFont = \(\) => setFontStep/);
  assert.match(app, /const increaseFont = \(\) => setFontStep/);
});
