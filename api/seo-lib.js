// Public SEO read-only helpers. Never expose the full kulto_kv row to visitors.
import { seasonalThemeForDate } from "../seasonal-theme.js";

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
    title: "Camisetas personalizadas con tu diseño o foto | KULTO",
    description: "Crea tu camiseta personalizada con tu foto, logo o diseño: vista previa antes de estampar, producción a pedido en 3-5 días y envíos a toda España.",
    keywords: ["camiseta", "remera"], exclude: ["sudadera"],
    intro: "Sube tu foto, tu logo o tu diseño y lo estampamos en la camiseta que elijas, en el color y la talla que quieras. Antes de producirla ves la vista previa y confirmas el diseño, así sabes exactamente cómo va a quedar tu prenda.",
    sections: [
      { h2: "Camiseta personalizada con foto, logo o texto",
        body: ["Puedes estampar una foto de tu mascota, de tu pareja o de un viaje, el logo de tu equipo o tu negocio, o una frase con tu nombre. Si la idea es una foto, en la página de [camisetas personalizadas con foto](/camisetas-personalizadas-con-foto) tienes los consejos para que salga nítida. Y si prefieres un diseño ya hecho, el catálogo tiene cientos de estampados originales de anime, estilo oriental, cromados y streetwear que también puedes pedir en tu talla y color."] },
      { h2: "Para hombre y para mujer, clásica u oversize",
        body: ["La camiseta clásica queda entallada y va bien para el día a día o para un logo de trabajo. Si buscas el corte amplio de la ropa urbana, mira las [camisetas oversize](/camisetas-oversize): hombro caído, manga ancha y diseños pensados para ese corte. En ambos casos eliges color y talla antes de confirmar la vista previa."] },
      { h2: "Cuánto cuesta y cuánto tarda",
        body: ["El precio depende de la prenda y lo ves en cada ficha antes de pedir, sin sorpresas al final: pagas el 50 % por Bizum o transferencia para que empecemos a producir y el resto a la entrega o recogida. La producción tarda 3-5 días laborables desde que confirmas la vista previa, y enviamos a Barcelona, Sabadell y toda España, con envío gratis a partir de 50 €. Si estás cerca, la recogida en Sabadell es gratuita."] },
    ],
    faq: [
      ["¿Puedo estampar una foto en una camiseta?", "Sí. Sube la foto al personalizar, revisa la vista previa con el tamaño y la posición del estampado y confirma el pedido por WhatsApp antes de que la produzcamos."],
      ["¿Hacéis camisetas personalizadas para equipos o negocios?", "Sí, puedes pedir la misma camiseta con tu logo para varias personas. Escríbenos al confirmar el pedido y coordinamos tallas, colores y plazo según la cantidad."],
    ] },
  { path: "/camisetas-personalizadas-con-foto", h1: "Camisetas personalizadas con foto",
    title: "Camiseta personalizada con tu foto | KULTO STORE",
    description: "Estampa tu foto en una camiseta: mascotas, pareja, familia o tu diseño. Vista previa antes de producir, 3-5 días laborables y envíos a toda España.",
    keywords: ["camiseta"], exclude: ["sudadera"],
    intro: "Tu foto favorita, estampada en una camiseta que vas a usar de verdad: tu perro, tu pareja, tu familia, tu coche o ese viaje que no quieres olvidar. Subes la imagen, ves la vista previa con el tamaño real del estampado y solo producimos cuando tú la confirmas.",
    sections: [
      { h2: "Qué foto funciona mejor en una camiseta",
        body: ["Cuanto más grande y nítida sea la foto, mejor se verá impresa: una imagen del móvil a tamaño completo suele bastar, pero evita capturas de pantalla pequeñas o fotos muy oscuras. Si el fondo distrae, en la vista previa puedes ajustar el encuadre y el tamaño para que el protagonista quede centrado. Ante la duda, confirmamos contigo por WhatsApp si la imagen tiene calidad suficiente antes de estampar, para que no pagues por un resultado borroso."] },
      { h2: "Ideas que la gente más pide",
        body: ["La foto de la mascota es la estrella: perros y gatos en el pecho o a lo grande en la espalda. También salen mucho las fotos de pareja para aniversario, la foto de familia para un cumpleaños y el logo o la ilustración propia de quien quiere llevar su arte puesto. Si es para regalar, en [regalos personalizados](/regalos-personalizados) tienes ideas según la ocasión y los plazos para que llegue a tiempo."] },
      { h2: "Del móvil a tu puerta en pocos días",
        body: ["Eliges camiseta clásica u [oversize](/camisetas-oversize), color y talla, subes la foto y confirmas la vista previa. Pagas el 50 % por Bizum o transferencia, producimos tu camiseta a pedido en 3-5 días laborables y te la enviamos a cualquier punto de España, con envío gratis desde 50 €, o la recoges en Sabadell si te viene mejor."] },
    ],
    faq: [
      ["¿La foto se borra con los lavados?", "El estampado está pensado para uso y lavado normal. Para que dure más, lava la prenda del revés con agua fría y evita planchar directamente sobre la foto."],
      ["¿Puedo poner foto delante y texto detrás?", "Cuéntanoslo al confirmar el pedido por WhatsApp y lo preparamos en la vista previa para que lo veas antes de producir."],
    ] },
  { path: "/sudaderas-personalizadas", h1: "Sudaderas personalizadas en España",
    title: "Sudaderas personalizadas con capucha y sin capucha | KULTO",
    description: "Sudaderas personalizadas a pedido con tu diseño o foto, con capucha o sin capucha: vista previa antes de estampar y envíos a Barcelona y toda España.",
    keywords: ["sudadera", "hoodie"], exclude: [],
    intro: "Tu diseño también puede ir en una sudadera: elige modelo con capucha o sin capucha, color y talla, sube tu imagen y confirma la vista previa antes de que la produzcamos a pedido para ti.",
    sections: [
      { h2: "Sudadera con capucha (hoodie) o sin capucha",
        body: ["La sudadera con capucha es la prenda streetwear por excelencia: bolsillo canguro, capucha amplia y el estampado a lo grande en el pecho o la espalda. Sin capucha queda más limpia y combina con todo. En ambos casos trabajamos sobre prendas base de calidad y estampamos tu diseño o uno de los diseños originales del catálogo, como los de anime u orientales."] },
      { h2: "Sudaderas personalizadas en Barcelona y Sabadell",
        body: ["Producimos a pedido desde Sabadell y enviamos a Barcelona centro, el Eixample, Poblenou, Badalona y el resto de España. Si vives en Sabadell o alrededores, puedes recoger tu sudadera en persona sin pagar envío. El plazo de producción es de 3-5 días laborables desde que confirmas la vista previa, y el envío es gratis en pedidos desde 50 €."] },
      { h2: "Un diseño del catálogo o el tuyo propio",
        body: ["Muchos diseños de las colecciones se pueden pedir también en sudadera, aunque la foto de la ficha sea de camiseta: lo indicamos en cada tarjeta. Y si tienes tu propia imagen, foto o logo, lo estampamos igual que en las [camisetas personalizadas](/camisetas-personalizadas), con vista previa para que apruebes el tamaño y la posición antes de producir."] },
    ],
    faq: [
      ["¿La sudadera lleva el diseño delante o detrás?", "Donde tú elijas: pecho, espalda o ambos. Lo ves en la vista previa y lo confirmas antes de que produzcamos."],
      ["¿Puedo pedir el diseño de una camiseta en sudadera?", "Sí, la mayoría de diseños del catálogo se pueden estampar también en sudadera con o sin capucha. Dínoslo al confirmar el pedido."],
    ] },
  { path: "/camisetas-oversize", h1: "Camisetas oversize con diseños originales",
    title: "Camisetas oversize streetwear para hombre y mujer | KULTO",
    description: "Camisetas oversize de estilo urbano con diseños originales de anime, oriental y cromados, y opción de personalizar la tuya. Envíos a toda España.",
    keywords: ["oversize"], exclude: ["sudadera"],
    intro: "El corte oversize es la base del streetwear de KULTO: prendas amplias con diseños originales de nuestras colecciones y la opción de crear la tuya con tu propio diseño.",
    sections: [
      { h2: "Qué hace oversize a una camiseta",
        body: ["Hombro caído, manga ancha que llega casi al codo y un cuerpo recto que no se pega. Es el corte que ves en la ropa urbana de ahora y el que mejor luce los estampados grandes en la espalda, con un logo o tipografía pequeña delante. Si dudas entre dos tallas, la oversize perdona: la tuya habitual ya queda amplia, y una más da el efecto baggy completo. Combina con vaquero ancho, cargo o chándal, y en verano es la camiseta que más se ve en la calle."] },
      { h2: "Diseños anime, orientales y cromados",
        body: ["Las colecciones de KULTO nacen para este corte: [anime](/coleccion/anime) con ilustraciones a todo color, [orientales](/coleccion/orientales) con dragones, koi y tipografía japonesa, [cromados](/coleccion/cromados) con efecto metal líquido y la línea oscura Born of Shadows. Cada diseño se produce a pedido en tu talla y color, no es stock de almacén."] },
      { h2: "Oversize personalizada con tu diseño",
        body: ["También puedes traer tu imagen: foto, logo o ilustración, estampada en una oversize con vista previa antes de producir. Pagas el 50 % por Bizum o transferencia, la hacemos en 3-5 días laborables y te la enviamos a toda España, con envío gratis desde 50 € o recogida en Sabadell."] },
    ],
    faq: [
      ["¿La camiseta oversize es para hombre o para mujer?", "Para quien le guste el corte amplio: es unisex. Elige tu talla habitual para un oversize normal o una más para un efecto más baggy."],
      ["¿Puedo personalizar una camiseta oversize con mi foto?", "Sí, igual que una clásica: subes tu foto o diseño, confirmas la vista previa y la producimos a pedido."],
    ] },
  { path: "/regalos-personalizados", h1: "Regalos personalizados: camisetas y sudaderas con tu foto o diseño",
    title: "Regalos personalizados originales | Camisetas y sudaderas KULTO",
    description: "Regala una camiseta o sudadera personalizada con foto o diseño: cumpleaños, pareja, Reyes y Navidad. Vista previa, 3-5 días de producción y envío a toda España.",
    keywords: ["camiseta", "oversize"], exclude: ["sudadera"],
    intro: "Un regalo que no puede comprar nadie más: una camiseta o sudadera con la foto de su mascota, vuestra foto juntos o un diseño pensado solo para esa persona. Lo produces a pedido con vista previa, así aciertas seguro con el diseño, la talla y el color.",
    sections: [
      { h2: "Ideas según la ocasión",
        body: ["Para un cumpleaños funciona la foto divertida o el diseño de su serie o anime favorito. Para tu pareja, vuestra foto o una fecha y un texto que solo entendáis vosotros. En Navidad y Reyes, la mascota de la familia en una sudadera es el regalo que se queda puesto todo el invierno. Y para el día del padre o de la madre, la foto de los hijos o de los nietos nunca falla. Si no tienes foto, elige un diseño del catálogo según su estilo: anime, oriental, cromado o streetwear oversize."] },
      { h2: "Plazos: pide con tiempo y llega seguro",
        body: ["Cada prenda se produce a pedido en 3-5 días laborables desde que confirmas la vista previa, y después va el envío a tu dirección en cualquier punto de España. Para una fecha señalada, pide con una semana de margen y vas tranquilo; si estás en Sabadell, la recogida local te ahorra el envío y el tiempo de reparto. El envío es gratis en pedidos desde 50 €, así que dos prendas para regalar suelen salir con envío incluido."] },
      { h2: "Cómo acertar con la talla sin preguntar",
        body: ["Si no sabes su talla, la camiseta oversize es tu aliada: el corte amplio perdona una talla de más y es el estilo que más se lleva. Fíjate en una prenda suya que le quede bien y elige la misma talla en clásica, o la misma en oversize para un punto más amplio. Al confirmar el pedido por WhatsApp te ayudamos a decidir si dudas."] },
    ],
    faq: [
      ["¿Puedo enviar el regalo directamente a la otra persona?", "Sí, indica su dirección al confirmar el pedido y lo enviamos allí. La prenda va sin precio visible en el paquete."],
      ["¿Cuánto tarda un regalo personalizado en llegar?", "La producción tarda 3-5 días laborables y luego se suma el envío. Para cumpleaños, Navidad o Reyes recomendamos pedir con al menos una semana de antelación."],
    ] },
  { path: "/ropa-personalizada-barcelona", h1: "Ropa personalizada en Barcelona",
    title: "Camisetas y sudaderas personalizadas en Barcelona | KULTO",
    description: "Ropa personalizada a pedido con envío a Barcelona centro, Eixample, Poblenou, Badalona y toda España. Vista previa antes de estampar y envío gratis desde 50 €.",
    keywords: ["camiseta", "sudadera", "oversize"], exclude: [],
    intro: "KULTO es una tienda online de ropa personalizada que produce a pedido y envía a Barcelona centro, el Eixample, Poblenou, Badalona y el resto del área metropolitana. Elige camiseta, oversize o sudadera, sube tu diseño, confirma la vista previa y lo producimos para ti; también puedes recoger en Sabadell si te viene mejor.",
    sections: [
      { h2: "Camisetas personalizadas en Barcelona",
        body: ["Estampamos tu foto, tu logo o tu diseño en camiseta clásica u oversize y te la enviamos a casa en Barcelona, estés en el centro, el Eixample, Poblenou o Badalona. Sin tiendas físicas ni colas: todo el proceso es online, con vista previa para aprobar el diseño antes de producir y confirmación del pedido por WhatsApp."] },
      { h2: "Sudaderas personalizadas en Barcelona",
        body: ["Tu diseño también va en sudadera con capucha o sin capucha, producida a pedido en 3-5 días laborables. Es la prenda que más sale en invierno para regalar y para llevar tu propio arte encima; mira las opciones en [sudaderas personalizadas](/sudaderas-personalizadas)."] },
      { h2: "Envíos a Barcelona y recogida en Sabadell",
        body: ["Enviamos a toda Barcelona y al resto de España, con envío gratis en pedidos desde 50 €. Producimos desde Sabadell, así que si te mueves por el Vallès también puedes recoger tu pedido en persona sin pagar envío. Pagas el 50 % por Bizum o transferencia al confirmar y el resto a la entrega o recogida."] },
    ],
    faq: [
      ["¿Tenéis tienda física en Barcelona?", "No, somos tienda online: producimos a pedido desde Sabadell y enviamos a Barcelona centro, Eixample, Poblenou, Badalona y toda España. La recogida en persona es en Sabadell."],
      ["¿Cuánto tarda en llegar mi pedido a Barcelona?", "La producción tarda 3-5 días laborables desde que confirmas la vista previa; después se suma el plazo de envío, que te confirmamos al cerrar el pedido."],
    ] },
  { path: "/ropa-personalizada-sabadell", h1: "Ropa personalizada en Sabadell y Barcelona",
    title: "Ropa personalizada en Sabadell | Camisetas y sudaderas KULTO",
    description: "Camisetas y sudaderas personalizadas a pedido desde Sabadell, con recogida local gratuita y envíos a Barcelona y toda España. Vista previa antes de estampar.",
    keywords: ["camiseta", "sudadera", "oversize"], exclude: [],
    intro: "KULTO produce ropa personalizada a pedido en Sabadell: camisetas, oversize y sudaderas con tu diseño, recogida local si estás cerca y envíos a Barcelona y al resto de España.",
    sections: [
      { h2: "Camisetas personalizadas en Sabadell",
        body: ["Si eres de Sabadell o del Vallès, tu camiseta personalizada se produce aquí al lado: subes tu foto o diseño, confirmas la vista previa y en 3-5 días laborables la recoges en persona sin pagar envío. Ideal si la necesitas para un cumpleaños, un equipo o un evento y no quieres depender de un reparto. También viene gente de Terrassa, Sant Quirze, Barberà y Ripollet a recoger, y si no te cuadra pasar, te la enviamos a casa igual que al resto de España."] },
      { h2: "Sudaderas personalizadas en Sabadell",
        body: ["Lo mismo con las sudaderas con capucha o sin capucha: tu diseño o uno del catálogo, producido a pedido y listo para recoger en Sabadell o para enviar a Barcelona y toda España. Mira modelos e ideas en [sudaderas personalizadas](/sudaderas-personalizadas)."] },
      { h2: "Recogida local y envíos a toda España",
        body: ["La recogida en Sabadell se coordina al confirmar el pedido por WhatsApp y es gratuita. Si prefieres envío, mandamos a Barcelona centro, Eixample, Poblenou, Badalona y cualquier punto de España, con envío gratis desde 50 €. Pagas el 50 % por Bizum o transferencia para empezar a producir y el resto a la entrega o recogida."] },
    ],
    faq: [
      ["¿Dónde recojo mi pedido en Sabadell?", "La recogida local se coordina contigo al confirmar el pedido por WhatsApp, una vez producida tu prenda en 3-5 días laborables."],
      ["¿Hacéis pedidos para equipos o grupos de Sabadell?", "Sí, camisetas y sudaderas con el mismo logo o diseño para varias personas, con recogida conjunta en Sabadell. Cuéntanos cantidad y tallas al confirmar."],
    ] },
];

// Editorial único por colección/categoría (clave = slug). Sin esto, esas
// páginas eran solo la rejilla de productos con el subtítulo del banner.
export const COLLECTION_COPY = {
  "anime": "Camisetas y oversize con ilustraciones de inspiración anime: personajes, energía y color a lo grande, pensados para el corte amplio streetwear. Cada diseño se produce a pedido en tu talla y color, y también puedes pedirlo en sudadera.",
  "orientales": "Dragones, carpas koi, olas y tipografía japonesa: la colección oriental de KULTO mezcla ilustración tradicional con corte oversize actual. Producidas a pedido, con vista previa si quieres ajustar el diseño a tu prenda.",
  "cromados": "Efecto metal líquido, corazones y formas cromadas con brillo de espejo: la colección Chrome Wave es la más futurista de KULTO. Diseños originales estampados a pedido en camiseta clásica u oversize.",
  "woman": "Diseños con protagonista femenina: ilustración, actitud y color en camisetas y oversize para mujer. Cada prenda se produce a pedido en tu talla, y muchos diseños también van en sudadera.",
  "born-of-shadows": "La línea oscura de KULTO: sombras, guerreros y tipografía gótica sobre prendas negras y oversize. Diseños originales producidos a pedido, con el estampado grande en la espalda como firma.",
  "funko-pop": "Personajes cabezones estilo vinilo coleccionable, en camisetas y oversize de colores. Una colección divertida para regalar o para llevar tu personaje favorito puesto, producida a pedido en tu talla.",
};
export const CATEGORY_COPY = {
  "camisetas": "Todas las camisetas de KULTO: clásicas y oversize con diseños originales y la opción de estampar tu foto, logo o diseño. Producidas a pedido en 3-5 días laborables, con vista previa antes de estampar.",
  "sudaderas": "Sudaderas con capucha y sin capucha con los diseños de KULTO o con tu propia imagen. Se producen a pedido; muchos diseños del catálogo se pueden pedir en sudadera aunque la foto sea de camiseta.",
  "tops-deportivos": "Tops deportivos con diseños originales de KULTO, producidos a pedido en tu talla y color. Ideales para entrenar o para un look streetwear de verano.",
  "chaqueta": "Chaquetas con diseños originales de KULTO, producidas a pedido. Pocas unidades y mucho carácter: elige diseño, talla y confirma la vista previa antes de producir.",
};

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
export function layout({title,description,canonical,body,schema,image,robots,ogType,season}) {
  // Favicon y saludo de temporada servidos ya en el HTML (fecha de Madrid);
  // fuera de ventana, icono normal y sin saludo. No toca canonical ni texto SEO.
  const theme = season || seasonalThemeForDate();
  const favicon = theme.favicon || "/icon-192.png";
  const greeting = theme.id !== "normal" && theme.greeting
    ? '<span style="display:inline-block;margin-left:12px;padding:3px 10px;border:1.5px solid #d90429;color:#d90429;border-radius:999px;font-size:12px;letter-spacing:.08em;text-transform:uppercase">' + escapeHtml(theme.greeting) + "</span>"
    : "";
  const graph = schema ? '<script type="application/ld+json">' + JSON.stringify(schema).replace(/</g,"\\u003c") + '</script>' : "";
  return '<!doctype html><html lang="es" data-season="' + theme.id + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<link rel="icon" href="' + favicon + '"><link rel="apple-touch-icon" href="' + theme.appleTouchIcon + '"><meta name="theme-color" content="' + theme.themeColor + '">'+
    '<title>'+escapeHtml(title)+'</title><meta name="description" content="'+escapeHtml(description)+'">'+
    '<link rel="canonical" href="'+escapeHtml(canonical)+'"><meta name="robots" content="'+(robots||"index,follow")+'">'+
    '<meta property="og:type" content="'+escapeHtml(ogType||"product")+'"><meta property="og:locale" content="es_ES">'+
    '<meta property="og:title" content="'+escapeHtml(title)+'"><meta property="og:description" content="'+escapeHtml(description)+'">'+
    '<meta property="og:site_name" content="KULTO STORE"><meta property="og:url" content="'+escapeHtml(canonical)+'">'+
    '<meta property="og:image" content="'+escapeHtml(image||OG_IMAGE)+'">'+
    '<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="'+escapeHtml(title)+'">'+
    '<meta name="twitter:description" content="'+escapeHtml(description)+'"><meta name="twitter:image" content="'+escapeHtml(image||OG_IMAGE)+'">'+graph+
    '<style>body{margin:0;background:#fff;color:#111;font:16px/1.6 system-ui,Arial,sans-serif}a{color:#111}header,main,footer{max-width:1060px;margin:auto;padding:20px}header{display:flex;align-items:center;gap:12px;font-weight:900;letter-spacing:.1em;border-bottom:2px solid #111}header img{width:44px;height:44px;object-fit:contain;border-radius:0}main{min-height:60vh}h1{font-size:clamp(30px,5vw,56px);line-height:1.05;text-transform:uppercase;letter-spacing:-.02em}h2{margin-top:36px}img{max-width:100%;height:auto}.product{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:30px;align-items:center}.cta{display:inline-block;background:#111;color:#fff;padding:14px 22px;text-decoration:none;border-radius:999px;font-weight:800}.cta:hover{background:#d90429}.muted{color:#666}.list{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(210px,100%),1fr));gap:16px}.tile{padding:14px;border:1px solid #e5e5e5;border-radius:16px;text-decoration:none;display:block;max-width:320px;justify-self:start;width:100%;box-sizing:border-box;background:#fff}.tile img{width:100%;aspect-ratio:4/5;object-fit:cover;background:#f4f4f4;margin-bottom:10px;border-radius:10px}.tile strong{display:block}.faq h3{margin-bottom:4px}footer{border-top:2px solid #111;margin-top:40px}@media(max-width:650px){.product{grid-template-columns:1fr}.list{grid-template-columns:repeat(auto-fill,minmax(min(150px,100%),1fr))}.tile{padding:10px}}</style></head>'+
    '<body><header><a href="'+ORIGIN+'/" aria-label="KULTO STORE, inicio">' + (theme.logo ? '<img src="'+theme.logo+'" alt="Logo KULTO" width="44" height="44">' : 'KULTO STORE') + '</a>' + greeting + '</header><main>'+body+'</main><footer><nav aria-label="Explorar KULTO">'+
    LANDINGS.map(l=>'<a href="'+ORIGIN+l.path+'">'+escapeHtml(l.h1)+'</a>').join(" · ")+
    '</nav><p><a href="'+ORIGIN+'/">KULTO STORE · España</a> · <a href="'+ORIGIN+'/envios">Envíos</a> · <a href="'+ORIGIN+'/privacidad">Privacidad</a> · <a href="'+ORIGIN+'/aviso-legal">Aviso legal</a> · <a href="'+ORIGIN+'/condiciones">Condiciones de compra</a></p></footer></body></html>';
}
