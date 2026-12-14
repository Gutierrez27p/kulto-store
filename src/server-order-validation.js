// Pure validation for the future server checkout. Catalog/settings must come
// from trusted storage, never the request. Does not authorize or persist orders.
import { effectiveAvailability, isSizeColorAvailable } from "./size-color-availability.js";

export function validateOrderLines(items, products, settings = {}) {
  if (!Array.isArray(items) || !items.length || items.length > 100) throw Error("Carrito inválido");
  const byId = new Map(products.map(p => [p.id, p]));
  const quantities = new Map();
  let subtotalCents = 0;
  const lines = items.map(item => {
    if (!item || typeof item !== "object" || !Number.isSafeInteger(item.qty) || item.qty < 1 || item.qty > 100) throw Error("Cantidad inválida");
    const p = byId.get(item.productId);
    if (!p || p.hidden) throw Error("Producto no disponible");
    const sizes = p.sizes || [], colors = p.colors || [];
    const color = colors.find(c => c.name === item.colorName);
    if (sizes.length ? !sizes.includes(item.size) : !!item.size) throw Error("Talla no disponible");
    if (colors.length ? !color : item.colorName !== "Único") throw Error("Color no disponible");
    const rules = effectiveAvailability(settings.sizeColorByModel?.[p.rolyModelCode || p.generatorModelId || ""], p.sizeColorAvailability);
    if (Object.keys(rules).length && (!item.size || !color)) throw Error("Combinación no disponible");
    if (color && item.size && !isSizeColorAvailable(item.size, color, rules)) throw Error("Combinación no disponible");
    const restricted = /^niñ[oa]\s/i.test(item.size || "") ? p.kidColors : /^mujer\s/i.test(item.size || "") ? p.womanColors : [];
    if (color && Array.isArray(restricted) && restricted.length && !restricted.includes(color.name)) throw Error("Color no disponible para esta talla");
    // Templates and custom pricing require a separate server-side policy.
    if (p.tags?.template || item.designImage) throw Error("Personalización requiere validación específica");
    // Only catalog-owned preset names are accepted here. Custom uploads and
    // service fees remain blocked until their own trusted policy is integrated.
    const preset = item.designName == null ? null : (Array.isArray(p.designs) ? p.designs.find(d => typeof d?.name === "string" && d.name === item.designName) : null);
    if (item.designName != null && !preset) throw Error("Diseño no disponible");
    const price = Number(p.tags?.oferta && p.salePrice ? p.salePrice : p.price);
    if (!Number.isFinite(price) || price < 0 || p.price == null) throw Error("Precio inválido");
    const cents = Math.round(price * 100);
    if (!Number.isSafeInteger(cents)) throw Error("Precio inválido");
    if (typeof item.unitPrice !== "number" || !Number.isFinite(item.unitPrice) || Math.round(item.unitPrice * 100) !== cents) throw Error("El precio ha cambiado");
    const qty = (quantities.get(p.id) || 0) + item.qty;
    quantities.set(p.id, qty);
    if (!Number.isFinite(Number(p.stock)) || qty > Number(p.stock)) throw Error("Stock insuficiente");
    subtotalCents += cents * item.qty;
    if (!Number.isSafeInteger(subtotalCents)) throw Error("Importe inválido");
    return { productId:p.id, name:p.name, size:item.size || null, colorName:color?.name || "Único", qty:item.qty, designName:preset?.name || null, unitPrice:cents/100 };
  });
  return { lines, subtotalCents };
}
