// Normaliza textos guardados en ajustes (hero, FAQ, políticas) al español
// peninsular sin tocar los datos guardados: la tienda vende en España, pero
// varios textos se redactaron con voseo rioplatense. Solo corrige formas
// inequívocas y erratas de puntuación conocidas.
const REPLACEMENTS = [
  [/(?<![\p{L}])Instalá(?![\p{L}])/gu, "Instala"],
  [/(?<![\p{L}])Elegí(?![\p{L}])/gu, "Elige"],
  [/(?<![\p{L}])elegí(?![\p{L}])/gu, "elige"],
  [/(?<![\p{L}])Subí(?![\p{L}])/gu, "Sube"],
  [/(?<![\p{L}])subí(?![\p{L}])/gu, "sube"],
  [/(?<![\p{L}])subís(?![\p{L}])/gu, "subes"],
  [/(?<![\p{L}])Tenés(?![\p{L}])/gu, "Tienes"],
  [/(?<![\p{L}])tenés(?![\p{L}])/gu, "tienes"],
  [/(?<![\p{L}])Buscá(?![\p{L}])/gu, "Busca"],
  [/(?<![\p{L}])querés(?![\p{L}])/gu, "quieres"],
  [/(?<![\p{L}])podés(?![\p{L}])/gu, "puedes"],
  [/(?<![\p{L}])Escribinos(?![\p{L}])/gu, "Escríbenos"],
  [/(?<![\p{L}])escribinos(?![\p{L}])/gu, "escríbenos"],
  [/(?<![\p{L}])Contanos(?![\p{L}])/gu, "Cuéntanos"],
  [/(?<![\p{L}])mirá(?![\p{L}])/gu, "mira"],
  [/(?<![\p{L}])Tocá(?![\p{L}])/gu, "Toca"],
  [/(?<![\p{L}])Completá(?![\p{L}])/gu, "Completa"],
  [/(?<![\p{L}])Probá(?![\p{L}])/gu, "Prueba"],
  [/(?<![\p{L}])Sumá(?![\p{L}])/gu, "Suma"],
  [/(?<![\p{L}])Iniciá(?![\p{L}])/gu, "Inicia"],
  [/(?<![\p{L}])recibís(?![\p{L}])/gu, "recibes"],
  [/(?<![\p{L}])talle(?![\p{L}])/gu, "talla"],
  [/(?<![\p{L}])talles(?![\p{L}])/gu, "tallas"],
  [/(?<![\p{L}])Talle(?![\p{L}])/gu, "Talla"],
  [/(?<![\p{L}])Talles(?![\p{L}])/gu, "Tallas"],
  [/(?<![\p{L}])celular(?![\p{L}])/gu, "móvil"],
  [/(?<![\p{L}])días hábiles(?![\p{L}])/gu, "días laborables"],
  [/(?<![\p{L}])sublimman(?![\p{L}])/gu, "subliman"],
  [/\s+,/g, ","],
  [/,([^\s\d])/g, ", $1"],
  [/,\s*,/g, ","],
];

export function peninsularText(value) {
  if (typeof value !== "string") return value;
  return REPLACEMENTS.reduce((text, [pattern, replacement]) => text.replace(pattern, replacement), value);
}

// Nombre de presentación para tarjetas y ficha: parte del nombre guardado
// (o del diseño) sin tocar la base de datos. Limpia separadores de archivo
// ("Anime_02") y da un nombre comercial a las bases genéricas conocidas,
// conservando el número de edición para no confundir productos distintos.
const GENERIC_DESIGN_NAMES = new Map([
  ["anime", "Anime Spirit"],
  ["cromo", "Chrome Wave"],
  ["cromado", "Chrome Wave"],
  ["oriental", "Tokyo Lines"],
  ["woman", "Woman Power"],
  ["born of shadows", "Born of Shadows"],
  ["camisetas premium oversize", "Oversize Premium"],
  ["camiseta premium oversize", "Oversize Premium"],
  ["camisetas oversize", "Oversize"],
  ["camisetas clasicas", "Clásica KULTO"],
  ["camisetas clásicas", "Clásica KULTO"],
]);

export function displayProductName(product) {
  const raw = String(product?.name || product?.designs?.[0]?.name || "").trim();
  if (!raw) return "";
  const cleaned = raw.replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
  const match = cleaned.match(/^(.*?)[\s-]*(\d{1,3})$/);
  const base = (match ? match[1] : cleaned).trim();
  const edition = match ? match[2].padStart(2, "0") : "";
  const mapped = GENERIC_DESIGN_NAMES.get(base.toLowerCase());
  if (mapped) return edition ? `${mapped} ${edition}` : mapped;
  return cleaned;
}
