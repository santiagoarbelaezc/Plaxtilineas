import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable } from 'rxjs';
import { ProductoMenu } from '../models/productoMenu.model';
import { CatalogoService } from './catalogo.service';

@Injectable({
  providedIn: 'root'
})
export class ProductSelectService {
  private productoSeleccionadoSubject = new BehaviorSubject<ProductoMenu | null>(null);
  private historialProductosSubject = new BehaviorSubject<ProductoMenu[]>([]);
  
  productoSeleccionado$: Observable<ProductoMenu | null> = 
    this.productoSeleccionadoSubject.asObservable();
  
  historialProductos$: Observable<ProductoMenu[]> = 
    this.historialProductosSubject.asObservable();

  constructor(private router: Router, private catalogoService: CatalogoService) {
    // Restaurar historial al iniciar
    this.restaurarHistorial();

    // Purgar del historial y selección cualquier producto eliminado del catálogo oficial
    this.catalogoService.productos$.subscribe(productos => {
      if (!this.catalogoService.esCatalogoSincronizado()) {
        return;
      }
      const idsActivos = new Set(productos.map(p => Number(p.id)));
      const historialActual = this.historialProductosSubject.value;
      const historialFiltrado = historialActual.filter(p => idsActivos.has(Number(p.id)));

      if (historialFiltrado.length !== historialActual.length) {
        this.historialProductosSubject.next(historialFiltrado);
        try {
          if (typeof sessionStorage !== 'undefined') {
            sessionStorage.setItem('historialProductos', JSON.stringify(historialFiltrado));
          }
        } catch {}
      }

      const seleccionado = this.productoSeleccionadoSubject.value;
      if (seleccionado && !idsActivos.has(Number(seleccionado.id))) {
        this.productoSeleccionadoSubject.next(null);
      }
    });
  }

  private tienePrecioValido(producto: ProductoMenu | null | undefined): boolean {
    if (!producto) return false;
    const precio = Number(producto.precio ?? 0);
    return Number.isFinite(precio) && precio > 0;
  }

  /**
   * Navegar a la página de detalles del producto (solo si tiene precio > 0)
   */
  verDetallesProducto(producto: ProductoMenu): void {
    if (!this.tienePrecioValido(producto)) {
      return;
    }

    this.productoSeleccionadoSubject.next(producto);
    this.agregarAlHistorial(producto);
    
    const slug = producto.nombre ? producto.nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, "").replace(/[^\w\s-]/g, '').replace(/[\s_-]+/g, '-').replace(/^-+|-+$/g, '') : '';
    const urlParam = slug ? `${producto.id}-${slug}` : producto.id;
    
    this.router.navigate(['/producto', urlParam], {
      state: { producto: producto }
    });
  }

  /**
   * Seleccionar producto (para casos donde no se navega inmediatamente)
   */
  seleccionarProducto(producto: ProductoMenu): void {
    if (!this.tienePrecioValido(producto)) {
      return;
    }
    this.productoSeleccionadoSubject.next(producto);
    this.agregarAlHistorial(producto);
  }

  /**
   * Agregar producto al historial
   */
  private agregarAlHistorial(producto: ProductoMenu): void {
    if (!this.tienePrecioValido(producto)) {
      return;
    }

    const historialActual = this.historialProductosSubject.value.filter(p => this.tienePrecioValido(p));
    
    // Filtrar para evitar duplicados
    const nuevoHistorial = historialActual.filter(p => p.id !== producto.id);
    
    // Agregar al inicio del historial
    nuevoHistorial.unshift(producto);
    
    // Mantener solo los últimos 10 productos
    const historialLimitado = nuevoHistorial.slice(0, 10);
    
    this.historialProductosSubject.next(historialLimitado);
    
    // Guardar en sessionStorage
    sessionStorage.setItem('historialProductos', JSON.stringify(historialLimitado));
  }

  /**
   * Obtener producto por ID
   */
  obtenerProductoPorId(id: number, productosDisponibles: ProductoMenu[]): ProductoMenu | undefined {
    return productosDisponibles.find(producto => producto.id === id);
  }

  /**
   * Obtener producto actualmente seleccionado
   */
  getProductoSeleccionado(): ProductoMenu | null {
    return this.productoSeleccionadoSubject.value;
  }

  /**
   * Limpiar selección
   */
  limpiarSeleccion(): void {
    this.productoSeleccionadoSubject.next(null);
  }

  /**
   * Restaurar historial desde sessionStorage (descartando productos sin precio)
   */
  restaurarHistorial(): void {
    const historialGuardado = sessionStorage.getItem('historialProductos');
    if (historialGuardado) {
      try {
        const historial = (JSON.parse(historialGuardado) as ProductoMenu[]).filter(p =>
          this.tienePrecioValido(p)
        );
        this.historialProductosSubject.next(historial);
      } catch (error) {
        console.error('Error al restaurar historial:', error);
        sessionStorage.removeItem('historialProductos');
      }
    }
  }

  /**
   * Obtener historial completo
   */
  getHistorial(): ProductoMenu[] {
    return this.historialProductosSubject.value;
  }
}