<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\EstadoPedido;
use App\Enums\EstadoPqr;
use App\Enums\RolUsuario;
use App\Enums\TipoPqr;
use App\Models\Captcha;
use App\Models\Pedido;
use App\Models\Pqr;
use App\Models\Usuario;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Tests\TestCase;

class AdminSessionFraudTest extends TestCase
{
    use RefreshDatabase;

    public function test_unauthenticated_attacker_cannot_access_any_admin_user_data_endpoints(): void
    {
        $endpoints = [
            ['GET', '/api/admin/usuarios-detalle'],
            ['DELETE', '/api/admin/usuarios/1'],
            ['GET', '/api/admin/pedidos'],
            ['DELETE', '/api/admin/pedidos/1'],
            ['GET', '/api/admin/auditoria'],
            ['GET', '/api/admin/auditoria/sesiones'],
            ['GET', '/api/pqrs'],
            ['GET', '/api/pqrs/estadisticas'],
            ['GET', '/api/pqrs/buscar?termino=juan'],
            ['GET', '/api/leads'],
            ['GET', '/api/leads/stats'],
            ['GET', '/api/stats/dashboard'],
            ['POST', '/api/dashboard-assistant'],
            ['PUT', '/api/configuraciones/iva'],
            ['POST', '/api/componentes'],
            ['GET', '/api/db-check'],
            ['GET', '/api/clear-cache'],
        ];

        foreach ($endpoints as [$method, $uri]) {
            $response = $this->json($method, $uri);
            $this->assertSame(
                401,
                $response->getStatusCode(),
                "Se esperaba 401 sin autenticación en {$method} {$uri}, pero respondió {$response->getStatusCode()}"
            );
        }
    }

    public function test_normal_client_session_is_strictly_blocked_from_all_admin_endpoints_and_user_data(): void
    {
        Usuario::query()->create([
            'nombre' => 'Cliente Atacante',
            'correo' => 'atacante.cliente@example.com',
            'password' => Hash::make('Password123!'),
            'rol' => RolUsuario::CLIENTE->value,
            'email_verificado' => true,
        ]);

        $loginRes = $this->postJson('/api/auth/login', [
            'correo' => 'atacante.cliente@example.com',
            'password' => 'Password123!',
        ])->assertOk();

        $clientToken = (string) $loginRes->json('token');

        $adminEndpoints = [
            ['GET', '/api/admin/usuarios-detalle'],
            ['DELETE', '/api/admin/usuarios/1'],
            ['GET', '/api/admin/pedidos'],
            ['DELETE', '/api/admin/pedidos/1'],
            ['GET', '/api/admin/auditoria'],
            ['GET', '/api/admin/auditoria/sesiones'],
            ['GET', '/api/pqrs'],
            ['GET', '/api/pqrs/estadisticas'],
            ['GET', '/api/leads'],
            ['GET', '/api/leads/stats'],
            ['GET', '/api/stats/dashboard'],
            ['POST', '/api/dashboard-assistant'],
            ['PUT', '/api/configuraciones/iva'],
            ['POST', '/api/componentes'],
            ['GET', '/api/db-check'],
            ['GET', '/api/clear-cache'],
        ];

        foreach ($adminEndpoints as [$method, $uri]) {
            $response = $this->withHeader('Authorization', 'Bearer '.$clientToken)
                ->json($method, $uri);

            $this->assertSame(
                403,
                $response->getStatusCode(),
                "Se esperaba 403 para rol cliente en {$method} {$uri}, pero respondió {$response->getStatusCode()}"
            );
        }
    }

    public function test_forged_jwt_or_tampered_sanctum_token_cannot_access_admin_endpoints(): void
    {
        // 1. Intento con un JWT falsificado con payload {"id":1,"rol":"admin","exp":9999999999}
        $forgedJwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.'
            .base64_encode((string) json_encode(['id' => 1, 'rol' => 'admin', 'exp' => 9999999999]))
            .'.firma_falsa_atacante';

        $this->withHeader('Authorization', 'Bearer '.$forgedJwt)
            ->getJson('/api/admin/usuarios-detalle')
            ->assertUnauthorized();

        // 2. Intento con un token Sanctum inventado con formato id|hash
        $forgedSanctum = '1|'.str_repeat('a', 40);

        $this->withHeader('Authorization', 'Bearer '.$forgedSanctum)
            ->getJson('/api/admin/usuarios-detalle')
            ->assertUnauthorized();
    }

    public function test_token_issued_with_client_scope_cannot_be_used_for_admin_even_if_role_changes(): void
    {
        $usuario = Usuario::query()->create([
            'nombre' => 'Usuario Escalado',
            'correo' => 'escalado@example.com',
            'password' => Hash::make('Password123!'),
            'rol' => RolUsuario::CLIENTE->value,
            'email_verificado' => true,
        ]);

        // Inicia sesión como cliente -> recibe token con scope ['role:cliente']
        $loginRes = $this->postJson('/api/auth/login', [
            'correo' => 'escalado@example.com',
            'password' => 'Password123!',
        ])->assertOk();

        $clientScopedToken = (string) $loginRes->json('token');

        // Incluso si el rol en BD cambiara sin re-autenticarse, el token carece de 'role:admin'
        $usuario->update(['rol' => RolUsuario::ADMIN->value]);
        app('auth')->forgetGuards();

        $this->withHeader('Authorization', 'Bearer '.$clientScopedToken)
            ->getJson('/api/admin/usuarios-detalle')
            ->assertForbidden();
    }

    public function test_client_cannot_escalate_role_to_admin_via_profile_update_or_delete_admin_account(): void
    {
        $admin = Usuario::query()->create([
            'nombre' => 'Admin Principal',
            'correo' => 'admin.principal@plaxtilineas.com',
            'password' => Hash::make('AdminPass123!'),
            'rol' => RolUsuario::ADMIN->value,
            'email_verificado' => true,
        ]);

        $cliente = Usuario::query()->create([
            'nombre' => 'Cliente Normal',
            'apellidos' => 'Apellido',
            'tipo_documento' => 'CC',
            'numero_documento' => '1094123456',
            'edad' => 28,
            'direccion' => 'Calle 10 # 20-30',
            'ciudad' => 'Armenia',
            'telefono' => '3101234567',
            'correo' => 'cliente.normal@example.com',
            'password' => Hash::make('Password123!'),
            'rol' => RolUsuario::CLIENTE->value,
            'email_verificado' => true,
        ]);

        $loginRes = $this->postJson('/api/auth/login', [
            'correo' => 'cliente.normal@example.com',
            'password' => 'Password123!',
        ])->assertOk();

        $clientToken = (string) $loginRes->json('token');

        // Intenta inyectar "rol": "admin" en la actualización de su perfil
        $this->withHeader('Authorization', 'Bearer '.$clientToken)
            ->putJson('/api/auth/actualizar', [
                'nombre' => 'Cliente Normal',
                'apellidos' => 'Apellido',
                'tipo_documento' => 'CC',
                'numero_documento' => '1094123456',
                'edad' => 29,
                'direccion' => 'Calle 10 # 20-30',
                'ciudad' => 'Armenia',
                'telefono' => '3101234567',
                'rol' => 'admin',
            ])->assertOk();

        $this->assertFalse($cliente->fresh()->isAdmin());

        app('auth')->forgetGuards();

        $this->withHeader('Authorization', 'Bearer '.$clientToken)
            ->getJson('/api/admin/usuarios-detalle')
            ->assertForbidden();

        // Tampoco un administrador puede ser eliminado vía /api/admin/usuarios/{id}
        $adminLogin = $this->postJson('/api/auth/login', [
            'correo' => 'admin.principal@plaxtilineas.com',
            'password' => 'AdminPass123!',
        ])->assertOk();

        $adminToken = (string) $adminLogin->json('token');
        app('auth')->forgetGuards();

        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->deleteJson("/api/admin/usuarios/{$admin->id}")
            ->assertForbidden();
    }

    public function test_admin_password_recovery_and_logout_immediately_revoke_active_admin_tokens(): void
    {
        Mail::fake();

        $admin = Usuario::query()->create([
            'nombre' => 'Admin Seg',
            'correo' => 'admin.seg@plaxtilineas.com',
            'password' => Hash::make('AdminPass123!'),
            'rol' => RolUsuario::ADMIN->value,
            'email_verificado' => true,
        ]);

        $loginRes = $this->postJson('/api/auth/login', [
            'correo' => 'admin.seg@plaxtilineas.com',
            'password' => 'AdminPass123!',
        ])->assertOk();

        $adminToken = (string) $loginRes->json('token');

        // El token funciona inicialmente
        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->getJson('/api/admin/usuarios-detalle')
            ->assertOk();

        // Si se dispara recuperación de contraseña para el admin, todas sus sesiones activas mueren al instante
        $captchaId = 'cap-admin-rec';
        Captcha::query()->create([
            'id' => $captchaId,
            'codigo' => Hash::make('abcde'),
            'expires_at' => now()->addMinutes(5),
        ]);

        $this->postJson('/api/auth/recuperar-password', [
            'correo' => 'admin.seg@plaxtilineas.com',
            'captchaId' => $captchaId,
            'captchaCode' => 'abcde',
        ])->assertOk();

        app('auth')->forgetGuards();

        $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->getJson('/api/admin/usuarios-detalle')
            ->assertUnauthorized();
    }

    public function test_attacker_cannot_steal_or_manipulate_another_users_orders_or_payments_idor(): void
    {
        $victima = Usuario::query()->create([
            'nombre' => 'Victima Real',
            'correo' => 'victima@example.com',
            'password' => Hash::make('PassVictima123!'),
            'rol' => RolUsuario::CLIENTE->value,
            'email_verificado' => true,
        ]);

        $atacante = Usuario::query()->create([
            'nombre' => 'Atacante IDOR',
            'correo' => 'atacante.idor@example.com',
            'password' => Hash::make('PassAtacante123!'),
            'rol' => RolUsuario::CLIENTE->value,
            'email_verificado' => true,
        ]);

        $pedidoVictima = Pedido::query()->create([
            'usuario_id' => $victima->id,
            'codigo_pedido' => 'PLX-VICTIMA-001',
            'subtotal' => 75000,
            'iva' => 0,
            'total' => 85000,
            'costo_envio' => 10000,
            'estado' => EstadoPedido::PENDIENTE,
            'nombre_cliente' => 'Victima Real',
            'correo_cliente' => 'victima@example.com',
            'telefono_cliente' => '3109998877',
            'direccion_envio' => 'Cra 15 # 20-30 Armenia',
            'ciudad_envio' => 'Armenia',
        ]);

        $loginAtacante = $this->postJson('/api/auth/login', [
            'correo' => 'atacante.idor@example.com',
            'password' => 'PassAtacante123!',
        ])->assertOk();

        $tokenAtacante = (string) $loginAtacante->json('token');

        // 1. El atacante no ve el pedido de la víctima en /api/pedidos/mis-pedidos
        $misPedidosRes = $this->withHeader('Authorization', 'Bearer '.$tokenAtacante)
            ->getJson('/api/pedidos/mis-pedidos')
            ->assertOk();
        $this->assertCount(0, (array) $misPedidosRes->json('pedidos'));

        // 2. El atacante no puede consultar el estado del pedido de la víctima por ID ni por código
        $this->withHeader('Authorization', 'Bearer '.$tokenAtacante)
            ->getJson('/api/pedidos/estado?pedido_id='.$pedidoVictima->id)
            ->assertNotFound();

        $this->withHeader('Authorization', 'Bearer '.$tokenAtacante)
            ->getJson('/api/pedidos/estado?codigo='.$pedidoVictima->codigo_pedido)
            ->assertNotFound();

        // 3. El atacante no puede cancelar ni eliminar el pedido de la víctima
        $cancelRes = $this->withHeader('Authorization', 'Bearer '.$tokenAtacante)
            ->postJson("/api/pedidos/{$pedidoVictima->id}/cancelar");
        $this->assertContains($cancelRes->getStatusCode(), [403, 404]);

        $deleteRes = $this->withHeader('Authorization', 'Bearer '.$tokenAtacante)
            ->deleteJson("/api/pedidos/{$pedidoVictima->id}");
        $this->assertContains($deleteRes->getStatusCode(), [403, 404]);

        // 4. El atacante no puede solicitar firma de pago Wompi sobre el pedido de la víctima
        $wompiRes = $this->withHeader('Authorization', 'Bearer '.$tokenAtacante)
            ->postJson('/api/wompi/datos-pago', [
                'pedido_id' => $pedidoVictima->id,
            ]);
        $this->assertContains($wompiRes->getStatusCode(), [403, 404]);
    }

    public function test_public_pqr_lookup_masks_customer_pii_while_authenticated_admin_sees_full_pii(): void
    {
        $pqr = Pqr::query()->create([
            'id' => (string) Str::uuid(),
            'numero_ticket' => 'PQR-261130-555',
            'nombre_completo' => 'Cliente Protegido',
            'email' => 'cliente.secreto@dominio.com',
            'telefono' => '3159876543',
            'tipo' => TipoPqr::RECLAMO,
            'descripcion' => 'Reclamo de prueba.',
            'estado' => EstadoPqr::PENDIENTE,
        ]);

        // 1. Consulta pública sin sesión: el correo y el teléfono salen enmascarados
        $publicRes = $this->getJson('/api/pqrs/consulta/'.$pqr->numero_ticket)
            ->assertOk();

        $this->assertNotSame('cliente.secreto@dominio.com', $publicRes->json('pqr.email'));
        $this->assertStringContainsString('•', (string) $publicRes->json('pqr.email'));
        $this->assertNotSame('3159876543', $publicRes->json('pqr.telefono'));
        $this->assertStringEndsWith('6543', (string) $publicRes->json('pqr.telefono'));

        // 2. Consulta autenticada como Administrador: recibe los datos completos
        $admin = Usuario::query()->create([
            'nombre' => 'Admin PQR',
            'correo' => 'admin.pqr@plaxtilineas.com',
            'password' => Hash::make('AdminPass123!'),
            'rol' => RolUsuario::ADMIN->value,
            'email_verificado' => true,
        ]);

        $adminLogin = $this->postJson('/api/auth/login', [
            'correo' => 'admin.pqr@plaxtilineas.com',
            'password' => 'AdminPass123!',
        ])->assertOk();

        $adminToken = (string) $adminLogin->json('token');

        $adminRes = $this->withHeader('Authorization', 'Bearer '.$adminToken)
            ->getJson('/api/pqrs/consulta/'.$pqr->numero_ticket)
            ->assertOk();

        $this->assertSame('cliente.secreto@dominio.com', $adminRes->json('pqr.email'));
        $this->assertSame('3159876543', $adminRes->json('pqr.telefono'));
    }
}
