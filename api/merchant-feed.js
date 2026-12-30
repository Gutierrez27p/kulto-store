// GET /google-shopping.xml -> feed RSS para Google Merchant Center.
// GET /google-shopping.xml?resumen=1 -> conteos y motivos de exclusión.
// Solo lectura del catálogo publicado; no conecta nada a Google.
import { loadCatalog } from "./seo-lib.js";
import { buildFeed, feedXml } from "./merchant-feed-lib.js";

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") { res.status(405).end(); return; }
  try {
    const { items, summary } = buildFeed(await loadCatalog());
    if (String(req.query?.resumen || "") === "1") {
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.end(JSON.stringify({
        ...summary,
        nota: "Feed preparado en rama, sin conectar a Merchant Center. Antes de conectar: cuenta a nombre de Pablo, contacto visible, texto de devoluciones, tarifas de envío por zona y revisión de diseños con marcas o personajes conocidos.",
      }, null, 2));
      return;
    }
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.end(feedXml(items));
  } catch {
    res.statusCode = 503;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.end("Feed no disponible temporalmente");
  }
}
