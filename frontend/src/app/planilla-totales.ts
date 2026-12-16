import { Component, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';

interface TotalItem { producto: string; cantidad: number; total: number; }
interface TotalesResp { items: TotalItem[]; totalGeneral: number; }

@Component({
  selector: 'app-planilla-totales',
  template: `
    <section class="panel">
      <div class="panel-header">
        <div>
          <h2>Totales de planilla</h2>
          <p>Resumen de cantidades y totales por producto.</p>
        </div>
      </div>

      <div class="toolbar">
        <div class="field">
          <label for="empresa-t">Empresa</label>
          <select id="empresa-t" class="select-input" [value]="empresaSel()" (change)="onEmpresa($any($event.target).value)" [disabled]="!!numeroSel()">
            <option value="">Seleccionar empresa...</option>
            @for (e of empresas(); track e) { <option [value]="e">{{ e }}</option> }
          </select>
        </div>
        <div class="field">
          <label for="numero-t">N° planilla</label>
          <select id="numero-t" class="select-input" [value]="numeroSel()" (change)="onNumero($any($event.target).value)">
            <option value="">Seleccionar planilla...</option>
            @for (n of numeros(); track n) { <option [value]="n">{{ n }}</option> }
          </select>
        </div>
        <button class="btn btn-primary" (click)="buscar()">Buscar</button>
      </div>

      @if (mensaje()) {
        <p class="status" [class.error]="tipoMensaje() === 'error'">{{ mensaje() }}</p>
      }

      @if (items().length) {
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Producto</th>
                <th>Cantidad</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              @for (item of items(); track item.producto) {
                <tr>
                  <td>{{ item.producto }}</td>
                  <td>{{ item.cantidad }}</td>
                  <td>{{ item.total }}</td>
                </tr>
              }
            </tbody>
            <tfoot>
              <tr class="total-row">
                <td><strong>Total general</strong></td>
                <td></td>
                <td><strong>{{ totalGeneral() }}</strong></td>
              </tr>
            </tfoot>
          </table>
        </div>
      } @else if (buscado() && !mensaje()) {
        <div class="empty-note">Sin resultados para los filtros indicados.</div>
      }
    </section>
  `,
})
export class PlanillaTotales {
  private http = inject(HttpClient);
  items = signal<TotalItem[]>([]);
  totalGeneral = signal<number>(0);
  numeros = signal<number[]>([]);
  empresas = signal<string[]>([]);
  empresaSel = signal('');
  numeroSel = signal('');
  mensaje = signal('');
  tipoMensaje = signal<'info' | 'error'>('info');
  buscado = signal(false);

  constructor() {
    this.cargarFiltros();
  }

  cargarFiltros(empresa?: string, numero?: string) {
    let params = new HttpParams();
    if (empresa) params = params.set('empresa', empresa);
    if (numero) params = params.set('numero', numero);
    this.http.get<any>('/api/planillas/filtros', { params }).subscribe({
      next: f => {
        this.empresas.set(f.empresas ?? []);
        this.numeros.set(f.numeros ?? []);
        if (numero && (f.empresas ?? []).length === 1) this.empresaSel.set(f.empresas[0]);
      },
    });
  }

  onEmpresa(valor: string) {
    this.empresaSel.set(valor);
    this.numeroSel.set('');
    this.cargarFiltros(valor || undefined, undefined);
  }

  onNumero(valor: string) {
    this.numeroSel.set(valor);
    if (valor) this.cargarFiltros(undefined, valor);
    else { this.empresaSel.set(''); this.cargarFiltros(); }
  }

  buscar() {
    const empresa = this.empresaSel();
    const numero = this.numeroSel();
    if (!empresa || !numero) {
      this.mensaje.set('Selecciona empresa y número de planilla.');
      this.tipoMensaje.set('error');
      return;
    }
    const params = new HttpParams().set('empresa', empresa).set('numero', numero);
    this.mensaje.set('Cargando...');
    this.tipoMensaje.set('info');
    this.items.set([]);
    this.totalGeneral.set(0);
    this.buscado.set(false);
    this.http.get<TotalesResp>('/api/planillas/totales', { params }).subscribe({
      next: resp => { this.items.set(resp.items ?? []); this.totalGeneral.set(resp.totalGeneral ?? 0); this.mensaje.set(''); this.buscado.set(true); },
      error: () => { this.mensaje.set('No se pudo cargar los totales.'); this.tipoMensaje.set('error'); this.buscado.set(true); },
    });
  }
}
