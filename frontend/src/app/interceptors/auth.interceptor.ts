import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

/**
 * Interceptor global de autenticación (Laravel Sanctum Personal Access Tokens).
 *
 * 1. Adjunta el Bearer token opaco de Sanctum a cada petición saliente.
 * 2. Captura errores 401 (token expirado / revocado / inválido) y cierra la sesión
 *    de forma limpia redirigiendo al login.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const token = localStorage.getItem('token');

  // Clonar la petición añadiendo el header Authorization si hay token
  const authReq = token
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(authReq).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401) {
        console.warn('[AuthInterceptor] Token expirado o inválido. Cerrando sesión...');

        // Limpiar sesión local
        localStorage.removeItem('token');
        localStorage.removeItem('token_expires_at');
        localStorage.removeItem('user');
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('plaxtilineas:session-expired'));
        }

        // Redirigir al login si estamos en una ruta protegida (/admin/* o /perfil)
        const currentUrl = router.url;
        if (currentUrl.startsWith('/admin') || currentUrl.startsWith('/perfil')) {
          router.navigate(['/login'], {
            queryParams: { expired: 'true' }
          });
        }
      }

      return throwError(() => error);
    })
  );
};
