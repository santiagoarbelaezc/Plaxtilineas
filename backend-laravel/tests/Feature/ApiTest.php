<?php

namespace Tests\Feature;

use App\Enums\RolUsuario;
use App\Models\Usuario;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_api_test_get_endpoint_returns_json(): void
    {
        $response = $this->getJson('/api/test');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'status',
                'message',
                'framework',
                'php_version',
                'environment',
                'server_time',
                'client_ip',
            ])
            ->assertJson([
                'status' => 'success',
            ]);
    }

    public function test_api_test_post_endpoint_echoes_payload(): void
    {
        $admin = Usuario::factory()->create(['rol' => RolUsuario::ADMIN->value]);
        Sanctum::actingAs($admin);

        $payload = ['ping' => 'pong', 'user' => 'Santiago'];
        $response = $this->postJson('/api/test', $payload);

        $response->assertStatus(200)
            ->assertJson([
                'status' => 'success',
                'payload' => $payload,
            ]);
    }

    public function test_api_health_endpoint_returns_healthy(): void
    {
        $response = $this->getJson('/api/health');

        $response->assertStatus(200)
            ->assertJson([
                'status' => 'healthy',
            ]);
    }

    public function test_api_db_check_endpoint_returns_status(): void
    {
        $admin = Usuario::factory()->create(['rol' => RolUsuario::ADMIN->value]);
        Sanctum::actingAs($admin);

        $response = $this->getJson('/api/db-check');

        $response->assertStatus(200)
            ->assertJsonStructure(['status', 'message']);
    }
}
