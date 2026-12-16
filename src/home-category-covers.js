// Custom image overrides first; original catalog photo remains a safe fallback.
const usable = (value) => (typeof value === "string" && value.trim() ? value.trim() : null);

export function coverForHomeCategory(covers, id, autoPhoto = null) {
  const configured = covers && typeof covers[id] === "string" ? covers[id].trim() : "";
  return configured || usable(autoPhoto) || null;
}

// Primera foto real disponible de un producto, mirando todos los campos que
// el catálogo usa (antes solo se miraba photoPool[0] o el primer color, y
// categorías enteras quedaban como bloques negros sin imagen).
// Todas las imágenes candidatas de un producto, en orden de preferencia y
// sin duplicados: si la primera falla al cargar, la portada prueba la
// siguiente antes de rendirse al fallback «K.».
export function productImageCandidates(product) {
  if (!product) return [];
  const candidates = [
    product.cardImage,
    ...(Array.isArray(product.photoPool) ? product.photoPool : []),
    product.mockup?.cover,
    ...(Array.isArray(product.colors)
      ? product.colors.flatMap((color) => [
          ...(Array.isArray(color?.images) ? color.images : []),
          color?.frontImage,
          color?.backImage,
          color?.sleeveLeftImage,
          color?.sleeveRightImage,
        ])
      : []),
    ...(Array.isArray(product.designs) ? product.designs.map((design) => design?.image) : []),
  ];
  const seen = new Set();
  const out = [];
  for (const candidate of candidates) {
    const image = usable(candidate);
    if (image && !seen.has(image)) { seen.add(image); out.push(image); }
  }
  return out;
}

export function firstProductImage(product) {
  return productImageCandidates(product)[0] || null;
}

// Candidatas para la portada de una categoría: primero la imagen
// configurada por el admin, después la primera foto de cada producto de la
// categoría y por último el resto de fotos de esos productos. Así, si la
// portada configurada o la primera foto están rotas, se prueba la
// siguiente en vez de dejar la tarjeta solo con el fallback.
export function categoryImageCandidates(covers, id, products, limit = 16) {
  const seen = new Set();
  const out = [];
  const push = (value) => {
    const image = usable(value);
    if (image && !seen.has(image) && out.length < limit) { seen.add(image); out.push(image); }
  };
  push(covers && typeof covers[id] === "string" ? covers[id] : null);
  const perProduct = (products || []).map((product) => productImageCandidates(product));
  perProduct.forEach((list) => push(list[0]));
  perProduct.forEach((list) => list.slice(1).forEach(push));
  return out;
}

export function firstCategoryImage(products) {
  for (const product of products || []) {
    const image = firstProductImage(product);
    if (image) return image;
  }
  return null;
}
