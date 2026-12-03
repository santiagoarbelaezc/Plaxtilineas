# Sincronización del Catálogo en Tiempo Real y Corrección CSP para Iconos y Fuentes

Este documento resume las mejoras implementadas para resolver dos incidencias críticas en producción:
1. Bloqueo de fuentes e iconos (`Material Symbols Rounded` y `Font Awesome`) por la política `Content-Security-Policy` cuando interviene el Service Worker (`ngsw-worker.js`).
2. Persistencia de productos eliminados o desactivados en el listado web, detalle de producto, carrito e historial tras su borrado en `catalogoplaxtilineas.com`.

---

## 1. Corrección de Content-Security-Policy (CSP), Fuentes e Iconos

### Diagnóstico
En navegadores donde el Service Worker de Angular (`ngsw-worker.js`) interceptaba las peticiones externas de fuentes e iconos (`safeFetch` mediante `fetch()`), las directivas `style-src` y `font-src` permitían `fonts.googleapis.com`, `fonts.gstatic.com` y `cdnjs.cloudflare.com`, pero **`connect-src` no incluía esos dominios** (ni `worker-src` permitía `blob:`). Como `fetch()` desde el Service Worker se rige por `connect-src`, el navegador rechazaba las descargas y los iconos se mostraban como texto plano (`arrow_back`, `mail`, `lock`, `shield`, etc.).

### Cambios aplicados
* **`frontend/public/.htaccess`:**
  * Se añadieron `https://fonts.googleapis.com`, `https://fonts.gstatic.com`, `https://cdnjs.cloudflare.com`, `https://*.googleusercontent.com` y `https://via.placeholder.com` a `connect-src`.
  * Se añadió `worker-src 'self' blob:`.
* **`frontend/src/index.html`:**
  * Preconexión explícita a `https://cdnjs.cloudflare.com`.
  * Carga directa y unificada de `Inter Tight`, `Material Symbols Rounded` (con ejes variables `opsz,wght,FILL,GRAD@20..48,300..700,0..1,-50..200&display=block`), `Montserrat` y `Mulish`, evitando `@import` dispersos y el atributo `media="print"` diferido.
* **Limpieza de `@import` redundantes:** Eliminados de `app.component.css`, `contacto-asistente.component.css` y `search-component.css`.
* **Migración automática de clientes con Service Worker viejo:**
  * `app.config.ts`: Registro actualizado a `ngsw-worker.js?v=2`.
  * `main.ts`: Si detecta un controlador anterior (`/ngsw-worker.js`), lo desregistra automáticamente una sola vez (`sessionStorage['plx_sw_csp_v2']`) y recarga para aplicar la nueva política limpia.

---

## 2. Sincronización del Catálogo y Purga de Productos Eliminados

### Diagnóstico
* `CatalogoService` hidrataba desde `localStorage`/`sessionStorage` (`plaxti_catalogo_cache_v3`) con TTL de 5 minutos y no revalidaba al recargar página si no había expirado.
* El polling cada 60s (`/inventario/cambios`) solo reporta cambios de stock, no eliminaciones.
* Sin *cache-buster* HTTP en el `GET` externo ni filtro defensivo de estados inactivos (`deleted_at`, `active`, `is_active`, `available`, `status`).
* `CartService` y `ProductSelectService` conservaban productos eliminados en `localStorage`/`sessionStorage`.

### Cambios aplicados

#### Frontend (`Plaxtilineas/frontend`)
* **`CatalogoService` (`src/app/services/catalogo.service.ts`):**
  * **Stale-While-Revalidate en cada carga de sesión:** Hidrata al instante desde caché local, pero `revalidadoEnSesion` obliga a ejecutar una recarga silenciosa contra la API en la primera lectura de cada carga/recarga (`F5`).
  * **TTL reducido a 1 minuto (`CACHE_TTL_MS = 60_000`)** y método `refrescarSiNecesario(maxAgeMs = 15_000)` al navegar a las vistas de catálogo y detalle.
  * **Anti-caché HTTP sin preflight CORS:** Se agrega `?_=${Date.now()}` a `/productos/categoria/...` y `/categorias`.
  * **Filtro de activos (`estaProductoActivo`):** Descarta productos con `deleted_at`, `active: false/0`, `is_active: false/0`, `available: false/0` o estados `inactive`, `inactivo`, `deleted`, `eliminado`, `archived`, `archivado`, `draft`.
  * **Actualización incluso si queda vacío (`if (ok)`)** y exposición de `esCatalogoSincronizado()` para distinguir entre hidratación local y respuesta confirmada del servidor.
* **`CartService` (`src/app/services/cart.service.ts`):**
  * Cuando `esCatalogoSincronizado()` es `true`, purga automáticamente del carrito cualquier ítem cuyo `producto_id` ya no exista en el catálogo oficial y sincroniza con `/api/carrito/sync` si hay sesión activa.
* **`ProductSelectService` (`src/app/services/product-select.service.ts`):**
  * Purga automáticamente productos eliminados de `historialProductos` (`sessionStorage`) y de `productoSeleccionado$`.
* **`ProductListComponent` (`product-list.component.ts`):**
  * Llama a `refrescarSiNecesario()` al iniciar y unifica la escucha de catálogo + `queryParams` mediante `combineLatest` con `takeUntil(this.destroy$)` para actualizar el listado en caliente sin fugas de suscripción.
* **`DescriptionProductoSelect` (`description-producto-select.ts`):**
  * Revalida al entrar y muestra estado *"Producto no encontrado"* si tras sincronizar con el servidor el producto ya fue eliminado.

#### Backend (`Plaxtilineas/backend-laravel`)
* **`CatalogoApiService` (`app/Services/Catalogo/CatalogoApiService.php`):**
  * Reduce caché de `getProductos()` a **1 minuto** y de `getProducto()` a **30 segundos** (`verificarStockYPrecio()` sigue forzando `$fresh = true`).
  * Envía `Cache-Control: no-cache` y parámetro `_` en `getProductos()`.
  * Aplica `estaProductoActivo()` en `getProductos()`, `getProducto()` y `verificarStockYPrecio()`.
