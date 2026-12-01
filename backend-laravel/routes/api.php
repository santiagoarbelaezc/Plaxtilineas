<?php

declare(strict_types=1);

use App\Http\Controllers\Api\AdminAuditoriaController;
use App\Http\Controllers\Api\AdminUserController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CarritoController;
use App\Http\Controllers\Api\ChatController;
use App\Http\Controllers\Api\ComponentesController;
use App\Http\Controllers\Api\ConfiguracionController;
use App\Http\Controllers\Api\DashboardAssistantController;
use App\Http\Controllers\Api\LeadsController;
use App\Http\Controllers\Api\NotificacionProductoController;
use App\Http\Controllers\Api\PedidoController;
use App\Http\Controllers\Api\PqrsController;
use App\Http\Controllers\Api\StatsController;
use App\Http\Controllers\Api\WompiController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes - Plaxtilineas (Laravel 11)
|--------------------------------------------------------------------------
| Production deployment trigger.
| Backend environment path verified on Hostinger.
*/

// Endpoint de prueba GET
Route::get('/test', function (Request $request) {
    return response()->json([
        'status' => 'success',
        'message' => '¡API Laravel de Plaxtilineas funcionando correctamente! 🚀',
        'framework' => 'Laravel '.app()->version(),
        'php_version' => PHP_VERSION,
        'environment' => app()->environment(),
        'server_time' => now()->toIso8601String(),
        'client_ip' => $request->ip(),
    ]);
});

// Endpoint de prueba POST (solo administradores autenticados)
Route::post('/test', function (Request $request) {
    return response()->json([
        'status' => 'success',
        'message' => 'Petición POST recibida exitosamente en Laravel',
        'payload' => $request->all(),
        'headers' => [
            'content_type' => $request->header('Content-Type'),
            'user_agent' => $request->header('User-Agent'),
        ],
        'server_time' => now()->toIso8601String(),
    ]);
})->middleware(['auth:sanctum', 'admin']);

// Endpoint de salud del servidor
Route::get('/health', function () {
    return response()->json([
        'status' => 'healthy',
        'timestamp' => now()->timestamp,
        'storage_writable' => is_writable(storage_path()),
        'cache_writable' => is_writable(base_path('bootstrap/cache')),
        'php_version' => PHP_VERSION,
        'laravel_version' => app()->version(),
    ]);
});

// Endpoint para probar conexión a base de datos (solo administradores autenticados)
Route::get('/db-check', function () {
    $envPath = base_path('.env');
    $envExists = file_exists($envPath);
    $configCached = app()->configurationIsCached();
    $dbConfig = config('database.connections.mysql', []);
    $isProd = app()->isProduction();

    try {
        DB::connection()->getPdo();
        $dbName = DB::connection()->getDatabaseName();
        $driver = DB::connection()->getDriverName();

        return response()->json([
            'status' => 'success',
            'message' => 'Conexión a la base de datos establecida exitosamente.',
            'driver' => $driver,
            'database' => $isProd ? '***' : $dbName,
            'diagnostics' => [
                'env_file_exists' => $envExists,
                'config_cached' => $configCached,
                'resolved_host' => $isProd ? '***' : ($dbConfig['host'] ?? null),
                'resolved_user' => $isProd ? '***' : ($dbConfig['username'] ?? null),
                'resolved_database' => $isProd ? '***' : ($dbConfig['database'] ?? null),
            ],
        ]);
    } catch (Throwable $e) {
        return response()->json([
            'status' => 'warning',
            'message' => 'No hay conexión a la base de datos aún.',
            'error' => $isProd ? 'Error de conexión a base de datos.' : $e->getMessage(),
            'diagnostics' => [
                'env_file_exists' => $envExists,
                'config_cached' => $configCached,
            ],
        ], 200);
    }
})->middleware(['auth:sanctum', 'admin']);

// Endpoint para limpiar caché de Laravel bajo demanda (solo administradores autenticados)
Route::get('/clear-cache', function () {
    $results = [];
    try {
        Artisan::call('config:clear');
        $results['config:clear'] = trim(Artisan::output());
        Artisan::call('cache:clear');
        $results['cache:clear'] = trim(Artisan::output());
        Artisan::call('route:clear');
        $results['route:clear'] = trim(Artisan::output());

        $cachedConfig = base_path('bootstrap/cache/config.php');
        if (file_exists($cachedConfig)) {
            @unlink($cachedConfig);
            $results['bootstrap_cache_config_deleted'] = true;
        }

        return response()->json([
            'status' => 'success',
            'message' => 'Caché de Laravel limpiada exitosamente.',
            'results' => $results,
        ]);
    } catch (Throwable $e) {
        return response()->json([
            'status' => 'error',
            'message' => 'Error al limpiar la caché: '.$e->getMessage(),
        ], 500);
    }
})->middleware(['auth:sanctum', 'admin']);

// Ruta de usuario autenticado
Route::get('/user', function (Request $request) {
    return $request->user();
})->middleware('auth:sanctum');

// ═════════════════════════════════════════════════════════════════════════════
// AUTHENTICATION  /api/auth/*
// ═════════════════════════════════════════════════════════════════════════════

Route::prefix('auth')->group(function () {
    Route::get('/captcha', [AuthController::class, 'captcha']);
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:auth');
    Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:auth');
    Route::post('/google', [AuthController::class, 'googleLogin'])->middleware('throttle:auth');
    Route::post('/recuperar-password', [AuthController::class, 'recuperarPassword'])->middleware('throttle:auth');
    Route::match(['get', 'post'], '/verificar-email', [AuthController::class, 'verificarEmail'])->middleware('throttle:auth');
    Route::post('/reenviar-verificacion', [AuthController::class, 'reenviarVerificacion'])->middleware('throttle:auth');

    // Rutas protegidas
    Route::middleware('auth:sanctum')->group(function () {
        Route::post('/logout', [AuthController::class, 'logout']);
        Route::post('/cambiar-password-temporal', [AuthController::class, 'cambiarPasswordTemporal']);
        Route::get('/password/estado', [AuthController::class, 'estadoLimitePassword']);
        Route::post('/password/solicitar-codigo', [AuthController::class, 'solicitarCodigoPassword'])->middleware('throttle:auth');
        Route::post('/password/validar-codigo', [AuthController::class, 'validarCodigoPassword'])->middleware('throttle:auth');
        Route::post('/password/actualizar', [AuthController::class, 'actualizarPasswordConCodigo'])->middleware('throttle:auth');
        Route::get('/perfil', [AuthController::class, 'perfil']);
        Route::put('/actualizar', [AuthController::class, 'actualizar']);
        Route::delete('/cuenta', [AuthController::class, 'cuenta']);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// ADMIN USUARIOS & AUDITORÍA  /api/admin/*
// ═════════════════════════════════════════════════════════════════════════════

Route::middleware(['auth:sanctum', 'admin'])->prefix('admin')->group(function () {
    Route::get('/usuarios-detalle', [AdminUserController::class, 'obtenerUsuariosDetalle']);
    Route::delete('/usuarios/{id}', [AdminUserController::class, 'eliminarUsuario']);

    Route::get('/auditoria', [AdminAuditoriaController::class, 'index']);
    Route::get('/auditoria/sesiones', [AdminAuditoriaController::class, 'sesiones']);
});

// ═════════════════════════════════════════════════════════════════════════════
// CARRITO  /api/carrito/*
// ═════════════════════════════════════════════════════════════════════════════

Route::middleware('auth:sanctum')->prefix('carrito')->group(function () {
    Route::get('/', [CarritoController::class, 'index']);
    Route::post('/sync', [CarritoController::class, 'sync']);
});

// ═════════════════════════════════════════════════════════════════════════════
// PEDIDOS  /api/pedidos/*
// ═════════════════════════════════════════════════════════════════════════════

Route::get('/pedidos/reglas-envio', [PedidoController::class, 'reglasEnvio']);

Route::middleware('auth:sanctum')->prefix('pedidos')->group(function () {
    Route::post('/draft', [PedidoController::class, 'crearDraft'])->middleware('throttle:pagos');
    Route::get('/mis-pedidos', [PedidoController::class, 'obtenerMisPedidos']);
    Route::get('/estado', [PedidoController::class, 'verificarEstado']);
    Route::post('/{id}/cancelar', [PedidoController::class, 'cancelar']);
    Route::delete('/{id}', [PedidoController::class, 'eliminar']);

    // Compatibilidad legacy para rutas anidadas bajo /pedidos/admin/
    Route::middleware('admin')->prefix('admin')->group(function () {
        Route::get('/todos', [PedidoController::class, 'adminObtenerTodos']);
        Route::put('/actualizar-estado/{id}', [PedidoController::class, 'adminActualizarEstado']);
    });

});

Route::middleware(['auth:sanctum', 'throttle:pagos'])->post('/productos/verificar-stock', [PedidoController::class, 'verificarStock']);

// Rutas admin estándar
Route::middleware(['auth:sanctum', 'admin'])->prefix('admin')->group(function () {
    Route::get('/pedidos', [PedidoController::class, 'adminObtenerTodos']);
    Route::put('/pedidos/{id}/estado', [PedidoController::class, 'adminActualizarEstado']);
    Route::post('/pedidos/{id}/evidencia-envio', [PedidoController::class, 'adminSubirEvidenciaEnvio']);
    Route::post('/pedidos/{id}/evidencia-entrega', [PedidoController::class, 'adminSubirEvidenciaEntrega']);
    Route::post('/pedidos/{id}/factura-electronica', [PedidoController::class, 'adminSubirFacturaElectronica']);
    Route::delete('/pedidos/{id}', [PedidoController::class, 'adminEliminar']);
});

// ═════════════════════════════════════════════════════════════════════════════
// WOMPI  /api/wompi/*
// ═════════════════════════════════════════════════════════════════════════════

// Notificaciones de productos nuevos (origen: catalogoplaxtilineas.com, firma HMAC)
Route::prefix('notificaciones')->group(function () {
    Route::post('/producto-nuevo', [NotificacionProductoController::class, 'productoNuevo'])
        ->middleware(['throttle:catalogo-notificaciones', 'catalogo.firma']);

    // Baja de novedades en un clic desde el correo
    Route::get('/baja/{token}', [NotificacionProductoController::class, 'baja'])
        ->middleware('throttle:api');
});

Route::prefix('wompi')->group(function () {
    // Generación de datos firmados para checkout (requiere autenticación + límite de peticiones)
    Route::post('/datos-pago', [WompiController::class, 'datosPago'])->middleware(['auth:sanctum', 'throttle:pagos']);

    // Conciliación S2S bajo demanda contra la API oficial de Wompi (requiere autenticación + límite de peticiones)
    Route::post('/verificar-transaccion', [WompiController::class, 'verificarTransaccion'])->middleware(['auth:sanctum', 'throttle:pagos']);

    // Webhook público para eventos de Wompi (protegido por checksum)
    Route::post('/webhook', [WompiController::class, 'webhook'])->middleware('throttle:wompi-webhook');
});

// ═════════════════════════════════════════════════════════════════════════════
// PQRS  /api/pqrs/*
// ═════════════════════════════════════════════════════════════════════════════

Route::prefix('pqrs')->group(function () {
    Route::post('/', [PqrsController::class, 'crearPQR'])->middleware('throttle:auth');
    Route::get('/consulta/{id}', [PqrsController::class, 'obtenerPQRPorId'])->middleware('throttle:api');

    Route::middleware(['auth:sanctum', 'admin'])->group(function () {
        Route::get('/', [PqrsController::class, 'obtenerPQRS']);
        Route::get('/estadisticas', [PqrsController::class, 'obtenerEstadisticas']);
        Route::get('/ultimas', [PqrsController::class, 'obtenerUltimaPQR']);
        Route::get('/buscar', [PqrsController::class, 'buscarPQRS']);
        Route::put('/{id}/estado', [PqrsController::class, 'actualizarEstadoPQR']);
        Route::post('/{id}/respuestas', [PqrsController::class, 'agregarRespuesta']);
        Route::delete('/{id}', [PqrsController::class, 'eliminarPQR']);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// CHAT ASISTENTE MATEO  /api/chat/*
// ═════════════════════════════════════════════════════════════════════════════

Route::prefix('chat')->middleware('throttle:chat')->group(function () {
    Route::post('/', [ChatController::class, 'chat']);
    Route::get('/historial', [ChatController::class, 'historial']);
    Route::delete('/limpiar', [ChatController::class, 'limpiar']);
});

// ═════════════════════════════════════════════════════════════════════════════
// DASHBOARD ASSISTANT  /api/dashboard-assistant
// ═════════════════════════════════════════════════════════════════════════════

Route::post('/dashboard-assistant', [DashboardAssistantController::class, 'chat'])
    ->middleware(['auth:sanctum', 'admin']);

// ═════════════════════════════════════════════════════════════════════════════
// LEADS  /api/leads/*
// ═════════════════════════════════════════════════════════════════════════════

Route::prefix('leads')->group(function () {
    Route::post('/', [LeadsController::class, 'create'])->middleware('throttle:auth');

    Route::middleware(['auth:sanctum', 'admin'])->group(function () {
        Route::get('/stats', [LeadsController::class, 'getStats']);
        Route::get('/', [LeadsController::class, 'getAll']);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// COMPONENTES DINÁMICOS /api/componentes/*
// ═════════════════════════════════════════════════════════════════════════════

Route::prefix('componentes')->group(function () {
    Route::get('/', [ComponentesController::class, 'index']);

    Route::middleware(['auth:sanctum', 'admin'])->group(function () {
        Route::post('/upload', [ComponentesController::class, 'uploadImage']);
        Route::put('/reordenar', [ComponentesController::class, 'reordenar']);
        Route::post('/', [ComponentesController::class, 'create']);
        Route::put('/{id}', [ComponentesController::class, 'update']);
        Route::delete('/{id}', [ComponentesController::class, 'delete']);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// CONFIGURACIONES /api/configuraciones/*
// ═════════════════════════════════════════════════════════════════════════════

Route::prefix('configuraciones')->group(function () {
    Route::get('/', [ConfiguracionController::class, 'getAll']);
    Route::put('/{clave}', [ConfiguracionController::class, 'update'])->middleware(['auth:sanctum', 'admin']);
});

// ═════════════════════════════════════════════════════════════════════════════
// ESTADÍSTICAS Y ANALÍTICA /api/stats/*
// ═════════════════════════════════════════════════════════════════════════════

Route::prefix('stats')->group(function () {
    Route::post('/track', [StatsController::class, 'track']);
    Route::get('/dashboard', [StatsController::class, 'getDashboardStats'])->middleware(['auth:sanctum', 'admin']);
});
