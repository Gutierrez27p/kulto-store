// Pure validation for the future server checkout. Catalog/settings must come
// from trusted storage, never the request. Does not authorize or persist orders.
import { effectiveAvailability, isSizeColorAvailable } from "./size-color-availability.js";

export function validateOrderLines(items, products, settings = {}, verifiedArtwork = null) {
  if (!Array.isArray(items) || !items.length || items.length > 100) throw Error("Carrito inválido");
  const byId = new Map(products.map(p => [p.id, p]));
  const quantities = new Map();
  let subtotalCents = 0;
  const lines = items.map((item,index) => {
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
    // Only the server-verified manifest authorizes customer image references.
    const serviceLabel = "Personalizado (diseño a cargo de Kulto — a coordinar por WhatsApp)";
    const template = p.tags?.template === true;
    const service = template && item.designName === serviceLabel;
    const slots = verifiedArtwork?.[index] || {};
    const hasArtwork = Object.keys(slots).length > 0;
    const customLabel = typeof item.designName === "string" && item.designName.length <= 1000 && !/[\u0000-\u001f\u007f]/.test(item.designName) && /^Personalizado(?:: | \(|$)/.test(item.designName);
    const custom = !service && customLabel && (template
      ? Object.keys(slots).some(k=>k.startsWith("previewImage"))
      : p.tags?.customDesign === true && !!slots.designImage);
    if (item.designImage || (item.privateArtwork!=null && verifiedArtwork===null)
      || (hasArtwork && !custom && !service) || (template && !service && !custom))
      throw Error("Personalización requiere validación específica");
    const preset = item.designName == null || service || custom ? null : (Array.isArray(p.designs) ? p.designs.find(d => typeof d?.name === "string" && d.name === item.designName) : null);
    if (item.designName != null && !preset && !service && !custom) throw Error("Diseño no disponible");
    const base = template ? (p.price ?? settings.personalizeSubcategoryPrices?.[p.subcategory || p.name] ?? settings.personalizedBasePrice) : (p.tags?.oferta && p.salePrice ? p.salePrice : p.price);
    const fee = service ? (settings.designServiceFee ?? 0) : 0;
    const validMoney = v => (typeof v === "number" || (typeof v === "string" && v.trim() !== "")) && Number.isFinite(Number(v)) && Number(v) >= 0;
    if (!validMoney(base) || !validMoney(fee)) throw Error("Precio inválido");
    const price = Number(base) + Number(fee);
    const cents = Math.round(price * 100);
    if (!Number.isSafeInteger(cents)) throw Error("Precio inválido");
    if (typeof item.unitPrice !== "number" || !Number.isFinite(item.unitPrice) || Math.round(item.unitPrice * 100) !== cents) throw Error("El precio ha cambiado");
    const qty = (quantities.get(p.id) || 0) + item.qty;
    quantities.set(p.id, qty);
    if (!Number.isFinite(Number(p.stock)) || qty > Number(p.stock)) throw Error("Stock insuficiente");
    subtotalCents += cents * item.qty;
    if (!Number.isSafeInteger(subtotalCents)) throw Error("Importe inválido");
    return { productId:p.id, name:p.name, size:item.size || null, colorName:color?.name || "Único", qty:item.qty, designName:service ? serviceLabel : custom ? item.designName : preset?.name || null, unitPrice:cents/100 };
  });
  return { lines, subtotalCents };
}
