// Feed de productos para Google Shopping / Merchant Center (fichas gratuitas).
// Solo prepara el archivo: no crea cuenta, no conecta nada a Google y no
// publica nada. Datos reales del catálogo; sin stock, precios ni envíos
// inventados. El envío NO va en el feed porque la tarifa real depende de la
// zona (ver /envios): se configura en Merchant Center con esas tarifas antes
// de conectar, para no anunciar un precio de envío que el carrito no cobra.
import {
  ORIGIN, xml, slug, displayProductName, garmentLabel, productUrl,
  priceOf, photoOf, dedupeExactDuplicates,
} from "./seo-lib.js";

const cleanList = (values, cap = 30) => [...new Set((Array.isArray(values) ? values : [])
  .map(v => String(v?.name || v || "").trim()).filter(Boolean))].slice(0, cap);

export function feedColors(product) {
  return (Array.isArray(product?.colors) ? product.colors : [])
    .filter(c => c && String(c.name || "").trim())
    .map(c => ({
      name: String(c.name).trim(),
      image: [...(Array.isArray(c.images) ? c.images : []), c.frontImage, c.backImage]
        .find(v => typeof v === "string" && /^https:\/\//i.test(v)) || null,
    }));
}
export const feedSizes = (product) => cleanList(product?.sizes);

// Género/edad: Google los exige en ropa para fichas gratuitas. Se usa el dato
// explícito si existe; si no, una regla conservadora por categoría que Pablo
// debe confirmar antes de conectar la cuenta (no se envía nada sin su ok).
export function feedGender(product) {
  if (["male", "female", "unisex"].includes(product?.merchantGender)) return product.merchantGender;
  const text = [product?.category, product?.subcategory, product?.group, product?.name].join(" ").toLowerCase();
  if (/\b(girls?|woman|women|mujer|femenin)/.test(text)) return "female";
  if (/\b(hombre|men|masculin)/.test(text)) return "male";
  return "unisex";
}
export function feedAgeGroup(product) {
  if (["newborn", "infant", "toddler", "kids", "adult"].includes(product?.merchantAgeGroup)) return product.merchantAgeGroup;
  const text = [product?.category, product?.subcategory, product?.group, product?.name].join(" ").toLowerCase();
  if (/(niñ|infantil|kids|bebé|bebe)/.test(text)) return "kids";
  return "adult";
}

export function googleCategory(product) {
  const garment = garmentLabel(product);
  if (garment.startsWith("Sudadera")) return "Apparel & Accessories > Clothing > Shirts & Tops > Hoodies & Sweatshirts";
  if (garment.startsWith("Tote")) return "Apparel & Accessories > Handbags, Wallets & Cases > Handbags > Tote Bags";
  if (garment.startsWith("Top")) return "Apparel & Accessories > Clothing > Shirts & Tops > Tank Tops & Camisoles";
  return "Apparel & Accessories > Clothing > Shirts & Tops > T-Shirts";
}

function feedDescription(product) {
  const name = displayProductName(product);
  const garment = garmentLabel(product);
  const colors = feedColors(product).map(c => c.name);
  const sizes = feedSizes(product);
  const own = String(product?.description || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 600);
  const parts = [
    `${garment} ${name} de KULTO, producida a pedido en España.`,
    colors.length ? `Colores: ${colors.join(", ")}.` : "",
    sizes.length ? `Tallas: ${sizes.join(", ")}.` : "",
    "Confirmas la vista previa del diseño antes de estamparla.",
    own,
  ].filter(Boolean);
  return parts.join(" ").replace(/\s+/g, " ").trim().slice(0, 5000);
}

function additionalImages(product, main) {
  const pool = [
    ...(Array.isArray(product?.photoPool) ? product.photoPool : []),
    product?.mockup?.cover,
    ...feedColors(product).map(c => c.image),
  ].filter(v => typeof v === "string" && /^https:\/\//i.test(v) && v !== main);
  return [...new Set(pool)].slice(0, 10);
}

// Motivo de exclusión o null si el producto entra en el feed.
export function feedExclusion(product) {
  if (!product || typeof product !== "object") return "producto_invalido";
  if (!String(product.name || product.designs?.[0]?.name || "").trim()) return "sin_nombre";
  if (!photoOf(product)) return "sin_foto_publica";
  const price = priceOf(product);
  if (price === null || price <= 0) return "precio_no_valido";
  if (!Number.isFinite(Number(product.stock)) || Number(product.stock) < 0) return "stock_no_valido";
  return null;
}

const eur = (value) => Number(value).toFixed(2) + " EUR";

// Una entrada por variante real talla×color (item_group_id = producto).
// Sin tallas o sin colores en la ficha entra una sola entrada y se marca
// incompleta en el resumen: Google puede rechazarla hasta cargar el dato.
export function feedItemsFor(product) {
  const name = displayProductName(product);
  const garment = garmentLabel(product);
  const regular = Number(product.price);
  const sale = product.tags?.oferta && Number(product.salePrice) > 0 && Number(product.salePrice) < regular
    ? Number(product.salePrice) : null;
  const mainImage = photoOf(product);
  const colors = feedColors(product);
  const sizes = feedSizes(product);
  const colorVariants = colors.length ? colors : [{ name: null, image: null }];
  const sizeVariants = sizes.length ? sizes : [null];
  const items = [];
  for (const color of colorVariants) {
    for (const size of sizeVariants) {
      if (items.length >= 200) break;
      const suffix = [color.name ? slug(color.name) : "", size ? slug(size) : ""].filter(Boolean).join("-");
      items.push({
        id: suffix ? `${product.id}-${suffix}` : product.id,
        itemGroupId: product.id,
        title: [garment, name, color.name, size ? `talla ${size}` : ""].filter(Boolean).join(" ").slice(0, 150),
        description: feedDescription(product),
        link: productUrl(product),
        image: color.image || mainImage,
        additionalImages: additionalImages(product, color.image || mainImage),
        availability: Number(product.stock) > 0 ? "in_stock" : "out_of_stock",
        price: eur(regular),
        salePrice: sale !== null ? eur(sale) : null,
        brand: "KULTO",
        condition: "new",
        googleCategory: googleCategory(product),
        productType: [product.category, product.subcategory || product.group].filter(Boolean).join(" > "),
        color: color.name,
        size,
        gender: feedGender(product),
        ageGroup: feedAgeGroup(product),
        complete: Boolean(color.name && size),
      });
    }
  }
  return items;
}

export function buildFeed(products) {
  const catalog = Array.isArray(products) ? products : [];
  const deduped = dedupeExactDuplicates(catalog, catalog);
  const excluded = {};
  const bump = (reason) => { excluded[reason] = (excluded[reason] || 0) + 1; };
  if (deduped.length < catalog.length) excluded.duplicado_exacto = catalog.length - deduped.length;
  const items = [];
  let includedProducts = 0;
  let incompleteProducts = 0;
  let outOfStockProducts = 0;
  for (const product of deduped) {
    const reason = feedExclusion(product);
    if (reason) { bump(reason); continue; }
    const variants = feedItemsFor(product);
    includedProducts += 1;
    if (variants.some(v => !v.complete)) incompleteProducts += 1;
    if (Number(product.stock) <= 0) outOfStockProducts += 1;
    items.push(...variants);
  }
  return {
    items,
    summary: {
      catalogProducts: catalog.length,
      includedProducts,
      feedItems: items.length,
      excludedProducts: catalog.length - includedProducts,
      excluded,
      incompleteProducts,
      outOfStockProducts,
    },
  };
}

export function feedXml(items) {
  const itemXml = items.map(item => [
    "    <item>",
    `      <g:id>${xml(item.id)}</g:id>`,
    `      <g:item_group_id>${xml(item.itemGroupId)}</g:item_group_id>`,
    `      <title>${xml(item.title)}</title>`,
    `      <description>${xml(item.description)}</description>`,
    `      <link>${xml(item.link)}</link>`,
    `      <g:image_link>${xml(item.image)}</g:image_link>`,
    ...item.additionalImages.map(src => `      <g:additional_image_link>${xml(src)}</g:additional_image_link>`),
    `      <g:availability>${item.availability}</g:availability>`,
    `      <g:price>${item.price}</g:price>`,
    item.salePrice ? `      <g:sale_price>${item.salePrice}</g:sale_price>` : "",
    `      <g:brand>${xml(item.brand)}</g:brand>`,
    `      <g:condition>${item.condition}</g:condition>`,
    "      <g:identifier_exists>false</g:identifier_exists>",
    `      <g:google_product_category>${xml(item.googleCategory)}</g:google_product_category>`,
    item.productType ? `      <g:product_type>${xml(item.productType)}</g:product_type>` : "",
    item.color ? `      <g:color>${xml(item.color)}</g:color>` : "",
    item.size ? `      <g:size>${xml(item.size)}</g:size>` : "",
    `      <g:gender>${item.gender}</g:gender>`,
    `      <g:age_group>${item.ageGroup}</g:age_group>`,
    "    </item>",
  ].filter(Boolean).join("\n")).join("\n");
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">',
    "  <channel>",
    "    <title>KULTO - Ropa urbana y personalizada</title>",
    `    <link>${ORIGIN}</link>`,
    "    <description>Feed de productos KULTO para Google Shopping (fichas gratuitas). Preparado en rama; sin conectar a Merchant Center.</description>",
    itemXml,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}
