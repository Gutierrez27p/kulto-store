// Temas estacionales de la tienda: ventanas de fechas (Europe/Madrid) en las
// que la web luce un detalle de temporada (favicon, franja, animación de
// carrito). Fuera de esas ventanas manda el tema normal, sin ningún detalle
// estacional: la vuelta a la web de siempre es automática, sin tocar nada.
//
// Para una temporada futura basta añadir una ventana a SEASONAL_WINDOWS con
// su id, fechas inclusivas y textos, generar sus iconos en public/ con el
// mismo patrón de nombres y darle sus acentos en src/seasonal.css.
//
// Lo comparten la SPA (src/App.jsx), el HTML inicial (script inline de
// index.html, que replica solo las fechas para no parpadear) y el handler
// SEO (api/seo-lib.js), así el favicon servido es el mismo en todas partes.

export const NORMAL_THEME = {
  id: "normal",
  label: "KULTO",
  greeting: "",
  stripWords: [],
  favicon: null, // index.html ya trae el favicon K de siempre
  logo: null, // logo de siempre (settings.logoImage / texto)
  appleTouchIcon: "/apple-touch-icon.png",
  manifest: null, // el manifest que genera vite-plugin-pwa
  themeColor: "#15131A",
  emptyCartNote: "",
};

export const SEASONAL_WINDOWS = [
  {
    id: "navidad",
    start: "2026-12-24",
    end: "2026-12-28",
    label: "Navidad",
    greeting: "Feliz Navidad",
    stripWords: ["Feliz Navidad", "Regala un diseño único"],
    favicon: "/favicon-navidad.webp",
    logo: "/logo-navidad.webp",
    appleTouchIcon: "/apple-touch-navidad.png",
    manifest: "/manifest-navidad.webmanifest",
    themeColor: "#8f1d22",
    emptyCartNote: "Tu carrito espera su regalo de Navidad.",
  },
  {
    id: "ano-nuevo",
    start: "2026-12-29",
    end: "2027-01-01",
    label: "Año Nuevo",
    greeting: "Feliz Año Nuevo",
    stripWords: ["Feliz Año Nuevo", "Estrena diseño en 2027"],
    favicon: "/favicon-ano-nuevo.webp",
    logo: "/logo-ano-nuevo.webp",
    appleTouchIcon: "/apple-touch-ano-nuevo.png",
    manifest: "/manifest-ano-nuevo.webmanifest",
    themeColor: "#15131A",
    emptyCartNote: "Empieza el año con un diseño nuevo.",
  },
  {
    id: "reyes",
    start: "2027-01-02",
    end: "2027-01-06",
    label: "Reyes Magos",
    greeting: "Felices Reyes",
    stripWords: ["Felices Reyes", "Un regalo con tu diseño"],
    favicon: "/favicon-reyes.webp",
    logo: "/logo-reyes.webp",
    appleTouchIcon: "/apple-touch-reyes.png",
    manifest: "/manifest-reyes.webmanifest",
    themeColor: "#3d2c7a",
    emptyCartNote: "Los Reyes aún pueden dejarte un diseño.",
  },
];

export const SEASONAL_THEMES = Object.fromEntries(
  [NORMAL_THEME, ...SEASONAL_WINDOWS].map((theme) => [theme.id, theme])
);

// Día natural en Europe/Madrid como "YYYY-MM-DD", sea cual sea la zona del
// visitante o del servidor: la temporada cambia a medianoche de Madrid.
export function madridDateKey(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function seasonalThemeForDateKey(dateKey) {
  const key = String(dateKey || "");
  return (
    SEASONAL_WINDOWS.find((theme) => key >= theme.start && key <= theme.end) ||
    NORMAL_THEME
  );
}

export function seasonalThemeForDate(date = new Date()) {
  return seasonalThemeForDateKey(madridDateKey(date));
}

// Solo para revisar los temas en la preview de Vercel o en local:
// ?temporada=navidad|ano-nuevo|reyes|normal fuerza el tema. En el dominio
// de producción el parámetro se ignora siempre, así el cliente final nunca
// ve el truco ni puede quedarse con un tema fuera de fecha.
export function seasonalOverrideAllowed(hostname = "") {
  const host = String(hostname || "").toLowerCase();
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host.endsWith(".vercel.app")
  );
}

export function resolveSeasonalTheme({ date = new Date(), hostname = "", search = "" } = {}) {
  if (seasonalOverrideAllowed(hostname)) {
    const forced = new URLSearchParams(search || "").get("temporada");
    if (forced && SEASONAL_THEMES[forced]) return SEASONAL_THEMES[forced];
  }
  return seasonalThemeForDate(date);
}
