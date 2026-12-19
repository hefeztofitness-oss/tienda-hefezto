# Tienda Hefezto

Tienda en línea de Hefezto: catálogo con categorías, filtros, búsqueda y carrito. El pedido se manda por WhatsApp.

Publicada en https://hefeztofitness-oss.github.io/tienda-hefezto/ (GitHub Pages, rama `main`). Cada cambio que se sube a `main` se publica solo en uno o dos minutos.

Es un sitio estático (HTML, CSS y JavaScript, sin instalación). Para verla en tu computadora:

```bash
python3 -m http.server 4173
```

y abre `http://localhost:4173`.

## Qué hay que configurar

Todo está en `js/config.js`:

- `whatsapp`: el número que recibe los pedidos, con clave de país (ejemplo `529991234567`).
- `supabaseUrl` y `supabaseKey`: los datos del proyecto de Supabase. Si se dejan vacíos, la tienda lee los productos de `data/products.json`.

## Supabase

El proyecto `tienda-hefezto` (organización Hefezto) ya tiene las tablas y los 298 productos. Los pedidos quedan en la tabla `orders`, que solo se puede ver desde el panel de Supabase.

Para rehacer la base desde cero: en el editor SQL corre `supabase/schema.sql` (tablas y permisos) y luego `supabase/seed.sql` (productos).

## Carpetas

- `data/products.json`: productos, opciones (pesos y medidas) y precios al público.
- `img/`: fotos en formato webp. La primera de cada producto (`-0`) es la del catálogo de Hefezto.
- `css/`, `js/`: diseño y funcionamiento.
