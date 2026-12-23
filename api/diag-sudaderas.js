// TEMPORAL: diagnóstico de la landing de sudaderas. Borrar antes de mergear.
import { loadCatalog, photoOf, garmentLabel } from "./seo-lib.js";

export default async function handler(req, res) {
  const products = await loadCatalog();
  const text = (p) => [p.name, p.category, p.subcategory, p.group, p.designGroup, ...(p.extraCategories || [])].join(" ").toLowerCase();
  const landing = products.filter((p) => /sudadera|hoodie/.test(text(p)));
  const category = products.filter((p) => p.category === "Sudaderas" || (p.extraCategories || []).includes("Sudaderas"));
  const byCategory = {};
  for (const p of products) byCategory[p.category || "(sin categoría)"] = (byCategory[p.category || "(sin categoría)"] || 0) + 1;
  const sample = (list) => list.slice(0, 15).map((p) => ({
    id: p.id, name: p.name, category: p.category, subcategory: p.subcategory || null,
    group: p.group || null, designGroup: p.designGroup || null,
    extraCategories: p.extraCategories || [], garmentType: p.garmentType || null,
    garmentStyle: p.garmentStyle || null, model: p.model || null, fit: p.fit || null,
    price: p.price, label: garmentLabel(p),
    photo: photoOf(p), cardImage: p.cardImage || null,
    photoPool: (p.photoPool || []).slice(0, 2), mockupCover: p.mockup?.cover || null,
    colorImages: (p.colors || []).slice(0, 2).map((c) => ({ name: c.name, images: (c.images || []).slice(0, 1), front: c.frontImage || null })),
    tags: p.tags || {},
  }));
  res.statusCode = 200;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify({
    total: products.length, byCategory,
    landingCount: landing.length, landingWithPhoto: landing.filter((p) => photoOf(p)).length,
    categoryCount: category.length, categoryWithPhoto: category.filter((p) => photoOf(p)).length,
    landingSample: sample(landing.filter((p) => photoOf(p))),
    chaquetaSample: sample(products.filter((p) => p.category === "Chaqueta")),
  }, null, 2));
}
