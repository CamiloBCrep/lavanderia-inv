import { Routes } from '@angular/router';
import { PlanillaDetalle } from './planilla-detalle';
import { PlanillaTotales } from './planilla-totales';
import { Excel } from './excel';
import { Tablas } from './tablas';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'detalle' },
  { path: 'detalle', component: PlanillaDetalle },
  { path: 'totales', component: PlanillaTotales },
  { path: 'excel', component: Excel },
  { path: 'tablas', component: Tablas },
  { path: '**', redirectTo: 'detalle' },
];
