import {ORIGIN,xml,publishedCategories,publishedIds,productUrl,categoryUrl} from "./seo-lib.js";
export default async function handler(req,res) {
  if(req.method!=="GET"&&req.method!=="HEAD"){res.status(405).end();return;}
  try {
    const [ids,categories]=await Promise.all([publishedIds(),publishedCategories()]);
    const urls=[ORIGIN+"/",ORIGIN+"/envios",ORIGIN+"/privacidad",ORIGIN+"/aviso-legal",ORIGIN+"/condiciones",...categories.map(categoryUrl),...ids.map(productUrl)];
    res.setHeader("Content-Type","application/xml; charset=utf-8");
    res.setHeader("Cache-Control","public, s-maxage=3600, stale-while-revalidate=3600");
    res.status(200).end('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
      urls.map(url=>'  <url><loc>'+xml(url)+'</loc></url>').join('\n')+'\n</urlset>\n');
  } catch (error) {
    console.error("[SEO] Error generando sitemap",error?.message);
    res.status(503).setHeader("Cache-Control","no-store").end("Sitemap temporalmente no disponible");
  }
}
