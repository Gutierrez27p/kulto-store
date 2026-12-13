# Generador de prendas de KULTO STORE

## Dónde está
Panel de administrador → **Productos** → **Generador de prendas por diseño**.

## Generar un diseño nuevo
1. Ponle nombre y, si quieres, grupo y descripción.
2. Sube el archivo **PNG del estampado** una sola vez. Se guarda como imagen pública en Supabase Storage.
3. Activa los modelos que quieras vender; para cada uno define precio, stock, color y **tallas verificadas**.
4. Sube **una foto real de cada tipo de prenda con el diseño aplicado**. No usar la fotografía de una camiseta para representar una sudadera. El generador no simula automáticamente un estampado sobre un mockup: para dar una imagen fiel del producto requiere la foto final por variante.
5. Pulsa **Generar prendas en borrador**. El sistema crea un producto por modelo, precio y stock individual, vinculados entre sí por `designGroup`.
6. Cuando estés conforme, pulsa **Subir cambios** en la pestaña Productos. No se publica automáticamente.

Precios **sugeridos y editables**: camiseta clásica 15 €, Chow 18 €, sudadera sin capucha 25 €, con capucha 30 €. Oversize exige fijar precio expresamente. No se cambian automáticamente precios antiguos.

Se pueden añadir **otros modelos** dentro de las categorías existentes; quedan guardados en la configuración del administrador para siguientes diseños.

## Productos antiguos sin tallas o modelo
Usa «Corregir tallas o tipo de prendas existentes». Filtra por nombre o referencia, elige el artículo, selecciona el modelo de la misma categoría y marca solamente las tallas que realmente vende el proveedor. Guardar la corrección mantiene fotografía, precio, stock, subcategoría original y grupo.

**Nunca** rellena por defecto las tallas o el tipo de los 940 artículos antiguos: no es posible inferirlos con seguridad y se podrían ofrecer prendas que no existen.

## Activar o desactivar
Los diseños creados con el generador aparecen bajo «Activar o desactivar prendas de diseños ya generados». Desactivar cambia `hidden=true` en la variante después de publicar, sin eliminar fotos, pedidos ni datos. Volver a activarla revierte el cambio. Las fichas públicas desactivadas devuelven 404.

## Aclaración sobre imágenes
El PNG del diseño se vincula en cada variante como diseño. Para que el catálogo muestre exactamente la prenda correcta, sigue siendo necesaria una fotografía final por modelo. Los mockups limpios disponibles en Ajustes → Mockups no se mezclan automáticamente con el diseño: esa función necesitaría un compositor gráfico y aprobación visual antes de publicarse.

## Seguridad de datos
El generador utiliza los flujos existentes de borradores y publicación de KULTO STORE; no ejecuta SQL de escritura, no elimina productos y no altera los productos ya publicados salvo que el administrador guarde explícitamente una corrección.
