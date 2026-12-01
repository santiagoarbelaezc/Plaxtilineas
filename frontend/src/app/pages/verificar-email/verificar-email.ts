import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-verificar-email',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './verificar-email.html',
  styleUrls: ['./verificar-email.css']
})
export class VerificarEmail implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private authService = inject(AuthService);

  status: 'formulario' | 'cargando' | 'exito' | 'error' = 'formulario';
  codigo = '';
  errorMessage = '';
  correo = '';
  resendCooldown = 0;
  isResending = false;
  resendMsg = '';
  resendType: 'success' | 'error' | '' = '';
  private resendTimer: ReturnType<typeof setInterval> | null = null;

  ngOnInit(): void {
    window.scrollTo(0, 0);
    this.correo = (this.route.snapshot.queryParamMap.get('correo')
      || localStorage.getItem('plaxtilineas_pending_verification_email')
      || '').trim().toLowerCase();
    
    // Si viene un token/código en la URL, auto-procesar
    const token = this.route.snapshot.queryParamMap.get('token') || this.route.snapshot.queryParamMap.get('codigo');
    if (token) {
      this.codigo = token.replace(/\D+/g, '').slice(0, 6);
      this.verificar(this.codigo);
    }
  }

  ngOnDestroy(): void {
    this.stopCooldown();
  }

  onCodigoInput(raw: string): void {
    this.codigo = String(raw || '').replace(/\D+/g, '').slice(0, 6);
  }

  formatCooldown(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  }

  private startCooldown(seconds = 120): void {
    this.stopCooldown();
    this.resendCooldown = Math.max(0, Math.floor(seconds));
    if (this.resendCooldown <= 0) return;
    this.resendTimer = setInterval(() => {
      if (this.resendCooldown <= 1) {
        this.stopCooldown();
      } else {
        this.resendCooldown -= 1;
      }
    }, 1000);
  }

  private stopCooldown(): void {
    if (this.resendTimer !== null) {
      clearInterval(this.resendTimer);
      this.resendTimer = null;
    }
    this.resendCooldown = 0;
  }

  reenviarCodigo(): void {
    if (this.isResending || this.resendCooldown > 0 || !this.correo) return;
    this.isResending = true;
    this.resendMsg = '';
    this.resendType = '';

    this.authService.reenviarCodigoVerificacion(this.correo).subscribe({
      next: (res) => {
        this.isResending = false;
        this.resendType = 'success';
        this.resendMsg = res.mensaje || 'Nuevo código enviado a tu correo.';
        this.startCooldown(res.cooldown_segundos || 120);
      },
      error: (err) => {
        this.isResending = false;
        this.resendType = 'error';
        this.resendMsg = err.error?.error || 'No se pudo reenviar el código.';
        if (typeof err.error?.cooldown_segundos === 'number' && err.error.cooldown_segundos > 0) {
          this.startCooldown(err.error.cooldown_segundos);
        }
      }
    });
  }

  onSubmitCode(): void {
    const cleanCodigo = this.codigo.replace(/\D+/g, '').trim();
    if (cleanCodigo.length !== 6) {
      this.errorMessage = 'El código debe tener exactamente 6 dígitos numéricos.';
      this.status = 'error';
      return;
    }

    this.verificar(cleanCodigo);
  }

  verificar(code: string): void {
    this.status = 'cargando';
    this.authService.verificarEmail(code, this.correo).subscribe({
      next: () => {
        this.stopCooldown();
        this.status = 'exito';
        setTimeout(() => {
          this.router.navigate(['/']);
        }, 3000);
      },
      error: (err) => {
        this.status = 'error';
        this.errorMessage = err.error?.error || 'El código de verificación ingresado no es válido o ha expirado.';
      }
    });
  }

  intentarDeNuevo(): void {
    this.status = 'formulario';
    this.errorMessage = '';
    this.codigo = '';
  }
}
