import { Component, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';

interface Hoja { encabezados: string[]; filas: string[][]; }

@Component({
  selector: 'app-excel',
  template: `
    <section class="panel">
      <div class="panel-header">
        <div>
          <h2>Editar Excel</h2>
          <p>Carga un archivo .xlsx, marca las columnas editables y descarga los cambios.</p>
        </div>
      </div>

      <div class="toolbar">
        <div class="field">
          <label for="archivo-excel">Archivo</label>
          <input id="archivo-excel" type="file" accept=".xlsx" (change)="abrir($event)" />
        </div>
      </div>

      @if (mensaje()) {
        <p class="status" [class.success]="mensaje() === 'Archivo descargado.'" [class.error]="mensaje().startsWith('No se pudo')">{{ mensaje() }}</p>
      }

      @if (hoja(); as h) {
        <p class="status">Marca las columnas que quieres editar.</p>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                @for (t of h.encabezados; track $index) {
                  <th>
                    <label>
                      <input type="checkbox" [checked]="editables().has($index)" (change)="marcar($index)" />
                      <span>{{ t || 'Columna ' + ($index + 1) }}</span>
                    </label>
                  </th>
                }
              </tr>
            </thead>
            <tbody>
              @for (fila of h.filas; track $index; let f = $index) {
                <tr>
                  @for (valor of fila; track $index; let c = $index) {
                    <td>
                      @if (editables().has(c)) {
                        <input class="cell-input" #i [value]="valorActual(f, c, valor)" (input)="cambiar(f, c, i.value)" />
                      } @else {
                        <span class="muted-value">{{ valorActual(f, c, valor) }}</span>
                      }
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
        <div class="table-actions">
          <button class="btn btn-primary" (click)="guardar()">Guardar y descargar</button>
        </div>
      } @else {
        <div class="empty-note">Selecciona un archivo Excel para ver su contenido aquí.</div>
      }
    </section>
  `,
})
export class Excel {
  private http = inject(HttpClient);
  private archivo?: File;
  private cambios = new Map<string, { fila: number; columna: number; valor: string }>();
  hoja = signal<Hoja | null>(null);
  editables = signal(new Set<number>());
  mensaje = signal('');

  abrir(evento: Event) {
    this.archivo = (evento.target as HTMLInputElement).files?.[0];
    if (!this.archivo) return;
    this.cambios.clear();
    this.editables.set(new Set());
    this.hoja.set(null);
    this.mensaje.set('Leyendo archivo...');
    const datos = new FormData();
    datos.append('archivo', this.archivo);
    this.http.post<Hoja>('/api/excel/leer', datos).subscribe({
      next: h => { this.hoja.set(h); this.mensaje.set(''); },
      error: () => this.mensaje.set('No se pudo leer. Usa un .xlsx con encabezados en la fila 1.'),
    });
  }

  marcar(c: number) {
    const nuevo = new Set(this.editables());
    nuevo.has(c) ? nuevo.delete(c) : nuevo.add(c);
    this.editables.set(nuevo);
  }

  valorActual(f: number, c: number, original: string) {
    return this.cambios.get(`${f},${c}`)?.valor ?? original;
  }

  cambiar(fila: number, columna: number, valor: string) {
    this.cambios.set(`${fila},${columna}`, { fila, columna, valor });
  }

  guardar() {
    const datos = new FormData();
    datos.append('archivo', this.archivo!);
    datos.append('cambios', new Blob([JSON.stringify([...this.cambios.values()])], { type: 'application/json' }));
    this.http.post('/api/excel/guardar', datos, { responseType: 'blob' }).subscribe({
      next: blob => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'editado_' + this.archivo!.name;
        a.click();
        URL.revokeObjectURL(a.href);
        this.mensaje.set('Archivo descargado.');
      },
      error: () => this.mensaje.set('No se pudo guardar. Revisa los números, las fechas (AAAA-MM-DD) y que no edites fórmulas.'),
    });
  }
}
