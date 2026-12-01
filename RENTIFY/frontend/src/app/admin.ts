import { AfterViewInit, Component, Directive, ElementRef, HostListener, inject, NgZone, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, ActivatedRoute, Router } from '@angular/router';
import { Api, Auth, Page, Property, message, money, dateLabel } from './core';
import { StatusComponent } from './shared';
import { createLocationSelector, numericCoordinates, onMapFailure, Coordinates } from './google-maps';

@Directive({ selector: 'textarea.expanding-textarea', standalone: true })
export class ExpandingTextareaDirective implements AfterViewInit, OnDestroy {
  private observer?: ResizeObserver;
  constructor(private element: ElementRef<HTMLTextAreaElement>) {}
  ngAfterViewInit() {
    this.resize();
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(this.element.nativeElement);
  }
  @HostListener('input') onInput() {
    this.resize();
  }
  ngOnDestroy() {
    this.observer?.disconnect();
  }
  private resize() {
    const textarea = this.element.nativeElement;
    textarea.style.height = '47px';
    textarea.style.height = `${Math.max(47, textarea.scrollHeight)}px`;
  }
}
@Component({
  standalone: true,
  imports: [RouterLink, StatusComponent, FormsModule],
  template: `<div class="page admin-view" [class.admin-dashboard]="dashboard" [class.admin-reports]="!dashboard">
    <div class="admin-page-heading">
      <div>
        <span class="eyebrow">{{ dashboard ? 'VISTA GENERAL' : 'ANÁLISIS DEL NEGOCIO' }}</span>
        <h1>{{ dashboard ? 'Hola, ' + auth.user()?.nombre : 'Reportes' }}</h1>
        <p>{{ dashboard ? 'Una mirada clara a tus propiedades y reservas.' : 'Revisá el desempeño de tus alojamientos en el período elegido.' }}</p>
      </div>
      <a routerLink="/admin/propiedades/nueva" class="button admin-primary-action">Nueva propiedad <span aria-hidden="true">+</span></a>
    </div>
    <form class="search-panel admin-filters" (ngSubmit)="load()" [attr.aria-busy]="loading">
      <div class="admin-filter-context">
        <span class="eyebrow">PERÍODO Y ALCANCE</span>
        <span>Elegí los datos que querés consultar.</span>
      </div>
      <label>Desde<input name="desde" type="date" [(ngModel)]="from" /></label>
      <label>Hasta (exclusivo)<input name="hasta" type="date" [(ngModel)]="to" /></label>
      <label>Propiedad
        <select name="property" [(ngModel)]="propertyId">
          <option value="">Todas</option>
          @for (p of properties; track p.id) {
            <option [value]="p.id">{{ p.nombre }}</option>
          }
        </select>
      </label>
      <label>Reporte
        <select name="kind" [(ngModel)]="kind">
          <option value="performance">Desempeño</option>
          <option value="reservations">Reservas</option>
          <option value="income">Ingresos</option>
          <option value="occupancy">Ocupación</option>
          <option value="cancellations">Cancelaciones</option>
        </select>
      </label>
      <button [disabled]="loading">{{ loading ? 'Actualizando…' : 'Aplicar filtros' }}</button>
    </form>
    <app-status [error]="error" [loading]="loading" />
    @if (report) {
      <section class="admin-dashboard__metrics" aria-label="Indicadores del período">
        <div class="metric-grid">
          <article class="admin-metric admin-metric--reservations">
            <small>RESERVAS CONFIRMADAS</small>
            <strong>{{ report.resumen.reservas_confirmadas }}</strong>
            <span>En el período seleccionado</span>
          </article>
          <article class="admin-metric admin-metric--income">
            <small>INGRESOS APROBADOS</small>
            <strong>{{ money(report.resumen.ingresos) }}</strong>
            <span>Pagos de señas recibidos</span>
          </article>
          <article class="admin-metric admin-metric--occupancy">
            <small>OCUPACIÓN</small>
            <strong>{{ report.resumen.ocupacion }}<small>%</small></strong>
            <span>{{ report.resumen.noches_ocupadas }} noches ocupadas</span>
          </article>
          <article class="admin-metric admin-metric--cancellations">
            <small>CANCELACIONES</small>
            <strong>{{ report.resumen.cancelaciones }}</strong>
            <span>Gestionadas en el período</span>
          </article>
        </div>
      </section>
      <article class="surface admin-dashboard__report-card">
        <div class="admin-report-heading">
          <div>
            <span class="eyebrow">{{ kind === 'occupancy' || kind === 'performance' ? 'LECTURA DE OCUPACIÓN' : 'DETALLE' }}</span>
            <h2>{{ kind === 'occupancy' || kind === 'performance' ? 'Ocupación por propiedad' : 'Detalle del reporte' }}</h2>
          </div>
          <span class="admin-report-context">{{ dashboard ? 'Datos del período seleccionado' : 'Resultados filtrados' }}</span>
        </div>
        @if (kind === 'occupancy' || kind === 'performance') {
          <div class="chart admin-occupancy-chart" aria-label="Ocupación por propiedad">
            @for (row of report.filas; track $index) {
              <div class="bar-row">
                <span>{{ row.propiedad }}</span>
                <div class="bar-track"><div [style.width.%]="row.ocupacion"></div></div>
                <b>{{ row.ocupacion }}%</b>
              </div>
            }
          </div>
        }
        <div class="table-scroll">
          <table>
            <thead>
              <tr>
                @for (key of columns; track key) {
                  <th>{{ label(key) }}</th>
                }
              </tr>
            </thead>
            <tbody>
              @for (row of report.filas; track $index) {
                <tr>
                  @for (key of columns; track key) {
                    <td>{{ cell(row[key]) }}</td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
        @if (!report.filas.length) {
          <p class="empty">No hay datos para el período elegido. Probá con otras fechas o propiedades.</p>
        }
      </article>
    }
  </div>`,
})
export class ReportsComponent implements OnInit {
  api = inject(Api);
  auth = inject(Auth);
  route = inject(ActivatedRoute);
  dashboard = this.route.snapshot.data['dashboard'];
  properties: Pick<Property, 'id' | 'nombre'>[] = [];
  report: any;
  kind = 'performance';
  from = '';
  to = '';
  propertyId = '';
  loading = false;
  error = '';
  money = money;
  get columns() {
    return this.report?.filas?.length
      ? Object.keys(this.report.filas[0]).filter(
          (k) =>
            ![
              'propiedad_id',
              'cliente_id',
              'id_transaccion_externa',
              'administrador_id',
              'reserva_id',
            ].includes(k),
        )
      : [];
  }
  async ngOnInit() {
    try {
      this.properties = await this.api.request("/admin/properties/options");
    } catch (e) {
      this.error = message(e);
    }
    await this.load();
  }
  async load() {
    this.loading = true;
    this.error = '';
    try {
      const params = new URLSearchParams();
      if (this.from) params.set('fecha_desde', this.from);
      if (this.to) params.set('fecha_hasta', this.to);
      if (this.propertyId) params.set('propiedad_id', this.propertyId);
      this.report = await this.api.request(`/admin/reports/${this.kind}?${params}`);
    } catch (e) {
      this.error = message(e);
    } finally {
      this.loading = false;
    }
  }
  label(key: string) {
    return key.replaceAll('_', ' ');
  }
  cell(value: any) {
    return typeof value === 'boolean' ? (value ? 'Sí' : 'No') : (value ?? '—');
  }
}
@Component({
  standalone: true,
  imports: [RouterLink, StatusComponent],
  template: `<div class="page admin-properties-page">
    <div class="section-heading">
      <div>
        <span class="eyebrow">TUS ALOJAMIENTOS</span>
        <h1>Propiedades</h1>
      </div>
      <a routerLink="/admin/propiedades/nueva" class="button">Nueva propiedad +</a>
    </div>
    <app-status [error]="error" [loading]="loading" />
    <div class="table-scroll surface">
      <table>
        <thead>
          <tr>
            <th>Alojamiento</th>
            <th>Capacidad</th>
            <th>Precio / noche</th>
            <th>Seña</th>
            <th>Estado</th>
            <th>Gestión</th>
          </tr>
        </thead>
        <tbody>
          @for (p of rows; track p.id) {
            <tr>
              <td class="admin-property-name">
                <img [src]="p.imagenes[0]?.url || '/house.svg'" [alt]="'Imagen de ' + p.nombre" loading="lazy" />
                <span><strong>{{ p.nombre }}</strong
                ><small class="muted">{{ p.direccion }}</small>
                </span>
              </td>
              <td>{{ p.capacidad }} personas</td>
              <td>{{ money(p.precio_noche) }}</td>
              <td>{{ p.porcentaje_sena }}%</td>
              <td>
                <span class="badge" [attr.data-state]="p.estado">{{ p.estado === 'ACTIVA' ? 'Activa' : 'Inactiva' }}</span>
              </td>
              <td><a [routerLink]="['/admin/propiedades', p.id]">Editar →</a></td>
            </tr>
          }
        </tbody>
      </table>
      @if (!loading && !rows.length) {
        <p class="empty">Todavía no cargaste propiedades.</p>
      }
    </div>
    @if (total > limit) {
      <nav class="pagination" aria-label="Paginación de propiedades">
        <button class="secondary" [disabled]="loading || page === 1" (click)="load(page - 1)">
          Anterior
        </button>
        <span>Página {{ page }} de {{ pageCount }}</span>
        <button class="secondary" [disabled]="loading || page >= pageCount" (click)="load(page + 1)">
          Siguiente
        </button>
      </nav>
    }
  </div>`,
})
export class AdminPropertiesComponent implements OnInit {
  api = inject(Api);
  rows: Property[] = [];
  total = 0;
  page = 1;
  readonly limit = 12;
  get pageCount() {
    return Math.max(1, Math.ceil(this.total / this.limit));
  }
  error = '';
  loading = true;
  money = money;
  async ngOnInit() {
    await this.load();
  }
  async load(page = this.page) {
    this.loading = true;
    this.error = '';
    try {
      const result = await this.api.request<Page<Property>>(
        `/admin/properties?page=${page}&limit=${this.limit}`,
      );
      this.rows = result.items;
      this.total = result.total;
      this.page = result.page;
    } catch (e) {
      this.error = message(e);
    } finally {
      this.loading = false;
    }
  }
}
@Component({
  standalone: true,
  imports: [FormsModule, RouterLink, StatusComponent, ExpandingTextareaDirective],
  template: `<div class="page property-editor-page">
    <a routerLink="/admin/propiedades" class="back">← Propiedades</a>
    <h1>{{ id ? 'Editar propiedad' : 'Nuevo lugar, nuevas historias' }}</h1>
    <app-status [loading]="loading" [error]="error" [success]="success" />
    <div class="editor-layout">
      <article class="surface">
        <h2>Información del alojamiento</h2>
        <form #propertyForm="ngForm" (ngSubmit)="propertyForm.valid && save()">
          <div class="form-grid">
            <label
              >Nombre<textarea name="nombre" [(ngModel)]="data.nombre" required minlength="3" rows="1" class="expanding-textarea"></textarea></label
            ><label
              >Tipo<select name="tipo" [(ngModel)]="data.tipo">
                <option>casa</option>
                <option>departamento</option>
                <option>cabaña</option>
                <option>quinta</option>
              </select></label
            >
          </div>
          <label
            >Descripción<textarea
              name="descripcion"
              [(ngModel)]="data.descripcion"
              required
              minlength="10"
              rows="1"
              class="expanding-textarea"
            ></textarea></label
          ><label
            >Dirección<textarea name="direccion" [(ngModel)]="data.direccion" required minlength="5" rows="1" class="expanding-textarea"></textarea></label>
          <div class="form-grid">
            <label
              >Latitud<input
                name="latitud"
                type="number"
                step="any"
                min="-90" max="90"
                [(ngModel)]="data.latitud"
                (ngModelChange)="coordinatesChanged()"
                required /></label
            ><label
              >Longitud<input
                name="longitud"
                type="number"
                step="any"
                min="-180" max="180"
                [(ngModel)]="data.longitud"
                (ngModelChange)="coordinatesChanged()"
                required /></label
            >
          </div>
          <section class="location-selector">
            <h3>Seleccioná la ubicación en el mapa</h3>
            <p class="small muted">Hacé clic o arrastrá el marcador para completar las coordenadas.</p>
            @if (!id && !numericLocation) { <p class="small muted">El mapa comienza en Córdoba; elegí una ubicación o ingresá las coordenadas.</p> }
            @if (mapVisible && !mapUnavailable) {
              <div #locationMap class="location-selector-map" role="region" aria-label="Selector de ubicación del alojamiento"></div>
            } @else if (mapUnavailable) {
              <p class="notice">El mapa no está disponible. Podés ingresar las coordenadas manualmente.</p>
            }
          </section>
          <div class="form-grid">
            <label
              >Huéspedes<input
                name="capacidad"
                type="number"
                min="1"
                max="100"
                [(ngModel)]="data.capacidad"
                required /></label
            ><label
              >Habitaciones<input
                name="habitaciones"
                type="number"
                min="0"
                [(ngModel)]="data.cantidad_habitaciones"
                required /></label
            ><label
              >Baños<input
                name="banos"
                type="number"
                min="1"
                [(ngModel)]="data.cantidad_banos"
                required /></label
            ><label
              >Anticipación máxima (meses)<input
                name="limite"
                type="number"
                min="1"
                max="36"
                [(ngModel)]="data.limite_meses_reserva"
                required /></label
            ><label
              >Hora de ingreso<input
                name="checkin"
                type="time"
                [(ngModel)]="data.hora_checkin"
                required /></label
            ><label
              >Hora de egreso<input
                name="checkout"
                type="time"
                [(ngModel)]="data.hora_checkout"
                required
                [min]="checkoutMinimum"
            /></label>
          </div>
          <div class="inline">
            <label class="checkbox"
              ><input name="mascotas" type="checkbox" [(ngModel)]="data.acepta_mascotas" />Acepta
              mascotas</label
            ><label class="checkbox"
              ><input name="menores" type="checkbox" [(ngModel)]="data.acepta_menores" />Acepta
              menores</label
            >
          </div>
          <h3>Precio y disponibilidad</h3>
          <div class="form-grid">
            <label
              >Precio por noche (ARS)<input
                name="precio"
                type="number"
                min="0.01"
                step="0.01"
                [(ngModel)]="data.precio_noche"
                required /></label
            ><label
              >Seña (%)<input
                name="sena"
                type="number"
                min="0.01"
                max="100"
                step="0.01"
                [(ngModel)]="data.porcentaje_sena"
                required
            /></label>
          </div>
          <label
            >Estado<select name="estado" [(ngModel)]="data.estado">
              <option value="ACTIVA">Activa</option>
              <option value="INACTIVA">Inactiva</option>
            </select></label
          ><button [disabled]="busy || propertyForm.invalid">Guardar propiedad</button>
        </form>
      </article>
      @if (id) {
        <aside>
          <article class="surface">
            <h2>Imágenes</h2>
            <p class="small muted">JPG o PNG · Máximo 5 MB por imagen</p>
            <label class="upload"
              >Agregar imagen<input
                type="file"
                accept="image/jpeg,image/png"
                (change)="upload($event)"
                [disabled]="busy"
            /></label>
            <div class="image-manager">
              @for (img of images; track img.id) {
                <div>
                  <img [src]="img.url" alt="Imagen de la propiedad" /><label
                    >Orden<input
                      type="number"
                      min="0"
                      [ngModel]="img.orden"
                      (ngModelChange)="orderImage(img.id, $event)" /></label
                  ><button class="text-button" (click)="removeImage(img.id)" [disabled]="busy">
                    Eliminar
                  </button>
                </div>
              }
            </div>
          </article>
          <article class="surface">
            <h2>Períodos bloqueados</h2>
            <form #blockForm="ngForm" (ngSubmit)="blockForm.valid && saveBlock()">
              <label
                >Desde<input
                  type="date"
                  name="block_from"
                  [(ngModel)]="block.fecha_desde"
                  required /></label
              ><label
                >Hasta (exclusivo)<input
                  type="date"
                  name="block_to"
                  [(ngModel)]="block.fecha_hasta"
                  required /></label
              ><label
                >Motivo<textarea
                  name="block_reason"
                  [(ngModel)]="block.motivo"
                  required
                  minlength="3"
                  maxlength="300"
                  rows="1"
                  class="expanding-textarea"
                ></textarea></label
              ><button [disabled]="busy || blockForm.invalid">
                {{ blockId ? 'Actualizar período' : 'Bloquear fechas' }}
              </button>
              @if (blockId) {
                <button type="button" class="text-button" (click)="resetBlock()">
                  Cancelar edición
                </button>
              }
            </form>
            @for (b of blocks; track b.id) {
              <div class="blocked-row">
                <b>{{ b.fecha_desde }} → {{ b.fecha_hasta }}</b>
                <p>{{ b.motivo }}</p>
                <button class="text-button" (click)="editBlock(b)">Editar</button
                ><button class="text-button" (click)="removeBlock(b.id)" [disabled]="busy">
                  Eliminar
                </button>
              </div>
            }
          </article>
        </aside>
      }
    </div>
  </div>`,
})
export class PropertyEditorComponent implements OnInit, OnDestroy {
  api = inject(Api);
  auth = inject(Auth);
  private zone = inject(NgZone);
  route = inject(ActivatedRoute);
  router = inject(Router);
  id = Number(this.route.snapshot.paramMap.get('id')) || 0;
  data: Record<string, any> = {
    nombre: '',
    tipo: 'casa',
    descripcion: '',
    direccion: '',
    latitud: null,
    longitud: null,
    capacidad: 2,
    cantidad_habitaciones: 1,
    cantidad_banos: 1,
    hora_checkin: '15:00',
    hora_checkout: '10:00',
    acepta_mascotas: false,
    acepta_menores: true,
    limite_meses_reserva: 12,
    precio_noche: '50000',
    porcentaje_sena: '30',
    estado: 'ACTIVA',
  };
  images: any[] = [];
  blocks: any[] = [];
  block = { fecha_desde: '', fecha_hasta: '', motivo: '' };
  blockId = 0;
  loading = false;
  busy = false;
  error = '';
  success = '';
  mapVisible = !this.id;
  mapUnavailable = false;
  private mapGeneration = 0;
  private locationSelector?: Awaited<ReturnType<typeof createLocationSelector>>;
  private removeMapFailureListener?: () => void;
  @ViewChild('locationMap') set locationMap(element: ElementRef<HTMLElement> | undefined) {
    if (element) void this.initializeLocationMap(element.nativeElement);
  }
  get numericLocation() { return numericCoordinates(this.data['latitud'], this.data['longitud']); }
  async initializeLocationMap(element: HTMLElement) {
    const generation = ++this.mapGeneration;
    this.locationSelector?.destroy();
    this.removeMapFailureListener?.();
    this.removeMapFailureListener = onMapFailure(() => this.zone.run(() => {
      this.mapGeneration++;
      this.locationSelector?.destroy();
      this.locationSelector = undefined;
      this.mapUnavailable = true;
    }));
    try {
      const selector = await createLocationSelector(element, this.numericLocation || { lat: -31.42, lng: -64.18 }, this.auth.mapsJavascriptKey, (position: Coordinates) => this.zone.run(() => {
        this.data['latitud'] = position.lat;
        this.data['longitud'] = position.lng;
      }));
      if (generation !== this.mapGeneration) { selector.destroy(); return; }
      this.locationSelector = selector;
      if (this.numericLocation) selector.setPosition(this.numericLocation);
    } catch {
      if (generation === this.mapGeneration) this.mapUnavailable = true;
    }
  }
  coordinatesChanged() {
    const position = this.numericLocation;
    if (position) this.locationSelector?.setPosition(position);
  }
  ngOnDestroy() {
    this.mapGeneration++;
    this.removeMapFailureListener?.();
    this.locationSelector?.destroy();
    this.locationSelector = undefined;
  }
  get checkoutMinimum() {
    return this.data['hora_checkin'] >= '12:00' ? '00:00' : this.data['hora_checkin'];
  }
  async ngOnInit() {
    if (this.id) {
      this.loading = true;
      try {
        await this.reload();
      } catch (e) {
        this.error = message(e);
      } finally {
        this.loading = false;
      }
    }
  }
  async reload() {
    const p = await this.api.request<Property>(`/admin/properties/${this.id}`);
    this.images = p.imagenes;
    for (const key of Object.keys(this.data)) this.data[key] = (p as any)[key];
    this.data['latitud'] = Number(p.latitud);
    this.data['longitud'] = Number(p.longitud);
    this.mapVisible = true;
    this.coordinatesChanged();
    this.blocks = await this.api.request(`/admin/properties/${this.id}/blocked-periods`);
  }
  async action(fn: () => Promise<void>) {
    this.busy = true;
    this.error = '';
    this.success = '';
    try {
      await fn();
    } catch (e) {
      this.error = message(e);
    } finally {
      this.busy = false;
    }
  }
  save() {
    return this.action(async () => {
      if (!this.numericLocation) throw new Error('Ingresá una ubicación válida.');
      const body = {
        ...this.data,
        precio_noche: String(this.data['precio_noche']),
        porcentaje_sena: String(this.data['porcentaje_sena']),
      };
      const p = await this.api.request(
        this.id ? `/admin/properties/${this.id}` : '/admin/properties',
        this.id ? 'PATCH' : 'POST',
        body,
      );
      this.success = 'Propiedad guardada.';
      if (!this.id) {
        this.id = p.id;
        await this.router.navigate(['/admin/propiedades', p.id]);
      }
      await this.reload();
    });
  }
  upload(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    return this.action(async () => {
      const form = new FormData();
      form.append('file', file);
      await this.api.request(`/admin/properties/${this.id}/images`, 'POST', form);
      await this.reload();
      this.success = 'Imagen agregada.';
    });
  }
  removeImage(id: number) {
    return this.action(async () => {
      await this.api.request(`/admin/properties/${this.id}/images/${id}`, 'DELETE');
      await this.reload();
    });
  }
  orderImage(id: number, orden: number) {
    return this.action(async () => {
      await this.api.request(`/admin/properties/${this.id}/images/${id}`, 'PATCH', { orden });
      await this.reload();
    });
  }
  saveBlock() {
    return this.action(async () => {
      await this.api.request(
        `/admin/properties/${this.id}/blocked-periods${this.blockId ? '/' + this.blockId : ''}`,
        this.blockId ? 'PATCH' : 'POST',
        this.block,
      );
      this.resetBlock();
      await this.reload();
      this.success = 'Período bloqueado guardado.';
    });
  }
  editBlock(b: any) {
    this.blockId = b.id;
    this.block = { fecha_desde: b.fecha_desde, fecha_hasta: b.fecha_hasta, motivo: b.motivo };
  }
  resetBlock() {
    this.blockId = 0;
    this.block = { fecha_desde: '', fecha_hasta: '', motivo: '' };
  }
  removeBlock(id: number) {
    return this.action(async () => {
      await this.api.request(`/admin/properties/${this.id}/blocked-periods/${id}`, 'DELETE');
      await this.reload();
    });
  }
}
@Component({
  standalone: true,
  imports: [RouterLink, StatusComponent],
  template: `<div class="page transactions-page">
    <span class="eyebrow">GESTIÓN</span>
    <h1>{{ payments ? 'Pagos' : 'Cancelaciones' }}</h1>
    <app-status [error]="error" [loading]="loading" />
    <div class="surface table-scroll">
      <table>
        <thead>
          <tr>
            <th>Reserva</th>
            <th>Propiedad</th>
            <th>Fecha</th>
            @if (payments) {
              <th>Monto</th>
              <th>Estado</th>
              <th>Revisión</th>
            } @else {
              <th>Motivo</th>
              <th>Actor</th>
              <th>Excepcional</th>
              <th>Reintegro</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (r of rows; track r.id) {
            <tr>
              <td>
                <a [routerLink]="['/admin/reservas', r.reserva_id]">#{{ r.reserva_id }} ↗</a>
              </td>
              <td>{{ r.propiedad_nombre }}</td>
              <td>{{ date(r.fecha) }}</td>
              @if (payments) {
                <td>{{ money(r.monto) }}</td>
                <td>
                  <span class="badge" [attr.data-state]="r.estado">{{ r.estado }}</span>
                </td>
                <td>{{ r.requiere_revision ? 'Requiere conciliación' : '—' }}</td>
              } @else {
                <td>{{ r.motivo }}</td>
                <td>{{ r.tipo_usuario }}</td>
                <td>{{ r.es_excepcional ? 'Sí' : 'No' }}</td>
                <td>{{ r.requiere_reintegro ? 'Revisión administrativa' : 'No' }}</td>
              }
            </tr>
          }
        </tbody>
      </table>
      @if (!loading && !rows.length) {
        <p class="empty">Todavía no hay registros.</p>
      }
    </div>
    <p class="small muted">
      Rentify no realiza reintegros ni devoluciones. Los pagos aprobados fuera de término requieren
      conciliación administrativa.
    </p>
  </div>`,
})
export class TransactionsComponent implements OnInit {
  api = inject(Api);
  route = inject(ActivatedRoute);
  payments = this.route.snapshot.data['payments'];
  rows: any[] = [];
  loading = true;
  error = '';
  money = money;
  date = dateLabel;
  async ngOnInit() {
    try {
      this.rows = await this.api.request(
        this.payments ? '/admin/payments' : '/admin/cancellations',
      );
    } catch (e) {
      this.error = message(e);
    } finally {
      this.loading = false;
    }
  }
}
