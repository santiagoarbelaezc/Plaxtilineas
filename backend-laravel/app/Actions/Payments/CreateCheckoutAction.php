<?php

declare(strict_types=1);

namespace App\Actions\Payments;

use App\Enums\EstadoPedido;
use App\Exceptions\Domain\CheckoutInvalidoException;
use App\Models\Pedido;
use App\Services\Wompi\SignatureService;
use Illuminate\Support\Facades\Log;

/**
 * CreateCheckoutAction
 *
 * Genera los parámetros firmados para el Web Checkout / Widget oficial de Wompi:
 *   1. Verifica que el pedido esté en estado elegible (draft / pendiente_pago).
 *   2. Recalcula el monto en centavos DESDE LA BD (nunca desde el cliente).
 *   3. Marca el pedido como pendiente_pago.
 *   4. Genera la firma criptográfica SHA-256:
 *      SHA256( referencia + montoEnCentavos + moneda + secretoIntegridad )
 *   5. Retorna exclusivamente datos públicos + firma al frontend (ningún secreto sale del servidor).
 */
final class CreateCheckoutAction
{
    private const WOMPI_WEB_CHECKOUT_URL = 'https://checkout.wompi.co/p/';

    public function __construct(
        private readonly SignatureService $signatureService,
    ) {}

    /**
     * @return array<string, mixed>
     *
     * @throws CheckoutInvalidoException
     */
    public function execute(Pedido $pedido): array
    {
        // ── 1. Guard: el pedido debe estar en estado elegible ──────────────────
        if (! in_array($pedido->estado, [EstadoPedido::DRAFT, EstadoPedido::PENDIENTE_PAGO], true)) {
            throw new CheckoutInvalidoException(
                "El pedido ya fue procesado (estado: {$pedido->estado->value}). Si tienes dudas, escríbenos.",
                409
            );
        }

        // ── 2. Recalcular monto DESDE LA BD (fuente de verdad) ─────────────────
        $pedido->loadMissing('usuario');
        $pedido->refresh();

        $amountCents = (int) round((float) $pedido->total * 100);
        if ($amountCents <= 0) {
            throw new CheckoutInvalidoException('El monto del pedido no es válido para procesar el pago.', 422);
        }

        $currency = 'COP';
        $reference = trim((string) $pedido->wompi_referencia);

        // Si el pedido ya estaba en pendiente_pago (ej. el usuario cerró el widget de Wompi o tuvo un DECLINED)
        // o no tiene referencia, rotamos la referencia para que Wompi permita reintentar sin bloqueo.
        $requiereNuevaReferencia = $reference === ''
            || $pedido->estado === EstadoPedido::PENDIENTE_PAGO;
        $referenciaAnterior = '';

        if ($requiereNuevaReferencia) {
            $referenciaAnterior = $reference;
            $reference = 'PLX-'.time().'-'.strtoupper(substr(bin2hex(random_bytes(3)), 0, 6));
            Log::info('CreateCheckoutAction — Rotando referencia Wompi para reintento de pago', [
                'pedido_id' => $pedido->id,
                'referencia_anterior' => $referenciaAnterior,
                'referencia_nueva' => $reference,
            ]);
        }

        $redirectUrl = (string) config('wompi.redirect_url');
        $publicKey = trim((string) config('wompi.public_key', ''));

        // ── 3. Marcar pedido como pendiente_pago (conservando referencia previa en wompi_link_id para evitar pagos huérfanos)
        $updatePayload = [
            'estado' => EstadoPedido::PENDIENTE_PAGO,
            'wompi_referencia' => $reference,
        ];
        if ($referenciaAnterior !== '' && $referenciaAnterior !== $reference) {
            $updatePayload['wompi_link_id'] = $referenciaAnterior;
        }
        $pedido->update($updatePayload);

        // ── 4. Generar firma de integridad SHA-256 en el servidor ──────────────
        $signature = $this->signatureService->buildIntegritySignature($reference, $amountCents, $currency);

        // ── 5. Preparar datos opcionales prellenados del cliente ───────────────
        $usuario = $pedido->usuario;
        $emailCliente = trim((string) ($pedido->email_cliente ?: ($usuario ? $usuario->correo : '')));
        $nombreUsuario = $usuario ? trim($usuario->nombre.' '.($usuario->apellidos ?? '')) : '';
        $nombreCliente = trim((string) ($pedido->nombre_cliente ?: $nombreUsuario));
        $telefonoRaw = (string) ($pedido->telefono_contacto ?: ($usuario ? ($usuario->telefono ?? '') : ''));
        $telefonoLimpio = preg_replace('/\D+/', '', $telefonoRaw) ?? '';
        if (strlen($telefonoLimpio) === 12 && str_starts_with($telefonoLimpio, '57')) {
            $telefonoLimpio = substr($telefonoLimpio, 2);
        }

        $customerData = array_filter([
            'email' => $emailCliente !== '' ? $emailCliente : null,
            'full_name' => $nombreCliente !== '' ? $nombreCliente : null,
            'phone_number' => strlen($telefonoLimpio) === 10 ? $telefonoLimpio : null,
            'phone_number_prefix' => strlen($telefonoLimpio) === 10 ? '+57' : null,
        ], static fn ($v) => $v !== null);

        Log::info('CreateCheckoutAction — Checkout firmado generado', [
            'pedido_id' => $pedido->id,
            'codigo_pedido' => $pedido->codigo_pedido,
            'reference' => $reference,
            'amount_cents' => $amountCents,
        ]);

        return [
            'public_key' => $publicKey,
            'referencia' => $reference,
            'monto_centavos' => $amountCents,
            'moneda' => $currency,
            'firma_integridad' => $signature,
            'firma' => $signature,
            'redirect_url' => $redirectUrl,
            'checkout_url' => self::WOMPI_WEB_CHECKOUT_URL,
            'pedido_id' => $pedido->id,
            'codigo_pedido' => $pedido->codigo_pedido,
            'customer_data' => $customerData,
        ];
    }
}
