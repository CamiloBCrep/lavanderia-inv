import { Component, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { forkJoin } from 'rxjs';

interface DetalleFila { id: number; minero: string; empresa: string; producto: string; unidad: number; total: number; fecha?: string | number; numero?: number; ticket?: boolean; observaciones?: string; }
interface FilaPivot { minero: string; valores: Record<string, number | string>; total: number; ids: string[]; ticket: boolean; observaciones: string; }
interface Opcion { value: any; label: string; }

@Component({
  selector: 'app-planilla-detalle',
  template: `
    <section class="panel">
      <div class="panel-header">
        <div>
          <h2>Detalle de planilla</h2>
          <p>Consulta los registros por número de planilla y empresa.</p>
        </div>
      </div>

      <div class="toolbar">
        <div class="field">
          <label for="empresa">Empresa</label>
          <select id="empresa" class="select-input" [value]="empresaSel()" (change)="onEmpresa($any($event.target).value)">
            <option value="">Seleccionar empresa...</option>
            @for (e of empresas(); track e) { <option [value]="e">{{ e }}</option> }
          </select>
        </div>
        <div class="field">
          <label for="numero">N° planilla</label>
          <select id="numero" class="select-input" [value]="numeroSel()" (change)="onNumero($any($event.target).value)">
            <option value="">Seleccionar planilla...</option>
            @for (n of numeros(); track n) { <option [value]="n">{{ n }}</option> }
          </select>
        </div>
        <button class="btn btn-primary" (click)="buscar()">Buscar</button>
      </div>

      <div class="add-bar">
        <button class="btn btn-primary add-toggle" (click)="abrir('planilla')"><span class="plus">+</span> Agregar registro</button>
        <button class="btn btn-secondary add-toggle" (click)="abrir('minero')"><span class="plus">+</span> Agregar minero</button>
        <button class="btn btn-secondary add-toggle" (click)="abrir('producto')"><span class="plus">+</span> Agregar producto</button>
      </div>

      @if (mensaje()) {
        <p class="status" [class.error]="tipoMensaje() === 'error'">{{ mensaje() }}</p>
      }

      @if (buscado() && filas().length) {
        <div class="planilla-info">
          <p class="planilla-titulo">Planilla N° {{ numeroSel() }}</p>
          <p class="planilla-fechas">Rango de fechas: {{ rangoFechas() }}</p>
        </div>
      }

      @if (filas().length) {
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Minero</th>
                @for (p of productos(); track p) {
                  <th>{{ p }}</th>
                }
                <th>Total</th>
                <th class="col-compact sticky-col ticket-col"></th>
                <th class="col-compact sticky-col obs-col"></th>
              </tr>
            </thead>
            <tbody>
              @for (f of filas(); track f.minero) {
                <tr>
                  <td>{{ f.minero }}</td>
                  @for (p of productos(); track p) {
                    <td>{{ f.valores[p] ?? '' }}</td>
                  }
                  <td><strong>{{ f.total }}</strong></td>
                  <td class="col-compact sticky-col ticket-col"><input type="checkbox" class="ticket-check" [checked]="f.ticket" (change)="actualizarTicket(f, $any($event.target).checked)" aria-label="Ticket" title="Ticket" /></td>
                  <td class="col-compact sticky-col obs-col">
                    <button class="icon-btn obs" (click)="abrirObs(f)" aria-label="Observaciones" title="Observaciones">
                      <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M4 4h16v12H7l-3 3V4zm2 2v9.17L7.17 14H18V6H6z"/></svg>
                    </button>
                  </td>
                </tr>
              }
            </tbody>
            <tfoot>
              <tr class="total-row">
                <td><strong>Total general</strong></td>
                @for (p of productos(); track p) { <td></td> }
                <td><strong>{{ totalGeneral() }}</strong></td>
                <td class="col-compact sticky-col ticket-col"></td>
                <td class="col-compact sticky-col obs-col"></td>
              </tr>
            </tfoot>
          </table>
        </div>
      } @else if (buscado() && !mensaje()) {
        <div class="empty-note">Sin resultados para los filtros indicados.</div>
      }

      @if (modal(); as m) {
        <div class="modal-backdrop" (click)="cerrar()">
          <div class="modal" (click)="$event.stopPropagation()">
            <div class="modal-head">
              <h3>{{ tituloModal() }}</h3>
              <button class="icon-btn edit" (click)="cerrar()" aria-label="Cerrar">✕</button>
            </div>

            @if (modalMsg()) {
              <p class="status" [class.error]="modalTipo() === 'error'" [class.success]="modalTipo() === 'ok'">{{ modalMsg() }}</p>
            }

            <div class="toolbar">
              @if (m === 'planilla') {
                <div class="field">
                  <label>N° ficha</label>
                  <select class="select-input" [value]="numeroNuevo() ? '__nueva__' : (nuevoPlanilla()['numero'] ?? '')" (change)="onNumeroPlanilla($any($event.target).value)">
                    <option value="">Seleccionar ficha...</option>
                    <option value="__nueva__">Nueva ficha...</option>
                    @for (n of numerosPlanilla(); track n) { <option [value]="n">{{ n }}</option> }
                  </select>
                </div>
                <div class="field">
                  <label>Empresa</label>
                  <div class="combo">
                    <input type="text" placeholder="Buscar o escribir empresa..." [value]="empresaPlanilla()"
                      [disabled]="!!nuevoPlanilla()['numero'] && !numeroNuevo()"
                      (focus)="empresaComboAbierto.set(true)"
                      (blur)="empresaComboAbierto.set(false)"
                      (input)="onEmpresaPlanillaInput($any($event.target).value)" />
                    @if (empresaComboAbierto()) {
                      <div class="combo-list">
                        @for (e of empresasPlanillaVisibles(); track e) {
                          <div class="combo-option" (mousedown)="$event.preventDefault(); seleccionarEmpresaPlanilla(e)">{{ e }}</div>
                        }
                        @if (empresaPlanilla().trim() && !existeEmpresaPlanillaExacta()) {
                          <div class="combo-option nuevo" (mousedown)="$event.preventDefault(); empresaComboAbierto.set(false)">Agregar "{{ empresaPlanilla().trim() }}"</div>
                        }
                        @if (!empresasPlanillaVisibles().length && !empresaPlanilla().trim()) {
                          <div class="combo-empty">Sin empresas</div>
                        }
                      </div>
                    }
                  </div>
                </div>
                @if (numeroNuevo()) {
                  <div class="field">
                    <label>Nuevo N° ficha</label>
                    <input type="number" [value]="nuevoPlanilla()['numero'] ?? ''" (input)="setPlanilla('numero', $any($event.target).value)" />
                  </div>
                }
                <div class="field">
                  <label>Minero</label>
                  <div class="combo">
                    <input type="text" placeholder="Buscar o escribir minero..." [value]="mineroFiltro()"
                      (focus)="mineroAbierto.set(true)"
                      (blur)="mineroAbierto.set(false)"
                      (input)="onMineroInput($any($event.target).value)" />
                    @if (mineroAbierto()) {
                      <div class="combo-list">
                        @for (op of minerosVisibles(); track op.value) {
                          <div class="combo-option" (mousedown)="$event.preventDefault(); seleccionarMinero(op)">{{ op.label }}</div>
                        }
                        @if (mineroFiltro().trim() && !existeMineroExacto()) {
                          <div class="combo-option nuevo" (mousedown)="$event.preventDefault(); mineroAbierto.set(false)">Agregar "{{ mineroFiltro().trim() }}"</div>
                        }
                        @if (!minerosVisibles().length && !mineroFiltro().trim()) {
                          <div class="combo-empty">Sin mineros</div>
                        }
                      </div>
                    }
                  </div>
                </div>
                <div class="field field-full">
                  <label>Productos</label>
                  <div class="items-list">
                    @for (it of itemsPlanilla(); track $index) {
                      <div class="item-row">
                        <select class="select-input" [value]="it.idp" (change)="setItem($index, 'idp', $any($event.target).value)">
                          <option value="">Seleccionar producto...</option>
                          @for (op of productosOpts(); track op.value) { <option [value]="'' + op.value">{{ op.label }}</option> }
                        </select>
                        <input type="number" placeholder="Unidad" [value]="it.unidad" (input)="setItem($index, 'unidad', $any($event.target).value)" />
                        <button type="button" class="btn btn-secondary btn-icon" (click)="removeItem($index)" [disabled]="itemsPlanilla().length <= 1" title="Quitar" aria-label="Quitar">✕</button>
                      </div>
                    }
                  </div>
                  <button type="button" class="btn btn-secondary mt-8 add-item-btn" (click)="addItem()">+ Agregar producto</button>
                </div>
                <div class="field field-full">
                  <label>Observaciones</label>
                  <textarea class="obs-textarea" rows="2" placeholder="Observaciones..." [value]="nuevoPlanilla()['observaciones'] ?? ''" (input)="setPlanilla('observaciones', $any($event.target).value)"></textarea>
                </div>
              }

              @if (m === 'minero') {
                <div class="field">
                  <label>Nombre</label>
                  <input type="text" [value]="nuevoMinero()['nombre'] ?? ''" (input)="nuevoMinero.set({ ...nuevoMinero(), nombre: $any($event.target).value })" />
                </div>
                <div class="field">
                  <label>Empresa</label>
                  <div class="combo">
                    <input type="text" placeholder="Buscar o escribir empresa..." [value]="empresaMineroFiltro()"
                      (focus)="empresaComboAbierto.set(true)"
                      (blur)="empresaComboAbierto.set(false)"
                      (input)="onEmpresaMineroInput($any($event.target).value)" />
                    @if (empresaComboAbierto()) {
                      <div class="combo-list">
                        @for (e of empresasVisibles(); track e) {
                          <div class="combo-option" (mousedown)="$event.preventDefault(); seleccionarEmpresa(e)">{{ e }}</div>
                        }
                        @if (empresaMineroFiltro().trim() && !existeEmpresaExacta()) {
                          <div class="combo-option nuevo" (mousedown)="$event.preventDefault(); empresaComboAbierto.set(false)">Agregar "{{ empresaMineroFiltro().trim() }}"</div>
                        }
                        @if (!empresasVisibles().length && !empresaMineroFiltro().trim()) {
                          <div class="combo-empty">Sin empresas</div>
                        }
                      </div>
                    }
                  </div>
                </div>
              }

              @if (m === 'producto') {
                <div class="field">
                  <label>Producto</label>
                  <input type="text" [value]="nuevoProducto()['producto'] ?? ''" (input)="nuevoProducto.set({ ...nuevoProducto(), producto: $any($event.target).value })" />
                </div>
                <div class="field">
                  <label>Precio</label>
                  <input type="number" [value]="nuevoProducto()['precio'] ?? ''" (input)="nuevoProducto.set({ ...nuevoProducto(), precio: $any($event.target).value })" />
                </div>
              }
            </div>

            <div class="table-actions">
              <button class="btn btn-primary" (click)="guardarModal()" [disabled]="m === 'planilla' && !puedeGuardarPlanilla()">Guardar</button>
              <button class="btn btn-secondary" (click)="cerrar()">Cancelar</button>
            </div>
          </div>
        </div>
      }

      @if (obsModal(); as om) {
        <div class="modal-backdrop" (click)="cerrarObs()">
          <div class="modal" (click)="$event.stopPropagation()">
            <div class="modal-head">
              <h3>Observaciones</h3>
              <button class="icon-btn edit" (click)="cerrarObs()" aria-label="Cerrar">✕</button>
            </div>
            <textarea class="obs-textarea" rows="5" placeholder="Sin observaciones" [value]="om.texto" (input)="obsModal.set({ ids: om.ids, texto: $any($event.target).value })"></textarea>
            <div class="table-actions">
              <button class="btn btn-primary" (click)="guardarObs()">Guardar</button>
              <button class="btn btn-secondary" (click)="cerrarObs()">Cancelar</button>
            </div>
          </div>
        </div>
      }
    </section>
  `,
})
export class PlanillaDetalle {
  private http = inject(HttpClient);
  productos = signal<string[]>([]);
  filas = signal<FilaPivot[]>([]);
  numeros = signal<number[]>([]);
  empresas = signal<string[]>([]);
  empresaSel = signal('');
  numeroSel = signal('');
  mensaje = signal('');
  tipoMensaje = signal<'info' | 'error'>('info');
  buscado = signal(false);
  rangoFechas = signal('');
  obsModal = signal<{ ids: string[]; texto: string } | null>(null);

  modal = signal<'planilla' | 'minero' | 'producto' | null>(null);
  modalMsg = signal('');
  modalTipo = signal<'info' | 'error' | 'ok'>('info');
  empresasPlanilla = signal<string[]>([]);
  numerosPlanilla = signal<number[]>([]);
  empresaPlanilla = signal('');
  numeroNuevo = signal(false);
  siguienteNumeroPlanilla = signal<number | null>(null);
  minerosEmpresa = signal<Opcion[]>([]);
  mineroFiltro = signal('');
  mineroAbierto = signal(false);
  productosOpts = signal<Opcion[]>([]);
  empresasTodas = signal<string[]>([]);
  nuevoPlanilla = signal<Record<string, string>>({});
  itemsPlanilla = signal<{ idp: string; unidad: string }[]>([{ idp: '', unidad: '' }]);
  nuevoMinero = signal<Record<string, string>>({ nombre: '', empresa: '' });
  nuevoProducto = signal<Record<string, string>>({ producto: '', precio: '' });
  empresaNueva = signal(false);
  nuevaEmpresa = signal('');
  empresaMineroFiltro = signal('');
  empresaComboAbierto = signal(false);
  validandoEmpresa = signal(false);
  empresaValida = signal(false);
  private empresaAutoFijada = false;
  private empresaTimer: any = null;
  private empresaToken = 0;
  private minerosTodos: { id: any; nombre: string; empresa: string }[] = [];

  constructor() {
    this.cargarFiltros();
  }

  cargarFiltros(empresa?: string, numero?: string) {
    let params = new HttpParams();
    if (empresa) params = params.set('empresa', empresa);
    if (numero) params = params.set('numero', numero);
    this.http.get<any>('/api/planillas/filtros', { params }).subscribe({
      next: f => {
        const empresas = f.empresas ?? [];
        const numeros = f.numeros ?? [];
        if (numero) {
          if (!this.empresas().length) this.empresas.set(empresas);
          if (empresas.length === 1) this.empresaSel.set(empresas[0]);
        } else {
          this.empresas.set(empresas);
        }
        this.numeros.set(numeros);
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
    if (valor) {
      this.cargarFiltros(undefined, valor);
    } else {
      this.empresaSel.set('');
      this.cargarFiltros();
    }
  }

  buscar() {
    const empresa = this.empresaSel();
    const numero = this.numeroSel();
    if (!empresa || !numero) {
      this.mensaje.set('Selecciona empresa y número de planilla.');
      this.tipoMensaje.set('error');
      return;
    }
    let params = new HttpParams().set('empresa', empresa).set('numero', numero);
    this.mensaje.set('Cargando...');
    this.tipoMensaje.set('info');
    this.productos.set([]);
    this.filas.set([]);
    this.rangoFechas.set('');
    this.buscado.set(false);
    this.http.get<DetalleFila[]>('/api/planillas/detalle', { params }).subscribe({
      next: datos => { this.armarPivot(datos); this.mensaje.set(''); this.buscado.set(true); },
      error: () => { this.mensaje.set('No se pudo cargar el detalle.'); this.tipoMensaje.set('error'); this.buscado.set(true); },
    });
  }

  abrir(tipo: 'planilla' | 'minero' | 'producto') {
    this.modal.set(tipo);
    this.modalMsg.set('');
    this.modalTipo.set('info');
    this.empresaNueva.set(false);
    this.nuevaEmpresa.set('');
    if (tipo === 'planilla') {
      this.nuevoPlanilla.set({ numero: '', idm: '', observaciones: '' });
      this.itemsPlanilla.set([{ idp: '', unidad: '' }]);
      this.mineroFiltro.set('');
      this.mineroAbierto.set(false);
      this.empresaMineroFiltro.set('');
      this.empresaComboAbierto.set(false);
      this.cancelarValidacionEmpresa();
      this.empresaAutoFijada = false;
      this.empresaValida.set(false);
      this.validandoEmpresa.set(false);
      this.empresaPlanilla.set('');
      this.numeroNuevo.set(false);
      this.cargarContextoPlanilla();
      this.cargarProductosOpts();
    }
    if (tipo === 'minero') {
      this.nuevoMinero.set({ nombre: '', empresa: '' });
      this.empresaMineroFiltro.set('');
      this.empresaComboAbierto.set(false);
      this.cargarEmpresasTodas();
    }
    if (tipo === 'producto') {
      this.nuevoProducto.set({ producto: '', precio: '' });
    }
  }

  cerrar() { this.modal.set(null); this.modalMsg.set(''); }

  tituloModal() {
    const m = this.modal();
    if (m === 'planilla') return 'Agregar planilla';
    if (m === 'minero') return 'Agregar minero';
    if (m === 'producto') return 'Agregar producto';
    return '';
  }

  cargarContextoPlanilla(empresa?: string, numero?: string) {
    let params: any = {};
    if (empresa) params.empresa = empresa;
    if (numero) params.numero = numero;
    if (empresa || numero) this.validandoEmpresa.set(true);
    this.http.get<any>('/api/planillas/filtros', { params }).subscribe({
      next: f => {
        const empresas = f.empresas ?? [];
        const numeros = f.numeros ?? [];
        this.siguienteNumeroPlanilla.set(f.siguienteNumero ?? null);
        if (numero) {
          if (!this.empresasPlanilla().length) this.empresasPlanilla.set(empresas);
          if (!this.numerosPlanilla().length) this.numerosPlanilla.set(numeros);
          if (empresas.length === 1) {
            this.empresaPlanilla.set(empresas[0]);
            this.empresaValida.set(true);
            this.empresaAutoFijada = true;
            this.aplicarFiltroMineros(empresas[0]);
          } else {
            this.empresaValida.set(false);
            this.aplicarFiltroMineros('');
          }
          this.validandoEmpresa.set(false);
        } else {
          this.empresasPlanilla.set(empresas);
          this.numerosPlanilla.set(numeros);
          if (empresa) {
            const canon = empresas.find((e: string) => e.toLowerCase() === empresa.toLowerCase());
            if (canon) {
              this.empresaPlanilla.set(canon);
              this.empresaValida.set(true);
              this.aplicarFiltroMineros(canon);
            } else {
              this.empresaValida.set(false);
              this.aplicarFiltroMineros(empresa);
            }
          } else {
            this.empresaValida.set(false);
            this.aplicarFiltroMineros('');
          }
          this.validandoEmpresa.set(false);
        }
      },
      error: () => {
        this.validandoEmpresa.set(false);
        this.empresaValida.set(false);
      },
    });
    if (!this.minerosTodos.length) {
      this.http.get<any>('/api/tablas/mineros').subscribe({
        next: t => {
          this.minerosTodos = (t.filas ?? []).map((f: any) => ({ id: f.id, nombre: f.nombre, empresa: f.empresa }));
          this.aplicarFiltroMineros();
        },
      });
    } else {
      this.aplicarFiltroMineros(this.empresaPlanilla());
    }
  }

  cargarProductosOpts() {
    this.http.get<any>('/api/tablas/productos').subscribe({
      next: t => this.productosOpts.set((t.filas ?? []).map((p: any) => ({ value: p.id, label: p.producto }))),
    });
  }

  cargarEmpresasTodas() {
    this.http.get<any>('/api/planillas/filtros').subscribe({
      next: f => this.empresasTodas.set(f.empresas ?? []),
    });
  }

  empresasPlanillaVisibles(): string[] {
    const q = this.empresaPlanilla().trim().toLowerCase();
    const lista = this.empresasPlanilla();
    if (!q) return lista;
    if (lista.some(e => e.toLowerCase() === q)) return lista;
    return lista.filter(e => e.toLowerCase().includes(q));
  }

  existeEmpresaPlanillaExacta() {
    const q = this.empresaPlanilla().trim().toLowerCase();
    return this.empresasPlanilla().some(e => e.toLowerCase() === q);
  }

  private cancelarValidacionEmpresa() {
    if (this.empresaTimer) { clearTimeout(this.empresaTimer); this.empresaTimer = null; }
    this.empresaToken++;
  }

  private validarEmpresaAsync(valor: string) {
    this.cancelarValidacionEmpresa();
    this.empresaValida.set(false);
    const v = valor.trim();
    if (!v) { this.validandoEmpresa.set(false); return; }
    this.validandoEmpresa.set(true);
    const token = this.empresaToken;
    this.empresaTimer = setTimeout(() => {
      this.empresaTimer = null;
      this.http.get<any>('/api/planillas/filtros').subscribe({
        next: f => {
          if (token !== this.empresaToken) return;
          const empresas: string[] = f.empresas ?? [];
          this.empresasPlanilla.set(empresas);
          const canon = empresas.find(e => e.toLowerCase() === v.toLowerCase());
          if (canon) {
            this.empresaPlanilla.set(canon);
            this.aplicarFiltroMineros(canon);
            this.empresaValida.set(true);
          } else {
            this.aplicarFiltroMineros(v);
            this.empresaValida.set(false);
          }
          this.validandoEmpresa.set(false);
        },
        error: () => {
          if (token !== this.empresaToken) return;
          this.empresaValida.set(false);
          this.validandoEmpresa.set(false);
        },
      });
    }, 350);
  }

  onEmpresaPlanillaInput(valor: string) {
    this.empresaPlanilla.set(valor);
    this.empresaComboAbierto.set(true);
    this.empresaAutoFijada = false;
    if (!this.numeroNuevo()) this.setPlanilla('numero', '');
    this.empresaMineroFiltro.set('');
    this.validarEmpresaAsync(valor);
  }

  seleccionarEmpresaPlanilla(valor: string) {
    this.cancelarValidacionEmpresa();
    this.empresaComboAbierto.set(false);
    this.empresaMineroFiltro.set('');
    this.empresaAutoFijada = false;
    this.onEmpresaPlanilla(valor);
  }

  onEmpresaPlanilla(valor: string) {
    this.cancelarValidacionEmpresa();
    this.empresaPlanilla.set(valor);
    this.empresaValida.set(false);
    if (!this.numeroNuevo()) this.setPlanilla('numero', '');
    this.cargarContextoPlanilla(valor || undefined, undefined);
  }

  onNumeroPlanilla(valor: string) {
    this.cancelarValidacionEmpresa();
    if (valor === '__nueva__') {
      this.numeroNuevo.set(true);
      if (this.empresaAutoFijada) {
        this.empresaAutoFijada = false;
        this.empresaPlanilla.set('');
        this.empresaValida.set(false);
        this.aplicarFiltroMineros('');
      }
      const empresa = this.empresaPlanilla();
      this.setPlanilla('numero', String(this.siguienteNumeroPlanilla() ?? ''));
      this.cargarContextoPlanilla(empresa || undefined);
      return;
    }
    this.numeroNuevo.set(false);
    this.setPlanilla('numero', valor);
    this.empresaAutoFijada = false;
    if (valor) {
      this.empresaPlanilla.set('');
      this.empresaValida.set(false);
      this.cargarContextoPlanilla(undefined, valor);
    } else {
      this.empresaPlanilla.set('');
      this.empresaValida.set(false);
      this.cargarContextoPlanilla();
    }
  }

  puedeGuardarPlanilla() {
    if (this.validandoEmpresa() || !this.empresaValida()) return false;
    const p = this.nuevoPlanilla();
    if (!String(p['numero'] ?? '').trim()) return false;
    if (!String(p['idm'] ?? '').trim() && !this.mineroFiltro().trim()) return false;
    const items = this.itemsPlanilla().filter(it => it.idp || String(it.unidad).trim());
    if (!items.length) return false;
    return items.every(it => !!it.idp && Number(it.unidad) > 0);
  }

  minerosVisibles(): Opcion[] {
    const q = this.mineroFiltro().trim().toLowerCase();
    const lista = this.minerosEmpresa();
    if (!q) return lista;
    const actual = lista.find(op => String(op.value) === String(this.nuevoPlanilla()['idm']));
    if (actual && actual.label.toLowerCase() === q) return lista;
    return lista.filter(op => op.label.toLowerCase().includes(q));
  }

  existeMineroExacto() {
    const q = this.mineroFiltro().trim().toLowerCase();
    return this.minerosEmpresa().some(op => op.label.toLowerCase() === q);
  }

  onMineroInput(valor: string) {
    this.mineroFiltro.set(valor);
    this.mineroAbierto.set(true);
    const actual = this.minerosEmpresa().find(op => String(op.value) === String(this.nuevoPlanilla()['idm']));
    if (!actual || actual.label !== valor) this.setPlanilla('idm', '');
  }

  seleccionarMinero(op: Opcion) {
    this.setPlanilla('idm', String(op.value));
    this.mineroFiltro.set(op.label);
    this.mineroAbierto.set(false);
  }

  aplicarFiltroMineros(empresa = this.empresaPlanilla()) {
    const lista = empresa ? this.minerosTodos.filter(m => m.empresa === empresa) : this.minerosTodos;
    this.minerosEmpresa.set(lista.map(m => ({ value: m.id, label: m.nombre })));
    const actual = this.nuevoPlanilla()['idm'];
    if (actual && !lista.some(m => String(m.id) === String(actual))) {
      this.setPlanilla('idm', '');
      this.mineroFiltro.set('');
    }
  }

  setPlanilla(campo: string, valor: string) {
    this.nuevoPlanilla.set({ ...this.nuevoPlanilla(), [campo]: valor });
  }

  addItem() {
    this.itemsPlanilla.set([...this.itemsPlanilla(), { idp: '', unidad: '' }]);
  }

  removeItem(index: number) {
    if (this.itemsPlanilla().length <= 1) return;
    this.itemsPlanilla.set(this.itemsPlanilla().filter((_, i) => i !== index));
  }

  setItem(index: number, campo: 'idp' | 'unidad', valor: string) {
    this.itemsPlanilla.set(this.itemsPlanilla().map((it, i) => i === index ? { ...it, [campo]: valor } : it));
  }

  empresasVisibles(): string[] {
    const q = this.empresaMineroFiltro().trim().toLowerCase();
    const lista = this.empresasTodas();
    if (!q) return lista;
    return lista.filter(e => e.toLowerCase().includes(q));
  }

  existeEmpresaExacta() {
    const q = this.empresaMineroFiltro().trim().toLowerCase();
    return this.empresasTodas().some(e => e.toLowerCase() === q);
  }

  onEmpresaMineroInput(valor: string) {
    this.empresaMineroFiltro.set(valor);
    this.empresaComboAbierto.set(true);
    this.nuevoMinero.set({ ...this.nuevoMinero(), empresa: valor });
  }

  seleccionarEmpresa(valor: string) {
    this.empresaMineroFiltro.set(valor);
    this.empresaComboAbierto.set(false);
    this.nuevoMinero.set({ ...this.nuevoMinero(), empresa: valor });
  }

  onEmpresaMinero(valor: string) {
    if (valor === '__nueva__') {
      this.empresaNueva.set(true);
      this.nuevoMinero.set({ ...this.nuevoMinero(), empresa: this.nuevaEmpresa() });
      return;
    }
    this.empresaNueva.set(false);
    this.nuevaEmpresa.set('');
    this.nuevoMinero.set({ ...this.nuevoMinero(), empresa: valor });
  }

  setNuevaEmpresa(valor: string) {
    this.nuevaEmpresa.set(valor);
    this.nuevoMinero.set({ ...this.nuevoMinero(), empresa: valor });
  }

  guardarModal() {
    const tipo = this.modal();
    if (!tipo) return;
    this.modalMsg.set('Guardando...');
    this.modalTipo.set('info');
    if (tipo === 'planilla') {
      const texto = this.mineroFiltro().trim();
      const idm = this.nuevoPlanilla()['idm'];
      if (!idm && !texto) {
        this.modalMsg.set('Selecciona o escribe un minero.');
        this.modalTipo.set('error');
        return;
      }
      if (!idm && texto) {
        const empresa = this.empresaPlanilla();
        if (!empresa) {
          this.modalMsg.set('Selecciona una empresa primero.');
          this.modalTipo.set('error');
          return;
        }
        this.http.post('/api/tablas/mineros', { nombre: texto, empresa }, { responseType: 'text' }).subscribe({
          next: () => {
            this.http.get<any>('/api/tablas/mineros').subscribe({
              next: t => {
                this.minerosTodos = (t.filas ?? []).map((f: any) => ({ id: f.id, nombre: f.nombre, empresa: f.empresa }));
                this.aplicarFiltroMineros(empresa);
                const nuevo = this.minerosTodos.find(m => m.nombre === texto && m.empresa === empresa);
                if (!nuevo) { this.modalMsg.set('No se pudo agregar el minero.'); this.modalTipo.set('error'); return; }
                this.setPlanilla('idm', String(nuevo.id));
                this.guardarPlanilla();
              },
            });
          },
          error: (e) => { this.modalMsg.set(this.msgError(e, 'No se pudo agregar el minero.')); this.modalTipo.set('error'); },
        });
        return;
      }
      this.guardarPlanilla();
      return;
    }
    if (tipo === 'minero') {
      this.http.post('/api/tablas/mineros', this.nuevoMinero(), { responseType: 'text' }).subscribe({
        next: () => { this.modalMsg.set('Minero agregado.'); this.modalTipo.set('ok'); this.cargarFiltros(this.empresaSel() || undefined, this.numeroSel() || undefined); this.cargarEmpresasTodas(); this.minerosTodos = []; },
        error: (e) => { this.modalMsg.set(this.msgError(e, 'No se pudo agregar el minero.')); this.modalTipo.set('error'); },
      });
      return;
    }
    this.http.post('/api/tablas/productos', this.nuevoProducto(), { responseType: 'text' }).subscribe({
      next: () => { this.modalMsg.set('Producto agregado.'); this.modalTipo.set('ok'); },
      error: (e) => { this.modalMsg.set(this.msgError(e, 'No se pudo agregar el producto.')); this.modalTipo.set('error'); },
    });
  }

  private guardarPlanilla() {
    const items = this.itemsPlanilla()
      .filter(it => it.idp || String(it.unidad).trim())
      .map(it => ({ idp: Number(it.idp), unidad: Number(it.unidad) }));
    if (!items.length) {
      this.modalMsg.set('Agrega al menos un producto.');
      this.modalTipo.set('error');
      return;
    }
    if (items.some(it => !it.idp || !it.unidad || it.unidad <= 0)) {
      this.modalMsg.set('Completa producto y unidad válidos.');
      this.modalTipo.set('error');
      return;
    }
    const payload = {
      numero: Number(this.nuevoPlanilla()['numero']),
      idm: Number(this.nuevoPlanilla()['idm']),
      observaciones: this.nuevoPlanilla()['observaciones'] ?? '',
      items,
    };
    if (!payload.numero || !payload.idm) {
      this.modalMsg.set('Completa empresa, ficha y minero.');
      this.modalTipo.set('error');
      return;
    }
    this.modalMsg.set('Guardando...');
    this.modalTipo.set('info');
    this.http.post('/api/planillas/batch', payload, { responseType: 'text' }).subscribe({
      next: () => {
        this.modalMsg.set('Entrada agregada.');
        this.modalTipo.set('ok');
        this.itemsPlanilla.set([{ idp: '', unidad: '' }]);
        this.cargarFiltros(this.empresaSel() || undefined, this.numeroSel() || undefined);
        if (this.empresaSel() && this.numeroSel()) this.buscar();
      },
      error: (e) => { this.modalMsg.set(this.msgError(e, 'No se pudo agregar la entrada.')); this.modalTipo.set('error'); },
    });
  }

  private msgError(e: any, fallback: string) {
    const body = e?.error;
    if (body?.message) return body.message;
    if (typeof body === 'string') { try { return JSON.parse(body)?.message || fallback; } catch { return fallback; } }
    return fallback;
  }

  actualizarTicket(fila: FilaPivot, checked: boolean) {
    const valor = checked ? 'true' : 'false';
    const reqs = fila.ids.map(id => this.http.put(`/api/tablas/planillas/${encodeURIComponent(id)}`, { ticket: valor }, { responseType: 'text' }));
    if (!reqs.length) return;
    forkJoin(reqs).subscribe({
      next: () => {
        this.filas.set(this.filas().map(f => f.minero === fila.minero ? { ...f, ticket: checked } : f));
        this.mensaje.set('Cambio guardado.');
        this.tipoMensaje.set('info');
      },
      error: (e) => { this.mensaje.set(this.msgError(e, 'No se pudo guardar el ticket.')); this.tipoMensaje.set('error'); },
    });
  }

  abrirObs(fila: FilaPivot) {
    this.obsModal.set({ ids: fila.ids, texto: fila.observaciones });
  }

  cerrarObs() { this.obsModal.set(null); }

  guardarObs() {
    const om = this.obsModal();
    if (!om) return;
    if (!om.ids.length) {
      this.mensaje.set('No se pudo guardar la observación: falta el id de la planilla.');
      this.tipoMensaje.set('error');
      return;
    }
    const reqs = om.ids.map(id => this.http.put(`/api/tablas/planillas/${encodeURIComponent(id)}`, { observaciones: om.texto }, { responseType: 'text' }));
    forkJoin(reqs).subscribe({
      next: () => {
        this.filas.set(this.filas().map(f => om.ids.some(id => f.ids.includes(id)) ? { ...f, observaciones: om.texto } : f));
        this.mensaje.set('Cambio guardado.');
        this.tipoMensaje.set('info');
        this.cerrarObs();
      },
      error: (e) => { this.mensaje.set(this.msgError(e, 'No se pudo guardar la observación.')); this.tipoMensaje.set('error'); },
    });
  }

  private armarPivot(datos: DetalleFila[]) {
    const productos = [...new Set(datos.map(d => d.producto))];
    const mapa = new Map<string, FilaPivot>();
    for (const d of datos) {
      if (!mapa.has(d.minero)) mapa.set(d.minero, { minero: d.minero, valores: {}, total: 0, ids: [], ticket: false, observaciones: '' });
      const fila = mapa.get(d.minero)!;
      const actual = Number(fila.valores[d.producto] ?? 0);
      fila.valores[d.producto] = actual + Number(d.unidad ?? 0);
      fila.total += Number(d.total ?? 0);
      if (d.id != null) fila.ids.push(String(d.id));
      if (d.observaciones && !fila.observaciones.includes(d.observaciones)) {
        fila.observaciones = fila.observaciones ? `${fila.observaciones} | ${d.observaciones}` : d.observaciones;
      }
    }
    for (const fila of mapa.values()) {
      const props = datos.filter(d => d.minero === fila.minero);
      fila.ticket = props.length > 0 && props.every(d => !!d.ticket);
    }
    this.productos.set(productos);
    this.filas.set([...mapa.values()].sort((a, b) => a.minero.localeCompare(b.minero)));
    const fechas = datos
      .map(d => new Date(d.fecha as any))
      .filter(f => !isNaN(f.getTime()))
      .map(f => f.getTime());
    if (fechas.length) {
      const min = new Date(Math.min(...fechas));
      const max = new Date(Math.max(...fechas));
      this.rangoFechas.set(`${this.formatoFecha(min)} - ${this.formatoFecha(max)}`);
    } else {
      this.rangoFechas.set('');
    }
  }

  private formatoFecha(f: Date) {
    const p = (n: number) => String(n).padStart(2, '0');
    return `${p(f.getDate())}/${p(f.getMonth() + 1)}/${f.getFullYear()} ${p(f.getHours())}:${p(f.getMinutes())}`;
  }

  totalGeneral() {
    return this.filas().reduce((acc, f) => acc + f.total, 0);
  }
}
