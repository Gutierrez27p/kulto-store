import { ORIGIN,slug,escapeHtml,readKeys,parseJson,publishedCategories,publishedIds,getPublishedProduct,photoOf,productUrl,categoryUrl,storefrontLink,layout,respondHtml } from "./seo-lib.js";

export default async function handler(req,res) {
  if (req.method !== "GET" && req.method !== "HEAD") { res.status(405).end(); return; }
  try {
    const kind = String(req.query.kind || "");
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
