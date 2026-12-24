// Normalización de mayúsculas en rutas SEO conocidas: /CAMISETAS-PERSONALIZADAS
// y variantes mixtas redirigen 301 a la ruta en minúscula en vez de dar 404.
// Solo actúa sobre rutas SEO conocidas; cualquier otra ruta (SPA, admin, API,
// assets) pasa intacta. En producto se conserva el caso exacto del ID p_...,
// que es sensible a mayúsculas en el catálogo.
import { seasonalThemeForDate } from "./seasonal-theme.js";

const STATIC_SEO_PATHS = new Set([
  "/camisetas-personalizadas",
  "/sudaderas-personalizadas",
  "/camisetas-oversize",
  "/camisetas-personalizadas-con-foto",
  "/regalos-personalizados",
  "/ropa-personalizada-barcelona",
  "/ropa-personalizada-sabadell",
  "/envios",
  "/privacidad",
  "/aviso-legal",
  "/condiciones",
  "/sitemap-catalogo.xml",
]);

export function lowercaseSeoRedirect(pathname) {
  const path = String(pathname || "");
  if (!path.startsWith("/")) return null;
  const lower = path.toLowerCase();
  if (STATIC_SEO_PATHS.has(lower)) return lower === path ? null : lower;
  if (/^\/(categoria|coleccion)\/[a-z0-9-]+$/i.test(path)) {
    return lower === path ? null : lower;
  }
  const product = path.match(/^\/producto\/(.*-)?(p_[a-z0-9]+)$/i);
  if (product) {
    const target = "/producto/" + (product[1] ? product[1].toLowerCase() : "") + product[2];
    return target === path ? null : target;
  }
  return null;
}

// Favicon por defecto: los navegadores y Google piden /favicon.ico (y a
// veces /favicon.svg) aunque la página enlace otro icono. Sin esto, esas
// rutas caían en la SPA y devolvían HTML en vez de un icono. Redirige 302
// (temporal, porque cambia con la temporada) al icono vigente: el
// estacional en su ventana y el K normal fuera de ella.
export function faviconRedirect(pathname, date = new Date()) {
  const theme = seasonalThemeForDate(date);
  if (pathname === "/favicon.svg") {
    return theme.favicon || "/favicon-normal.svg";
  }
  if (pathname === "/favicon.ico") {
    return theme.id === "normal" ? "/icon-192.png" : `/icon-${theme.id}-192.png`;
  }
  return null;
}

export default function middleware(request) {
  if (request.method !== "GET" && request.method !== "HEAD") return;
  const url = new URL(request.url);
  const favicon = faviconRedirect(url.pathname);
  if (favicon) {
    url.pathname = favicon;
    url.search = "";
    return Response.redirect(url.toString(), 302);
  }
  const target = lowercaseSeoRedirect(url.pathname);
  if (!target) return;
  url.pathname = target;
  return Response.redirect(url.toString(), 301);
}

// Sin matcher a propósito: un matcher no puede expresar «prefijo conocido en
// cualquier caso» sin regex frágil, y la función ya devuelve undefined
// (pasa intacta) para todo lo que no sea una ruta SEO conocida con
// mayúsculas, incluida la SPA, el admin y la API.
