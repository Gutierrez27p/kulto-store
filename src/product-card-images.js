// Orden de fotos de la tarjeta de producto.
//
// La primera candidata es exactamente la que producción ya elegía
// (foto del color/galería en la posición actual, o photoPool/mockup si no
// hay galería), para no cambiar qué foto se ve en los productos que ya
// cargaban bien. El resto son alternativas reales del mismo producto: si
// una imagen falla al cargar (archivo borrado, miniatura inexistente ya
// reintentada por FastImg, fallo transitorio), la tarjeta prueba la
// siguiente en vez de quedarse en blanco, y el icono de reserva solo
// aparece cuando ninguna candidata es usable.
const usable = (value) => (typeof value === "string" && value.trim() ? value.trim() : null);

export function productCardImageCandidates(product, { images = [], idx = 0, referenceOnly = false } = {}) {
  const gallery = (Array.isArray(images) ? images : []).map(usable).filter(Boolean);
  const photoPool = (Array.isArray(product?.photoPool) ? product.photoPool : []).map(usable).filter(Boolean);
  const mockupCover = usable(product?.mockup?.cover);
  const fallback = photoPool[0] || mockupCover || gallery[idx] || null;
  const primary = referenceOnly ? fallback : (gallery[idx] || photoPool[0] || mockupCover || null);
  // Galería empezando por la foto actual, para seguir con la siguiente foto
  // del producto si la principal falla.
  const rotatedGallery = gallery.length
    ? [...gallery.slice(idx), ...gallery.slice(0, idx)]
    : [];
  const designImages = (Array.isArray(product?.designs) ? product.designs : [])
    .map((design) => usable(design?.image))
    .filter(Boolean);
  const ordered = [
    primary,
    ...rotatedGallery,
    ...photoPool,
    mockupCover,
    usable(product?.cardImage),
    ...designImages,
  ].filter(Boolean);
  return [...new Set(ordered)];
}

export function nextProductCardImage(candidates, failed = []) {
  const failedSet = new Set(failed || []);
  return (candidates || []).find((candidate) => candidate && !failedSet.has(candidate)) || null;
}
