// Portadas de categoría de la portada («Explora KULTO»).
//
// La foto de cada categoría es la misma que mostraría la tarjeta del
// primer producto de esa familia: se reutiliza exactamente la lógica de
// ProductCard (productCardImageCandidates: galería de colores combinada,
// o photoPool/mockup si no hay galería, y después cardImage/diseños como
// alternativas). Antes esta lista miraba cardImage/photoPool primero, así
// que la portada podía elegir una foto distinta —o muerta— aunque la
// tarjeta del mismo producto cargara bien.
import { productCardImageCandidates, nextProductCardImage } from "./product-card-images.js";

const usable = (value) => (typeof value === "string" && value.trim() ? value.trim() : null);

// Igual que getColorImages en App.jsx: si el color trae su lista de fotos
// se usa esa; si no, frente/espalda/mangas.
function colorImages(color) {
  if (!color) return [];
  if (Array.isArray(color.images) && color.images.length) return color.images;
  return [color.frontImage, color.backImage, color.sleeveLeftImage, color.sleeveRightImage];
}

// Galería combinada de todos los colores, igual que arma ProductCard.
function combinedColorImages(product) {
  let combined = [];
  for (const color of Array.isArray(product?.colors) ? product.colors : []) {
    const imgs = colorImages(color).map(usable).filter(Boolean);
    if (imgs.length) combined = combined.concat(imgs);
  }
  return combined;
}

export function coverForHomeCategory(covers, id, autoPhoto = null) {
  const configured = covers && typeof covers[id] === "string" ? covers[id].trim() : "";
  return configured || usable(autoPhoto) || null;
}

// Todas las imágenes candidatas de un producto, en el mismo orden que la
// tarjeta de producto: la primera es la foto que se ve en su tarjeta y el
// resto son alternativas reales si esa falla al cargar.
export function productImageCandidates(product) {
  if (!product) return [];
  return productCardImageCandidates(product, { images: combinedColorImages(product), idx: 0 });
}

export function firstProductImage(product) {
  return productImageCandidates(product)[0] || null;
}

// Candidatas para la portada de una categoría: primero la imagen
// configurada por el admin, después la foto de tarjeta de cada producto
// de la categoría y por último el resto de fotos de esos productos. Así,
// si la portada configurada está muerta o la primera foto falla, se cae a
// foto de producto, no al fallback «K.».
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

// Siguiente candidata que aún no ha fallado; null solo si fallaron todas
// (ahí sí se queda el fallback). Es la misma selección que usa la
// tarjeta de producto ante errores de carga.
export function nextCategoryImage(candidates, failed = []) {
  return nextProductCardImage(candidates, failed);
}

export function firstCategoryImage(products) {
  for (const product of products || []) {
    const image = firstProductImage(product);
    if (image) return image;
  }
  return null;
}
