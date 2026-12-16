import { ORIGIN,slug,escapeHtml,readKeys,readOne,parseJson,publishedCategories,publishedIds,getPublishedProduct,photoOf,productUrl,categoryUrl,storefrontLink,layout,respondHtml } from "./seo-lib.js";
import { legalPage } from "./legal-pages.js";

export default async function handler(req,res) {
  if (req.method !== "GET" && req.method !== "HEAD") { res.status(405).end(); return; }
  try {
    const kind = String(req.query.kind || "");
    if (kind === "legal") {
      const entry = legalPage(String(req.query.page || ""));
      if (!entry) { respondHtml(res,404,layout({ title:"Página no encontrada | KULTO STORE", description:"Esta página no está disponible.",canonical:ORIGIN+"/",robots:"noindex,follow",body:'<h1>Página no encontrada</h1><p><a href="/">Volver a la tienda</a></p>' })); return; }
      respondHtml(res,200,layout({title:entry.title,description:entry.description,canonical:entry.canonical,robots:"index,follow",ogType:"website",body:'<nav><a href="/">Inicio</a> / '+entry.title.split(" |")[0]+'</nav>'+entry.body}));
      return;
    }
    if (kind === "shipping") {
      // Lectura en tiempo real de los precios publicados: no exponer datos
      // privados, contactos ni condiciones comerciales no configuradas.
      const settings = parseJson(await readOne("kulto:settings"), null);
      if (!settings || typeof settings !== "object") throw Error("Ajustes de envío no disponibles");
      const threshold = Number(settings.freeShippingThreshold);
      const base = Number(settings.shippingFlatRate);
      const regions = settings.shippingRegionPrices && typeof settings.shippingRegionPrices === "object"
        && !Array.isArray(settings.shippingRegionPrices) ? settings.shippingRegionPrices : {};
      const format = (v) => Number(v).toFixed(2).replace(".", ",") + " €";
      const prices = Object.entries(regions).filter(([name, cost]) =>
        typeof name === "string" && name.length < 100 && Number.isFinite(Number(cost)) && Number(cost) >= 0);
      prices.sort(([a], [b]) => a.localeCompare(b, "es"));
      const rows = prices.map(([name, cost]) =>
        "<tr><td>" + escapeHtml(name) + "</td><td style=\"text-align:right;padding-left:28px\">" + format(cost) + "</td></tr>").join("");
      const body = '<nav><a href="/">Inicio</a> / Información de envíos</nav>' +
        "<h1>Envíos y gastos de entrega</h1>" +
        "<p>Consulta los gastos de envío configurados para KULTO STORE. El importe final se calcula en el carrito según la dirección de entrega y las promociones que correspondan.</p>" +
        (Number.isFinite(threshold) && threshold > 0
          ? "<p><strong>Envío gratuito a partir de " + format(threshold) + " de compra</strong>, según las condiciones del carrito.</p>" : "") +
        (prices.length ? '<h2>Tarifas por zona</h2><table style="border-collapse:separate;border-spacing:0 10px"><thead><tr><th style="text-align:left">Destino</th><th style="text-align:right">Envío</th></tr></thead><tbody>' + rows + "</tbody></table>" : "") +
        (Number.isFinite(base) && base >= 0 ? "<p>Tarifa general utilizada cuando no existe una tarifa regional específica: <strong>" + format(base) + "</strong>.</p>" : "") +
        '<p>La recogida o entrega local, cuando esté disponible, se selecciona durante el pedido. Consulta el importe definitivo antes de confirmarlo.</p>' +
        '<p><a class="cta" href="/">Volver a la tienda</a></p>';
      respondHtml(res, 200, layout({
        title: "Envíos y precios por zona | KULTO STORE",
        description: "Consulta las tarifas de envío actualizadas de KULTO STORE para España y el umbral de envío gratuito.",
        canonical: ORIGIN + "/envios",
        body,
        robots: "index,follow",
        ogType: "website"
      }));
      return;
    }
    if (kind === "product") {
      const id = String(req.query.id || "");
      const p = await getPublishedProduct(id);
      if (!p) { respondHtml(res,404,layout({ title:"Producto no encontrado | KULTO STORE", description:"Este producto no está disponible.",canonical:ORIGIN+"/",robots:"noindex,follow",body:'<h1>Producto no encontrado</h1><p><a href="/">Volver a la tienda</a></p>' })); return; }
      const name = String(p.name||"Producto");
      const category = String(p.category||"Ropa personalizada");
      const description = String(p.description||"").replace(/<[^>]*>/g,"").trim().slice(0,260) ||
        name+" en KULTO STORE. Descubre camisetas, sudaderas y ropa estampada en España.";
      const image = photoOf(p);
      const price = Number(p.tags?.oferta && p.salePrice ? p.salePrice : p.price);
      const validPrice = Number.isFinite(price)&&price>=0;
      const canonical = productUrl(p.id);
      const schema = {
        "@context":"https://schema.org",
        "@type":"Product",
        name,
        url:canonical,
        sku: String(p.sku||p.id),
        description,
        brand:{"@type":"Brand",name:"KULTO STORE"},
        ...(image?{image:[image]}:{}),
        ...(validPrice?{offers:{"@type":"Offer",url:canonical,priceCurrency:"EUR",price:price.toFixed(2),availability:Number(p.stock)>0?"https://schema.org/InStock":"https://schema.org/OutOfStock",itemCondition:"https://schema.org/NewCondition"}}:{})
      };
      const body='<nav><a href="/">Inicio</a> / <a href="'+escapeHtml(categoryUrl(category))+'">'+escapeHtml(category)+'</a></nav>'+
        '<section class="product"><div>'+(image?'<img src="'+escapeHtml(image)+'" alt="'+escapeHtml(name)+'" width="600" height="750">':'')+'</div><div>'+
        '<h1>'+escapeHtml(name)+'</h1><p class="muted">'+escapeHtml(category)+'</p><p>'+escapeHtml(description)+'</p>'+
        (validPrice?'<p><strong>'+price.toFixed(2).replace(".",",")+' €</strong></p>':'')+
        '<p><a class="cta" href="'+escapeHtml(storefrontLink(p))+'">Ver colores, tallas y comprar en KULTO STORE</a></p></div></section>';
      respondHtml(res,200,layout({title:name+" | "+category+" | KULTO STORE",description,canonical,image,schema,body}));return;
    }
    if (kind === "category") {
      const requested=String(req.query.slug||"").slice(0,100);
      const categories=await publishedCategories();
      const category=categories.find(c=>slug(c)===requested);
      if (!category) { respondHtml(res,404,layout({title:"Categoría no encontrada | KULTO STORE",description:"Categoría no disponible.",canonical:ORIGIN+"/",robots:"noindex,follow",body:'<h1>Categoría no encontrada</h1><p><a href="/">Volver a la tienda</a></p>'}));return; }
      const ids=(await publishedIds()).slice(0,120);
      const rows=await readKeys(ids.map(id=>"kulto:product:"+id));
      const products=ids.map(id=>parseJson(rows.get("kulto:product:"+id),null))
        .filter(p=>p && !p.tags?.template && (p.category===category || (p.extraCategories||[]).includes(category))).slice(0,12);
      const description="Descubre "+category.toLowerCase()+" y diseños originales de KULTO STORE. Ropa estampada y personalizada disponible en España.";
      const cards=products.map(p=>'<a class="tile" href="'+escapeHtml(productUrl(p.id))+'">'+escapeHtml(p.name)+'</a>').join("");
      const body='<nav><a href="/">Inicio</a> / Colecciones</nav><h1>'+escapeHtml(category)+'</h1><p>'+escapeHtml(description)+'</p>'+
        '<p><a class="cta" href="'+ORIGIN+'/?categoria='+encodeURIComponent(category)+'">Ver colección completa en la tienda</a></p>'+
        (products.length?'<h2>Descubre productos</h2><div class="list">'+cards+'</div>':'');
      respondHtml(res,200,layout({title:category+" | Ropa personalizada | KULTO STORE",description,canonical:categoryUrl(category),body}));return;
    }
    res.status(404).end();
  } catch (error) {
    console.error("[SEO] Lectura pública del catálogo falló:",error?.message);
    respondHtml(res,503,layout({title:"Tienda temporalmente no disponible",description:"Inténtalo nuevamente.",canonical:ORIGIN+"/",robots:"noindex,follow",body:'<h1>No se pudo cargar esta ficha</h1><p><a href="/">Ir a la tienda</a></p>'}));
  }
}
