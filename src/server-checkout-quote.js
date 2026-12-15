// Server-only quote building block. Use catalog/settings read from trusted
// storage. This is not a payment or order creation endpoint.
import { validateOrderLines } from "./server-order-validation.js";
import { discountableSubtotal } from "./promotion-pricing.js";

function moneyCents(value, label) {
  if ((typeof value !== "number" && (typeof value !== "string" || !value.trim())) || !Number.isFinite(Number(value)) || Number(value) < 0) throw Error(label + " inválido");
  const cents = Math.round(Number(value) * 100);
  if (!Number.isSafeInteger(cents)) throw Error(label + " inválido");
  return cents;
}
export function buildServerCheckoutQuote({items,deliveryMethod,region},products,settings={},verifiedArtwork=null) {
  if (!["envio","recogida"].includes(deliveryMethod)) throw Error("Método de entrega inválido");
  const validated = validateOrderLines(items,products,settings,verifiedArtwork);
  const {lines,subtotalCents}=validated;
  // Promotion eligibility only receives server-validated lines and products,
  // never client-provided category, oversize flags or promotional totals.
  const pricing=discountableSubtotal(lines,settings,products);
  const seasonalCents=moneyCents(pricing.seasonal.discount,"Descuento");
  const discountableCents=moneyCents(pricing.subtotal,"Subtotal");
  let shippingCents=0;
  if (deliveryMethod==="envio") {
    if (typeof region!=="string" || !region.trim() || region.length>100) throw Error("Provincia inválida");
    const rates=settings.shippingRegionPrices || {};
    const threshold=moneyCents(settings.freeShippingThreshold,"Umbral de envío");
    const rate=Object.hasOwn(rates,region)?rates[region]:settings.shippingFlatRate;
    if (subtotalCents<threshold) shippingCents=moneyCents(rate,"Envío");
  }
  const totalCents=Math.max(0,subtotalCents-seasonalCents)+shippingCents;
  if (!Number.isSafeInteger(totalCents)) throw Error("Importe inválido");
  return {lines,subtotalCents,seasonalCents,discountableCents,shippingCents,totalCents};
}
