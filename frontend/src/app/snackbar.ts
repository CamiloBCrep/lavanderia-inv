import { Injectable, signal } from '@angular/core';

export type SnackbarTipo = 'ok' | 'error' | 'info';

@Injectable({ providedIn: 'root' })
export class SnackbarService {
  actual = signal<{ texto: string; tipo: SnackbarTipo } | null>(null);
  private timer: any = null;

  mostrar(texto: string, tipo: SnackbarTipo = 'info') {
    if (!texto) return;
    if (this.timer) clearTimeout(this.timer);
    this.actual.set({ texto, tipo });
    this.timer = setTimeout(() => this.cerrar(), tipo === 'error' ? 5000 : 3500);
  }

  cerrar() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.actual.set(null);
  }
}
