// Public SEO read-only helpers. Never expose the full kulto_kv row to visitors.
export const ORIGIN = "https://kulto-store.es";
const SUPABASE = process.env.VITE_SUPABASE_URL;
const PUBLIC_KEY = process.env.VITE_SUPABASE_ANON_KEY;

export const safeId = (id) => typeof id === "string" && /^p_[a-z0-9]+$/i.test(id);
export const slug = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export const xml = escapeHtml;
export const categoryUrl = (name) => ORIGIN + "/categoria/" + slug(name);
export const collectionUrl = (name) => ORIGIN + "/coleccion/" + slug(name);
export const INSTAGRAM_URL = "https://instagram.com/kulto25";
export const OG_IMAGE = ORIGIN + "/icon-512.png";

// Mismo criterio de nombre visible que src/peninsular-text.js (duplicado
// mínimo para que las funciones serverless no dependan del bundle SPA).
const GENERIC_DESIGN_NAMES = new Map([
  ["anime", "Anime Spirit"], ["cromo", "Chrome Wave"], ["cromado", "Chrome Wave"],
  ["oriental", "Tokyo Lines"], ["woman", "Woman Power"],
  ["born of shadows", "Born of Shadows"],
  ["camisetas premium oversize", "Oversize Premium"],
  ["camiseta premium oversize", "Oversize Premium"],
  ["camisetas oversize", "Oversize"], ["camisetas clasicas", "Clásica KULTO"],
  ["camisetas clásicas", "Clásica KULTO"],
]);
export function displayProductName(product) {
  const raw = String(product?.name || product?.designs?.[0]?.name || "").trim();
  if (!raw) return "Prenda KULTO";
  const cleaned = raw.replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
  const match = cleaned.match(/^(.*?)[\s-]*(\d{1,3})$/);
  const base = (match ? match[1] : cleaned).trim();
  const edition = match ? match[2].padStart(2, "0") : "";
  const mapped = GENERIC_DESIGN_NAMES.get(base.toLowerCase());
  if (mapped) return edition ? `${mapped} ${edition}` : mapped;
  return cleaned;
}
export function garmentLabel(product) {
  const text = [product?.category, product?.subcategory, product?.group, product?.name].join(" ").toLowerCase();
  if (/sudadera|hoodie/.test(text)) return "Sudadera personalizada";
  if (/oversize/.test(text)) return "Camiseta oversize personalizada";
  if (/top|crop/.test(text)) return "Top personalizado";
  if (/tote|bolsa/.test(text)) return "Tote bag personalizada";
  if (/camiseta|remera/.test(text)) return "Camiseta personalizada";
  return "Prenda personalizada";
}
export function productPath(product) {
  if (!product || typeof product === "string") return "/producto/" + encodeURIComponent(product || "");
  const base = slug(garmentLabel(product) + " " + displayProductName(product)).slice(0, 80).replace(/-$/, "");
  return "/producto/" + (base ? base + "-" : "") + product.id;
}
export const productUrl = (product) => ORIGIN + productPath(product);
// Acepta la URL antigua /producto/p_xxx y la nueva /producto/<slug>-p_xxx.
export function parseProductParam(value) {
  const match = String(value || "").match(/(p_[a-z0-9]+)$/i);
  return match && safeId(match[1]) ? match[1] : null;
}
export function priceOf(product) {
  const price = Number(product?.tags?.oferta && product?.salePrice ? product.salePrice : product?.price);
  return Number.isFinite(price) && price >= 0 ? price : null;
}
export const formatEuro = (value) => Number(value).toFixed(2).replace(".", ",") + " €";

// Solo campos públicos y comerciales de ajustes: nunca contactos ni pagos.
export function publicSettings(settings) {
  const s = settings && typeof settings === "object" ? settings : {};
  const num = (v) => Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null;
  return {
    freeShippingThreshold: num(s.freeShippingThreshold),
    depositPercent: num(s.depositPercent) || 50,
    personalizedBasePrice: num(s.personalizedBasePrice),
    banners: (Array.isArray(s.banners) ? s.banners : [])
      .filter(b => b && b.active !== false && typeof b.title === "string" && b.title.trim())
      .map(b => ({
        title: b.title.trim().slice(0, 80),
        subtitle: typeof b.subtitle === "string" ? b.subtitle.trim().slice(0, 300) : "",
        image: typeof b.image === "string" && /^https:\/\//i.test(b.image) ? b.image : null,
        group: typeof b.ctaGroup === "string" ? b.ctaGroup.trim().slice(0, 80) : "",
      })),
  };
}
export async function publishedSettings() {
  return publicSettings(parseJson(await readOne("kulto:settings"), null));
}
export async function loadProducts(ids) {
  const batches = [];
  for (let i = 0; i < ids.length; i += 80) batches.push(ids.slice(i, i + 80));
  const byId = new Map();
  let next = 0;
  async function worker() {
    while (next < batches.length) {
      const batch = batches[next++];
      const rows = await readKeys(batch.map(id => "kulto:product:" + id));
      for (const id of batch) {
        const p = parseJson(rows.get("kulto:product:" + id), null);
        if (p && p.id === id && !p.tags?.template && !p.hidden) byId.set(id, p);
      }
    }
  }
  await Promise.all(Array.from({length: Math.min(6, batches.length)}, worker));
  return ids.map(id => byId.get(id)).filter(Boolean);
}
let catalogCache = null;
export async function loadCatalog() {
  if (catalogCache && Date.now() - catalogCache.at < 5 * 60 * 1000) return catalogCache.products;
  const products = await loadProducts(await publishedIds());
  catalogCache = {at: Date.now(), products};
  return products;
}
export function productLastmod(product) {
  const raw = product?.updatedAt || product?.modifiedAt || product?.createdAt;
  const date = new Date(raw);
  return Number.isFinite(date.getTime()) && date.getTime() > 0 ? date.toISOString().slice(0, 10) : null;
}
export function productFacts(product) {
  const clean = (values) => [...new Set((Array.isArray(values) ? values : [])
    .map(v => String(v?.name || v || "").trim()).filter(Boolean))].slice(0, 8);
  return {
    colors: clean(product?.colors),
    sizes: clean(product?.sizes),
    groups: clean([product?.subcategory, product?.group, product?.designGroup, ...(product?.extraCategories || [])]),
  };
}
export function productDescription(product) {
  const name = displayProductName(product);
  const garment = garmentLabel(product);
  const price = priceOf(product);
  const facts = productFacts(product);
  const own = String(product?.description || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 180);
  const details = [
    facts.groups.length ? "Diseño " + name + " de " + facts.groups.join(", ") : "Diseño " + name,
    facts.colors.length ? "colores: " + facts.colors.join(", ") : "",
    facts.sizes.length ? "tallas: " + facts.sizes.join(", ") : "",
  ].filter(Boolean).join("; ");
  return (garment + " " + name + (price !== null ? ", desde " + formatEuro(price) : "") +
    ". " + details + ". Producida a pedido y personalizada en España; confirma la vista previa antes de estampar. " + own)
    .replace(/\s+/g, " ").trim().slice(0, 300);
}
export const LANDINGS = [
  { path: "/camisetas-personalizadas", h1: "Camisetas personalizadas en España",
    title: "Camisetas personalizadas con tu diseño | KULTO STORE",
    description: "Crea tu camiseta personalizada con tu foto o diseño: vista previa antes de estampar, producción a pedido y envíos a toda España.",
    keywords: ["camiseta", "remera"], exclude: ["sudadera"],
    intro: "Sube tu foto, tu logo o tu diseño y lo estampamos en la camiseta que elijas, en el color y la talla que quieras. Antes de producirla ves la vista previa y confirmas el diseño, así sabes exactamente cómo va a quedar tu prenda." },
  { path: "/sudaderas-personalizadas", h1: "Sudaderas personalizadas en España",
    title: "Sudaderas personalizadas con tu diseño | KULTO STORE",
    description: "Sudaderas personalizadas a pedido con tu diseño o foto: vista previa antes de estampar y envíos a toda España.",
    keywords: ["sudadera", "hoodie"], exclude: [],
    intro: "Tu diseño también puede ir en una sudadera: elige modelo, color y talla, sube tu imagen y confirma la vista previa antes de que la produzcamos a pedido para ti." },
  { path: "/camisetas-oversize", h1: "Camisetas oversize con diseños originales",
    title: "Camisetas oversize streetwear | KULTO STORE",
    description: "Camisetas oversize de estilo urbano con diseños originales y opción de personalizar la tuya. Envíos a toda España.",
    keywords: ["oversize"], exclude: ["sudadera"],
    intro: "El corte oversize es la base del streetwear de KULTO: prendas amplias con diseños originales de nuestras colecciones y la opción de crear la tuya con tu propio diseño." },
  { path: "/ropa-personalizada-barcelona", h1: "Ropa personalizada en Barcelona",
    title: "Camisetas y sudaderas personalizadas en Barcelona | KULTO STORE",
    description: "Ropa personalizada a pedido con envío a Barcelona centro, Eixample, Poblenou, Badalona y toda España. Vista previa antes de estampar.",
    keywords: ["camiseta", "sudadera", "oversize"], exclude: [],
    intro: "KULTO es una tienda online de ropa personalizada que produce a pedido y envía a Barcelona centro, el Eixample, Poblenou, Badalona y el resto del área metropolitana. Elige camiseta, oversize o sudadera, sube tu diseño, confirma la vista previa y lo producimos para ti; también puedes recoger en Sabadell si te viene mejor." },
  { path: "/ropa-personalizada-sabadell", h1: "Ropa personalizada en Sabadell y Barcelona",
    title: "Ropa personalizada en Sabadell | KULTO STORE",
    description: "Camisetas y sudaderas personalizadas a pedido desde Sabadell, con recogida local y envíos a Barcelona y toda España.",
    keywords: ["camiseta", "sudadera", "oversize"], exclude: [],
    intro: "KULTO produce ropa personalizada a pedido en Sabadell: camisetas, oversize y sudaderas con tu diseño, recogida local si estás cerca y envíos a Barcelona y al resto de España." },
];

export async function readKeys(keys) {
  if (!SUPABASE || !PUBLIC_KEY) throw Error("Falta configuración de lectura del catálogo.");
  if (!keys.length) return new Map();
  const url = new URL("/rest/v1/kulto_kv", SUPABASE);
  url.searchParams.set("select","key,value");
  url.searchParams.set("key", "in.(" + keys.map(k => '"' + k.replace(/["\\]/g,"") + '"').join(",") + ")");
  const resp = await fetch(url, {
    headers: { apikey: PUBLIC_KEY, Authorization: "Bearer " + PUBLIC_KEY, Accept: "application/json" },
    signal: AbortSignal.timeout(12000)
  });
  if (!resp.ok) throw Error("Error de lectura de productos: " + resp.status);
  const rows = await resp.json();
  return new Map(rows.map(row => [row.key,row.value]));
}
export async function readOne(key) {
  const values = await readKeys([key]);
  return values.has(key) ? values.get(key) : null;
}
export function parseJson(text, fallback) {
  try { return text ? JSON.parse(text) : fallback; } catch { return fallback; }
}
export async function publishedIds() {
  const ids = parseJson(await readOne("kulto:product-index"), []);
  return Array.isArray(ids) ? ids.filter(safeId) : [];
}
export async function publishedCategories() {
  const cats = parseJson(await readOne("kulto:categories"),[]);
  return Array.isArray(cats) ? cats.filter(c=>typeof c==="string"&&c.trim()) : [];
}
export async function getPublishedProduct(id) {
  if (!safeId(id)) return null;
  const ids = await publishedIds();
  if (!ids.includes(id)) return null;
  const p = parseJson(await readOne("kulto:product:" + id), null);
  return p && p.id === id && !p.tags?.template && !p.hidden ? p : null;
}
export function photoOf(p) {
  const candidates = [
    p.cardImage,
    ...(Array.isArray(p.photoPool) ? p.photoPool : []),
    p.mockup?.cover,
    ...(Array.isArray(p.colors) ? p.colors.flatMap(c => [
      ...(Array.isArray(c.images) ? c.images : []), c.frontImage, c.backImage
    ]) : [])
  ];
  return candidates.find(v => typeof v === "string" && /^https:\/\//i.test(v)) || null;
}
// Duplicados EXACTOS (causa demostrada de «Duplicada: Google ha elegido una
// canónica diferente»): copias del mismo producto que solo difieren en el ID.
// Criterio estricto y conservador sobre campos ya cargados por la capa SEO:
// nombre crudo y visible normalizados + categoría/subcategoría/grupo(s) +
// prenda + precio efectivo (y de oferta) + foto principal + colores + tallas
// + descripción. Si falta cualquier campo clave (nombre, categoría, precio,
// foto, colores o tallas) el producto NO entra en ningún grupo: una copia con
// otra foto u otro precio es un producto distinto a efectos SEO.
export function exactDuplicateKey(product) {
  if (!product || typeof product !== "object" || !safeId(product.id)) return null;
  const rawName = slug(product.name);
  const category = slug(product.category);
  const price = priceOf(product);
  const photo = photoOf(product);
  const facts = productFacts(product);
  const colors = facts.colors.map(c => slug(c)).filter(Boolean).sort();
  const sizes = facts.sizes.map(s => slug(s)).filter(Boolean).sort();
  if (!rawName || !category || price === null || !photo || !colors.length || !sizes.length) return null;
  const norm = (v) => slug(v);
  const list = (values) => [...new Set((Array.isArray(values) ? values : []).map(norm).filter(Boolean))].sort();
  return JSON.stringify([
    rawName,
    slug(displayProductName(product)),
    category,
    norm(product.subcategory),
    norm(product.group),
    norm(product.designGroup),
    list(product.extraCategories),
    slug(garmentLabel(product)),
    price.toFixed(2),
    product.tags?.oferta && product.salePrice ? Number(product.salePrice).toFixed(2) : "",
    photo,
    colors,
    sizes,
    String(product.description || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().toLowerCase(),
  ]);
}
function duplicateAge(product) {
  const time = new Date(product?.createdAt || product?.updatedAt || product?.modifiedAt).getTime();
  return Number.isFinite(time) && time > 0 ? time : Number.POSITIVE_INFINITY;
}
// Mapa id -> producto primario de su grupo exacto (solo grupos de 2+).
// Primaria determinista: la más antigua y, a igualdad, el ID menor.
export function exactDuplicatePrimaries(products) {
  const groups = new Map();
  for (const product of Array.isArray(products) ? products : []) {
    const key = exactDuplicateKey(product);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(product);
  }
  const primaries = new Map();
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const primary = [...group].sort((a, b) =>
      duplicateAge(a) - duplicateAge(b) || String(a.id).localeCompare(String(b.id)))[0];
    for (const product of group) primaries.set(product.id, primary);
  }
  return primaries;
}
// Producto al que debe canonicalizar `product`: él mismo salvo que sea
// secundaria exacta de otra copia, en cuyo caso la primaria del grupo.
export function canonicalProductFor(product, catalog) {
  if (!product) return product;
  const primary = exactDuplicatePrimaries(catalog).get(product.id);
  return primary && primary.id !== product.id ? primary : product;
}
// Quita las secundarias exactas conservando el orden; `catalog` permite
// juzgar contra el catálogo completo aunque `products` sea un subconjunto.
export function dedupeExactDuplicates(products, catalog = products) {
  const primaries = exactDuplicatePrimaries(catalog);
  return (Array.isArray(products) ? products : []).filter(product => {
    const primary = primaries.get(product?.id);
    return !primary || primary.id === product.id;
  });
}
export function storefrontLink(p) {
  return ORIGIN + "/?producto=" + encodeURIComponent(p.id);
}
export function respondHtml(res, code, body) {
  res.statusCode = code;
  res.setHeader("Content-Type","text/html; charset=utf-8");
  res.setHeader("Cache-Control",code===200?"public, s-maxage=300, stale-while-revalidate=600":"no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  res.end(body);
}
export function layout({title,description,canonical,body,schema,image,robots,ogType}) {
  const graph = schema ? '<script type="application/ld+json">' + JSON.stringify(schema).replace(/</g,"\\u003c") + '</script>' : "";
  return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<title>'+escapeHtml(title)+'</title><meta name="description" content="'+escapeHtml(description)+'">'+
    '<link rel="canonical" href="'+escapeHtml(canonical)+'"><meta name="robots" content="'+(robots||"index,follow")+'">'+
    '<meta property="og:type" content="'+escapeHtml(ogType||"product")+'"><meta property="og:locale" content="es_ES">'+
    '<meta property="og:title" content="'+escapeHtml(title)+'"><meta property="og:description" content="'+escapeHtml(description)+'">'+
    '<meta property="og:site_name" content="KULTO STORE"><meta property="og:url" content="'+escapeHtml(canonical)+'">'+
    '<meta property="og:image" content="'+escapeHtml(image||OG_IMAGE)+'">'+
    '<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="'+escapeHtml(title)+'">'+
    '<meta name="twitter:description" content="'+escapeHtml(description)+'"><meta name="twitter:image" content="'+escapeHtml(image||OG_IMAGE)+'">'+graph+
    '<style>body{margin:0;background:#15131a;color:#f5f0e9;font:16px/1.6 system-ui,Arial,sans-serif}a{color:inherit}header,main,footer{max-width:1060px;margin:auto;padding:20px}header{font-weight:900;letter-spacing:.1em}main{min-height:60vh}h1{font-size:clamp(28px,5vw,54px);line-height:1.15}img{max-width:100%;height:auto;border-radius:14px}.product{display:grid;grid-template-columns: minmax(0,1fr) minmax(0,1fr);gap:30px;align-items:center}.cta{display:inline-block;background:#f4c430;color:#15131a;padding:14px 22px;text-decoration:none;border-radius:8px;font-weight:800}.muted{color:#bab2a8}.list{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(210px,100%),1fr));gap:16px}.tile{padding:18px;border:1px solid #444;border-radius:12px;text-decoration:none;display:block;max-width:320px;justify-self:start;width:100%;box-sizing:border-box}.tile img{width:100%;aspect-ratio:4/5;object-fit:cover;background:#eee;margin-bottom:10px}.tile strong{display:block}.faq h3{margin-bottom:4px}footer{border-top:1px solid #555}@media(max-width:650px){.product{grid-template-columns:1fr}.list{grid-template-columns:repeat(auto-fill,minmax(min(150px,100%),1fr))}.tile{padding:12px}}</style></head>'+
    '<body><header><a href="'+ORIGIN+'/">KULTO STORE</a></header><main>'+body+'</main><footer><nav aria-label="Explorar KULTO">'+
    LANDINGS.map(l=>'<a href="'+ORIGIN+l.path+'">'+escapeHtml(l.h1)+'</a>').join(" · ")+
    '</nav><p><a href="'+ORIGIN+'/">KULTO STORE · España</a> · <a href="'+ORIGIN+'/envios">Envíos</a> · <a href="'+ORIGIN+'/privacidad">Privacidad</a> · <a href="'+ORIGIN+'/aviso-legal">Aviso legal</a> · <a href="'+ORIGIN+'/condiciones">Condiciones de compra</a></p></footer></body></html>';
}
