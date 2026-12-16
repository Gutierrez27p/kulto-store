// Public SEO read-only helpers. Never expose the full kulto_kv row to visitors.
export const ORIGIN = "https://kulto-store.es";
const SUPABASE = process.env.VITE_SUPABASE_URL;
const PUBLIC_KEY = process.env.VITE_SUPABASE_ANON_KEY;

export const safeId = (id) => typeof id === "string" && /^p_[a-z0-9]+$/i.test(id);
export const slug = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export const xml = escapeHtml;
export const productUrl = (id) => ORIGIN + "/producto/" + encodeURIComponent(id);
export const categoryUrl = (name) => ORIGIN + "/categoria/" + slug(name);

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
    (image?'<meta property="og:image" content="'+escapeHtml(image)+'">':'')+graph+
    '<style>body{margin:0;background:#15131a;color:#f5f0e9;font:16px/1.6 system-ui,Arial,sans-serif}a{color:inherit}header,main,footer{max-width:1060px;margin:auto;padding:20px}header{font-weight:900;letter-spacing:.1em}main{min-height:60vh}h1{font-size:clamp(28px,5vw,54px);line-height:1.15}img{max-width:100%;height:auto;border-radius:14px}.product{display:grid;grid-template-columns: minmax(0,1fr) minmax(0,1fr);gap:30px;align-items:center}.cta{display:inline-block;background:#f4c430;color:#15131a;padding:14px 22px;text-decoration:none;border-radius:8px;font-weight:800}.muted{color:#bab2a8}.list{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:16px}.tile{padding:18px;border:1px solid #444;border-radius:12px;text-decoration:none}footer{border-top:1px solid #555}@media(max-width:650px){.product{grid-template-columns:1fr}}</style></head>'+
    '<body><header><a href="'+ORIGIN+'/">KULTO STORE</a></header><main>'+body+'</main><footer><a href="'+ORIGIN+'/">KULTO STORE · España</a> · <a href="'+ORIGIN+'/envios">Envíos</a> · <a href="'+ORIGIN+'/privacidad">Privacidad</a> · <a href="'+ORIGIN+'/aviso-legal">Aviso legal</a> · <a href="'+ORIGIN+'/condiciones">Condiciones de compra</a></footer></body></html>';
}
