import { ORIGIN,slug,escapeHtml,readOne,parseJson,publishedCategories,publishedIds,getPublishedProduct,photoOf,productUrl,productPath,parseProductParam,categoryUrl,collectionUrl,storefrontLink,layout,respondHtml,displayProductName,garmentLabel,priceOf,formatEuro,publishedSettings,loadCatalog,LANDINGS,INSTAGRAM_URL,productDescription,productFacts,canonicalProductFor,dedupeExactDuplicates,exactDuplicateKey,COLLECTION_COPY,CATEGORY_COPY } from "./seo-lib.js";
import { legalPage } from "./legal-pages.js";

const notFound = (res, what) => respondHtml(res,404,layout({title:what+" no encontrada | KULTO STORE",description:"Esta página no está disponible.",canonical:ORIGIN+"/",robots:"noindex,follow",ogType:"website",body:"<h1>"+what+" no encontrada</h1><p><a href=\"/\">Volver a la tienda</a></p>"}));

function productCards(products, subtitleFor) {
  return products.map(p => {
    const image = photoOf(p); const price = priceOf(p); const name = displayProductName(p);
    const subtitle = subtitleFor ? subtitleFor(p) : garmentLabel(p);
    return '<a class="tile" href="'+escapeHtml(productUrl(p))+'">'+(image?'<img loading="lazy" src="'+escapeHtml(image)+'" alt="'+escapeHtml(garmentLabel(p)+" "+name)+'" width="400" height="500">':"")+
      "<strong>"+escapeHtml(name)+"</strong><span class=\"muted\">"+escapeHtml(subtitle)+"</span>"+
      (price!==null?"<span> · "+formatEuro(price)+"</span>":"")+"</a>";
  }).join("");
}
// Un diseño también listado en Sudaderas (extraCategories) no es una
// sudadera en la foto: se dice tal cual en vez de etiquetarlo como tal.
const sudaderaSubtitle = (p) => /sudadera|hoodie/i.test([p.category,p.subcategory,p.name].join(" "))
  ? garmentLabel(p) : "También disponible en sudadera";
function faqBlock(settings, local, extra = []) {
  const free = settings.freeShippingThreshold;
  const items = [
    ["¿Cómo pido mi prenda personalizada?", "Elige la prenda, el color y la talla, sube tu diseño y revisa la vista previa. Confirmamos el pedido contigo por WhatsApp antes de producirlo."],
    ["¿Cómo se paga?", "Se abona el "+settings.depositPercent+" % por Bizum o transferencia para empezar a producir y el resto a la entrega o recogida."],
    ["¿Cuánto tarda la producción?", "Cada prenda se produce a pedido en 3-5 días laborables. Después se envía a tu dirección"+(local?" o puedes recogerla en Sabadell":"")+"."],
    ["¿Cuánto cuesta el envío?", free ? "El envío es gratis en pedidos desde "+formatEuro(free)+". El resto de tarifas por zona están en la página de envíos." : "Las tarifas por zona están en la página de envíos y el importe final se confirma antes de cerrar el pedido."],
    ["¿Puedo devolverla si no me gusta?", "Al producirse a pedido tras confirmar la vista previa, no aceptamos cambios ni devoluciones por cambio de opinión o error de talla. Si llega defectuosa o distinta de lo encargado, la reponemos o te devolvemos el importe."],
  ];
  if (local === "barcelona") items.push(["¿Enviáis a Barcelona centro, Eixample, Poblenou y Badalona?", "Sí. Somos una tienda online: producimos a pedido y enviamos a Barcelona centro, el Eixample, Poblenou, Badalona y toda España. La recogida local es en Sabadell."]);
  if (local === "sabadell") items.push(["¿Puedo recoger mi pedido en Sabadell?", "Sí, la recogida local en Sabadell se coordina al confirmar el pedido. También enviamos a Barcelona y al resto de España."]);
  for (const item of extra) items.push(item);
  return { items, html: '<section class="faq"><h2>Preguntas frecuentes</h2>'+items.map(([q,a])=>"<h3>"+escapeHtml(q)+"</h3><p>"+escapeHtml(a)+"</p>").join("")+"</section>" };
}
const faqSchema = (items) => ({"@type":"FAQPage",mainEntity:items.map(([q,a])=>({"@type":"Question",name:q,acceptedAnswer:{"@type":"Answer",text:a}}))});
const breadcrumb = (trail) => ({"@type":"BreadcrumbList",itemListElement:trail.map(([name,url],i)=>({"@type":"ListItem",position:i+1,name,item:url}))});
const itemList = (products) => ({"@type":"ItemList",itemListElement:products.map((p,i)=>({"@type":"ListItem",position:i+1,url:productUrl(p),name:displayProductName(p)}))});
const graph = (...nodes) => ({"@context":"https://schema.org","@graph":nodes});
function howItWorks(settings) {
  return "<h2>Así funciona</h2><ol><li>Elige prenda, color y talla y sube tu diseño.</li>"+
    "<li>Revisa la vista previa y confirma el pedido por WhatsApp.</li>"+
    "<li>Abona el "+settings.depositPercent+" % por Bizum o transferencia y producimos tu prenda en 3-5 días laborables.</li>"+
    "<li>Te la enviamos a casa"+(settings.freeShippingThreshold?", con envío gratis desde "+formatEuro(settings.freeShippingThreshold):"")+", o la recoges en Sabadell. El resto se paga a la entrega o recogida.</li></ol>"+
    '<p><a class="cta" href="'+ORIGIN+'/?personalizar=1">Crear mi diseño</a> <a href="'+ORIGIN+'/">Ver el catálogo</a></p>';
}
const matches = (p, keywords, exclude=[]) => {
  const text = [p.name,p.category,p.subcategory,p.group,p.designGroup,...(p.extraCategories||[])].join(" ").toLowerCase();
  // La exclusión mira la prenda principal, no las categorías extra: un
  // diseño de camiseta también listado en Sudaderas sigue siendo camiseta
  // y no debe desaparecer de las landings de camisetas/oversize.
  const garmentText = [p.name,p.category,p.subcategory].join(" ").toLowerCase();
  return keywords.some(k=>text.includes(k)) && !exclude.some(k=>garmentText.includes(k));
};
const nameBase = (p) => slug(displayProductName(p)).replace(/-\d+$/, "");
export function diverseSample(products, limit=12, seed="") {
  const pool = [...products];
  if (seed && pool.length > limit) {
    let hash = 0; for (const ch of seed) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    const offset = hash % pool.length;
    pool.push(...pool.splice(0, offset));
  }
  const perBase = new Map(); const picked = []; const rest = [];
  for (const p of pool) {
    const base = nameBase(p); const count = perBase.get(base) || 0;
    if (count < 2) { perBase.set(base, count + 1); picked.push(p); } else rest.push(p);
    if (picked.length >= limit) break;
  }
  return picked.length >= limit ? picked : [...picked, ...rest].slice(0, limit);
}
async function sampleProducts(filter, limit=12, catalog=null, seed="") {
  const products = catalog || await loadCatalog();
  // Tarjetas sin duplicar: de cada grupo exacto solo sale la primaria.
  return diverseSample(dedupeExactDuplicates(products.filter(p => filter(p) && photoOf(p)), products), limit, seed);
}
// Texto editorial con enlaces internos [texto](/ruta); todo lo demás escapado.
function richText(text) {
  return escapeHtml(text).replace(/\[([^\]]+)\]\((\/[a-z0-9\/-]*)\)/g,
    (m, label, path) => '<a href="' + ORIGIN + path + '">' + label + "</a>");
}
function sectionsHtml(sections) {
  return (sections || []).map(sec => "<section><h2>" + escapeHtml(sec.h2) + "</h2>" +
    sec.body.map(p => "<p>" + richText(p) + "</p>").join("") + "</section>").join("");
}
const redirectLowercase = (res, path) => {
  res.statusCode = 301; res.setHeader("Location", ORIGIN + path);
  res.setHeader("Cache-Control","public, s-maxage=3600"); res.end();
};
async function exploreBlock() {
  const [categories, settings] = await Promise.all([publishedCategories(), publishedSettings()]);
  const cats = categories.map(c=>'<li><a href="'+escapeHtml(categoryUrl(c))+'">'+escapeHtml(c)+'</a></li>').join("");
  const cols = settings.banners.map(b=>'<li><a href="'+escapeHtml(collectionUrl(b.title))+'">'+escapeHtml(b.title)+'</a></li>').join("");
  if (!cats && !cols) return "";
  return '<section><h2>Explorar KULTO</h2>'+(cats?'<h3>Categorías</h3><ul>'+cats+'</ul>':"")+(cols?'<h3>Colecciones</h3><ul>'+cols+'</ul>':"")+'</section>';
}

export default async function handler(req,res) {
  if (req.method !== "GET" && req.method !== "HEAD") { res.status(405).end(); return; }
  try {
    const kind = String(req.query.kind || "");
    // Variantes con mayúsculas de rutas SEO conocidas: 301 a la minúscula
    // en vez de 404 (el middleware cubre también el prefijo en mayúsculas).
    const rawParam = String(req.query.page || req.query.slug || "");
    if ((kind === "legal" || kind === "landing") && rawParam && rawParam !== rawParam.toLowerCase()) {
      redirectLowercase(res, "/" + rawParam.toLowerCase()); return;
    }
    if ((kind === "category" || kind === "collection") && rawParam && rawParam !== rawParam.toLowerCase()) {
      redirectLowercase(res, "/" + (kind === "category" ? "categoria" : "coleccion") + "/" + rawParam.toLowerCase()); return;
    }
    if (kind === "legal") {
      const entry = legalPage(String(req.query.page || ""));
      if (!entry) { notFound(res,"Página"); return; }
      respondHtml(res,200,layout({title:entry.title,description:entry.description,canonical:entry.canonical,robots:"index,follow",ogType:"website",body:'<nav><a href="/">Inicio</a> / '+entry.title.split(" |")[0]+'</nav>'+entry.body}));
      return;
    }
    if (kind === "shipping") {
      const settings = parseJson(await readOne("kulto:settings"), null);
      if (!settings || typeof settings !== "object") throw Error("Ajustes de envío no disponibles");
      const threshold = Number(settings.freeShippingThreshold);
      const base = Number(settings.shippingFlatRate);
      const regions = settings.shippingRegionPrices && typeof settings.shippingRegionPrices === "object"
        && !Array.isArray(settings.shippingRegionPrices) ? settings.shippingRegionPrices : {};
      const prices = Object.entries(regions).filter(([name, cost]) =>
        typeof name === "string" && name.length < 100 && Number.isFinite(Number(cost)) && Number(cost) >= 0);
      prices.sort(([a], [b]) => a.localeCompare(b, "es"));
      const rows = prices.map(([name, cost]) =>
        "<tr><td>" + escapeHtml(name) + "</td><td style=\"text-align:right;padding-left:28px\">" + formatEuro(cost) + "</td></tr>").join("");
      const body = '<nav><a href="/">Inicio</a> / Información de envíos</nav>' +
        "<h1>Envíos y gastos de entrega</h1>" +
        "<p>Enviamos a toda España, incluida Barcelona centro, el Eixample, Poblenou y Badalona. Consulta los gastos de envío configurados para KULTO STORE; el importe final se calcula en el carrito según la dirección de entrega y las promociones que correspondan.</p>" +
        (Number.isFinite(threshold) && threshold > 0
          ? "<p><strong>Envío gratuito a partir de " + formatEuro(threshold) + " de compra</strong>, según las condiciones del carrito.</p>" : "") +
        (prices.length ? '<h2>Tarifas por zona</h2><table style="border-collapse:separate;border-spacing:0 10px"><thead><tr><th style="text-align:left">Destino</th><th style="text-align:right">Envío</th></tr></thead><tbody>' + rows + "</tbody></table>" : "") +
        (Number.isFinite(base) && base >= 0 ? "<p>Tarifa general utilizada cuando no existe una tarifa regional específica: <strong>" + formatEuro(base) + "</strong>.</p>" : "") +
        '<p>La recogida local en Sabadell se coordina durante el pedido. Consulta el importe definitivo antes de confirmarlo.</p>' +
        '<p><a class="cta" href="/">Volver a la tienda</a></p>';
      respondHtml(res, 200, layout({title:"Envíos y precios por zona | KULTO STORE",
        description:"Consulta las tarifas de envío actualizadas de KULTO STORE para España y el umbral de envío gratuito.",
        canonical:ORIGIN+"/envios",body,robots:"index,follow",ogType:"website"}));
      return;
    }
    if (kind === "product") {
      const requested = String(req.query.id || "").slice(0,160);
      const id = parseProductParam(requested);
      const p = id ? await getPublishedProduct(id) : null;
      if (!p) { notFound(res,"Producto"); return; }
      const canonicalPath = productPath(p);
      if ("/producto/"+requested !== canonicalPath) {
        res.statusCode = 301; res.setHeader("Location", ORIGIN + canonicalPath);
        res.setHeader("Cache-Control","public, s-maxage=3600"); res.end(); return;
      }
      const name = displayProductName(p);
      const garment = garmentLabel(p);
      const category = String(p.category||"Ropa personalizada");
      const price = priceOf(p);
      const image = photoOf(p);
      // Secundaria exacta: la ficha sigue accesible en su URL (sin 301) pero
      // canonicaliza a la primaria del grupo. Si el catálogo no carga, la
      // ficha se sirve igual canonicalizando a sí misma.
      let catalog = null;
      try { catalog = await loadCatalog(); } catch { catalog = null; }
      const canonical = productUrl(catalog ? canonicalProductFor(p, catalog) : p);
      const description = productDescription(p);
      const facts = productFacts(p);
      const ownKey = exactDuplicateKey(p);
      const related = catalog ? await sampleProducts(other => other.id !== p.id &&
        !(ownKey && exactDuplicateKey(other) === ownKey) &&
        (other.category === p.category || (other.extraCategories||[]).some(c => (p.extraCategories||[]).includes(c)) ||
         (p.designGroup && other.designGroup === p.designGroup) || (p.group && other.group === p.group)), 8, catalog) : [];
      const schema = graph(
        {"@type":"Product",name:garment+" "+name,url:canonical,sku:String(p.sku||p.id),description,
          category,brand:{"@type":"Brand",name:"KULTO STORE"},
          ...(image?{image:[image]}:{}),
          ...(price!==null?{offers:{"@type":"Offer",url:canonical,priceCurrency:"EUR",price:price.toFixed(2),
            availability:Number(p.stock)>0?"https://schema.org/InStock":"https://schema.org/OutOfStock",
            itemCondition:"https://schema.org/NewCondition"}}:{})},
        breadcrumb([["Inicio",ORIGIN+"/"],[category,categoryUrl(category)],[name,canonical]]));
      const body='<nav><a href="/">Inicio</a> / <a href="'+escapeHtml(categoryUrl(category))+'">'+escapeHtml(category)+'</a></nav>'+
        '<section class="product"><div>'+(image?'<img src="'+escapeHtml(image)+'" alt="'+escapeHtml(garment+" "+name)+'" width="600" height="750">':"")+'</div><div>'+
        "<h1>"+escapeHtml(name)+"</h1><p class=\"muted\">"+escapeHtml(garment)+" · "+escapeHtml(category)+"</p><p>"+escapeHtml(description)+"</p>"+
        (price!==null?"<p><strong>"+formatEuro(price)+"</strong></p>":"")+
        (facts.colors.length?"<p><strong>Colores:</strong> "+escapeHtml(facts.colors.join(", "))+"</p>":"")+
        (facts.sizes.length?"<p><strong>Tallas:</strong> "+escapeHtml(facts.sizes.join(", "))+"</p>":"")+
        "<p>Producida a pedido en 3-5 días laborables. Confirmas la vista previa antes de estampar y pagas el 50 % por Bizum o transferencia; el resto, a la entrega o recogida en Sabadell.</p>"+
        '<p><a class="cta" href="'+escapeHtml(storefrontLink(p))+'">Ver colores, tallas y comprar en KULTO STORE</a></p></div></section>'+
        (related.length?'<section><h2>También te puede gustar</h2><div class="list">'+productCards(related)+'</div></section>':"")+
        await exploreBlock();
      respondHtml(res,200,layout({title:garment+" "+name+(price!==null?" · "+formatEuro(price):"")+" | KULTO STORE",description,canonical,image,schema,body}));
      return;
    }
    if (kind === "category" || kind === "collection") {
      const requested=String(req.query.slug||"").slice(0,100);
      const settings = await publishedSettings();
      let title, subtitle, image=null, filter, canonical, storeLink;
      if (kind === "category") {
        const categories=await publishedCategories();
        title=categories.find(c=>slug(c)===requested);
        if (!title) { notFound(res,"Categoría"); return; }
        canonical=categoryUrl(title);
        filter=(p)=>p.category===title || (p.extraCategories||[]).includes(title);
        storeLink=ORIGIN+"/?categoria="+encodeURIComponent(title);
      } else {
        const banner=settings.banners.find(b=>slug(b.title)===requested);
        if (!banner) { notFound(res,"Colección"); return; }
        title=banner.title; subtitle=banner.subtitle; image=banner.image;
        canonical=collectionUrl(title);
        const words=slug([banner.title,banner.group].join(" ")).split("-").filter(w=>w.length>3);
        filter=(p)=>matches(p,words) || (banner.group && (p.group===banner.group || p.designGroup===banner.group));
        storeLink=ORIGIN+"/";
      }
      const products=await sampleProducts(filter,24,null,canonical);
      const prices=products.map(priceOf).filter(v=>v!==null);
      const from=prices.length?Math.min(...prices):null;
      const editorial=(kind==="category"?CATEGORY_COPY:COLLECTION_COPY)[requested]||"";
      const description=((editorial||subtitle)||("Descubre "+title.toLowerCase()+" de KULTO STORE: ropa urbana y personalizada producida a pedido"+(from!==null?", desde "+formatEuro(from):"")+", con envíos a Barcelona y toda España.")).slice(0,300);
      const faq=faqBlock(settings);
      const body='<nav><a href="/">Inicio</a> / '+(kind==="category"?"Categorías":"Colecciones")+"</nav>"+
        "<h1>"+escapeHtml(title)+"</h1><p>"+escapeHtml(description)+"</p>"+(subtitle&&editorial?"<p>"+escapeHtml(subtitle)+"</p>":"")+
        (image?'<p><img src="'+escapeHtml(image)+'" alt="'+escapeHtml("Colección "+title+" de KULTO")+'" width="1060" height="600"></p>':"")+
        (from!==null?"<p>Precios desde <strong>"+formatEuro(from)+"</strong>.</p>":"")+
        '<p><a class="cta" href="'+escapeHtml(storeLink)+'">Ver en la tienda</a> <a href="'+ORIGIN+'/?personalizar=1">Personalizar mi prenda</a></p>'+
        (products.length?'<h2>Prendas destacadas</h2>'+
          (title==="Sudaderas" && products.some(p=>sudaderaSubtitle(p)!=="Sudadera personalizada")
            ? "<p>Estos diseños también se pueden pedir en sudadera, con capucha o sin capucha. O crea la tuya con tu foto o tu diseño en Personalizar.</p>" : "")+
          '<div class="list">'+productCards(products, title==="Sudaderas" ? sudaderaSubtitle : undefined)+"</div>":"")+
        howItWorks(settings)+faq.html+await exploreBlock();
      const schema=graph(breadcrumb([["Inicio",ORIGIN+"/"],[title,canonical]]),itemList(products),faqSchema(faq.items));
      respondHtml(res,200,layout({title:title+" | Ropa personalizada en España | KULTO STORE",description,canonical,
        robots:products.length?"index,follow":"noindex,follow",
        image:image||(products[0]?photoOf(products[0]):null),schema,body,ogType:"website"}));
      return;
    }
    if (kind === "landing") {
      const landing=LANDINGS.find(l=>l.path==="/"+String(req.query.page||""));
      if (!landing) { notFound(res,"Página"); return; }
      const settings=await publishedSettings();
      const products=await sampleProducts(p=>matches(p,landing.keywords,landing.exclude),12,null,landing.path);
      const prices=products.map(priceOf).filter(v=>v!==null);
      const from=prices.length?Math.min(...prices):settings.personalizedBasePrice;
      const local=landing.path.includes("barcelona")?"barcelona":landing.path.includes("sabadell")?"sabadell":null;
      const faq=faqBlock(settings,local,landing.faq||[]);
      const canonical=ORIGIN+landing.path;
      const others=LANDINGS.filter(l=>l.path!==landing.path)
        .map(l=>'<li><a href="'+ORIGIN+l.path+'">'+escapeHtml(l.h1)+"</a></li>").join("");
      const body='<nav><a href="/">Inicio</a> / '+escapeHtml(landing.h1)+"</nav>"+
        "<h1>"+escapeHtml(landing.h1)+"</h1><p>"+escapeHtml(landing.intro)+"</p>"+
        (from!==null?"<p>Precios desde <strong>"+formatEuro(from)+"</strong>"+(settings.freeShippingThreshold?", con envío gratis desde "+formatEuro(settings.freeShippingThreshold):"")+".</p>":"")+
        howItWorks(settings)+
        (products.length?'<h2>Ideas para empezar</h2>'+
          (landing.path==="/sudaderas-personalizadas" && products.some(p=>sudaderaSubtitle(p)!=="Sudadera personalizada")
            ? "<p>Estos diseños también se pueden pedir en sudadera, con capucha o sin capucha. O crea la tuya con tu foto o tu diseño en Personalizar.</p>" : "")+
          '<div class="list">'+productCards(products, landing.path==="/sudaderas-personalizadas" ? sudaderaSubtitle : undefined)+"</div>":"")+
        sectionsHtml(landing.sections)+faq.html+"<h2>También te puede interesar</h2><ul>"+others+"</ul>"+await exploreBlock()+
        '<p>Síguenos en <a href="'+INSTAGRAM_URL+'">Instagram @kulto25</a> para ver trabajos reales y novedades.</p>';
      const schema=graph(breadcrumb([["Inicio",ORIGIN+"/"],[landing.h1,canonical]]),itemList(products),faqSchema(faq.items));
      respondHtml(res,200,layout({title:landing.title,description:landing.description,canonical,
        image:products[0]?photoOf(products[0]):null,schema,body,ogType:"website"}));
      return;
    }
    res.status(404).end();
  } catch (error) {
    console.error("[SEO] Lectura pública del catálogo falló:",error?.message);
    respondHtml(res,503,layout({title:"Tienda temporalmente no disponible",description:"Inténtalo nuevamente.",canonical:ORIGIN+"/",robots:"index,follow",ogType:"website",body:'<h1>No se pudo cargar esta ficha</h1><p><a href="/">Ir a la tienda</a></p>'}));
  }
}
