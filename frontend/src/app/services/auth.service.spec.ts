import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { environment } from '../../enviroments/environment';

describe('AuthService (Sesiones 8h/24h y Antifraude Admin)', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;
  let routerSpy: { navigate: jasmine.Spy; url: string };

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();

    routerSpy = {
      url: '/',
      navigate: jasmine.createSpy('navigate').and.returnValue(Promise.resolve(true))
    };

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        AuthService,
        { provide: Router, useValue: routerSpy }
      ]
    });

    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    service.clearSessionState();
    httpMock.verify();
    localStorage.clear();
  });

  it('asigna 8 horas (28800s) de sesión activa cuando inicia sesión un usuario normal (cliente)', () => {
    const before = Date.now();

    service.login('cliente@example.com', 'Password123!').subscribe();

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/login`);
    expect(req.request.method).toBe('POST');
    req.flush({
      token: '25|token_sanctum_cliente',
      expira_en_segundos: 28800,
      usuario: { id: 25, nombre: 'Cliente', correo: 'cliente@example.com', rol: 'cliente' }
    });

    const expiresAt = Number(localStorage.getItem('token_expires_at'));
    const eightHoursMs = 8 * 60 * 60 * 1000;

    expect(expiresAt).toBeGreaterThanOrEqual(before + eightHoursMs - 1000);
    expect(expiresAt).toBeLessThanOrEqual(Date.now() + eightHoursMs + 1000);
    expect(service.isAdmin()).toBeFalse();
    expect(service.isAuthenticated()).toBeTrue();
  });

  it('mantiene 24 horas (86400s) de sesión activa cuando inicia sesión un administrador', () => {
    const before = Date.now();

    service.login('admin@plaxtilineas.com', 'AdminPass123!').subscribe();

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/login`);
    req.flush({
      token: '1|token_sanctum_admin',
      expira_en_segundos: 86400,
      usuario: { id: 1, nombre: 'Admin', correo: 'admin@plaxtilineas.com', rol: 'admin' }
    });

    const expiresAt = Number(localStorage.getItem('token_expires_at'));
    const twentyFourHoursMs = 24 * 60 * 60 * 1000;

    expect(expiresAt).toBeGreaterThanOrEqual(before + twentyFourHoursMs - 1000);
    expect(service.isAdmin()).toBeTrue();
    expect(service.isAuthenticated()).toBeTrue();
  });

  it('expulsa inmediatamente de /admin si un atacante adultera localStorage con rol="admin" pero el servidor confirma rol="cliente"', () => {
    // Atacante manipula localStorage en DevTools estando en /admin/usuarios
    routerSpy.url = '/admin/usuarios';
    localStorage.setItem('token', '33|token_cliente_real');
    localStorage.setItem('token_expires_at', String(Date.now() + 8 * 60 * 60 * 1000));
    localStorage.setItem('user', JSON.stringify({ id: 33, nombre: 'Atacante', rol: 'admin' }));

    service.checkToken();

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/perfil`);
    // El backend devuelve el rol real desde la base de datos ('cliente')
    req.flush({
      id: 33,
      nombre: 'Atacante',
      correo: 'atacante@example.com',
      rol: 'cliente'
    });

    expect(service.isAdmin()).toBeFalse();
    expect(JSON.parse(localStorage.getItem('user') || '{}').rol).toBe('cliente');
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/']);
  });

  it('limpia toda la sesión reactiva cuando el backend rechaza un token con 401 (evento plaxtilineas:session-expired)', () => {
    localStorage.setItem('token', '1|token_admin');
    localStorage.setItem('token_expires_at', String(Date.now() + 3600000));
    localStorage.setItem('user', JSON.stringify({ id: 1, rol: 'admin' }));
    service.isLoggedIn.next(true);
    service.currentUser.next({ id: 1, rol: 'admin' });

    window.dispatchEvent(new CustomEvent('plaxtilineas:session-expired'));

    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('token_expires_at')).toBeNull();
    expect(localStorage.getItem('user')).toBeNull();
    expect(service.isLoggedIn.value).toBeFalse();
    expect(service.currentUser.value).toBeNull();
    expect(service.isAdmin()).toBeFalse();
  });
});
