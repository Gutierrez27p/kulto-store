// Custom image overrides first; original catalog photo remains a safe fallback.
const usable = (value) => (typeof value === "string" && value.trim() ? value.trim() : null);

export function coverForHomeCategory(covers, id, autoPhoto = null) {
  const configured = covers && typeof covers[id] === "string" ? covers[id].trim() : "";
  return configured || usable(autoPhoto) || null;
}

// Primera foto real disponible de un producto, mirando todos los campos que
// el catálogo usa (antes solo se miraba photoPool[0] o el primer color, y
// categorías enteras quedaban como bloques negros sin imagen).
export function firstProductImage(product) {
  if (!product) return null;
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
  for (const candidate of candidates) {
    const image = usable(candidate);
    if (image) return image;
  }
  return null;
}

export function firstCategoryImage(products) {
  for (const product of products || []) {
    const image = firstProductImage(product);
    if (image) return image;
  }
  return null;
}
