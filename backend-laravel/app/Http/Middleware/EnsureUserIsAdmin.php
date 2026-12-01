<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Enums\RolUsuario;
use App\Exceptions\Domain\AccesoNoPermitidoException;
use App\Services\AdminAuditService;
use Closure;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

class EnsureUserIsAdmin
{
    public function __construct(
        private readonly AdminAuditService $auditService
    ) {}

    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user) {
            throw new AccesoNoPermitidoException('No autenticado.');
        }

        $rol = isset($user->rol) ? (string) $user->rol : '';

        if ($rol !== RolUsuario::ADMIN->value) {
            throw new AccesoNoPermitidoException('Acceso no permitido. Se requieren permisos de administrador.');
        }

        /** @var mixed $currentToken */
        $currentToken = $user->currentAccessToken();
        if ($currentToken instanceof PersonalAccessToken && $currentToken->exists && ! $user->tokenCan('role:admin')) {
            throw new AccesoNoPermitidoException('El token de sesión no posee privilegios de administrador.');
        }

        if ($user->tienePasswordTemporal()) {
            throw new AccesoNoPermitidoException('Debes cambiar tu contraseña temporal antes de acceder al panel de administración.');
        }

        if (! $request->is('api/admin/auditoria*') && ! $request->is('api/admin/notificaciones-resumen')) {
            $this->auditService->actualizarActividad($user, $request);
        }

        return $next($request);
    }
}
