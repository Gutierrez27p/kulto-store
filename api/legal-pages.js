// Páginas legales públicas de KULTO STORE.
// Redactadas solo con datos ya anunciados en la web: no se publica correo ni
// teléfono, y no se inventa titular ni NIF (marca en fase de lanzamiento;
// los datos identificativos completos quedan pendientes de completar).
import { ORIGIN } from "./seo-lib.js";

const CONTACT =
  'Puedes contactar con KULTO Store a través del formulario de contacto de la ' +
  'página principal o por mensaje directo en Instagram ' +
  '(<a href="https://www.instagram.com/kulto25" target="_blank" rel="noreferrer">@kulto25</a>).';

export const LEGAL_PAGES = {
  privacidad: {
    path: "/privacidad",
    title: "Política de privacidad | KULTO STORE",
    description: "Cómo trata KULTO STORE los datos personales de sus clientes: pedidos por WhatsApp, analítica con consentimiento y derechos.",
    body:
      "<h1>Política de privacidad</h1>" +
      "<p>KULTO Store es una marca comercial de ropa urbana y personalizada que vende en España a través de kulto-store.es. Esta página explica qué datos personales se tratan, para qué y qué derechos tienes.</p>" +
      "<h2>Qué datos se tratan</h2>" +
      "<ul>" +
      "<li><strong>Datos del pedido:</strong> nombre, dirección de entrega, productos, tallas, colores y, en prendas personalizadas, el diseño que subes. El pedido se confirma por WhatsApp, por lo que también se trata tu número de teléfono en esa conversación.</li>" +
      "<li><strong>Datos de pago:</strong> el pago anticipado parcial se realiza por Bizum o transferencia. KULTO Store no recibe ni almacena datos de tarjeta.</li>" +
      "<li><strong>Formulario de contacto:</strong> nombre, correo electrónico y mensaje, solo para responder a tu consulta.</li>" +
      "<li><strong>Analítica:</strong> Google Analytics 4 solo se activa si aceptas las estadísticas en el aviso de cookies. Sin tu consentimiento no se carga.</li>" +
      "<li><strong>Almacenamiento en tu navegador:</strong> el carrito y tus preferencias de cookies se guardan localmente para que la tienda funcione.</li>" +
      "</ul>" +
      "<h2>Para qué se usan</h2>" +
      "<p>Para gestionar y entregar tu pedido, atenderte por WhatsApp, resolver incidencias, cumplir obligaciones legales y, solo con tu consentimiento, medir visitas para mejorar la tienda. No se venden datos personales a terceros.</p>" +
      "<h2>Proveedores que intervienen</h2>" +
      "<p>La tienda se aloja en Vercel y los datos de catálogo y pedidos se guardan en Supabase. La analítica, cuando la aceptas, la presta Google. La mensajería del pedido se realiza a través de WhatsApp (Meta). Cada proveedor trata los datos conforme a sus propias condiciones y a la normativa aplicable.</p>" +
      "<h2>Cuánto tiempo se conservan</h2>" +
      "<p>Los datos del pedido se conservan durante el tiempo necesario para entregarlo, atender garantías y cumplir obligaciones fiscales y contables. Los mensajes de contacto se conservan el tiempo necesario para resolver la consulta.</p>" +
      "<h2>Tus derechos</h2>" +
      "<p>Puedes solicitar acceso, rectificación, supresión, oposición, limitación y portabilidad de tus datos, y retirar el consentimiento de analítica en cualquier momento desde el botón «Privacidad» de la web. " + CONTACT + " También puedes reclamar ante la Agencia Española de Protección de Datos (aepd.es).</p>" +
      "<h2>Menores</h2>" +
      "<p>La tienda está dirigida a personas mayores de edad. Si eres menor, pide a tu madre, padre o tutor que realice el pedido.</p>",
  },
  "aviso-legal": {
    path: "/aviso-legal",
    title: "Aviso legal | KULTO STORE",
    description: "Información legal de KULTO STORE: marca, actividad, propiedad intelectual y condiciones de uso de kulto-store.es.",
    body:
      "<h1>Aviso legal</h1>" +
      "<p>Este sitio web, kulto-store.es, es la tienda en línea de <strong>KULTO Store</strong>, marca comercial de ropa urbana y personalizada en fase de lanzamiento, con actividad en España.</p>" +
      "<p>Los datos identificativos completos del titular de la actividad se publicarán en esta página. Mientras tanto, " + CONTACT.charAt(0).toLowerCase() + CONTACT.slice(1) + "</p>" +
      "<h2>Actividad</h2>" +
      "<p>KULTO Store vende prendas estampadas y personalizadas bajo pedido. Los precios, plazos de producción, gastos de envío y condiciones de compra se detallan en la ficha de cada producto, en la página de <a href=\"/envios\">envíos</a> y en las <a href=\"/condiciones\">condiciones de compra</a>, y se confirman antes de cerrar cada pedido por WhatsApp.</p>" +
      "<h2>Propiedad intelectual</h2>" +
      "<p>El nombre KULTO, su logotipo, los textos y las fotografías de esta web pertenecen a KULTO Store o se usan con autorización. No está permitida su reproducción con fines comerciales sin permiso previo.</p>" +
      "<p>Cuando subes un diseño para personalizar una prenda, declaras que tienes derecho a usarlo y que no infringe derechos de terceros. KULTO Store puede rechazar encargos con diseños que vulneren la ley o derechos de propiedad intelectual o de imagen.</p>" +
      "<h2>Uso de la web</h2>" +
      "<p>Te comprometes a usar la web de forma lícita y a no intentar acceder a zonas restringidas, alterar su funcionamiento ni extraer datos de forma automatizada. KULTO Store procura que la información sea exacta, pero puede corregir errores de precio o descripción antes de confirmar un pedido; en ese caso podrás cancelarlo sin coste.</p>" +
      "<h2>Enlaces y redes sociales</h2>" +
      "<p>La web enlaza a Instagram y WhatsApp. KULTO Store no controla el contenido ni las políticas de esas plataformas.</p>" +
      "<h2>Legislación aplicable</h2>" +
      "<p>Estas condiciones se rigen por la legislación española. Para cualquier controversia, las partes se someten a los juzgados y tribunales que correspondan según la normativa de consumo aplicable.</p>",
  },
  condiciones: {
    path: "/condiciones",
    title: "Condiciones de compra | KULTO STORE",
    description: "Cómo comprar en KULTO STORE: pedido por WhatsApp, pago del 50 % por Bizum o transferencia, producción, envíos, devoluciones y garantía.",
    body:
      "<h1>Condiciones de compra</h1>" +
      "<h2>Cómo se hace un pedido</h2>" +
      "<p>Eliges tus prendas en la web y el pedido se confirma por WhatsApp. Antes de producir nada te confirmamos productos, tallas, colores, diseño, precio total y gastos de envío. El contrato se entiende celebrado cuando confirmas ese resumen y realizas el pago anticipado.</p>" +
      "<h2>Precios y pago</h2>" +
      "<p>Los precios se muestran en euros. El importe final, incluidos los gastos de envío, se confirma por WhatsApp antes del pago. Se abona el <strong>50 % por adelantado mediante Bizum o transferencia</strong> y el resto a la entrega o recogida, según lo acordado en la confirmación del pedido.</p>" +
      "<h2>Producción y entrega</h2>" +
      "<p>Las prendas se producen bajo pedido en un plazo habitual de 3 a 5 días laborables, al que se suma el transporte. Las tarifas de envío por zona, el umbral de envío gratuito y la recogida local disponible se detallan en la página de <a href=\"/envios\">envíos y tarifas</a>.</p>" +
      "<h2>Cambios y devoluciones</h2>" +
      "<p>Cada prenda se produce a pedido. Antes de estamparla, ves la vista previa de la prenda a personalizar y confirmas el diseño, la talla y el color, y solo entonces empieza la producción. Por ese motivo no aceptamos cambios ni devoluciones por cambio de opinión o por error de talla una vez confirmado el pedido. Las prendas confeccionadas o estampadas según tus especificaciones o claramente personalizadas están exceptuadas del derecho de desistimiento conforme al artículo 103.c del texto refundido de la Ley General para la Defensa de los Consumidores y Usuarios.</p>" +
      "<p>Esto no afecta a tus derechos si la prenda llega defectuosa, dañada o distinta de lo encargado: en ese caso la reponemos o te devolvemos el importe, conforme a la garantía legal de conformidad.</p>" +
      "<h2>Garantía</h2>" +
      "<p>Todos los productos cuentan con la garantía legal de conformidad prevista en la normativa española de consumo. Si una prenda llega con un defecto de fabricación, contáctanos cuanto antes con fotos del problema y lo resolvemos.</p>" +
      "<h2>Contacto</h2>" +
      "<p>" + CONTACT + "</p>",
  },
};

export function legalPage(page) {
  const entry = LEGAL_PAGES[page];
  if (!entry) return null;
  return { ...entry, canonical: ORIGIN + entry.path };
}
