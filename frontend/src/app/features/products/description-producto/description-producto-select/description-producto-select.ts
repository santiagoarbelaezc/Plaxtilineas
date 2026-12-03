// description-producto-select.component.ts
import { Component, OnInit, OnDestroy, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Subscription } from 'rxjs';
import { ProductoMenu } from '../../../../models/productoMenu.model';
import { Variante } from '../../../../models/variante.model';
import { ProductSelectService } from '../../../../services/product-select.service';
import { ProductosService } from '../../../../services/productos.service';
import { VariantesService } from '../../../../services/variantes.service';
import { MenuStateService } from '../../../../services/menu-state.service';
import { CarouselSignalService } from '../../../../services/carousel-signal.service';
import { PrecioCantidadService } from '../../../../services/precio-cantidad.service';
import { PrecioOfertaService } from '../../../../services/precio-oferta.service';
import { AddToCartBtnComponent } from '../../../../cart/add-to-cart-btn/add-to-cart-btn.component';
import { CartService } from '../../../../services/cart.service';
import { CatalogoService } from '../../../../services/catalogo.service';

@Component({
  selector: 'app-description-producto-select',
  standalone: true,
  imports: [CommonModule, RouterModule, AddToCartBtnComponent],
  templateUrl: './description-producto-select.html',
  styleUrls: ['./description-producto-select.css']
})
export class DescriptionProductoSelect implements OnInit, OnDestroy {
  producto: ProductoMenu | null = null;
  cargando = true;
  error = false;
  
  variantes: Variante[] = [];
  varianteSeleccionada: Variante | null = null;
  descripcionBase: string = '';
  productoBaseNombre: string = '';

  zoomX = 0;
  zoomY = 0;
  
  // Propiedades para cantidad y precio
  cantidadSeleccionada: number = 1;
  opcionesCantidad: number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  precioConCantidad: number = 0;
  
  // Propiedades para la galería de imágenes
  galeriaImagenes: { url: string; descripcion?: string; principal?: boolean }[] = [];
  imagenActivaIndex = 0;

  // Propiedades para el modal de imagen
  mostrarModalImagen = false;
  imagenModalUrl: string = '';
  
  // Propiedad para el modal de descripción y modales de información
  mostrarModalDescripcion = false;
  mostrarModalEntrega = false;
  mostrarModalStock = false;
  mostrarModalLegal = false;
  
  // Propiedad para el mensaje de enlace copiado
  enlaceCopiado = false;
  
  // Propiedad para el aviso periódico de carrito
  mostrarAvisoNotificacion = false;
  private intervalAviso: any;
  
  private subscriptions: Subscription[] = [];

  constructor(
    public productSelectService: ProductSelectService,
    private route: ActivatedRoute,
    private router: Router,
    private productosService: ProductosService,
    private variantesService: VariantesService,
    private menuStateService: MenuStateService,
    private carouselSignalService: CarouselSignalService,
    private precioCantidadService: PrecioCantidadService,
    public precioOfertaService: PrecioOfertaService,
    private cartService: CartService,
    private catalogoService: CatalogoService
  ) {}

  ngOnInit() {
    this.catalogoService.refrescarSiNecesario();
    // Escuchar cambios en los parámetros de la ruta
    this.subscriptions.push(
      this.route.params.subscribe(params => {
        const productId = parseInt(params['id'], 10);
        if (productId && !isNaN(productId)) {
          this.cargarProducto(productId);
        }
      })
    );

    // También escuchar producto seleccionado del servicio
    this.subscriptions.push(
      this.productSelectService.productoSeleccionado$.subscribe(
        (producto) => {
          if (producto && Number(producto.precio ?? 0) > 0) {
            this.producto = producto as any;
            this.procesarProducto();
            this.cargando = false;
            this.error = false;
            
            // 🚨 EMITIR SEÑAL cuando se selecciona un producto desde el servicio
            this.carouselSignalService.notificarProductoSeleccionado(producto.id);
          }
        }
      )
    );

    // Escuchar actualizaciones reactivas del catálogo en tiempo real (sin F5)
    this.subscriptions.push(
      this.productosService.obtenerProductos().subscribe(prods => {
        if (this.producto && prods) {
          const fresh = prods.find(p => Number(p.id) === Number(this.producto!.id));
          if (!fresh && this.catalogoService.esCatalogoSincronizado()) {
            this.producto = null;
            this.error = true;
            this.cargando = false;
            return;
          }
          if (fresh) {
            this.producto.stock = fresh.stock;
            this.producto.cantidad = fresh.stock ?? 0;
            if (Array.isArray(fresh.imagenes) && fresh.imagenes.length > 0) {
              const nuevasUrls = fresh.imagenes.map(img => img?.url?.trim()).filter(Boolean).join('|');
              const actualesUrls = (this.producto.imagenes ?? []).map(img => img?.url?.trim()).filter(Boolean).join('|');
              if (nuevasUrls !== actualesUrls || this.galeriaImagenes.length <= 1) {
                this.producto.imagenes = fresh.imagenes;
                this.construirGaleriaImagenes(true);
              }
            }
            if (this.variantes) {
              this.variantes.forEach(v => {
                v.stock = fresh.stock;
              });
            }
            if (this.varianteSeleccionada) {
              this.varianteSeleccionada.stock = fresh.stock;
            }
            const disponible = this.getStockRealDisponible();
            if (this.controlaStock() && this.cantidadSeleccionada > disponible) {
              this.cantidadSeleccionada = Math.max(this.producto?.minimo_compra || 1, disponible > 0 ? disponible : 1);
              this.actualizarPrecioConCantidad();
            }
          }
        }
      })
    );

    // Escuchar cambios en el carrito para revalidar la cantidad disponible en tiempo real
    this.subscriptions.push(
      this.cartService.items$.subscribe(() => {
        const disponible = this.getStockRealDisponible();
        if (this.controlaStock() && this.cantidadSeleccionada > disponible) {
          this.cantidadSeleccionada = Math.max(this.producto?.minimo_compra || 1, disponible > 0 ? disponible : 1);
          this.actualizarPrecioConCantidad();
        }
      })
    );

    // Restaurar historial
    this.productSelectService.restaurarHistorial();

    // Iniciar el ciclo de avisos periódicos
    this.iniciarCicloAvisos();

  }

  ngOnDestroy() {
    this.subscriptions.forEach(sub => sub.unsubscribe());
    if (this.intervalAviso) {
      clearInterval(this.intervalAviso);
    }
  }

  private iniciarCicloAvisos() {
    // Aparecer por primera vez a los 5 segundos
    setTimeout(() => {
      this.mostrarAvisoNotificacion = true;
      // Desaparecer tras 4 segundos
      setTimeout(() => this.mostrarAvisoNotificacion = false, 4000);
    }, 5000);

    // Repetir cada 12 segundos (4 visible + 8 oculto)
    this.intervalAviso = setInterval(() => {
      this.mostrarAvisoNotificacion = true;
      setTimeout(() => this.mostrarAvisoNotificacion = false, 4000);
    }, 12000);
  }

  private cargarProducto(id: number) {
    this.cargando = true;
    this.error = false;
    
    // 1. Intentar obtener el producto del estado de navegación (solo si tiene precio > 0)
    const navigation = this.router.getCurrentNavigation();
    const stateProd = navigation?.extras.state?.['producto'] as ProductoMenu | undefined;
    if (stateProd && Number(stateProd.precio ?? 0) > 0) {
      this.producto = stateProd;
      this.procesarProducto();
      this.cargando = false;
      
      // 🚨 EMITIR SEÑAL cuando se carga un producto desde el estado de navegación
      this.carouselSignalService.notificarProductoSeleccionado(this.producto.id);
      return;
    }
    
    // 2. Usar el servicio ProductosService para obtener el producto (ya filtrado con precio > 0)
    this.productosService.obtenerProductoPorId(id).subscribe({
      next: (productoData) => {
        if (productoData && Number(productoData.precio ?? 0) > 0) {
          // Convertir ProductoEditable a ProductoMenu
          const productoConvertido: ProductoMenu = this.convertirProductoEditableAMenu(productoData);
          
          this.producto = productoConvertido;
          this.procesarProducto();
          
          this.productSelectService.seleccionarProducto(this.producto);
          
          // 🚨 EMITIR SEÑAL después de seleccionar el producto
          this.carouselSignalService.notificarProductoSeleccionado(this.producto.id);
        } else {
          this.producto = null;
          this.error = true;
        }
        this.cargando = false;
      },
      error: () => {
        this.producto = null;
        this.error = true;
        this.cargando = false;
      }
    });
  }

  /**
   * Procesa el producto para cargar variantes y establecer información base
   */
  private procesarProducto() {
    if (!this.producto) return;
    
    // Establecer nombre base
    this.productoBaseNombre = this.producto.nombre || '';
    
    // Establecer descripción base
    this.descripcionBase = this.producto.descripcion || '';

    // Establecer cantidad seleccionada al mínimo de compra
    this.cantidadSeleccionada = this.producto.minimo_compra || 1;

    // Construir galería de imágenes del producto
    this.construirGaleriaImagenes();
    
    // Cargar variantes del producto
    this.cargarVariantesProducto(this.producto.id);
  }

  /**
   * Construye la lista deduplicada de imágenes del producto (principal primero).
   */
  private construirGaleriaImagenes(preservarIndice = false): void {
    const lista: { url: string; descripcion?: string; principal?: boolean }[] = [];
    const vistas = new Set<string>();

    const agregar = (url?: string, descripcion?: string, principal = false) => {
      const limpia = (url ?? '').trim();
      if (!limpia || vistas.has(limpia)) return;
      vistas.add(limpia);
      lista.push({ url: limpia, descripcion, principal });
    };

    const imagenesProducto = Array.isArray(this.producto?.imagenes) ? this.producto!.imagenes! : [];
    const ordenadas = [...imagenesProducto].sort((a, b) => Number(!!b.principal) - Number(!!a.principal));

    for (const img of ordenadas) {
      agregar(img?.url, img?.descripcion, !!img?.principal);
    }

    if (this.producto?.imagen_url) {
      agregar(this.producto.imagen_url, undefined, lista.length === 0);
    }

    if (lista.length === 0) {
      lista.push({ url: 'assets/images/producto-default.jpg', principal: true });
    }

    const urlActual = this.galeriaImagenes[this.imagenActivaIndex]?.url;
    this.galeriaImagenes = lista;

    if (preservarIndice && urlActual) {
      const idx = this.galeriaImagenes.findIndex(img => img.url === urlActual);
      this.imagenActivaIndex = idx >= 0 ? idx : 0;
    } else {
      this.imagenActivaIndex = 0;
    }

    if (this.mostrarModalImagen) {
      this.imagenModalUrl = this.imagenActivaUrl;
    }
  }

  get imagenActivaUrl(): string {
    return (
      this.galeriaImagenes[this.imagenActivaIndex]?.url ||
      this.producto?.imagen_url ||
      'assets/images/producto-default.jpg'
    );
  }

  get imagenActivaDescripcion(): string {
    return this.galeriaImagenes[this.imagenActivaIndex]?.descripcion?.trim() || '';
  }

  seleccionarImagen(index: number): void {
    if (index < 0 || index >= this.galeriaImagenes.length) return;
    this.imagenActivaIndex = index;
    if (this.mostrarModalImagen) {
      this.imagenModalUrl = this.imagenActivaUrl;
    }
  }

  imagenAnterior(event?: Event): void {
    event?.stopPropagation();
    if (this.galeriaImagenes.length <= 1) return;
    this.imagenActivaIndex =
      (this.imagenActivaIndex - 1 + this.galeriaImagenes.length) % this.galeriaImagenes.length;
    if (this.mostrarModalImagen) {
      this.imagenModalUrl = this.imagenActivaUrl;
    }
  }

  imagenSiguiente(event?: Event): void {
    event?.stopPropagation();
    if (this.galeriaImagenes.length <= 1) return;
    this.imagenActivaIndex = (this.imagenActivaIndex + 1) % this.galeriaImagenes.length;
    if (this.mostrarModalImagen) {
      this.imagenModalUrl = this.imagenActivaUrl;
    }
  }

  onImagenError(index: number): void {
    if (this.galeriaImagenes[index]) {
      this.galeriaImagenes[index] = {
        ...this.galeriaImagenes[index],
        url: 'assets/images/producto-default.jpg'
      };
    }
  }

  /**
   * Carga las variantes del producto usando el servicio
   */
  private cargarVariantesProducto(productoId: number) {
    this.variantesService.getVariantesPorProducto(productoId)
      .subscribe({
        next: (variantes) => {
          this.variantes = variantes;
          
          // Seleccionar la primera variante por defecto si existe
          if (this.variantes.length > 0) {
            this.varianteSeleccionada = this.variantes[0];
          } else {
            this.varianteSeleccionada = null;
          }
          
          // Actualizar precio con cantidad
          this.actualizarPrecioConCantidad();
        },
        error: (error) => {
          console.error('Error al cargar variantes:', error);
          this.variantes = [];
          this.varianteSeleccionada = null;
          this.actualizarPrecioConCantidad();
        }
      });
  }

  /**
   * Selecciona una variante del producto
   */
  seleccionarVariante(variante: Variante) {
    this.varianteSeleccionada = variante;
    // Si la cantidad seleccionada supera el stock disponible de la variante elegida, ajustarla
    const stockDisponible = this.getStockRealDisponible();
    if (this.controlaStock() && this.cantidadSeleccionada > stockDisponible) {
      this.cantidadSeleccionada = Math.max(this.producto?.minimo_compra || 1, stockDisponible);
    }
    this.actualizarPrecioConCantidad();
  }

  /**
   * Cambiar cantidad seleccionada y actualizar precio
   */
  cambiarCantidad(cantidad: number): void {
    // [Seguridad] Validar que no se pueda exceder el stock físico real
    const stockDisponible = this.getStockRealDisponible();
    
    // Si hay control de stock y se intenta pedir más de lo disponible, forzamos al límite
    let cantidadAValidar = cantidad;
    if (this.controlaStock() && cantidad > stockDisponible) {
      console.warn(`[Seguridad] Intento de seleccionar más del stock disponible (${stockDisponible}). Forzando al máximo permitido.`);
      cantidadAValidar = stockDisponible > 0 ? stockDisponible : 1;
    }

    // Validar cantidad mínima
    const minCompra = this.producto?.minimo_compra || 1;
    if (cantidadAValidar < minCompra) {
      cantidadAValidar = minCompra;
    }

    this.cantidadSeleccionada = this.precioCantidadService.validarCantidad(cantidadAValidar);
    this.actualizarPrecioConCantidad();
  }

  // --- MÉTODOS DE MANEJO DE STOCK Y SEGURIDAD --- //
  
  controlaStock(): boolean {
    if (!this.producto) return false;
    if (this.producto.controlar_stock === false) return false;
    return this.producto.controlar_stock === true || 
           this.producto.controlar_stock === 1 || 
           this.getStockTotal() !== undefined;
  }

  getStockTotal(): number | undefined {
    if (this.producto && this.producto.stock !== undefined && this.producto.stock !== null) {
      return Number(this.producto.stock);
    }
    if (this.varianteSeleccionada && this.varianteSeleccionada.stock !== undefined && this.varianteSeleccionada.stock !== null) {
      return Number(this.varianteSeleccionada.stock);
    }
    return undefined;
  }

  getStockRealDisponible(): number {
    if (!this.producto) return 0;
    const stockTotal = this.getStockTotal();
    if (stockTotal === undefined || !this.controlaStock()) {
      return 999; // Solo si no hay stock definido ni control
    }

    // El stock del catálogo ya tiene descontadas en tiempo real las unidades reservadas en el carrito
    return stockTotal > 0 ? stockTotal : 0;
  }
  
  get puedeComprar(): boolean {
    if (!this.controlaStock()) return true;
    return this.getStockRealDisponible() > 0 && this.cantidadSeleccionada <= this.getStockRealDisponible();
  }


  /**
   * Actualiza el precio basado en cantidad y variante
   */
  private actualizarPrecioConCantidad(): void {
    const precioBase = this.precioActual;
    this.precioConCantidad = this.precioCantidadService.calcularPrecioTotal(
      precioBase,
      this.cantidadSeleccionada
    );
  }

  /**
   * Obtiene el nombre completo (producto + variante)
   */
  get nombreCompleto(): string {
    if (this.varianteSeleccionada) {
      return `${this.productoBaseNombre} - ${this.varianteSeleccionada.nombre}`;
    }
    return this.productoBaseNombre;
  }

  // Método para generar el enlace de WhatsApp con la variante seleccionada
  generarWhatsAppLink(): string {
    if (!this.producto) return '';
    
    const numeroWhatsApp = '573007365939';
    const nombreCompleto = this.nombreCompleto;
    
    // Construir mensaje limpio y bien formateado
    let mensaje = `*CONSULTA DE PRODUCTO - PLAXTILINEAS*\n`;
    mensaje += `${'='.repeat(40)}\n\n`;
    
    mensaje += `*PRODUCTO DE INTERÉS:*\n`;
    mensaje += `${nombreCompleto}\n\n`;
    
    mensaje += `*INFORMACIÓN TÉCNICA:*\n`;
    
    if (this.varianteSeleccionada) {
      mensaje += `• Variante: ${this.varianteSeleccionada.nombre}\n`;
    }
    
    mensaje += `• Categoría: ${this.producto.categoria}\n`;
    mensaje += `• Subcategoría: ${this.producto.subcategoria}\n\n`;
    
    mensaje += `*CANTIDAD SOLICITADA:*\n`;
    mensaje += `${this.cantidadSeleccionada} ${this.cantidadSeleccionada === 1 ? 'unidad' : 'unidades'}\n\n`;
    
    mensaje += `*PRECIO:*\n`;
    mensaje += `• Precio unitario: ${this.formatearPrecio(this.precioActual)}\n`;
    mensaje += `• Precio total: ${this.formatearPrecio(this.precioConCantidad)}\n\n`;
    
    if (this.descripcionBase) {
      mensaje += `*DESCRIPCIÓN:*\n`;
      mensaje += `${this.descripcionBase}\n\n`;
    }
    
    mensaje += `*SOLICITO INFORMACIÓN SOBRE:*\n`;
    mensaje += `✓ Disponibilidad actual del producto\n`;
    mensaje += `✓ Características técnicas detalladas\n`;
    mensaje += `✓ Opciones y costo de envío\n`;
    mensaje += `✓ Formas de pago disponibles\n`;
    mensaje += `✓ Tiempo de entrega\n\n`;
    
    mensaje += `Quedo atento a sus comentarios.`;
    
    const mensajeCodificado = encodeURIComponent(mensaje);
    return `https://wa.me/${numeroWhatsApp}?text=${mensajeCodificado}`;
  }

  // Método para formatear fecha
  formatearFecha(fecha: any): string {
    if (!fecha) return '';
    
    try {
      const fechaObj = typeof fecha === 'string' ? new Date(fecha) : new Date();
      return fechaObj.toLocaleDateString('es-ES', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      });
    } catch (error) {
      console.error('Error al formatear fecha:', error);
      return '';
    }
  }

  volverAProductos() {
    this.router.navigate(['/productos'], {
      queryParamsHandling: 'preserve'
    });
  }

  verMasDeEstaCategoria() {
    if (this.producto?.subcategoria_id) {
      this.menuStateService.clearLastSelectedSubcategory();
      this.router.navigate(['/productos'], {
        queryParams: { subcategoria_id: this.producto.subcategoria_id }
      });
    }
  }

  formatearPrecio(precio: number): string {
    if (precio === null || precio === undefined) return '$ 0';
    
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(precio).replace('COP', '$').trim();
  }

  formatearPrecioNumero(precio: number): string {
    if (precio === null || precio === undefined) return '0';
    return new Intl.NumberFormat('es-CO').format(precio);
  }

  get precioReferenciaConCantidad(): number {
    return this.precioOfertaService.calcularPrecioReferencia(this.precioConCantidad, 25);
  }

  /**
   * Obtiene el precio actual basado en la variante seleccionada
   */
  get precioActual(): number {
    if (this.varianteSeleccionada) {
      return this.varianteSeleccionada.precio;
    }
    return this.producto?.precio || 0;
  }

  getHistorialProductos(): ProductoMenu[] {
    return this.productSelectService.getHistorial();
  }

  tieneProductosRelacionadosEnHistorial(): boolean {
    const historial = this.getHistorialProductos();
    return historial.filter(p => p.id !== this.producto?.id).length > 0;
  }
  
  verDetallesProducto(producto: ProductoMenu) {
    // 🚨 EMITIR SEÑAL antes de navegar
    this.carouselSignalService.notificarProductoSeleccionado(producto.id);
    
    // Llamar al servicio para manejar la navegación
    this.productSelectService.verDetallesProducto(producto);
  }

  // Métodos para el modal de imagen
  abrirModalImagen() {
    if (this.imagenActivaUrl) {
      this.imagenModalUrl = this.imagenActivaUrl;
      this.mostrarModalImagen = true;
      // Prevenir scroll del body
      document.body.style.overflow = 'hidden';
    }
  }

  cerrarModalImagen() {
    this.mostrarModalImagen = false;
    // Restaurar scroll del body
    document.body.style.overflow = 'auto';
  }

  abrirModalDescripcion() {
    this.mostrarModalDescripcion = true;
    // Prevenir scroll del body
    document.body.style.overflow = 'hidden';
  }

  cerrarModalDescripcion() {
    this.mostrarModalDescripcion = false;
    // Restaurar scroll del body
    document.body.style.overflow = 'auto';
  }

  abrirModalEntrega() {
    this.mostrarModalEntrega = true;
  }

  cerrarModalEntrega() {
    this.mostrarModalEntrega = false;
  }

  abrirModalStock() {
    this.mostrarModalStock = true;
  }

  cerrarModalStock() {
    this.mostrarModalStock = false;
  }

  abrirModalLegal() {
    this.mostrarModalLegal = true;
    document.body.style.overflow = 'hidden';
  }

  cerrarModalLegal() {
    this.mostrarModalLegal = false;
    document.body.style.overflow = 'auto';
  }

  // Cerrar modales con tecla Esc
  @HostListener('document:keydown.escape')
  onEscapeKey() {
    if (this.mostrarModalImagen) {
      this.cerrarModalImagen();
    }
    if (this.mostrarModalDescripcion) {
      this.cerrarModalDescripcion();
    }
    if (this.mostrarModalEntrega) {
      this.cerrarModalEntrega();
    }
    if (this.mostrarModalStock) {
      this.cerrarModalStock();
    }
    if (this.mostrarModalLegal) {
      this.cerrarModalLegal();
    }
  }

  @HostListener('document:keydown.arrowleft')
  onArrowLeftKey() {
    if (this.mostrarModalImagen && this.galeriaImagenes.length > 1) {
      this.imagenAnterior();
    }
  }

  @HostListener('document:keydown.arrowright')
  onArrowRightKey() {
    if (this.mostrarModalImagen && this.galeriaImagenes.length > 1) {
      this.imagenSiguiente();
    }
  }

  /**
   * Copiar el enlace actual del producto al portapapeles
   */
  copiarEnlace(): void {
    const enlace = window.location.href;
    
    navigator.clipboard.writeText(enlace).then(() => {
      console.log('✓ Enlace copiado al portapapeles');
      this.enlaceCopiado = true;
      
      // Mostrar el mensaje durante 3 segundos
      setTimeout(() => {
        this.enlaceCopiado = false;
      }, 3000);
    }).catch(err => {
      console.error('Error al copiar enlace:', err);
      // Fallback para navegadores antiguos
      this.copiarEnlaceAntiguoBrowser(enlace);
    });
  }

  /**
   * Fallback para copiar enlace en navegadores antiguos
   */
  private copiarEnlaceAntiguoBrowser(enlace: string): void {
    const textarea = document.createElement('textarea');
    textarea.value = enlace;
    document.body.appendChild(textarea);
    textarea.select();
    
    try {
      document.execCommand('copy');
      console.log('✓ Enlace copiado (método antiguo)');
      this.enlaceCopiado = true;
      
      setTimeout(() => {
        this.enlaceCopiado = false;
      }, 3000);
    } catch (err) {
      console.error('Error al copiar enlace:', err);
    } finally {
      document.body.removeChild(textarea);
    }
  }

  
  /**
   * Calcula la posición del zoom basada en la posición del cursor
   */
  onImageMouseMove(event: MouseEvent): void {
    const container = event.currentTarget as HTMLElement;
    const rect = container.getBoundingClientRect();
    
    // Calcula la posición relativa del cursor (0 a 1)
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    
    // Convierte a porcentaje para la traslación (0% a 100%)
    this.zoomX = x * 100;
    this.zoomY = y * 100;
  }

  /**
   * Reinicia la posición del zoom cuando el cursor sale
   */
  onImageMouseLeave(): void {
    this.zoomX = 50;
    this.zoomY = 50;
  }

  /**
   * Convierte un ProductoEditable a ProductoMenu
   */
  private convertirProductoEditableAMenu(productoEditable: any): ProductoMenu {
    return {
      id: productoEditable.id,
      nombre: productoEditable.nombre,
      descripcion: productoEditable.descripcion,
      cantidad: productoEditable.cantidad || 0,
      precio: typeof productoEditable.precio === 'string' ? parseFloat(productoEditable.precio) : productoEditable.precio,
      imagen_url: productoEditable.imagen_url,
      subcategoria_id: productoEditable.subcategoria_id,
      subcategoria: productoEditable.subcategoria,
      categoria: productoEditable.categoria,
      unidad: productoEditable.unidad || 'unidades',
      stock: productoEditable.stock,
      minimo_compra: productoEditable.minimo_compra,
      controlar_stock: productoEditable.controlar_stock,
      imagenes: productoEditable.imagenes
    };
  }
}
