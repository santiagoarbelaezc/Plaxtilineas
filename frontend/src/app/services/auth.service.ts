import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable, retry, tap } from 'rxjs';
import { environment } from '../../enviroments/environment';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private static readonly CLIENT_SESSION_DURATION_MS = 8 * 60 * 60 * 1000; // 8 horas (usuarios normales)
  private static readonly ADMIN_SESSION_DURATION_MS = 24 * 60 * 60 * 1000; // 24 horas (administradores)

  private http = inject(HttpClient);
  private router = inject(Router);
  private sessionExpiryTimer: ReturnType<typeof setTimeout> | null = null;

  // Estado global de autenticación
  public isLoggedIn = new BehaviorSubject<boolean>(this.hasToken());
  public currentUser = new BehaviorSubject<any>(null);
  public isLoggingOut = new BehaviorSubject<boolean>(false);

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('plaxtilineas:session-expired', () => {
        this.clearSessionState();
      });
    }
    this.checkToken();
  }

  public hasToken(): boolean {
    if (typeof localStorage === 'undefined') return false;
    const token = localStorage.getItem('token');
    return !!token && !this.isTokenExpired(token);
  }

  /**
   * Verifica de forma síncrona si el usuario cuenta con una sesión activa y vigente.
   */
  public isAuthenticated(): boolean {
    return this.hasToken() && this.isLoggedIn.getValue();
  }

  public isTokenExpired(token: string): boolean {
    if (!token || token.trim() === '') return true;
    if (typeof localStorage === 'undefined') return false;

    const storedExpiresAt = localStorage.getItem('token_expires_at');
    if (!storedExpiresAt) return false;

    const expiresAtMs = Number(storedExpiresAt);
    if (Number.isNaN(expiresAtMs) || expiresAtMs <= 0) return false;

    return Date.now() >= expiresAtMs;
  }

  public isAdmin(): boolean {
    const user = this.currentUser.value;
    if (user && user.rol === 'admin') return true;
    if (typeof localStorage === 'undefined') return false;
    try {
      const cachedUserRaw = localStorage.getItem('user');
      if (cachedUserRaw) {
        const cachedUser = JSON.parse(cachedUserRaw);
        return cachedUser?.rol === 'admin';
      }
    } catch {
      return false;
    }
    return false;
  }

  private saveUserToStorage(user: any): void {
    if (!user || typeof localStorage === 'undefined') return;
    try {
      const prevRaw = localStorage.getItem('user');
      const prev = prevRaw ? JSON.parse(prevRaw) : {};
      const merged = { ...prev, ...user };
      localStorage.setItem('user', JSON.stringify(merged));
      this.currentUser.next(merged);
    } catch {
      this.currentUser.next(user);
    }
  }

  obtenerPerfil(): Observable<any> {
    return this.http.get(`${environment.apiUrl}/auth/perfil`).pipe(
      retry(1),
      tap((user) => this.saveUserToStorage(user))
    );
  }

  checkToken(): void {
    if (typeof localStorage === 'undefined') return;
    const token = localStorage.getItem('token');
    if (token && !this.isTokenExpired(token)) {
      this.isLoggedIn.next(true);

      // Hidratar inmediatamente desde localStorage para evitar campos vacíos ante latencia o 504
      try {
        const cachedUserRaw = localStorage.getItem('user');
        if (cachedUserRaw && !this.currentUser.value) {
          this.currentUser.next(JSON.parse(cachedUserRaw));
        }
      } catch {
        // Ignorar JSON inválido en caché local
      }

      this.syncSessionExpiryTimer(this.currentUser.value);

      this.obtenerPerfil().subscribe({
        next: (user) => {
          this.syncSessionExpiryTimer(user);
          if (user?.rol !== 'admin' && this.router.url.startsWith('/admin')) {
            this.router.navigate(['/']);
          }
        },
        error: (err) => {
          // Solo cerrar sesión si el token fue rechazado (401); nunca en un 504 Gateway Timeout
          if (err?.status === 401) {
            this.logout(false);
          }
        }
      });
    } else {
      this.clearSessionState();
    }
  }

  getCaptcha(): Observable<{ id: string; svg: string }> {
    return this.http.get<{ id: string; svg: string }>(`${environment.apiUrl}/auth/captcha`);
  }

  recuperarPassword(correo: string, captchaId: string, captchaCode: string): Observable<any> {
    return this.http.post(`${environment.apiUrl}/auth/recuperar-password`, {
      correo,
      captchaId,
      captchaCode
    });
  }

  cambiarPasswordTemporal(nuevaPassword: string): Observable<any> {
    const token = localStorage.getItem('token');
    return this.http.post(`${environment.apiUrl}/auth/cambiar-password-temporal`, {
      nueva_password: nuevaPassword
    }, {
      headers: { Authorization: `Bearer ${token}` }
    });
  }

  login(correo: string, password: string): Observable<any> {
    const payload = { 
      correo, 
      password
    };
    return this.http.post<{ token: string, usuario: any, expira_en?: string, expira_en_segundos?: number }>(`${environment.apiUrl}/auth/login`, payload).pipe(
      tap(res => {
        if (res.token) {
          this.persistSession(res.token, res.usuario, res.expira_en, res.expira_en_segundos);
        }
      })
    );
  }

  register(userData: any, captchaData?: { captchaId: string; captchaCode: string }): Observable<any> {
    const payload = { 
      ...userData, 
      captchaId: captchaData?.captchaId,
      captchaCode: captchaData?.captchaCode 
    };
    return this.http.post<{ token?: string, usuario?: any, pendiente_verificacion?: boolean, expira_en?: string, expira_en_segundos?: number }>(`${environment.apiUrl}/auth/register`, payload).pipe(
      tap(res => {
        if (res.token && !res.pendiente_verificacion) {
          this.persistSession(res.token, res.usuario, res.expira_en, res.expira_en_segundos);
        }
      })
    );
  }

  verificarEmail(token: string, correo?: string): Observable<any> {
    const cleanToken = String(token || '').replace(/\D+/g, '').trim();
    const correoPendiente = (correo?.trim() || localStorage.getItem('plaxtilineas_pending_verification_email') || '').toLowerCase();

    return this.http.post<{ token: string, usuario: any, expira_en?: string, expira_en_segundos?: number }>(
      `${environment.apiUrl}/auth/verificar-email`,
      {
        token: cleanToken,
        correo: correoPendiente
      }
    ).pipe(
      tap(res => {
        if (res.token) {
          this.persistSession(res.token, res.usuario, res.expira_en, res.expira_en_segundos);
        }
        localStorage.removeItem('plaxtilineas_pending_verification_email');
      })
    );
  }

  reenviarCodigoVerificacion(correo: string): Observable<{ mensaje: string; cooldown_segundos: number }> {
    const cleanCorreo = (correo?.trim() || localStorage.getItem('plaxtilineas_pending_verification_email') || '').toLowerCase();
    return this.http.post<{ mensaje: string; cooldown_segundos: number }>(
      `${environment.apiUrl}/auth/reenviar-verificacion`,
      { correo: cleanCorreo }
    );
  }

  loginWithGoogle(credential: string): Observable<any> {
    return this.http.post<{ token: string, usuario: any, expira_en?: string, expira_en_segundos?: number }>(`${environment.apiUrl}/auth/google`, { credential }).pipe(
      tap(res => {
        if (res.token) {
          this.persistSession(res.token, res.usuario, res.expira_en, res.expira_en_segundos);
        }
      })
    );
  }

  private persistSession(token: string, usuario?: any, expiraEn?: string, expiraEnSegundos?: number): void {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem('token', token);
    const expiresAtMs = this.resolveExpirationTimestamp(usuario, expiraEn, expiraEnSegundos);
    localStorage.setItem('token_expires_at', String(expiresAtMs));
    this.saveUserToStorage(usuario);
    this.isLoggedIn.next(true);
    this.scheduleSessionExpiry(expiresAtMs);
  }

  private resolveExpirationTimestamp(usuario?: any, expiraEn?: string, expiraEnSegundos?: number): number {
    if (expiraEn) {
      const parsed = Date.parse(expiraEn);
      if (!Number.isNaN(parsed) && parsed > Date.now()) {
        return parsed;
      }
    }
    if (typeof expiraEnSegundos === 'number' && expiraEnSegundos > 0) {
      return Date.now() + expiraEnSegundos * 1000;
    }
    const isAdminUser = usuario?.rol === 'admin';
    const durationMs = isAdminUser
      ? AuthService.ADMIN_SESSION_DURATION_MS
      : AuthService.CLIENT_SESSION_DURATION_MS;
    return Date.now() + durationMs;
  }

  private syncSessionExpiryTimer(user?: any): void {
    if (typeof localStorage === 'undefined') return;
    const rawExpiresAt = localStorage.getItem('token_expires_at');
    let expiresAtMs = rawExpiresAt ? Number(rawExpiresAt) : NaN;
    if (Number.isNaN(expiresAtMs) || expiresAtMs <= 0) {
      expiresAtMs = this.resolveExpirationTimestamp(user);
      localStorage.setItem('token_expires_at', String(expiresAtMs));
    }
    this.scheduleSessionExpiry(expiresAtMs);
  }

  private scheduleSessionExpiry(expiresAtMs: number): void {
    this.clearSessionExpiryTimer();
    const remainingMs = expiresAtMs - Date.now();
    if (remainingMs <= 0) {
      this.handleExpiredSession();
      return;
    }
    // setTimeout admite hasta 2^31 - 1 ms (~24.8 días); tanto 8h como 24h caben holgadamente
    this.sessionExpiryTimer = setTimeout(() => {
      this.handleExpiredSession();
    }, Math.min(remainingMs, 2147483647));
  }

  private clearSessionExpiryTimer(): void {
    if (this.sessionExpiryTimer !== null) {
      clearTimeout(this.sessionExpiryTimer);
      this.sessionExpiryTimer = null;
    }
  }

  public clearSessionState(): void {
    this.clearSessionExpiryTimer();
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('token');
      localStorage.removeItem('token_expires_at');
      localStorage.removeItem('user');
      localStorage.removeItem('plaxtilineas_cart');
    }
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem('plaxtilineas_pending_cart_action');
    }
    this.isLoggedIn.next(false);
    this.currentUser.next(null);
  }

  public handleExpiredSession(): void {
    const currentUrl = this.router.url || '';
    this.clearSessionState();
    if (currentUrl.startsWith('/admin') || currentUrl.startsWith('/perfil')) {
      this.router.navigate(['/login'], {
        queryParams: { expired: 'true' }
      });
    }
  }

  logout(showAnimation = true): void {
    if (showAnimation && this.isLoggingOut.value) return;

    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('token') : null;
    if (token && showAnimation) {
      this.http.post(`${environment.apiUrl}/auth/logout`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      }).subscribe({
        error: () => {
          // Ignorar errores de red al cerrar sesión
        }
      });
    }

    if (showAnimation) {
      this.isLoggingOut.next(true);
      setTimeout(() => {
        this.performLogout();
      }, 2400);
    } else {
      this.performLogout();
    }
  }

  private performLogout(): void {
    this.clearSessionState();
    this.router.navigate(['/']).finally(() => {
      this.isLoggingOut.next(false);
    });
  }

  actualizarPerfil(userData: any): Observable<any> {
    const token = localStorage.getItem('token');
    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    };
    return this.http.put<{ mensaje: string, usuario: any }>(`${environment.apiUrl}/auth/actualizar`, userData, { headers }).pipe(
      tap(res => {
        if (res.usuario) {
          this.saveUserToStorage(res.usuario);
        }
      })
    );
  }

  eliminarCuenta(): Observable<any> {
    const token = localStorage.getItem('token');
    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    };
    return this.http.delete<{ mensaje: string }>(`${environment.apiUrl}/auth/cuenta`, { headers });
  }

  obtenerEstadoLimitePassword(): Observable<{
    limite_password: {
      usados: number;
      maximo: number;
      restantes: number;
      ventana_dias: number;
      permitido: boolean;
      proximo_disponible_en: string | null;
      dias_restantes: number;
    };
  }> {
    const token = localStorage.getItem('token');
    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    };
    return this.http.get<{
      limite_password: {
        usados: number;
        maximo: number;
        restantes: number;
        ventana_dias: number;
        permitido: boolean;
        proximo_disponible_en: string | null;
        dias_restantes: number;
      };
    }>(`${environment.apiUrl}/auth/password/estado`, { headers });
  }

  solicitarCodigoCambioPassword(): Observable<{ mensaje: string; correo_enmascarado: string; expira_minutos: number; cooldown_segundos?: number }> {
    const token = localStorage.getItem('token');
    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    };
    return this.http.post<{ mensaje: string; correo_enmascarado: string; expira_minutos: number; cooldown_segundos?: number }>(
      `${environment.apiUrl}/auth/password/solicitar-codigo`,
      {},
      { headers }
    );
  }

  validarCodigoCambioPassword(codigo: string): Observable<{ valido: boolean; mensaje: string }> {
    const token = localStorage.getItem('token');
    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    };
    return this.http.post<{ valido: boolean; mensaje: string }>(
      `${environment.apiUrl}/auth/password/validar-codigo`,
      { codigo },
      { headers }
    );
  }

  actualizarPasswordConCodigo(payload: {
    codigo: string;
    nueva_password: string;
    nueva_password_confirmation: string;
  }): Observable<{
    mensaje: string;
    limite_password?: {
      usados: number;
      maximo: number;
      restantes: number;
      ventana_dias: number;
      permitido: boolean;
      proximo_disponible_en: string | null;
      dias_restantes: number;
    };
  }> {
    const token = localStorage.getItem('token');
    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    };
    return this.http.post<{
      mensaje: string;
      limite_password?: {
        usados: number;
        maximo: number;
        restantes: number;
        ventana_dias: number;
        permitido: boolean;
        proximo_disponible_en: string | null;
        dias_restantes: number;
      };
    }>(
      `${environment.apiUrl}/auth/password/actualizar`,
      payload,
      { headers }
    );
  }
}
