<?php

declare(strict_types=1);

namespace App\Actions\Pedidos;

use App\Enums\EstadoPedido;
use App\Mail\PagoConfirmadoMailable;
use App\Models\Carrito;
use App\Models\Pedido;
use App\Models\StockReserva;
use App\Services\Catalogo\CatalogoApiService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Throwable;

final class ConfirmarPedidoAction
{
    public function __construct(
        private readonly ?CatalogoApiService $catalogo = null
    ) {}

    /**
     * Confirma un pedido tras el pago aprobado en Wompi (Two-Phase Commit).
     * Deduce el stock real, elimina reservas temporales y envía correo de confirmación.
     */
    public function execute(
        int $pedidoId,
        string $wompiTransactionId,
        string $wompiEventoId,
        int $wompiMontoCentavos
    ): bool {
        return DB::transaction(function () use (
            $pedidoId,
            $wompiTransactionId,
            $wompiEventoId,
            $wompiMontoCentavos
        ) {
            /** @var Pedido|null $pedido */
            $pedido = Pedido::with(['items', 'usuario'])
                ->where('id', $pedidoId)
                ->lockForUpdate()
                ->first();

            if (! $pedido) {
                Log::error('ConfirmarPedidoAction — Pedido no encontrado', ['pedido_id' => $pedidoId]);

                return false;
            }

            // Idempotencia: evitar doble procesamiento si ya estaba pagado
            if ($pedido->estado === EstadoPedido::PAGADO) {
                Log::info('ConfirmarPedidoAction — Pedido ya estaba pagado (idempotencia)', [
                    'pedido_id' => $pedidoId,
                ]);

                return true;
            }

            // Si el pedido había pasado a CANCELADO antes de recibir un APPROVED tardío,
            // su reserva ya fue liberada al catálogo; descontamos nuevamente el stock para evitar sobreventa.
            if ($pedido->estado === EstadoPedido::CANCELADO) {
                $catalogoSvc = $this->catalogo ?? app(CatalogoApiService::class);
                foreach ($pedido->items as $item) {
                    $prodId = (int) $item->producto_id;
                    $cant = (int) $item->cantidad;
                    if ($prodId > 0 && $cant > 0) {
                        $catalogoSvc->ajustarStockProducto($prodId, -$cant);
                    }
                }
            }

            // Eliminar reservas temporales de stock y vaciar el carrito del usuario (el stock ya fue descontado)
            StockReserva::where('pedido_id', $pedidoId)->delete();
            if ($pedido->usuario_id) {
                Carrito::where('usuario_id', $pedido->usuario_id)->delete();
            }

            // Actualizar pedido a PAGADO
            $pedido->update([
                'estado' => EstadoPedido::PAGADO,
                'wompi_transaction_id' => $wompiTransactionId,
                'wompi_evento_id' => $wompiEventoId,
                'wompi_monto_centavos' => $wompiMontoCentavos,
                'wompi_pagado_at' => now(),
            ]);

            // Enviar correo de confirmación (no interrumpe si falla)
            try {
                $emailDestinatario = $pedido->email_cliente ?: $pedido->usuario?->correo;
                if ($emailDestinatario) {
                    $detalles = $pedido->items->map(fn ($it) => [
                        'producto_id' => $it->producto_id,
                        'variante_id' => $it->variante_id,
                        'nombre_producto' => $it->nombre_producto,
                        'cantidad' => $it->cantidad,
                        'precio_unitario' => (float) $it->precio_unitario,
                        'subtotal' => (float) $it->subtotal,
                    ])->toArray();

                    $pedido->loadMissing('usuario');
                    $nombreCliente = $pedido->nombre_cliente ?: $pedido->usuario?->nombre ?: 'Cliente';

                    Mail::to($emailDestinatario)->send(
                        new PagoConfirmadoMailable(
                            $nombreCliente,
                            $pedido->codigo_pedido,
                            $detalles,
                            (float) $pedido->subtotal,
                            (float) $pedido->iva,
                            (float) $pedido->costo_envio,
                            (float) $pedido->total,
                            $pedido->usuario?->tipo_documento,
                            $pedido->usuario?->numero_documento,
                            $pedido->tipo_entrega ?: 'domicilio'
                        )
                    );
                }
            } catch (Throwable $e) {
                Log::error('ConfirmarPedidoAction — Error enviando correo de confirmación', [
                    'pedido_id' => $pedidoId,
                    'error' => $e->getMessage(),
                ]);
            }

            Log::info('ConfirmarPedidoAction — Pedido confirmado y pagado OK', [
                'pedido_id' => $pedidoId,
                'codigo_pedido' => $pedido->codigo_pedido,
                'wompi_transaction_id' => $wompiTransactionId,
            ]);

            return true;
        });
    }
}
