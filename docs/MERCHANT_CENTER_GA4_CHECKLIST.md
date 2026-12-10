# KULTO STORE — Preparación Google Merchant Center y GA4

Fecha de auditoría: 10/12/2026. Fuente: catálogo **publicado** de Supabase `kulto_kv`. No se han alterado datos de productos, imágenes, pedidos ni precios.

## Calidad del catálogo para Merchant Center

- 940 fichas publicadas, stock y precio mayores que cero.
- 936 fichas con `photoPool` poblado (no implica comprobar que cada URL cargue).
- 189 fichas con al menos una talla explícita. Las demás pueden depender del modelo de prenda; el feed necesita que las variantes sean verificables.
- 937 fichas con al menos un color registrado.
- Solo 7 fichas con descripción específica no vacía.
- 187 fichas tienen múltiples tallas y múltiples colores; el stock está en la ficha y no hemos acreditado stock por variante.
- Las fotos no aparecen para todas las variantes de color: no suponer que la imagen general es una foto real del color escogido.
- Categorías reales en los registros publicados: 937 camisetas, 2 tops deportivos y 1 chaqueta. El listado de categorías puede contener familias sin productos publicados.
- No se ha rellenado automáticamente `gender`, `age_group`, `gtin` ni `mpn`: no se deben inventar identificadores comerciales o públicos objetivo.

Antes de enviar un feed, completar/validar estos datos en los productos o en el sistema de variantes y ejecutar `npm run merchant:audit`. El comando usa `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en su entorno; consulta por API de lectura pública y solo imprime cifras agregadas (sin claves ni clientes). **No publica un feed** mientras no esté listo.

## Envíos y devoluciones

Configuración observada al auditar:
- Tarifa base configurada: 3,50 €; umbral de envío gratis: 50 €.
- Tarifas por región: por ejemplo Cataluña 4 €, Baleares 7,50 € y Canarias 18 €.
- La política actual marca todos los artículos como fabricados bajo demanda y sin devoluciones. **Revisar antes de sincronizar Merchant Center**: la excepción al desistimiento se refiere a bienes confeccionados según especificaciones del consumidor o claramente personalizados; no debe asumirse que cualquier prenda de catálogo sin personalización está excluida. También aplican los derechos de garantía legal.
- No cambiar tarifas/condiciones automáticamente, ni configurar envíos o devoluciones en Merchant Center sin validar cobertura y condiciones comerciales con la persona propietaria.

Fuentes:
- https://support.google.com/merchants/answer/7052112?hl=es
- https://support.google.com/merchants/answer/14916941?hl=es
- https://portal-cec.consumo.gob.es/es/informacion-general/compras-online/devoluciones
- https://www.boe.es/buscar/act.php?id=BOE-A-2007-20555

## Merchant Center — alta pendiente

1. Crear o abrir Merchant Center con la empresa titular; conectar y verificar `kulto-store.es`.
2. Validar políticas de envío y devoluciones y páginas de compra visibles.
3. Completar atributos de ropa y la disponibilidad real por variante.
4. Generar después feed de productos que incluya únicamente artículos válidos, con URL, precio e imágenes reales.
5. Conectar fuente programada y revisar diagnósticos; Google decide elegibilidad.

No se ha conectado ni creado una cuenta de Merchant Center desde el repositorio.

## GA4 — medición voluntaria

- Identificador existente: `G-425Y2C0H8X`.
- El script de Analytics se carga **solo después de consentimiento**; se permite rechazar y cambiar la elección.
- Eventos: `view_item`, `add_to_cart`, `begin_checkout`, únicamente al consentir; sin direcciones ni correo.
- No emitimos `purchase` porque los pedidos se generan como `pendiente` y pueden no estar pagados. Para ventas cobradas, incorporar evento exclusivamente al confirmar el pago real y con prevención de duplicados.
- Revisar con responsable de privacidad la información completa de cookies/política antes de usar publicidad o conversiones avanzadas.
- Verificar con Tag Assistant y GA4 DebugView tras desplegar, usando un navegador de prueba con consentimiento dado.

Fuente: https://developers.google.com/tag-platform/security/guides/consent?consentmode=basic&hl=es
