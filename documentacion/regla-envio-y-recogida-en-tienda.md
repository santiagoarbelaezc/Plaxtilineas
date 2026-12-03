# Regla de Negocio: Compra Mínima Unificada (\$50.000 COP) — Envío a Domicilio y Recogida en Tienda

## 1. Resumen de la regla vigente

| Modalidad (`tipo_entrega`) | Compra mínima (subtotal) | Costo de envío | Evidencia de entrega (Admin) |
| :--- | :--- | :--- | :--- |
| **`domicilio`** (Envío a domicilio) | **\$50.000 COP** (en el Quindío) | **\$10.000 COP** | Obligatoria (foto en Cloudinary) |
| **`recogida_tienda`** (Recoger en tienda) | **\$50.000 COP** | **\$0 COP (Gratis)** | Obligatoria (foto en Cloudinary) |

* **Sede de recogida:** Plaxtilineas — Sede Principal (`Cra. 19 #19-35, Armenia, Quindío`).
* **Horario de atención:** Lunes a Viernes 8:00 a.m. - 6:00 p.m. · Sábados 8:00 a.m. - 2:00 p.m.
* Todos los parámetros son configurables en `backend-laravel/config/business.php` mediante las variables:
  * `COSTO_ENVIO_COP` (`10000.0`)
  * `ENVIO_COMPRA_MINIMA_COP` (`50000.0`)
  * `RECOGIDA_COMPRA_MINIMA_COP` (`50000.0`)
  * `TIENDA_NOMBRE`, `TIENDA_DIRECCION`, `TIENDA_CIUDAD`, `TIENDA_DEPARTAMENTO`, `TIENDA_HORARIO`.

---

## 2. Arquitectura e Implementación

### Backend (`Plaxtilineas/backend-laravel`)
* **Migración:** `2026_11_26_000003_add_tipo_entrega_to_pedidos_table.php` agrega `pedidos.tipo_entrega` (`default('domicilio')`, retrocompatible con pedidos históricos).
* **Enum:** `App\Enums\TipoEntrega` (`domicilio`, `recogida_tienda`).
* **Endpoint de reglas:** `GET /api/pedidos/reglas-envio` en `PedidoController::reglasEnvio()` retorna:
  * `compra_minima_general` (`50000`)
  * `compra_minima_domicilio` (`50000`)
  * `compra_minima_recogida` (`50000`)
  * `costo_envio` (`10000`)
  * `tienda` (nombre, dirección, ciudad, departamento y horario).
* **Validación Servidor-a-Servidor (`CrearDraftPedidoAction`):**
  * Calcula el subtotal real directamente contra el catálogo oficial (`CatalogoApiService::verificarStockYPrecio`).
  * Si `tipo_entrega === 'recogida_tienda'` y `subtotal < compra_minima_recogida` (\$50.000), rechaza con HTTP `422` en `tipo_entrega`.
  * Si `tipo_entrega === 'domicilio'` y `subtotal < compra_minima_domicilio` (\$50.000), rechaza con HTTP `422` en `tipo_entrega`.
  * En `recogida_tienda` fuerza `costo_envio = 0`, usa automáticamente la dirección de la sede principal y firma el total exacto para Wompi.
* **Panel Admin y Correos:**
  * En `recogida_tienda` no se exige transportadora/guía ni se auto-promueve a `en_camino`; al marcar como **Entregado**, la evidencia fotográfica sigue siendo **obligatoria**.
  * `PagoConfirmadoMailable` muestra `Envío: $0 COP (Recogida en tienda)` junto con dirección y horario de la sede.
* **Pruebas Pest:** Cubierto en `tests/Feature/Pedidos/CrearDraftPedidoTest.php` y `tests/Feature/Pedidos/AuditoriaEntregaYWompiTest.php` (bordes `49.999` rechazados con `422` y `50.000` aceptados en ambas modalidades).

### Frontend (`Plaxtilineas/frontend`)
* **Servicio de carrito (`CartService`):** Define `COMPRA_MINIMA_DOMICILIO = 50_000`, `COMPRA_MINIMA_RECOGIDA = 50_000` y `COSTO_ENVIO_DOMICILIO = 10_000`.
* **Carrito (`/carrito` — `CartSummaryComponent`) y paneles rápidos (`CartDrawerComponent`, `MobileCartComponent`, `SocialButtonsComponent`):**
  * Muestran el aviso superior de compra mínima de **\$50.000 COP** para envío a domicilio en el Quindío o recogida gratis en Armenia, indicando el monto faltante en tiempo real.
  * Deshabilitan el botón **Proceder al pago** cuando `subtotal < compraMinimaRecogida`.
* **Checkout (`/pago` — `PagoComponent`):**
  * Consume `PedidoService.obtenerReglasEnvio()` para sincronizar los montos con el backend.
  * Deshabilita ambas tarjetas (*Envío a domicilio (Quindío)* y *Recoger en tienda*) y el botón principal de pago si el subtotal es menor a **\$50.000 COP**, mostrando un aviso de monto faltante y enlace directo al catálogo.
  * Indica de forma explícita en el detalle de ítems, el desglose de totales, el botón de pago y el modal de *Términos de la Transacción* que los productos ya tienen el **IVA incluido**.
* **Inicio, Catálogo y Barra Superior (`EnvioBannerComponent`, `DescriptionProductoSelect`, `NavbarComponent`):**
  * Banner en Home sincronizado dinámicamente con `/api/pedidos/reglas-envio` anunciando compra mínima desde **\$50.000 COP** con envíos a domicilio en el Quindío (\$10.000) o recogida gratis en Armenia (\$0).
  * Barra superior (`topbar-promo`) y ficha de producto (`DescriptionProductoSelect`) actualizadas especificando cobertura de envío en el Quindío.
