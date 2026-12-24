import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SnackbarService } from './snackbar';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="app-shell">
      <header class="app-header">
        <span class="eyebrow">Lavandería</span>
        <h1>Panel de inventario</h1>
        <p>Consulta planillas, revisa Excel y administra tablas en un solo lugar.</p>
      </header>
      <nav class="main-nav">
        <a routerLink="/detalle" routerLinkActive="active" class="nav-link">Detalle</a>
        <a routerLink="/totales" routerLinkActive="active" class="nav-link">Totales</a>
        <a routerLink="/excel" routerLinkActive="active" class="nav-link">Excel</a>
        <a routerLink="/tablas" routerLinkActive="active" class="nav-link">Panel de administración</a>
      </nav>
      <router-outlet />
      @if (snack.actual(); as s) {
        <div class="snackbar" [class.ok]="s.tipo === 'ok'" [class.error]="s.tipo === 'error'" role="status" aria-live="polite">
          <span>{{ s.texto }}</span>
          <button type="button" class="snackbar-close" (click)="snack.cerrar()" aria-label="Cerrar">✕</button>
        </div>
      }
    </div>
  `,
})
export class App {
  snack = inject(SnackbarService);
}
