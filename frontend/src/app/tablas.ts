import { Component, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { KeyValuePipe } from '@angular/common';

interface Opcion { value: any; label: string; }
interface Tabla { editables: string[]; key: string[]; insertables: string[]; filas: Record<string, any>[]; opciones: Record<string, Opcion[]>; total: number; page: number; size: number; opcionesFiltro: Record<string, string[]>; }

@Component({
  selector: 'app-tablas',
  imports: [KeyValuePipe],
  template: `
    <section class="panel">
      <div class="panel-header">
        <div>
          <h2>Panel de administración</h2>
          <p>Administra mineros, productos y planillas desde un solo lugar.</p>
        </div>
      </div>

      <div class="tabs">
        @for (t of tablasDisponibles; track t) {
          <button class="tab-btn" [class.active]="actual === t" (click)="cargar(t)">{{ etiquetaTabla(t) }}</button>
        }
      </div>

      @if (mensaje()) {
        <p class="status" [class.success]="mensaje() === 'Cambio guardado.' || mensaje() === 'Entrada agregada.' || mensaje() === 'Fila eliminada.'" [class.error]="mensaje().startsWith('No se pudo')">{{ mensaje() }}</p>
      }

      @if (tabla(); as t) {
        <div class="add-bar">
          <button class="btn btn-primary add-toggle" (click)="mostrarAgregar.set(!mostrarAgregar())" [attr.aria-label]="textoAgregar()">
            <span class="plus">+</span> {{ textoAgregar() }}
          </button>
        </div>

        @if (mostrarAgregar()) {
          <div class="add-box">
            <p class="add-title">{{ textoAgregar() }}</p>
            <div class="toolbar">
              @if (actual === 'planillas') {
                <div class="field">
                  <label for="pl-numero">N° ficha</label>
                  <select id="pl-numero" class="select-input" [value]="numeroNuevo() ? '__nueva__' : (nuevo()['numero'] ?? '')" (change)="onNumeroPlanilla($any($event.target).value)">
                    <option value="">Seleccionar ficha...</option>
                    <option value="__nueva__">Nueva ficha...</option>
                    @for (n of numerosPlanilla(); track n) { <option [value]="n">{{ n }}</option> }
                  </select>
                </div>
                <div class="field">
                  <label for="pl-empresa">Empresa</label>
                  <select id="pl-empresa" class="select-input" [value]="empresaPlanilla()" (change)="onEmpresaPlanilla($any($event.target).value)" [disabled]="!!nuevo()['numero'] && !numeroNuevo()">
                    <option value="">Seleccionar empresa...</option>
                    @for (e of empresasPlanilla(); track e) { <option [value]="e">{{ e }}</option> }
                  </select>
                </div>
                @if (numeroNuevo()) {
                  <div class="field">
                    <label for="pl-numero-nuevo">Nuevo N° ficha</label>
                    <input id="pl-numero-nuevo" type="number" [value]="nuevo()['numero'] ?? ''" (input)="setNuevo('numero', $any($event.target).value)" />
                  </div>
                }
              }
              @for (col of t.insertables; track col) {
                @if (!(actual === 'planillas' && (col === 'numero' || col === 'idp' || col === 'unidad'))) {
                  <div class="field">
                    <label [attr.for]="'nuevo-' + col">{{ etiqueta(col) }}</label>
                    @if (actual === 'planillas' && col === 'idm') {
                      <div class="combo">
                        <input [id]="'nuevo-' + col" type="text" placeholder="Buscar o escribir minero..." [value]="mineroFiltro()"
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
                    } @else if (actual === 'mineros' && col === 'empresa') {
                      <div class="combo">
                        <input [id]="'nuevo-' + col" type="text" placeholder="Buscar o escribir empresa..." [value]="empresaComboFiltro()"
                          (focus)="empresaComboAbierto.set(true)"
                          (blur)="empresaComboAbierto.set(false)"
                          (input)="onEmpresaComboInput($any($event.target).value)" />
                        @if (empresaComboAbierto()) {
                          <div class="combo-list">
                            @for (op of empresasVisibles(); track op.value) {
                              <div class="combo-option" (mousedown)="$event.preventDefault(); seleccionarEmpresa(op)">{{ op.label }}</div>
                            }
                            @if (empresaComboFiltro().trim() && !existeEmpresaExacta()) {
                              <div class="combo-option nuevo" (mousedown)="$event.preventDefault(); empresaComboAbierto.set(false)">Agregar "{{ empresaComboFiltro().trim() }}"</div>
                            }
                            @if (!empresasVisibles().length && !empresaComboFiltro().trim()) {
                              <div class="combo-empty">Sin empresas</div>
                            }
                          </div>
                        }
                      </div>
                    } @else if (actual === 'planillas' && col === 'ticket') {
                      <input [id]="'nuevo-' + col" type="checkbox" [checked]="nuevo()[col] === 'true'" (change)="setNuevo(col, $any($event.target).checked ? 'true' : 'false')" />
                    } @else if (col === 'observaciones') {
                      <input [id]="'nuevo-' + col" type="text" placeholder="Observaciones..." [value]="nuevo()[col] ?? ''" (input)="setNuevo(col, $any($event.target).value)" />
                    } @else if (t.opciones[col]; as opciones) {
                      <select [id]="'nuevo-' + col" class="select-input" [value]="nuevo()[col] ?? ''" (change)="setNuevo(col, $any($event.target).value)">
                        <option value="">Seleccionar...</option>
                        @for (op of opciones; track op.value) {
                          <option [value]="'' + op.value">{{ op.label }}</option>
                        }
                      </select>
                    } @else {
                      <input [id]="'nuevo-' + col" type="text" [value]="nuevo()[col] ?? ''" (input)="setNuevo(col, $any($event.target).value)" />
                    }
                  </div>
                }
              }
              @if (actual === 'planillas') {
                <div class="field field-full">
                  <label>Productos</label>
                  <div class="items-list">
                    @for (it of itemsPlanilla(); track $index) {
                      <div class="item-row">
                        <select class="select-input" [value]="it.idp" (change)="setItem($index, 'idp', $any($event.target).value)">
                          <option value="">Seleccionar producto...</option>
                          @for (op of (t.opciones['idp'] ?? []); track op.value) { <option [value]="'' + op.value">{{ op.label }}</option> }
                        </select>
                        <input type="number" placeholder="Unidad" [value]="it.unidad" (input)="setItem($index, 'unidad', $any($event.target).value)" />
                        <button type="button" class="btn btn-secondary btn-icon" (click)="removeItem($index)" [disabled]="itemsPlanilla().length <= 1" title="Quitar" aria-label="Quitar">✕</button>
                      </div>
                    }
                  </div>
                  <button type="button" class="btn btn-secondary mt-8 add-item-btn" (click)="addItem()">+ Agregar producto</button>
                </div>
              }
              <button class="btn btn-primary" (click)="crear()" [disabled]="actual === 'planillas' && !puedeGuardarPlanilla()">Guardar</button>
            </div>
          </div>
        }

        <div class="toolbar filtros-bar">
          <div class="field">
            <label for="buscar-tabla">Buscar</label>
            <input id="buscar-tabla" type="text" [value]="q" (input)="q = $any($event.target).value" (keyup.enter)="buscar()" placeholder="Buscar..." />
          </div>
          @if (actual === 'planillas') {
            <div class="field">
              <label for="fecha-desde">Fecha desde</label>
              <input id="fecha-desde" type="date" [value]="filtros['fecha_desde'] ?? ''" (change)="setFiltro('fecha_desde', $any($event.target).value)" />
            </div>
            <div class="field">
              <label for="fecha-hasta">Fecha hasta</label>
              <input id="fecha-hasta" type="date" [value]="filtros['fecha_hasta'] ?? ''" (change)="setFiltro('fecha_hasta', $any($event.target).value)" />
            </div>
          }
          <button class="btn btn-primary" (click)="buscar()">Buscar</button>
          <button class="btn btn-secondary" (click)="limpiarFiltros()">Limpiar</button>
          <span class="muted-value">{{ t.total }} registro(s)</span>
        </div>

        <div class="toolbar paginacion">
          <button class="btn btn-secondary" (click)="irPagina(page - 1)" [disabled]="page <= 1">Anterior</button>
          <span class="muted-value">Página {{ page }} de {{ totalPaginas() }}</span>
          <button class="btn btn-secondary" (click)="irPagina(page + 1)" [disabled]="page >= totalPaginas()">Siguiente</button>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                @for (col of columnasTabla(); track col) {
                  <th [class.col-compact]="columnaCompacta(col)">
                    <div class="th-col">
                      <span class="th-label">
                        {{ etiqueta(col) }}
                        @if (actual === 'planillas' && col === 'fecha') {
                          <button type="button" class="sort-btn" (click)="toggleOrden('fecha')" [title]="orden === 'fecha' && ordenDir === 'asc' ? 'Ordenar descendente' : 'Ordenar ascendente'">
                            {{ orden === 'fecha' && ordenDir === 'asc' ? '↑' : '↓' }}
                          </button>
                        }
                      </span>
                      @if (t.opcionesFiltro[col]?.length) {
                        <select class="select-input th-filter" [value]="filtros[col] ?? ''" (change)="setFiltro(col, $any($event.target).value)">
                          <option value="">Todos</option>
                          @for (op of t.opcionesFiltro[col]; track op) {
                            <option [value]="op">{{ op }}</option>
                          }
                        </select>
                      }
                    </div>
                  </th>
                }
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              @for (fila of t.filas; track claveFila(fila)) {
                <tr>
                  @for (col of columnasTabla(); track col) {
                    <td [class.col-compact]="columnaCompacta(col)">
                      @if (col === 'ticket') {
                        <input type="checkbox" class="ticket-check" [checked]="!!fila['ticket']" (change)="guardar(claveFila(fila), 'ticket', $any($event.target).checked ? 'true' : 'false')" aria-label="Ticket" title="Ticket" />
                      } @else if (puedeEditar(col) && editando() === claveFila(fila)) {
                        <input class="cell-input" #i [value]="fila[col] ?? ''" (change)="guardar(claveFila(fila), col, i.value)" />
                      } @else {
                        <span class="muted-value">{{ fila[col] ?? '' }}</span>
                      }
                    </td>
                  }
                  <td class="acciones">
                    @if (columnasTabla().some(c => puedeEditar(c))) {
                      <button class="icon-btn edit" [class.active]="editando() === claveFila(fila)" (click)="toggleEditar(claveFila(fila))" [attr.aria-label]="editando() === claveFila(fila) ? 'Cerrar edición' : 'Editar'" [attr.title]="editando() === claveFila(fila) ? 'Cerrar edición' : 'Editar'">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zm2.92 2.33H5v-.92l9.06-9.06.92.92L5.92 19.58zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>
                      </button>
                    }
                    @if (actual === 'planillas') {
                      <button class="icon-btn obs" (click)="abrirObs(fila)" aria-label="Observaciones" title="Observaciones">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M4 4h16v12H7l-3 3V4zm2 2v9.17L7.17 14H18V6H6z"/></svg>
                      </button>
                      <button class="icon-btn delete" (click)="eliminar(claveFila(fila))" aria-label="Eliminar" title="Eliminar">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M6 7h12l-1 14H7L6 7zm3-3h6l1 2H8l1-2z"/></svg>
                      </button>
                    }
                  </td>
                </tr>
              }
              @if (!t.filas.length) {
                <tr><td [attr.colspan]="columnasTabla().length + 1" class="muted-value">No hay registros para mostrar.</td></tr>
              }
            </tbody>
          </table>
        </div>

        <div class="toolbar paginacion">
          <button class="btn btn-secondary" (click)="irPagina(page - 1)" [disabled]="page <= 1">Anterior</button>
          <span class="muted-value">Página {{ page }} de {{ totalPaginas() }}</span>
          <button class="btn btn-secondary" (click)="irPagina(page + 1)" [disabled]="page >= totalPaginas()">Siguiente</button>
        </div>
      }

      @if (obsModal(); as om) {
        <div class="modal-backdrop" (click)="cerrarObs()">
          <div class="modal" (click)="$event.stopPropagation()">
            <div class="modal-head">
              <h3>Observaciones</h3>
              <button class="icon-btn edit" (click)="cerrarObs()" aria-label="Cerrar">✕</button>
            </div>
            <textarea class="obs-textarea" rows="5" placeholder="Sin observaciones" [value]="om.texto" (input)="obsModal.set({ id: om.id, texto: $any($event.target).value })"></textarea>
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
export class Tablas {
  private http = inject(HttpClient);
  actual = '';
  tablasDisponibles = ['mineros', 'productos', 'planillas'];
  tabla = signal<Tabla | null>(null);
  mensaje = signal('');
  nuevo = signal<Record<string, string>>({});
  sinOrden = () => 0;
  empresasPlanilla = signal<string[]>([]);
  numerosPlanilla = signal<number[]>([]);
  empresaPlanilla = signal('');
  numeroNuevo = signal(false);
  siguienteNumeroPlanilla = signal<number | null>(null);
  minerosEmpresa = signal<Opcion[]>([]);
  mineroFiltro = signal('');
  mineroAbierto = signal(false);
  private minerosTodos: { id: any; nombre: string; empresa: string }[] = [];
  q = '';
  orden = '';
  ordenDir: 'asc' | 'desc' = 'asc';
  page = 1;
  size = 10;
  filtros: Record<string, string> = {};
  editando = signal<string | null>(null);
  mostrarAgregar = signal(false);
  empresaNueva = signal(false);
  nuevaEmpresa = signal('');
  empresaComboFiltro = signal('');
  empresaComboAbierto = signal(false);
  validandoEmpresa = signal(false);
  empresaValida = signal(false);
  private empresaAutoFijada = false;
  obsModal = signal<{ id: string; texto: string } | null>(null);
  itemsPlanilla = signal<{ idp: string; unidad: string }[]>([{ idp: '', unidad: '' }]);

  constructor() {
    this.cargar('productos');
  }

  cargar(nombre: string) {
    if (this.actual === nombre && this.tabla()) return;
    this.actual = nombre;
    this.tabla.set(null);
    this.nuevo.set({});
    this.empresaPlanilla.set('');
    this.mineroFiltro.set('');
    this.mineroAbierto.set(false);
    this.numeroNuevo.set(false);
    this.empresaNueva.set(false);
    this.nuevaEmpresa.set('');
    this.empresaComboFiltro.set('');
    this.empresaComboAbierto.set(false);
    this.empresaAutoFijada = false;
    this.empresaValida.set(false);
    this.validandoEmpresa.set(false);
    this.mostrarAgregar.set(false);
    this.itemsPlanilla.set([{ idp: '', unidad: '' }]);
    this.editando.set(null);
    this.q = '';
    this.orden = '';
    this.ordenDir = 'asc';
    this.page = 1;
    this.filtros = {};
    this.mensaje.set('Cargando...');
    this.fetchTabla(() => {
      this.nuevo.set(this.inicialNuevo(nombre));
      if (nombre === 'planillas') this.cargarContextoPlanilla();
    });
  }

  fetchTabla(luego?: () => void) {
    let params: any = { q: this.q, page: this.page, size: this.size };
    if (this.orden) { params.orden = this.orden; params.dir = this.ordenDir; }
    for (const k of Object.keys(this.filtros)) if (this.filtros[k]) params['f_' + k] = this.filtros[k];
    this.http.get<Tabla>(`/api/tablas/${this.actual}`, { params }).subscribe({
      next: t => { this.tabla.set(t); this.mensaje.set(''); luego?.(); },
      error: () => this.mensaje.set('No se pudo cargar la tabla.'),
    });
  }

  claveFila(fila: Record<string, any>) {
    const key = this.tabla()?.key ?? ['id'];
    return key.map(k => String(fila[k] ?? '')).join('|');
  }

  setNuevo(col: string, valor: string) {
    this.nuevo.set({ ...this.nuevo(), [col]: valor });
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
            this.empresaPlanilla.set('');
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
    }
  }

  onEmpresaPlanilla(valor: string) {
    this.empresaAutoFijada = false;
    this.empresaPlanilla.set(valor);
    this.empresaValida.set(false);
    if (!this.numeroNuevo()) this.setNuevo('numero', '');
    this.cargarContextoPlanilla(valor || undefined, undefined);
  }

  onNumeroPlanilla(valor: string) {
    if (valor === '__nueva__') {
      this.numeroNuevo.set(true);
      if (this.empresaAutoFijada) {
        this.empresaAutoFijada = false;
        this.empresaPlanilla.set('');
        this.empresaValida.set(false);
        this.aplicarFiltroMineros('');
      }
      const empresa = this.empresaPlanilla();
      this.setNuevo('numero', String(this.siguienteNumeroPlanilla() ?? ''));
      this.cargarContextoPlanilla(empresa || undefined);
      return;
    }
    this.numeroNuevo.set(false);
    this.setNuevo('numero', valor);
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
    const n = this.nuevo();
    if (!String(n['numero'] ?? '').trim()) return false;
    if (!String(n['idm'] ?? '').trim() && !this.mineroFiltro().trim()) return false;
    const items = this.itemsPlanilla().filter(it => it.idp || String(it.unidad).trim());
    if (!items.length) return false;
    return items.every(it => !!it.idp && Number(it.unidad) > 0);
  }

  empresasVisibles(): Opcion[] {
    const q = this.empresaComboFiltro().trim().toLowerCase();
    const lista = this.tabla()?.opciones['empresa'] ?? [];
    if (!q) return lista;
    return lista.filter(op => op.label.toLowerCase().includes(q));
  }

  existeEmpresaExacta() {
    const q = this.empresaComboFiltro().trim().toLowerCase();
    return (this.tabla()?.opciones['empresa'] ?? []).some(op => op.label.toLowerCase() === q);
  }

  onEmpresaComboInput(valor: string) {
    this.empresaComboFiltro.set(valor);
    this.empresaComboAbierto.set(true);
    this.setNuevo('empresa', valor);
  }

  seleccionarEmpresa(op: Opcion) {
    this.empresaComboFiltro.set(op.label);
    this.empresaComboAbierto.set(false);
    this.setNuevo('empresa', String(op.value));
  }

  onEmpresaMinero(valor: string) {
    if (valor === '__nueva__') {
      this.empresaNueva.set(true);
      this.setNuevo('empresa', this.nuevaEmpresa());
      return;
    }
    this.empresaNueva.set(false);
    this.nuevaEmpresa.set('');
    this.setNuevo('empresa', valor);
  }

  setNuevaEmpresa(valor: string) {
    this.nuevaEmpresa.set(valor);
    this.setNuevo('empresa', valor);
  }

  minerosVisibles(): Opcion[] {
    const q = this.mineroFiltro().trim().toLowerCase();
    const lista = this.minerosEmpresa();
    if (!q) return lista;
    const actual = lista.find(op => String(op.value) === String(this.nuevo()['idm']));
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
    const actual = this.minerosEmpresa().find(op => String(op.value) === String(this.nuevo()['idm']));
    if (!actual || actual.label !== valor) this.setNuevo('idm', '');
  }

  seleccionarMinero(op: Opcion) {
    this.setNuevo('idm', String(op.value));
    this.mineroFiltro.set(op.label);
    this.mineroAbierto.set(false);
  }

  aplicarFiltroMineros(empresa = this.empresaPlanilla()) {
    const lista = empresa ? this.minerosTodos.filter(m => m.empresa === empresa) : this.minerosTodos;
    this.minerosEmpresa.set(lista.map(m => ({ value: m.id, label: m.nombre })));
    const actual = this.nuevo()['idm'];
    if (actual && !lista.some(m => String(m.id) === String(actual))) {
      this.setNuevo('idm', '');
      this.mineroFiltro.set('');
    }
  }

  etiqueta(col: string) {
    const map: Record<string, string> = { idm: 'Minero', idp: 'Producto', numero: 'N° ficha', ficha: 'N° ficha', ticket: 'Ticket', observaciones: 'Observaciones' };
    return map[col] ?? col;
  }

  etiquetaTabla(nombre: string) {
    const map: Record<string, string> = { mineros: 'Mineros', productos: 'Productos', planillas: 'Planillas' };
    return map[nombre] ?? nombre;
  }

  textoAgregar() {
    if (this.actual === 'planillas') return 'Agregar entrada';
    if (this.actual === 'productos') return 'Agregar producto';
    if (this.actual === 'mineros') return 'Agregar minero';
    return 'Agregar';
  }

  columnasTabla(): string[] {
    const t = this.tabla();
    if (!t) return [];
    if (t.filas.length) return Object.keys(t.filas[0]).filter(c => c !== 'observaciones' && c !== 'obsid');
    if (this.actual === 'planillas') return ['id', 'fecha', 'ficha', 'empresa', 'minero', 'producto', 'unidad', 'ticket'];
    if (this.actual === 'mineros') return ['id', 'nombre', 'empresa'];
    if (this.actual === 'productos') return ['id', 'producto', 'precio'];
    return [];
  }

  puedeEditar(col: string) {
    return !!this.tabla()?.editables.includes(col);
  }

  columnaCompacta(col: string) {
    if (col === 'ticket' || col === 'id') return true;
    return this.actual === 'planillas' && (col === 'fecha' || col === 'ficha');
  }

  private inicialNuevo(_nombre: string): Record<string, string> {
    return {};
  }

  guardar(id: unknown, columna: string, valor: string) {
    this.http.put(`/api/tablas/${this.actual}/${id}`, { [columna]: valor }, { responseType: 'text' }).subscribe({
      next: () => { this.mensaje.set('Cambio guardado.'); this.fetchTabla(); },
      error: (e) => this.mensaje.set(this.msgError(e, 'No se pudo guardar el cambio.')),
    });
  }

  crear() {
    if (this.actual === 'planillas') {
      const texto = this.mineroFiltro().trim();
      const idm = this.nuevo()['idm'];
      if (!idm && !texto) { this.mensaje.set('Selecciona o escribe un minero.'); return; }
      if (!idm && texto) {
        const empresa = this.empresaPlanilla();
        if (!empresa) { this.mensaje.set('Selecciona una empresa primero.'); return; }
        this.mensaje.set('Guardando...');
        this.http.post('/api/tablas/mineros', { nombre: texto, empresa }, { responseType: 'text' }).subscribe({
          next: () => {
            this.http.get<any>('/api/tablas/mineros').subscribe({
              next: t => {
                this.minerosTodos = (t.filas ?? []).map((f: any) => ({ id: f.id, nombre: f.nombre, empresa: f.empresa }));
                this.aplicarFiltroMineros(empresa);
                const nuevo = this.minerosTodos.find(m => m.nombre === texto && m.empresa === empresa);
                if (!nuevo) { this.mensaje.set('No se pudo agregar el minero.'); return; }
                this.setNuevo('idm', String(nuevo.id));
                this.enviarCrear();
              },
            });
          },
          error: (e) => this.mensaje.set(this.msgError(e, 'No se pudo agregar el minero.')),
        });
        return;
      }
    }
    this.enviarCrear();
  }

  private enviarCrear() {
    if (this.actual === 'planillas') {
      const items = this.itemsPlanilla()
        .filter(it => it.idp || String(it.unidad).trim())
        .map(it => ({ idp: Number(it.idp), unidad: Number(it.unidad) }));
      if (!items.length) { this.mensaje.set('Agrega al menos un producto.'); return; }
      if (items.some(it => !it.idp || !it.unidad || it.unidad <= 0)) { this.mensaje.set('Completa producto y unidad válidos.'); return; }
      const payload = {
        numero: Number(this.nuevo()['numero']),
        idm: Number(this.nuevo()['idm']),
        observaciones: this.nuevo()['observaciones'] ?? '',
        ticket: this.nuevo()['ticket'] === 'true',
        items,
      };
      if (!payload.numero || !payload.idm) { this.mensaje.set('Completa empresa, ficha y minero.'); return; }
      this.mensaje.set('Guardando...');
      this.http.post('/api/planillas/batch', payload, { responseType: 'text' }).subscribe({
        next: () => this.crearOk(),
        error: (e) => this.mensaje.set(this.msgError(e, 'No se pudo agregar la entrada.')),
      });
      return;
    }
    this.mensaje.set('Guardando...');
    this.http.post(`/api/tablas/${this.actual}`, this.nuevo(), { responseType: 'text' }).subscribe({
      next: () => this.crearOk(),
      error: (e) => this.mensaje.set(this.msgError(e, 'No se pudo agregar la entrada.')),
    });
  }

  private crearOk() {
    this.mensaje.set('Entrada agregada.');
    this.nuevo.set(this.inicialNuevo(this.actual));
    this.mostrarAgregar.set(false);
    this.empresaNueva.set(false);
    this.nuevaEmpresa.set('');
    this.empresaComboFiltro.set('');
    this.mineroFiltro.set('');
    this.itemsPlanilla.set([{ idp: '', unidad: '' }]);
    if (this.actual === 'planillas') {
      this.numeroNuevo.set(false);
      this.empresaPlanilla.set('');
      this.cargarContextoPlanilla();
    }
    this.fetchTabla();
  }

  eliminar(id: string) {
    if (!confirm('¿Eliminar esta fila?')) return;
    this.http.delete(`/api/tablas/${this.actual}/${id}`, { responseType: 'text' }).subscribe({
      next: () => { this.mensaje.set('Fila eliminada.'); this.fetchTabla(); },
      error: (e) => this.mensaje.set(this.msgError(e, 'No se pudo eliminar la fila.')),
    });
  }

  toggleEditar(id: string) {
    this.editando.set(this.editando() === id ? null : id);
  }

  abrirObs(fila: Record<string, any>) {
    this.obsModal.set({ id: this.claveFila(fila), texto: String(fila['observaciones'] ?? '') });
  }

  cerrarObs() { this.obsModal.set(null); }

  guardarObs() {
    const om = this.obsModal();
    if (!om) return;
    this.http.put(`/api/tablas/planillas/${encodeURIComponent(om.id)}`, { observaciones: om.texto }, { responseType: 'text' }).subscribe({
      next: () => { this.mensaje.set('Cambio guardado.'); this.cerrarObs(); this.fetchTabla(); },
      error: (e) => this.mensaje.set(this.msgError(e, 'No se pudo guardar la observación.')),
    });
  }

  toggleOrden(col: string) {
    if (this.orden === col) {
      this.ordenDir = this.ordenDir === 'asc' ? 'desc' : 'asc';
    } else {
      this.orden = col;
      this.ordenDir = 'asc';
    }
    this.page = 1;
    this.fetchTabla();
  }

  buscar() { this.page = 1; this.fetchTabla(); }
  setFiltro(col: string, valor: string) { this.filtros[col] = valor; this.page = 1; this.fetchTabla(); }
  limpiarFiltros() { this.q = ''; this.filtros = {}; this.page = 1; this.fetchTabla(); }
  totalPaginas() { const t = this.tabla(); return t ? Math.max(1, Math.ceil(t.total / t.size)) : 1; }
  irPagina(p: number) { this.page = p; this.fetchTabla(); }



  private msgError(e: any, fallback: string) {
    const body = e?.error;
    if (body?.message) return body.message;
    if (typeof body === 'string') {
      try { return JSON.parse(body)?.message || fallback; } catch { return fallback; }
    }
    return fallback;
  }
}
