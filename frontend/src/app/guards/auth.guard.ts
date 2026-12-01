import { Injectable, inject } from '@angular/core';
import {
  CanActivate,
  CanActivateChild,
  ActivatedRouteSnapshot,
  RouterStateSnapshot,
  UrlTree,
  Router
} from '@angular/router';
import { AuthService } from '../services/auth.service';

@Injectable({ providedIn: 'root' })
export class AuthGuard implements CanActivate, CanActivateChild {
  private router = inject(Router);
  private authService = inject(AuthService);

  canActivate(
    route: ActivatedRouteSnapshot,
    state: RouterStateSnapshot
  ): boolean | UrlTree {
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('token') : null;

    if (!token) {
      return this.router.createUrlTree(['/login'], {
        queryParams: { returnUrl: state.url }
      });
    }

    if (this.authService.isTokenExpired(token)) {
      console.warn('[AuthGuard] Token expirado. Limpiando sesión...');
      this.authService.clearSessionState();
      return this.router.createUrlTree(['/login'], {
        queryParams: { expired: 'true', returnUrl: state.url }
      });
    }

    const isAdminRoute = state.url.startsWith('/admin') || route.routeConfig?.path === 'admin';
    if (isAdminRoute && !this.authService.isAdmin()) {
      console.warn('[AuthGuard] Acceso denegado a ruta de administración para rol no-admin.');
      return this.router.createUrlTree(['/']);
    }

    return true;
  }

  canActivateChild(
    childRoute: ActivatedRouteSnapshot,
    state: RouterStateSnapshot
  ): boolean | UrlTree {
    return this.canActivate(childRoute, state);
  }
}
