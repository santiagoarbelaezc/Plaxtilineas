import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PedidoService } from '../../../services/pedido.service';
import { CartService } from '../../../services/cart.service';

@Component({
  selector: 'app-envio-banner',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './envio-banner.component.html',
  styleUrl: './envio-banner.component.css'
})
export class EnvioBannerComponent implements OnInit {
  private pedidoService = inject(PedidoService);

  readonly logoUrl = 'https://res.cloudinary.com/dsv1gdgya/image/upload/v1770388940/logo-invert_ghucfi.png';
  compraMinimaDomicilio = signal<number>(CartService.COMPRA_MINIMA_DOMICILIO);
  compraMinimaRecogida = signal<number>(CartService.COMPRA_MINIMA_RECOGIDA);
  costoEnvio = signal<number>(CartService.COSTO_ENVIO_DOMICILIO);

  ngOnInit(): void {
    this.pedidoService.obtenerReglasEnvio().subscribe({
      next: (res) => {
        const data = res?.data ?? res;
        if (typeof data?.compra_minima_domicilio === 'number') {
          this.compraMinimaDomicilio.set(data.compra_minima_domicilio);
        }
        if (typeof data?.compra_minima_recogida === 'number') {
          this.compraMinimaRecogida.set(data.compra_minima_recogida);
        }
        if (typeof data?.costo_envio === 'number') {
          this.costoEnvio.set(data.costo_envio);
        }
      },
      error: () => {}
    });
  }

  formatearPrecio(precio: number): string {
    return `$${Math.round(precio).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
  }
}
