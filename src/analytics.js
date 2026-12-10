// Google Analytics solo se carga si el visitante acepta estadísticas opcionales.
// No se envían correos, direcciones ni datos de contacto.
export const ANALYTICS_CHOICE_KEY = "kulto:analytics-consent:v1";
const GA4_ID = "G-425Y2C0H8X";
export function getAnalyticsChoice() {
  if (typeof window === "undefined") return null;
  try {
    const v = window.localStorage.getItem(ANALYTICS_CHOICE_KEY);
    return v === "accepted" || v === "rejected" ? v : null;
  } catch { return null; }
}
export function loadAnalytics() {
  if (typeof window === "undefined" || getAnalyticsChoice() !== "accepted") return false;
  if (window.__kultoAnalyticsLoaded) return true;
  window.__kultoAnalyticsLoaded = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  window.gtag("consent", "default", {
    analytics_storage: "granted",
    ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied"
  });
  window.gtag("js", new Date());
  window.gtag("config", GA4_ID, { anonymize_ip: true });
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://www.googletagmanager.com/gtag/js?id=" + GA4_ID;
  script.onerror = () => { window.__kultoAnalyticsLoaded = false; };
  document.head.appendChild(script);
  return true;
}
export function setAnalyticsChoice(choice) {
  if (typeof window === "undefined" || !["accepted", "rejected"].includes(choice)) return;
  const wasLoaded = !!window.__kultoAnalyticsLoaded;
  try { window.localStorage.setItem(ANALYTICS_CHOICE_KEY, choice); } catch { return; }
  if (choice === "accepted") loadAnalytics();
  else if (wasLoaded) {
    // Recargar asegura que el script de terceros deje de estar cargado.
    window.location.reload();
  }
}
export function trackStoreEvent(name, parameters) {
  if (typeof window === "undefined" || getAnalyticsChoice() !== "accepted") return;
  if (!["view_item","add_to_cart","begin_checkout"].includes(name)) return;
  if (!loadAnalytics()) return;
  try { window.gtag("event",name,parameters); } catch { /* nunca bloquear compras */ }
}
export function ga4Item(item) {
  return {
    item_id: String(item.productId || item.id || ""),
    item_name: String(item.name || "Producto"),
    item_category: String(item.category || ""),
    price: Number(item.unitPrice ?? (item.tags?.oferta && item.salePrice ? item.salePrice : item.price)) || 0,
    quantity: Math.max(1, Number(item.qty) || 1)
  };
}
