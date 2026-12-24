import {ORIGIN,xml,publishedCategories,productUrl,categoryUrl,collectionUrl,publishedSettings,loadCatalog,LANDINGS,productLastmod,dedupeExactDuplicates} from "./seo-lib.js";

let lastGood = null;
function send(res, body) {
  res.setHeader("Content-Type","application/xml; charset=utf-8");
  res.setHeader("Cache-Control","public, s-maxage=3600, stale-while-revalidate=86400");
  res.status(200).end(body);
}
export default async function handler(req,res) {
  if(req.method!=="GET"&&req.method!=="HEAD"){res.status(405).end();return;}
  try {
    const [products,categories,settings]=await Promise.all([loadCatalog(),publishedCategories(),publishedSettings()]);
    const seen=new Set();
    const entries=[];
    const add=(url,lastmod)=>{ if(!seen.has(url)){seen.add(url);entries.push({url,lastmod});} };
    add(ORIGIN+"/");
    for (const landing of LANDINGS) add(ORIGIN+landing.path);
    for (const path of ["/envios","/privacidad","/aviso-legal","/condiciones"]) add(ORIGIN+path);
    for (const category of categories) add(categoryUrl(category));
    for (const banner of settings.banners) add(collectionUrl(banner.title));
    // Secundarias exactas fuera del sitemap: su ficha sigue accesible y
    // canonicaliza a la primaria, pero no se anuncia como URL indexable.
    for (const product of dedupeExactDuplicates(products)) add(productUrl(product), productLastmod(product));
    const body='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
      entries.map(({url,lastmod})=>'  <url><loc>'+xml(url)+'</loc>'+(lastmod?'<lastmod>'+lastmod+'</lastmod>':"")+'</url>').join('\n')+'\n</urlset>\n';
    lastGood = body;
    send(res, body);
  } catch (error) {
    console.error("[SEO] Error generando sitemap",error?.message);
    if (lastGood) { send(res, lastGood); return; }
    // Nunca dejar a Google sin sitemap por un fallo temporal de lectura:
    // las páginas principales siguen descubribles y la CDN puede revalidar.
    const urls=[ORIGIN+"/",...LANDINGS.map(l=>ORIGIN+l.path),ORIGIN+"/envios",ORIGIN+"/privacidad",ORIGIN+"/aviso-legal",ORIGIN+"/condiciones"];
    send(res,'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
      urls.map(url=>'  <url><loc>'+xml(url)+'</loc></url>').join('\n')+'\n</urlset>\n');
  }
}
