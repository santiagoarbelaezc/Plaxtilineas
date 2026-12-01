import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, UrlTree } from '@angular/router';
import { AuthGuard } from './auth.guard';
import { AuthService } from '../services/auth.service';

describe('AuthGuard (Seguridad y Antifraude)', () => {
  let guard: AuthGuard;
  let authService: AuthService;
  const mockUrlTree = {} as UrlTree;
  let routerSpy: { parseUrl: jasmine.Spy; createUrlTree: jasmine.Spy; navigate: jasmine.Spy; url: string };

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();

    routerSpy = {
      url: '/',
      parseUrl: jasmine.createSpy('parseUrl').and.returnValue(mockUrlTree),
      createUrlTree: jasmine.createSpy('createUrlTree').and.returnValue(mockUrlTree),
      navigate: jasmine.createSpy('navigate').and.returnValue(Promise.resolve(true))
    };

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        AuthGuard,
        AuthService,
        { provide: Router, useValue: routerSpy }
      ]
    });

    authService = TestBed.inject(AuthService);
    guard = TestBed.inject(AuthGuard);
  });

  afterEach(() => {
    authService.clearSessionState();
    localStorage.clear();
  });

  it('debe permitir acceso a rutas de cliente si hay token vigente', () => {
    localStorage.setItem('token', '10|token_cliente_valido');
    localStorage.setItem('token_expires_at', String(Date.now() + 8 * 60 * 60 * 1000));
    localStorage.setItem('user', JSON.stringify({ id: 10, rol: 'cliente' }));

    expect(guard.canActivate({ routeConfig: { path: 'perfil' } } as any, { url: '/perfil' } as any)).toBeTrue();
  });

  it('debe redirigir al login si NO hay token', () => {
    const result = guard.canActivate({} as any, { url: '/admin/usuarios' } as any);
    expect(routerSpy.createUrlTree).toHaveBeenCalledWith(['/login'], {
      queryParams: { returnUrl: '/admin/usuarios' }
    });
    expect(result).toBe(mockUrlTree);
  });

  it('debe bloquear y limpiar la sesión si el token de 8 horas ya expiró', () => {
    localStorage.setItem('token', '10|token_expirado');
    localStorage.setItem('token_expires_at', String(Date.now() - 1000));
    localStorage.setItem('user', JSON.stringify({ id: 10, rol: 'cliente' }));

    const result = guard.canActivate({} as any, { url: '/perfil' } as any);

    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('token_expires_at')).toBeNull();
    expect(localStorage.getItem('user')).toBeNull();
    expect(routerSpy.createUrlTree).toHaveBeenCalledWith(['/login'], {
      queryParams: { expired: 'true', returnUrl: '/perfil' }
    });
    expect(result).toBe(mockUrlTree);
  });

  it('debe BLOQUEAR a un cliente normal que intente entrar a /admin o /admin/usuarios (canActivate y canActivateChild)', () => {
    localStorage.setItem('token', '15|token_cliente_normal');
    localStorage.setItem('token_expires_at', String(Date.now() + 8 * 60 * 60 * 1000));
    localStorage.setItem('user', JSON.stringify({ id: 15, rol: 'cliente' }));
    authService.currentUser.next({ id: 15, rol: 'cliente' });

    const resParent = guard.canActivate({ routeConfig: { path: 'admin' } } as any, { url: '/admin' } as any);
    expect(routerSpy.createUrlTree).toHaveBeenCalledWith(['/']);
    expect(resParent).toBe(mockUrlTree);

    routerSpy.createUrlTree.calls.reset();
    const resChild = guard.canActivateChild({ routeConfig: { path: 'usuarios' } } as any, { url: '/admin/usuarios' } as any);
    expect(routerSpy.createUrlTree).toHaveBeenCalledWith(['/']);
    expect(resChild).toBe(mockUrlTree);
  });

  it('debe bloquear en /admin un JWT falsificado inyectado en localStorage si el usuario no es admin', () => {
    const fakeJwtPayload = btoa(JSON.stringify({ id: 1, rol: 'admin', exp: 9999999999 }));
    localStorage.setItem('token', `eyJhbGciOiJIUzI1NiJ9.${fakeJwtPayload}.firma_falsa`);
    localStorage.setItem('token_expires_at', String(Date.now() + 60000));
    localStorage.setItem('user', JSON.stringify({ id: 99, rol: 'cliente' }));
    authService.currentUser.next({ id: 99, rol: 'cliente' });

    const res = guard.canActivate({ routeConfig: { path: 'admin' } } as any, { url: '/admin/usuarios' } as any);
    expect(authService.isAdmin()).toBeFalse();
    expect(routerSpy.createUrlTree).toHaveBeenCalledWith(['/']);
    expect(res).toBe(mockUrlTree);
  });

  it('debe permitir acceso a /admin y /admin/usuarios únicamente a un administrador con sesión vigente', () => {
    localStorage.setItem('token', '1|token_admin_real');
    localStorage.setItem('token_expires_at', String(Date.now() + 24 * 60 * 60 * 1000));
    localStorage.setItem('user', JSON.stringify({ id: 1, rol: 'admin' }));
    authService.currentUser.next({ id: 1, rol: 'admin' });

    expect(guard.canActivate({ routeConfig: { path: 'admin' } } as any, { url: '/admin' } as any)).toBeTrue();
    expect(guard.canActivateChild({ routeConfig: { path: 'usuarios' } } as any, { url: '/admin/usuarios' } as any)).toBeTrue();
  });
});
