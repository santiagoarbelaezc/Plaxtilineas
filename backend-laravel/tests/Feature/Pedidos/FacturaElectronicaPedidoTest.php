<?php

declare(strict_types=1);

namespace Tests\Feature\Pedidos;

use App\Contracts\MediaStorageInterface;
use App\Enums\EstadoPedido;
use App\Enums\RolUsuario;
use App\Mail\CambioEstadoPedidoMailable;
use App\Models\Pedido;
use App\Models\Usuario;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Mail;
use Laravel\Sanctum\Sanctum;
use Mockery;
use Tests\TestCase;

class FacturaElectronicaPedidoTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_upload_electronic_invoice_pdf_and_non_admin_is_blocked(): void
    {
        $mockStorage = Mockery::mock(MediaStorageInterface::class);
        $mockStorage->shouldReceive('upload')
            ->once()
            ->andReturn([
                'url' => 'https://res.cloudinary.com/demo/raw/upload/v1/plaxtilineas/facturas_electronicas/fe-001.pdf',
                'public_id' => 'plaxtilineas/facturas_electronicas/fe-001',
            ]);
        $this->app->instance(MediaStorageInterface::class, $mockStorage);

        $cliente = Usuario::factory()->create(['rol' => RolUsuario::CLIENTE->value]);
        $admin = Usuario::factory()->create(['rol' => RolUsuario::ADMIN->value]);

        $pedido = Pedido::factory()->create([
            'usuario_id' => $cliente->id,
            'estado' => EstadoPedido::PAGADO,
            'tipo_entrega' => 'domicilio',
        ]);

        // 1. Un cliente normal no puede subir facturas (403)
        Sanctum::actingAs($cliente, ['role:cliente']);
        $pdf = UploadedFile::fake()->create('factura_electronica.pdf', 120, 'application/pdf');
        $this->postJson("/api/admin/pedidos/{$pedido->id}/factura-electronica", [
            'factura' => $pdf,
        ])->assertForbidden();

        // 2. El admin no puede subir un archivo malicioso (.html) -> 422
        Sanctum::actingAs($admin, ['role:admin']);
        $badFile = UploadedFile::fake()->create('malicioso.html', 10, 'text/html');
        $this->postJson("/api/admin/pedidos/{$pedido->id}/factura-electronica", [
            'factura' => $badFile,
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['factura']);

        // 3. El admin sube un PDF válido -> 200 y se guarda en BD
        $this->post("/api/admin/pedidos/{$pedido->id}/factura-electronica", [
            'factura' => $pdf,
        ], ['Accept' => 'application/json'])
            ->assertOk()
            ->assertJsonPath(
                'factura_electronica_url',
                'https://res.cloudinary.com/demo/raw/upload/v1/plaxtilineas/facturas_electronicas/fe-001.pdf'
            );

        $this->assertSame(
            'https://res.cloudinary.com/demo/raw/upload/v1/plaxtilineas/facturas_electronicas/fe-001.pdf',
            $pedido->fresh()?->factura_electronica_url
        );
    }

    public function test_domicilio_dispatch_requires_shipping_evidence_and_electronic_invoice(): void
    {
        Mail::fake();
        $cliente = Usuario::factory()->create(['rol' => RolUsuario::CLIENTE->value]);
        $admin = Usuario::factory()->create(['rol' => RolUsuario::ADMIN->value]);

        $pedido = Pedido::factory()->create([
            'usuario_id' => $cliente->id,
            'estado' => EstadoPedido::PAGADO,
            'tipo_entrega' => 'domicilio',
        ]);

        Sanctum::actingAs($admin, ['role:admin']);

        // Sin evidencia fotográfica del envío -> 400
        $this->putJson("/api/admin/pedidos/{$pedido->id}/estado", [
            'estado' => 'en_camino',
            'transportadora' => 'Servientrega',
            'guia_numero' => 'GUIA-1001',
            'factura_electronica_url' => 'https://res.cloudinary.com/demo/facturas/fe-1.pdf',
        ])->assertStatus(400);

        // Con evidencia fotográfica pero SIN factura electrónica -> 400
        $this->putJson("/api/admin/pedidos/{$pedido->id}/estado", [
            'estado' => 'en_camino',
            'transportadora' => 'Servientrega',
            'guia_numero' => 'GUIA-1001',
            'evidencia_envio_url' => 'https://res.cloudinary.com/demo/envios/foto-1.jpg',
        ])->assertStatus(400);

        // Con transportadora + guía + evidencia de envío + factura electrónica -> 200 y correo con enlace de factura
        $this->putJson("/api/admin/pedidos/{$pedido->id}/estado", [
            'estado' => 'en_camino',
            'transportadora' => 'Servientrega',
            'guia_numero' => 'GUIA-1001',
            'evidencia_envio_url' => 'https://res.cloudinary.com/demo/envios/foto-1.jpg',
            'factura_electronica_url' => 'https://res.cloudinary.com/demo/facturas/fe-1.pdf',
        ])->assertOk()
            ->assertJsonPath('estado_nuevo', 'en_camino')
            ->assertJsonPath('factura_electronica_url', 'https://res.cloudinary.com/demo/facturas/fe-1.pdf');

        Mail::assertSent(CambioEstadoPedidoMailable::class, function (CambioEstadoPedidoMailable $mail): bool {
            $html = $mail->content()->htmlString ?? '';

            return $mail->facturaElectronicaUrl === 'https://res.cloudinary.com/demo/facturas/fe-1.pdf'
                && str_contains($html, 'Descargar Factura Electrónica');
        });
    }

    public function test_recogida_tienda_delivery_requires_electronic_invoice_and_exposes_it_to_client(): void
    {
        Mail::fake();
        $cliente = Usuario::factory()->create(['rol' => RolUsuario::CLIENTE->value]);
        $admin = Usuario::factory()->create(['rol' => RolUsuario::ADMIN->value]);

        $pedido = Pedido::factory()->create([
            'usuario_id' => $cliente->id,
            'estado' => EstadoPedido::PAGADO,
            'tipo_entrega' => 'recogida_tienda',
        ]);

        Sanctum::actingAs($admin, ['role:admin']);

        // Con evidencia de entrega pero SIN factura electrónica -> 400
        $this->putJson("/api/admin/pedidos/{$pedido->id}/estado", [
            'estado' => 'entregado',
            'evidencia_entrega_url' => 'https://res.cloudinary.com/demo/entregas/foto-tienda.jpg',
        ])->assertStatus(400);

        // Con evidencia de entrega + factura electrónica -> 200
        $this->putJson("/api/admin/pedidos/{$pedido->id}/estado", [
            'estado' => 'entregado',
            'evidencia_entrega_url' => 'https://res.cloudinary.com/demo/entregas/foto-tienda.jpg',
            'factura_electronica_url' => 'https://res.cloudinary.com/demo/facturas/fe-tienda.pdf',
        ])->assertOk()
            ->assertJsonPath('estado_nuevo', 'entregado')
            ->assertJsonPath('factura_electronica_url', 'https://res.cloudinary.com/demo/facturas/fe-tienda.pdf');

        // El cliente ve su factura electrónica en /api/pedidos/mis-pedidos
        Sanctum::actingAs($cliente, ['role:cliente']);
        $this->getJson('/api/pedidos/mis-pedidos')
            ->assertOk()
            ->assertJsonPath('pedidos.0.factura_electronica_url', 'https://res.cloudinary.com/demo/facturas/fe-tienda.pdf');
    }
}
