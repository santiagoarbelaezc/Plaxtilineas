import { Component, OnInit, OnDestroy, inject, computed, signal } from '@angular/core';
import { Router, NavigationEnd, RouterModule } from '@angular/router';
import { CommonModule } from '@angular/common';
import { CartService } from '../../services/cart.service';
import { AuthService } from '../../services/auth.service';
import { toSignal } from '@angular/core/rxjs-interop';

@Component({
  selector: 'app-mobile-cart',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <style>
      .mobile-cart-container {
        display: flex !important;
        position: fixed;
        inset: 0;
        height: 100dvh;
        width: 100%;
        background-color: #f4f5f7 !important;
        z-index: 100010 !important;
        flex-direction: column;
        padding-top: env(safe-area-inset-top, 0px);
        font-family: 'Mulish', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif !important;
        overflow: hidden;
      }
      @media (min-width: 768px) {
        .mobile-cart-container {
          display: none !important;
        }
      }
      .mc-accent-bar {
        height: 3px;
        width: 100%;
        flex-shrink: 0;
        background: linear-gradient(90deg, #379045 0%, #4ade80 100%);
      }
      .mc-header {
        background: #ffffff;
        border-bottom: 1.5px solid #e4e4e7;
        padding: 12px 16px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-shrink: 0;
      }
      .mc-back-btn {
        width: 40px;
        height: 40px;
        border-radius: 11px;
        background: #f4f5f7;
        border: 1.5px solid #e4e4e7;
        color: #09090b;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        cursor: pointer;
        transition: background-color 0.15s ease;
      }
      .mc-back-btn:active {
        background: #e4e4e7;
      }
      .mc-header-center {
        flex: 1;
        min-width: 0;
        text-align: center;
      }
      .mc-kicker {
        display: block;
        font-family: 'Montserrat', sans-serif;
        font-size: 0.62rem;
        font-weight: 800;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: #379045;
        margin-bottom: 2px;
      }
      .mc-title-row {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 7px;
      }
      .mc-title {
        font-family: 'Montserrat', sans-serif;
        font-size: 1.05rem;
        font-weight: 800;
        color: #09090b;
        margin: 0;
        letter-spacing: -0.02em;
      }
      .mc-count-pill {
        padding: 2px 8px;
        border-radius: 999px;
        background: #eaf4ec;
        border: 1px solid rgba(55, 144, 69, 0.25);
        color: #2c7337;
        font-family: 'Montserrat', sans-serif;
        font-size: 0.68rem;
        font-weight: 800;
      }
      .mc-clear-btn {
        min-height: 36px;
        padding: 6px 10px;
        border-radius: 9px;
        background: #fef2f2;
        border: 1px solid #fecaca;
        color: #dc2626;
        font-family: 'Montserrat', sans-serif;
        font-size: 0.68rem;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        cursor: pointer;
        flex-shrink: 0;
      }
      .mc-clear-spacer {
        width: 40px;
        flex-shrink: 0;
      }
      .mc-min-banner {
        background: #ffffff;
        border-bottom: 1px solid #e4e4e7;
        padding: 10px 16px 12px;
        flex-shrink: 0;
      }
      .mc-min-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 0.78rem;
        line-height: 1.35;
        color: #383838;
        margin-bottom: 7px;
      }
      .mc-min-top strong {
        color: #09090b;
      }
      .mc-min-badge {
        font-family: 'Montserrat', sans-serif;
        font-size: 0.66rem;
        font-weight: 800;
        padding: 3px 8px;
        border-radius: 999px;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .mc-min-badge.is-pending {
        background: #fffbeb;
        border: 1px solid #fde68a;
        color: #b45309;
      }
      .mc-min-badge.is-ready {
        background: #eaf4ec;
        border: 1px solid #bbf7d0;
        color: #2c7337;
      }
      .mc-progress-track {
        width: 100%;
        height: 6px;
        border-radius: 999px;
        background: #e4e4e7;
        overflow: hidden;
      }
      .mc-progress-fill {
        height: 100%;
        border-radius: 999px;
        background: linear-gradient(90deg, #d97706 0%, #f59e0b 100%);
        transition: width 0.35s ease, background 0.35s ease;
      }
      .mc-progress-fill.is-ready {
        background: linear-gradient(90deg, #379045 0%, #4ade80 100%);
      }
      .mc-body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        padding: 14px 14px 18px;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .mc-item-card {
        background: #ffffff;
        border: 1.5px solid #e4e4e7;
        border-radius: 16px;
        padding: 13px;
        display: flex;
        flex-direction: column;
        gap: 11px;
        box-shadow: 0 2px 8px -4px rgba(9, 9, 11, 0.06);
      }
      .mc-item-top {
        display: flex;
        align-items: flex-start;
        gap: 12px;
      }
      .mc-item-thumb {
        width: 72px;
        height: 72px;
        border-radius: 12px;
        background: #f8f9fa;
        border: 1px solid #e4e4e7;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        overflow: hidden;
        padding: 4px;
      }
      .mc-item-thumb img {
        width: 100%;
        height: 100%;
        object-fit: contain;
      }
      .mc-item-info {
        flex: 1;
        min-width: 0;
      }
      .mc-item-name {
        font-family: 'Montserrat', sans-serif;
        font-size: 0.88rem;
        font-weight: 700;
        color: #09090b;
        margin: 0 0 4px 0;
        line-height: 1.3;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .mc-item-meta {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
        margin-bottom: 5px;
      }
      .mc-variant-pill {
        font-size: 0.7rem;
        font-weight: 700;
        color: #52525b;
        background: #f4f5f7;
        border: 1px solid #e4e4e7;
        border-radius: 6px;
        padding: 2px 7px;
      }
      .mc-stock-text {
        font-size: 0.7rem;
        font-weight: 700;
        color: #379045;
      }
      .mc-stock-text.is-low {
        color: #b45309;
      }
      .mc-stock-text.is-out {
        color: #dc2626;
      }
      .mc-unit-price {
        font-size: 0.76rem;
        color: #71717a;
      }
      .mc-unit-price strong {
        color: #383838;
        font-weight: 700;
      }
      .mc-remove-btn {
        width: 32px;
        height: 32px;
        border-radius: 9px;
        background: #f8f9fa;
        border: 1px solid #e4e4e7;
        color: #71717a;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        cursor: pointer;
      }
      .mc-remove-btn:active {
        background: #fef2f2;
        border-color: #fecaca;
        color: #dc2626;
      }
      .mc-item-bottom {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding-top: 10px;
        border-top: 1px solid #f1f5f9;
      }
      .mc-stepper {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        background: #f4f5f7;
        border: 1.5px solid #e4e4e7;
        border-radius: 10px;
        padding: 3px;
      }
      .mc-step-btn {
        width: 32px;
        height: 32px;
        border-radius: 8px;
        background: #ffffff;
        border: 1px solid #e4e4e7;
        color: #09090b;
        font-family: 'Montserrat', sans-serif;
        font-size: 1rem;
        font-weight: 800;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }
      .mc-step-btn:disabled {
        opacity: 0.35;
        cursor: not-allowed;
      }
      .mc-step-val {
        min-width: 28px;
        text-align: center;
        font-family: 'Montserrat', sans-serif;
        font-size: 0.86rem;
        font-weight: 800;
        color: #09090b;
      }
      .mc-item-subtotal {
        text-align: right;
      }
      .mc-item-subtotal-label {
        display: block;
        font-size: 0.66rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: #71717a;
      }
      .mc-item-subtotal-val {
        font-family: 'Montserrat', sans-serif;
        font-size: 1rem;
        font-weight: 800;
        color: #09090b;
      }
      .mc-footer {
        flex-shrink: 0;
        background: #ffffff;
        border-top: 1.5px solid #e4e4e7;
        padding: 14px 16px calc(14px + env(safe-area-inset-bottom, 0px));
        box-shadow: 0 -10px 30px -12px rgba(9, 9, 11, 0.14);
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .mc-summary-row {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 12px;
      }
      .mc-total-label-col {
        display: flex;
        flex-direction: column;
      }
      .mc-total-kicker {
        font-family: 'Montserrat', sans-serif;
        font-size: 0.7rem;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        color: #52525b;
      }
      .mc-iva-note {
        font-size: 0.72rem;
        color: #379045;
        font-weight: 700;
      }
      .mc-total-amount {
        font-family: 'Montserrat', sans-serif;
        font-size: 1.42rem;
        font-weight: 800;
        color: #09090b;
        letter-spacing: -0.025em;
      }
      .mc-cta-btn {
        width: 100%;
        min-height: 48px;
        border-radius: 12px;
        background: #09090b;
        border: 2px solid #09090b;
        color: #ffffff;
        font-family: 'Montserrat', sans-serif;
        font-size: 0.84rem;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        cursor: pointer;
        box-shadow: 0 10px 22px -10px rgba(9, 9, 11, 0.45);
        transition: background-color 0.2s ease, border-color 0.2s ease;
      }
      .mc-cta-btn.is-ready {
        background: #379045;
        border-color: #379045;
        box-shadow: 0 10px 22px -10px rgba(55, 144, 69, 0.55);
      }
      .mc-cta-btn:disabled {
        opacity: 0.45;
        cursor: not-allowed;
        box-shadow: none;
      }
      .mc-modal-overlay {
        position: fixed;
        inset: 0;
        background: rgba(9, 9, 11, 0.65);
        backdrop-filter: blur(6px);
        -webkit-backdrop-filter: blur(6px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 18px;
        z-index: 100020;
      }
      .mc-modal-card {
        width: 100%;
        max-width: 360px;
        background: #ffffff;
        border: 1.5px solid #e4e4e7;
        border-radius: 18px;
        padding: 24px 20px 20px;
        text-align: center;
        box-shadow: 0 24px 56px rgba(9, 9, 11, 0.32);
        position: relative;
        overflow: hidden;
      }
      .mc-modal-card::before {
        content: '';
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 4px;
        background: linear-gradient(90deg, #dc2626 0%, #f87171 100%);
      }
      .mc-modal-title {
        font-family: 'Montserrat', sans-serif;
        font-size: 1.15rem;
        font-weight: 800;
        color: #09090b;
        margin: 0 0 8px 0;
      }
      .mc-modal-desc {
        font-size: 0.88rem;
        color: #5e5e5e;
        line-height: 1.45;
        margin: 0 0 18px 0;
      }
      .mc-modal-actions {
        display: flex;
        flex-direction: column-reverse;
        gap: 8px;
      }
      .mc-modal-cancel {
        width: 100%;
        min-height: 44px;
        border-radius: 10px;
        background: #f4f5f7;
        border: 1.5px solid #e4e4e7;
        color: #383838;
        font-family: 'Montserrat', sans-serif;
        font-size: 0.8rem;
        font-weight: 700;
        text-transform: uppercase;
        cursor: pointer;
      }
      .mc-modal-danger {
        width: 100%;
        min-height: 44px;
        border-radius: 10px;
        background: #dc2626;
        border: 1.5px solid #dc2626;
        color: #ffffff;
        font-family: 'Montserrat', sans-serif;
        font-size: 0.8rem;
        font-weight: 800;
        text-transform: uppercase;
        cursor: pointer;
      }
      .animate-slide-in {
        animation: slideIn 0.28s cubic-bezier(0.22, 1, 0.36, 1) forwards;
      }
      @keyframes slideIn {
        from { transform: translateX(100%); }
        to { transform: translateX(0); }
      }
    </style>

    @if (isOpen && isAllowedRoute) {
      <div class="mobile-cart-container animate-slide-in" role="dialog" aria-modal="true" aria-label="Mi Carrito">

        <!-- Línea Superior Esmeralda Plaxtilineas -->
        <div class="mc-accent-bar"></div>

        <!-- Header Editorial Limpio -->
        <header class="mc-header">
          <button type="button" (click)="closeCart()" class="mc-back-btn" aria-label="Cerrar carrito">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <line x1="19" y1="12" x2="5" y2="12"></line>
              <polyline points="12 19 5 12 12 5"></polyline>
            </svg>
          </button>

          <div class="mc-header-center">
            <span class="mc-kicker">Mi Compra &bull; Plaxtilineas</span>
            <div class="mc-title-row">
              <h2 class="mc-title">Mi Carrito</h2>
              @if (totalCount() > 0) {
                <span class="mc-count-pill">{{ totalCount() }} {{ totalCount() === 1 ? 'ítem' : 'ítems' }}</span>
              }
            </div>
          </div>

          @if (items().length > 0) {
            <button type="button" (click)="openClearModal()" class="mc-clear-btn">
              Vaciar
            </button>
          } @else {
            <div class="mc-clear-spacer"></div>
          }
        </header>

        <!-- Barra de Progreso Compra Mínima ($50.000 COP) -->
        @if (items().length > 0) {
          <div class="mc-min-banner">
            <div class="mc-min-top">
              @if (totalPrice() < compraMinimaRecogida) {
                <span>
                  Te faltan <strong>{{ formatearPrecio(faltanteCompraMinima()) }}</strong> para compra mínima (Quindío / Armenia)
                </span>
                <span class="mc-min-badge is-pending">Mín. {{ formatearPrecio(compraMinimaRecogida) }}</span>
              } @else {
                <span>
                  <strong>¡Listo!</strong> Envío en el Quindío ($10.000) o recogida gratis en Armenia
                </span>
                <span class="mc-min-badge is-ready">✓ Habilitado</span>
              }
            </div>
            <div class="mc-progress-track">
              <div
                class="mc-progress-fill"
                [class.is-ready]="totalPrice() >= compraMinimaRecogida"
                [style.width.%]="progresoCompraMinima()">
              </div>
            </div>
          </div>
        }

        <!-- Cuerpo / Lista de Productos -->
        <div class="mc-body">
          @if (items().length === 0) {
            <div class="flex flex-col items-center justify-center h-[60vh] text-center px-6">
              <div class="w-20 h-20 bg-white rounded-2xl shadow-sm flex items-center justify-center mb-6 border border-gray-200">
                <svg xmlns="http://www.w3.org/2000/svg" width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" class="text-gray-400">
                  <circle cx="9" cy="21" r="1"></circle>
                  <circle cx="20" cy="21" r="1"></circle>
                  <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
                </svg>
              </div>
              @if (!isLoggedIn()) {
                <h3 class="text-lg font-bold text-gray-900 mb-2">Inicia sesión para comprar</h3>
                <p class="text-sm text-gray-500 max-w-xs mb-6">Ingresa con tu cuenta o regístrate para agregar productos al carrito y reservar stock.</p>
                <div class="flex flex-col gap-3 w-full max-w-xs">
                  <button (click)="goToLogin()" class="w-full py-3.5 rounded-xl bg-[#379045] text-white font-extrabold text-sm uppercase tracking-wider shadow-md active:scale-[0.98] transition-all">
                    Iniciar Sesión
                  </button>
                  <button (click)="goToRegister()" class="w-full py-3.5 rounded-xl bg-white text-gray-900 border border-gray-300 font-bold text-sm uppercase tracking-wider shadow-sm active:scale-[0.98] transition-all">
                    Crear una Cuenta
                  </button>
                </div>
              } @else {
                <h3 class="text-lg font-bold text-gray-900 mb-2">Tu carrito está vacío</h3>
                <p class="text-sm text-gray-500 max-w-xs mb-6">Agrega los mejores productos plásticos, espumas y empaques de nuestro catálogo.</p>
                <button (click)="closeCart()" routerLink="/productos" class="w-full max-w-xs py-3.5 rounded-xl bg-[#379045] text-white font-extrabold text-sm uppercase tracking-wider shadow-md active:scale-[0.98] transition-all">
                  Explorar Catálogo
                </button>
              }
            </div>
          } @else {
            @for (item of items(); track item.id) {
              <article class="mc-item-card">
                <div class="mc-item-top">
                  <div class="mc-item-thumb">
                    @if (item.producto.imagen_url) {
                      <img [src]="item.producto.imagen_url" [alt]="item.producto.nombre">
                    } @else {
                      <svg class="text-gray-300" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24">
                        <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                        <circle cx="8.5" cy="8.5" r="1.5"></circle>
                        <polyline points="21 15 16 10 5 21"></polyline>
                      </svg>
                    }
                  </div>

                  <div class="mc-item-info">
                    <h4 class="mc-item-name">{{ item.producto.nombre }}</h4>
                    <div class="mc-item-meta">
                      <span class="mc-variant-pill">{{ item.variante?.nombre || item.producto.subcategoria || 'Estándar' }}</span>
                      @if (getDisponible(item) !== null) {
                        <span
                          class="mc-stock-text"
                          [class.is-low]="getDisponible(item)! > 0 && getDisponible(item)! <= 5"
                          [class.is-out]="getDisponible(item)! <= 0">
                          {{ getDisponible(item)! > 0 ? getDisponible(item) + ' disponibles' : 'Máx. en stock' }}
                        </span>
                      }
                    </div>
                    <div class="mc-unit-price">
                      Unitario: <strong>{{ formatearPrecio(item.precioUnitario) }}</strong>
                    </div>
                  </div>

                  <button type="button" (click)="removeItem(item.id)" class="mc-remove-btn" aria-label="Eliminar producto">
                    <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                      <polyline points="3 6 5 6 21 6"></polyline>
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                    </svg>
                  </button>
                </div>

                <div class="mc-item-bottom">
                  <div class="mc-stepper">
                    <button
                      type="button"
                      (click)="decreaseQuantity(item.id, item.cantidad)"
                      [disabled]="item.cantidad <= 1"
                      class="mc-step-btn"
                      aria-label="Disminuir cantidad">−</button>
                    <span class="mc-step-val">{{ item.cantidad }}</span>
                    <button
                      type="button"
                      (click)="increaseQuantity(item.id, item.cantidad)"
                      [disabled]="isAtMaxStock(item)"
                      class="mc-step-btn"
                      aria-label="Aumentar cantidad">+</button>
                  </div>

                  <div class="mc-item-subtotal">
                    <span class="mc-item-subtotal-label">Subtotal</span>
                    <span class="mc-item-subtotal-val">{{ formatearPrecio(item.precioUnitario * item.cantidad) }}</span>
                  </div>
                </div>
              </article>
            }
          }
        </div>

        <!-- Footer Fijo Visible Siempre (Dentro del Flex 100dvh, sobre el bottom nav) -->
        @if (items().length > 0) {
          <footer class="mc-footer">
            <div class="mc-summary-row">
              <div class="mc-total-label-col">
                <span class="mc-total-kicker">Subtotal carrito</span>
                <span class="mc-iva-note">IVA ya incluido en productos</span>
              </div>
              <span class="mc-total-amount">{{ formatearPrecio(totalPrice()) }}</span>
            </div>

            <button
              type="button"
              [disabled]="items().length === 0"
              routerLink="/carrito"
              (click)="closeCart()"
              class="mc-cta-btn"
              [class.is-ready]="totalPrice() >= compraMinimaRecogida">
              <span>{{ totalPrice() < compraMinimaRecogida ? 'Ver carrito (mín. ' + formatearPrecio(compraMinimaRecogida) + ')' : 'Finalizar Pedido' }}</span>
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <line x1="5" y1="12" x2="19" y2="12"></line>
                <polyline points="12 5 19 12 12 19"></polyline>
              </svg>
            </button>
          </footer>
        }

        <!-- Modal Confirmación Vaciar Carrito -->
        @if (showClearModal()) {
          <div class="mc-modal-overlay" (click)="closeClearModal()">
            <div class="mc-modal-card" (click)="$event.stopPropagation()">
              <h3 class="mc-modal-title">¿Vaciar tu carrito?</h3>
              <p class="mc-modal-desc">Se eliminarán todos los productos seleccionados de tu carrito actual.</p>
              <div class="mc-modal-actions">
                <button type="button" class="mc-modal-cancel" (click)="closeClearModal()">Cancelar</button>
                <button type="button" class="mc-modal-danger" (click)="confirmClearCart()">Sí, vaciar carrito</button>
              </div>
            </div>
          </div>
        }
      </div>
    }
  `
})
export class MobileCartComponent implements OnInit, OnDestroy {
  isOpen = false;
  isAllowedRoute = true;
  showClearModal = signal(false);

  private router = inject(Router);
  private cartService = inject(CartService);
  private authService = inject(AuthService);
  private routerSub: any;
  private drawerSub: any;

  readonly compraMinimaDomicilio = CartService.COMPRA_MINIMA_DOMICILIO;
  readonly compraMinimaRecogida = CartService.COMPRA_MINIMA_RECOGIDA;

  items = toSignal(this.cartService.items$, { initialValue: [] });
  isLoggedIn = toSignal(this.authService.isLoggedIn, { initialValue: false });

  totalCount = computed(() => {
    return this.items().reduce((acc, item) => acc + item.cantidad, 0);
  });

  totalPrice = computed(() => {
    return this.items().reduce((acc, item) => acc + (item.precioUnitario * item.cantidad), 0);
  });

  faltanteCompraMinima = computed(() => {
    return Math.max(0, this.compraMinimaRecogida - this.totalPrice());
  });

  progresoCompraMinima = computed(() => {
    if (this.compraMinimaRecogida <= 0) return 100;
    return Math.min(100, Math.round((this.totalPrice() / this.compraMinimaRecogida) * 100));
  });

  ngOnInit() {
    this.checkRoute(this.router.url);
    this.routerSub = this.router.events.subscribe(event => {
      if (event instanceof NavigationEnd) {
        this.checkRoute(event.urlAfterRedirects);
      }
    });

    this.drawerSub = this.cartService.isOpenDrawer.subscribe(open => {
      this.isOpen = open;
      if (open && this.isAllowedRoute) {
        document.body.classList.add('mobile-cart-active');
      } else {
        document.body.classList.remove('mobile-cart-active');
      }
    });
  }

  private checkRoute(url: string) {
    this.isAllowedRoute = !url.includes('/admin') && !url.includes('/carrito');
    if (!this.isAllowedRoute) {
      this.closeCart();
    }
  }

  closeCart() {
    this.isOpen = false;
    this.showClearModal.set(false);
    document.body.classList.remove('mobile-cart-active');
    this.cartService.closeDrawer();
  }

  goToLogin() {
    const returnUrl = this.router.url || '/productos';
    this.closeCart();
    this.router.navigate(['/login'], { queryParams: { returnUrl } });
  }

  goToRegister() {
    const returnUrl = this.router.url || '/productos';
    this.closeCart();
    this.router.navigate(['/login'], { queryParams: { mode: 'register', returnUrl } });
  }

  increaseQuantity(id: string, current: number) {
    this.cartService.updateQuantity(id, current + 1);
  }

  isAtMaxStock(item: any): boolean {
    return this.cartService.isAtMaxStock(item);
  }

  getDisponible(item: any): number | null {
    return this.cartService.getDisponible(item);
  }

  decreaseQuantity(id: string, current: number) {
    if (current > 1) {
      this.cartService.updateQuantity(id, current - 1);
    }
  }

  removeItem(id: string) {
    this.cartService.removeFromCart(id);
  }

  openClearModal() {
    this.showClearModal.set(true);
  }

  closeClearModal() {
    this.showClearModal.set(false);
  }

  confirmClearCart() {
    this.cartService.clearCart();
    this.showClearModal.set(false);
  }

  formatearPrecio(precio: number): string {
    if (precio === null || precio === undefined) return '$ 0';
    const precioEntero = Math.round(precio);
    const precioFormateado = precioEntero.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return `$ ${precioFormateado}`;
  }

  ngOnDestroy() {
    document.body.classList.remove('mobile-cart-active');
    if (this.routerSub) this.routerSub.unsubscribe();
    if (this.drawerSub) this.drawerSub.unsubscribe();
  }
}
