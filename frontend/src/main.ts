import { bootstrapApplication } from '@angular/platform-browser';
import { AppComponent } from './app/app.component';
import { appConfig } from './app/app.config';

// Migración automática de Service Worker previo (v1 sin connect-src para fuentes/iconos)
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const controllerUrl = navigator.serviceWorker.controller?.scriptURL ?? '';
  if (controllerUrl.endsWith('/ngsw-worker.js') && !sessionStorage.getItem('plx_sw_csp_v2')) {
    sessionStorage.setItem('plx_sw_csp_v2', '1');
    navigator.serviceWorker.getRegistrations().then(regs => {
      Promise.all(regs.map(r => r.unregister())).finally(() => {
        window.location.reload();
      });
    });
  }
}

bootstrapApplication(AppComponent, appConfig)
  .catch(err => console.error(err));
