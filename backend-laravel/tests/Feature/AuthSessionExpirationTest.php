<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\RolUsuario;
use App\Models\Captcha;
use App\Models\Usuario;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Laravel\Sanctum\PersonalAccessToken;
use Tests\TestCase;

class AuthSessionExpirationTest extends TestCase
{
    use RefreshDatabase;

    public function test_cliente_login_issues_token_with_8_hours_expiration_and_client_scope(): void
    {
        $this->freezeTime();

        $cliente = Usuario::query()->create([
            'nombre' => 'Cliente Normal',
            'correo' => 'cliente8h@example.com',
            'password' => Hash::make('Password123!'),
            'rol' => RolUsuario::CLIENTE->value,
            'email_verificado' => true,
        ]);

        $response = $this->postJson('/api/auth/login', [
            'correo' => 'cliente8h@example.com',
            'password' => 'Password123!',
        ]);

        $response->assertOk()
            ->assertJsonPath('expira_en_segundos', 28800); // 8 * 3600 = 28800 segundos

        $plainTextToken = (string) $response->json('token');
        $accessToken = PersonalAccessToken::findToken($plainTextToken);

        $this->assertNotNull($accessToken);
        $this->assertNotNull($accessToken->expires_at);
        $this->assertSame(['role:cliente'], $accessToken->abilities);
        $this->assertSame(
            now()->addMinutes(480)->timestamp,
            $accessToken->expires_at->timestamp
        );

        // A las 7 horas y 59 minutos la sesión del cliente sigue activa
        $this->travel(479)->minutes();
        $this->flushGuards();

        $this->withHeader('Authorization', 'Bearer '.$plainTextToken)
            ->getJson('/api/auth/perfil')
            ->assertOk()
            ->assertJsonPath('correo', $cliente->correo);

        // A las 8 horas y 1 minuto la sesión del cliente ya expiró (401)
        $this->travel(2)->minutes();
        $this->flushGuards();

        $this->withHeader('Authorization', 'Bearer '.$plainTextToken)
            ->getJson('/api/auth/perfil')
            ->assertUnauthorized();
    }

    public function test_admin_login_keeps_current_24_hours_duration_and_revokes_previous_admin_tokens(): void
    {
        $this->freezeTime();

        $admin = Usuario::query()->create([
            'nombre' => 'Admin Plaxtilineas',
            'correo' => 'admin24h@example.com',
            'password' => Hash::make('AdminPass123!'),
            'rol' => RolUsuario::ADMIN->value,
            'email_verificado' => true,
        ]);

        // Primer inicio de sesión de admin
        $firstResponse = $this->postJson('/api/auth/login', [
            'correo' => 'admin24h@example.com',
            'password' => 'AdminPass123!',
        ])->assertOk();

        $firstToken = (string) $firstResponse->json('token');
        $this->assertNotNull(PersonalAccessToken::findToken($firstToken));

        // Segundo inicio de sesión de admin revoca automáticamente el token anterior
        $response = $this->postJson('/api/auth/login', [
            'correo' => 'admin24h@example.com',
            'password' => 'AdminPass123!',
        ]);

        $response->assertOk()
            ->assertJsonPath('expira_en_segundos', 86400); // 24 * 3600 = 86400 segundos

        $this->assertNull(PersonalAccessToken::findToken($firstToken));

        $plainTextToken = (string) $response->json('token');
        $accessToken = PersonalAccessToken::findToken($plainTextToken);

        $this->assertNotNull($accessToken);
        $this->assertNotNull($accessToken->expires_at);
        $this->assertSame(['role:admin'], $accessToken->abilities);
        $this->assertSame(
            now()->addMinutes(1440)->timestamp,
            $accessToken->expires_at->timestamp
        );

        // Después de 10 horas (> 8h de cliente), la sesión del admin sigue activa
        $this->travel(600)->minutes();
        $this->flushGuards();

        $this->withHeader('Authorization', 'Bearer '.$plainTextToken)
            ->getJson('/api/auth/perfil')
            ->assertOk()
            ->assertJsonPath('correo', $admin->correo);

        // Después de 24 horas y 1 minuto, la sesión del admin expira
        $this->travel(841)->minutes();
        $this->flushGuards();

        $this->withHeader('Authorization', 'Bearer '.$plainTextToken)
            ->getJson('/api/auth/perfil')
            ->assertUnauthorized();
    }

    public function test_public_registration_cannot_escalate_privileges_to_admin(): void
    {
        Mail::fake();

        $captchaId = 'captcha-sec-1';
        Captcha::query()->create([
            'id' => $captchaId,
            'codigo' => Hash::make('abcde'),
            'expires_at' => now()->addMinutes(5),
        ]);

        $this->postJson('/api/auth/register', [
            'nombre' => 'Atacante',
            'apellidos' => 'Externo',
            'tipo_documento' => 'CC',
            'numero_documento' => '1094123456',
            'edad' => 30,
            'direccion' => 'Calle 1 # 2-3',
            'ciudad' => 'Armenia',
            'telefono' => '3001234567',
            'correo' => 'atacante@example.com',
            'password' => 'Password123!',
            'rol' => 'admin',
            'captchaId' => $captchaId,
            'captchaCode' => 'abcde',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['rol']);

        $this->assertDatabaseMissing('usuarios', [
            'correo' => 'atacante@example.com',
        ]);
    }

    public function test_verificar_email_does_not_issue_token_for_already_verified_accounts(): void
    {
        $admin = Usuario::query()->create([
            'nombre' => 'Admin Real',
            'correo' => 'admin.real@plaxtilineas.com',
            'password' => Hash::make('AdminPass123!'),
            'rol' => RolUsuario::ADMIN->value,
            'email_verificado' => true,
            'token_verificacion' => null,
        ]);

        $response = $this->getJson('/api/auth/verificar-email?correo=admin.real%40plaxtilineas.com&token=cualquier-cosa');

        $response->assertStatus(400)
            ->assertJsonMissingPath('token');

        $this->assertSame(0, $admin->tokens()->count());
    }

    public function test_admin_with_temporary_password_cannot_access_admin_endpoints_until_changed(): void
    {
        $admin = Usuario::query()->create([
            'nombre' => 'Admin Temp',
            'correo' => 'admin.temp@plaxtilineas.com',
            'password' => Hash::make('Plx-12345'),
            'rol' => RolUsuario::ADMIN->value,
            'email_verificado' => true,
            'requiere_cambio_password' => true,
        ]);

        $loginRes = $this->postJson('/api/auth/login', [
            'correo' => 'admin.temp@plaxtilineas.com',
            'password' => 'Plx-12345',
        ])->assertOk();

        $token = (string) $loginRes->json('token');

        // Intentar acceder a endpoint de administración con contraseña temporal pendiente debe dar 403
        $this->withHeader('Authorization', 'Bearer '.$token)
            ->getJson('/api/admin/auditoria')
            ->assertForbidden();

        // Una vez cambiada la contraseña temporal, el acceso a administración queda habilitado
        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/auth/cambiar-password-temporal', [
                'nueva_password' => 'NuevaClaveSegura2026!',
            ])->assertOk();

        $this->flushGuards();

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->getJson('/api/admin/auditoria')
            ->assertOk();
    }

    private function flushGuards(): void
    {
        app('auth')->forgetGuards();
    }
}
