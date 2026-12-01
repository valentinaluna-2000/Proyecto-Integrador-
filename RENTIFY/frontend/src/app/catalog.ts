import { Component, ElementRef, inject, OnInit, OnDestroy, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { coordinates, createPropertyMap, onMapFailure } from './google-maps';
import Decimal from 'decimal.js';
import { Api, Auth, Page, Property, message, money } from './core';
import { PropertyCardComponent, StatusComponent } from './shared';
import { AvailabilityCalendarComponent } from './calendar';
@Component({
  standalone: true,
  imports: [FormsModule, PropertyCardComponent, StatusComponent],
  template: ` <section class="page catalog-page">
      <div class="section-heading">
        <div>
          <span class="eyebrow">CATÁLOGO DE PROPIEDADES</span>
          <h1>Encontrá el lugar indicado para tu estadía.</h1>
        </div>
        <span class="muted">{{ total }} alojamientos encontrados</span>
      </div>
      <form class="search-panel" (ngSubmit)="search()">
        <label class="wide"
          >¿A dónde vamos?<select name="ubicacion" [(ngModel)]="filters.ubicacion">
            <option value="">Todas las ubicaciones</option>
            @if (filters.ubicacion && !hasLocation(filters.ubicacion)) {
              <option [value]="filters.ubicacion">{{ filters.ubicacion }}</option>
            }
            @for (ubicacion of ubicaciones; track ubicacion) {
              <option [value]="ubicacion">{{ ubicacion }}</option>
            }
          </select></label
        ><label>Ingreso<input name="desde" type="date" [(ngModel)]="filters.fecha_desde" /></label
        ><label>Egreso<input name="hasta" type="date" [(ngModel)]="filters.fecha_hasta" /></label
        ><label
          >Huéspedes<input
            name="capacidad"
            type="number"
            min="1"
            [(ngModel)]="filters.capacidad"
            placeholder="2" /></label
        ><button [disabled]="loading">Buscar <span>↗</span></button>
        <details class="filter-details">
          <summary>Más filtros</summary>
          <div class="filters-extra">
            <label class="price-field"
              >Precio mínimo<div class="price-field__control">
                <span class="price-field__prefix" aria-hidden="true">$</span>
                <input
                  name="min"
                  type="text"
                  inputmode="numeric"
                  [value]="precioMinDisplay"
                  (input)="formatPriceInput($event, 'precio_min')" /></div></label
            ><label class="price-field"
              >Precio máximo<div class="price-field__control">
                <span class="price-field__prefix" aria-hidden="true">$</span>
                <input
                  name="max"
                  type="text"
                  inputmode="numeric"
                  [value]="precioMaxDisplay"
                  (input)="formatPriceInput($event, 'precio_max')" /></div></label
            ><label
              >Mascotas<select name="pets" [(ngModel)]="filters.mascotas">
                <option value="">Indistinto</option>
                <option value="true">Acepta mascotas</option>
                <option value="false">Sin mascotas</option>
              </select></label
            ><label
              >Menores<select name="kids" [(ngModel)]="filters.menores">
                <option value="">Indistinto</option>
                <option value="true">Acepta menores</option>
                <option value="false">Solo adultos</option>
              </select></label
            >
          </div>
        </details>
      </form>
      <app-status [loading]="loading" [error]="error" />
      @if (!loading && !error && !properties.length) {
        <div class="empty">
          <h3>Tu lugar está por aparecer</h3>
          <p>Probá con otras fechas o una ubicación diferente.</p>
        </div>
      }
      <div class="property-grid">
        @for (p of properties; track p.id) {
          <app-property-card [property]="p" />
        }
      </div>
      @if (total > limit) {
        <nav class="pagination" aria-label="Paginación del catálogo">
          <button class="secondary" [disabled]="loading || page === 1" (click)="loadPage(page - 1)">
            Anterior
          </button>
          <span>Página {{ page }} de {{ pageCount }}</span>
          <button class="secondary" [disabled]="loading || page >= pageCount" (click)="loadPage(page + 1)">
            Siguiente
          </button>
        </nav>
      }
    </section>`,
})
export class CatalogComponent implements OnInit {
  api = inject(Api);
  route = inject(ActivatedRoute);
  properties: Property[] = [];
  total = 0;
  page = 1;
  readonly limit = 12;
  get pageCount() {
    return Math.max(1, Math.ceil(this.total / this.limit));
  }
  loading = false;
  error = '';
  ubicaciones: string[] = [];
  filters: Record<string, any> = { ubicacion: '', mascotas: '', menores: '' };
  precioMinDisplay = '';
  precioMaxDisplay = '';
  formatPriceInput(event: Event, key: 'precio_min' | 'precio_max') {
    const input = event.target as HTMLInputElement;
    const cursor = input.selectionStart ?? input.value.length;
    const digitsBeforeCursor = input.value.slice(0, cursor).replace(/\D/g, '').length;
    const digits = input.value.replace(/\D/g, '');
    const formatted = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    let nextCursor = 0;
    let digitsSeen = 0;
    while (nextCursor < formatted.length && digitsSeen < digitsBeforeCursor) {
      if (/\d/.test(formatted[nextCursor])) digitsSeen++;
      nextCursor++;
    }
    input.value = formatted;
    input.setSelectionRange(nextCursor, nextCursor);
    this.filters[key] = digits;
    if (key === 'precio_min') this.precioMinDisplay = formatted;
    else this.precioMaxDisplay = formatted;
  }
  ngOnInit() {
    const params = this.route.snapshot.queryParamMap;
    for (const key of ['ubicacion', 'fecha_desde', 'fecha_hasta', 'capacidad']) {
      const value = params.get(key);
      if (value) this.filters[key] = value;
    }
    void this.loadLocations();
    void this.search();
  }
  async loadLocations() {
    try {
      const properties: Property[] = [];
      const limit = 100;
      let page = 1;
      let total = 0;
      do {
        const result = await this.api.request<Page<Property>>(`/properties?page=${page}&limit=${limit}`);
        properties.push(...result.items);
        total = result.total;
        page += 1;
        if (!result.items.length) break;
      } while (properties.length < total);

      const unique = new Map<string, string>();
      for (const property of properties) {
        const location = property.direccion.trim().replace(/\s+/g, ' ');
        // Evita mostrar domicilios que incluyan números de calle.
        if (!location || /\d/.test(location)) continue;
        const key = location.toLocaleLowerCase('es-AR');
        if (!unique.has(key)) unique.set(key, location);
      }
      this.ubicaciones = [...unique.values()].sort((a, b) => a.localeCompare(b, 'es-AR'));
    } catch {
      // La búsqueda del catálogo sigue disponible si falla la carga de ubicaciones.
      this.ubicaciones = [];
    }
  }
  hasLocation(value: string) {
    const normalized = value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('es-AR');
    return this.ubicaciones.some(
      (location) => location.trim().replace(/\s+/g, ' ').toLocaleLowerCase('es-AR') === normalized,
    );
  }
  async search() {
    this.page = 1;
    await this.loadPage();
  }
  async loadPage(page = this.page) {
    this.loading = true;
    this.error = '';
    try {
      const q = new URLSearchParams(
        Object.entries(this.filters)
          .filter(([, v]) => v !== '' && v !== null && v !== undefined)
          .map(([k, v]) => [k, String(v)]),
      );
      q.set('page', String(page));
      q.set('limit', String(this.limit));
      const result = await this.api.request<Page<Property>>(`/properties?${q}`);
      this.properties = result.items;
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
  imports: [FormsModule, RouterLink, StatusComponent, AvailabilityCalendarComponent],
  template: ` <div class="page property-detail-page">
    <a routerLink="/propiedades" class="back">← Todos los alojamientos</a
    ><app-status [loading]="loading" [error]="error" [success]="success" />
    @if (property; as p) {
      <div class="detail-heading">
        <div>
          <span class="eyebrow">{{ p.tipo }} · {{ p.capacidad }} HUÉSPEDES</span>
          <h1>{{ p.nombre }}</h1>
          <p class="muted">⌖ {{ p.direccion }}</p>
        </div>
        <span class="tag">Una pausa, a tu manera</span>
      </div>
      <div class="gallery">
        @for (
          img of p.imagenes.length ? p.imagenes : [{ url: '/house.svg', id: 0 }];
          track img.id
        ) {
          <img [src]="img.url" [alt]="p.nombre" (error)="fallback($event)" />
        }
      </div>
      <div class="detail-layout">
        <div>
          <section class="detail-section">
            <h2>Tu próximo lugar</h2>
            <div class="amenities">
              <span>{{ p.capacidad }} {{ p.capacidad === 1 ? 'huésped' : 'huéspedes' }}</span
              ><span>{{ p.cantidad_habitaciones }} {{ p.cantidad_habitaciones === 1 ? 'habitación' : 'habitaciones' }}</span
              ><span>{{ p.cantidad_banos }} {{ p.cantidad_banos === 1 ? 'baño' : 'baños' }}</span
              ><span>{{ p.acepta_mascotas ? 'Admite mascotas' : 'Sin mascotas' }}</span
              ><span>{{ p.acepta_menores ? 'Admite menores' : 'Solo adultos' }}</span>
            </div>
            <p class="description">{{ p.descripcion }}</p>
            <p>
              Ingreso desde las {{ p.hora_checkin.slice(0, 5) }} · Egreso hasta las
              {{ p.hora_checkout.slice(0, 5) }}
            </p>
            <p class="muted small">Podés reservar con hasta {{ p.limite_meses_reserva }} meses de anticipación.</p>
          </section>
          <section class="detail-section">
            <h2>Por acá vas a estar</h2>
            <p>{{ p.direccion }}</p>
            @if (mapStatus !== 'unavailable') {
              <div #mapContainer class="property-map" role="region" aria-label="Ubicación de la propiedad en Google Maps"></div>
            } @else {
              <p class="notice">
                El mapa no está disponible. Podés consultar la dirección indicada arriba.
              </p>
            }
          </section>
          <section class="detail-section">
            <h2>El clima durante tu estadía</h2>
            @if (weather?.disponible) {
              <div class="weather-days">
                @for (day of weather.daily.time; track day; let i = $index) {
                  <div>
                    <b>{{ day.slice(5) }}</b
                    ><span
                      >{{ weather.daily.temperature_2m_min[i] }}° /
                      {{ weather.daily.temperature_2m_max[i] }}°</span
                    ><small>{{ condition(weather.daily.weather_code[i]) }}</small
                    ><small
                      >{{ weather.daily.precipitation_sum[i] }} mm ·
                      {{ weather.daily.wind_speed_10m_max[i] }} km/h</small
                    >
                  </div>
                }
              </div>
            } @else {
              <p class="muted">
                {{ weather?.message || 'Elegí tus fechas para consultar el pronóstico.' }}
              </p>
            }
          </section>
        </div>
        <aside class="booking-card">
          <strong class="price">{{ money(p.precio_noche) }} <small>/ noche</small></strong>
          <p class="muted small">Elegí ingreso y egreso directamente en el calendario.</p>
          <form #bookingForm="ngForm" (ngSubmit)="bookingForm.valid && reserve()">
            <app-availability-calendar
              [propertyId]="p.id"
              [maxMonths]="p.limite_meses_reserva"
              [from]="from"
              [to]="to"
              (selected)="selectDates($event.from, $event.to)"
              (state)="calendarState($event.ready, $event.error)"
            ></app-availability-calendar>
            <label
              >Huéspedes<input
                type="number"
                name="guests"
                min="1"
                [max]="p.capacidad"
                [(ngModel)]="guests"
                required /></label>
            @if (available !== null) {
              <p [class]="available ? 'available' : 'unavailable'">
                {{
                  available ? '✓ Disponible para tus fechas' : 'Estas fechas no están disponibles.'
                }}
              </p>
            }
            @if (nights > 0) {
              <dl class="costs">
                <div>
                  <dt>{{ nights }} noches</dt>
                  <dd>{{ money(total) }}</dd>
                </div>
                <div>
                  <dt>Seña ({{ p.porcentaje_sena }}%)</dt>
                  <dd>{{ money(deposit) }}</dd>
                </div>
              </dl>
            }
            <button class="full" [disabled]="busy || bookingForm.invalid || !calendarReady || !from || !to || available !== true">
              {{ busy ? 'Procesando…' : 'Reservar mi estadía' }} ↗
            </button>
            <p class="small muted center">
              Tenés 1 h 30 min para pagar la seña desde que creás la reserva.
            </p>
          </form>
          <hr />
          <p class="small muted">
            Cancelación normal hasta 72 horas antes del ingreso. Los reintegros se gestionan con el
            administrador.
          </p>
        </aside>
      </div>
    }
  </div>`,
})
export class DetailComponent implements OnInit, OnDestroy {
  @ViewChild(AvailabilityCalendarComponent) calendar?: AvailabilityCalendarComponent;
  @ViewChild('mapContainer') set mapContainer(element: ElementRef<HTMLElement> | undefined) {
    if (element) void this.initializeMap(element.nativeElement);
  }
  api = inject(Api);
  auth = inject(Auth);
  route = inject(ActivatedRoute);
  router = inject(Router);
  property?: Property;
  loading = true;
  busy = false;
  error = '';
  success = '';
  from = '';
  to = '';
  guests = 1;
  available: boolean | null = null;
  calendarReady = false;
  weather: any;
  mapStatus: 'loading' | 'ready' | 'unavailable' = 'loading';
  private mapMarker?: { map: object | null };
  private mapVersion = 0;
  private removeMapFailureListener?: () => void;
  private routeSubscription?: { unsubscribe(): void };
  private propertyVersion = 0;
  money = money;
  get nights() {
    return this.from && this.to
      ? Math.max(0, Math.round((Date.parse(this.to) - Date.parse(this.from)) / 86400000))
      : 0;
  }
  get total() {
    return new Decimal(this.property?.precio_noche || 0).mul(this.nights).toFixed(2);
  }
  get deposit() {
    return new Decimal(this.total)
      .mul(this.property?.porcentaje_sena || 0)
      .div(100)
      .toFixed(2);
  }
  ngOnInit() {
    const q = this.route.snapshot.queryParamMap;
    this.from = q.get('desde') || '';
    this.to = q.get('hasta') || '';
    this.guests = Number(q.get('huespedes') || 1);
    this.routeSubscription = this.route.paramMap.subscribe((params) => {
      void this.loadProperty(params.get('id'));
    });
  }
  private async loadProperty(id: string | null) {
    const version = ++this.propertyVersion;
    this.mapVersion++;
    this.removeMapFailureListener?.();
    if (this.mapMarker) this.mapMarker.map = null;
    this.mapMarker = undefined;
    this.property = undefined;
    this.available = null;
    this.calendarReady = false;
    this.mapStatus = 'loading';
    this.loading = true;
    this.error = '';
    try {
      const property = await this.api.request<Property>(`/properties/${id}`);
      if (version !== this.propertyVersion) return;
      this.property = property;
      if (this.from && this.to && this.nights >= 1) await this.availability();
    } catch (e) {
      if (version === this.propertyVersion) this.error = message(e);
    } finally {
      if (version === this.propertyVersion) this.loading = false;
    }
  }
  async initializeMap(element: HTMLElement) {
    const version = ++this.mapVersion;
    if (this.mapMarker) this.mapMarker.map = null;
    this.mapMarker = undefined;
    const position = coordinates(this.property?.latitud, this.property?.longitud);
    if (!position || !this.auth.mapsJavascriptKey) { this.mapStatus = 'unavailable'; return; }
    this.removeMapFailureListener?.();
    this.removeMapFailureListener = onMapFailure(() => {
      this.mapVersion++;
      if (this.mapMarker) this.mapMarker.map = null;
      this.mapStatus = 'unavailable';
    });
    try {
      const marker = await createPropertyMap(element, position, this.auth.mapsJavascriptKey);
      if (version !== this.mapVersion) { marker.map = null; return; }
      this.mapMarker = marker;
      this.mapStatus = 'ready';
    } catch {
      if (version === this.mapVersion) this.mapStatus = 'unavailable';
    }
  }
  ngOnDestroy() {
    this.propertyVersion++;
    this.routeSubscription?.unsubscribe();
    this.mapVersion++;
    this.removeMapFailureListener?.();
    if (this.mapMarker) this.mapMarker.map = null;
  }
  resetAvailability() {
    this.available = null;
  }
  calendarState(ready: boolean, error: string) {
    this.calendarReady = ready;
    if (error) this.error = error;
  }
  async selectDates(from: string, to: string) {
    this.from = from;
    this.to = to;
    this.resetAvailability();
    this.error = '';
    this.weather = undefined;
    if (to) await this.availability();
  }
  async availability() {
    if (!this.from || !this.to || this.nights < 1) {
      this.error = 'Seleccioná fechas válidas para tu estadía.';
      return;
    }
    this.busy = true;
    this.error = '';
    const q = new URLSearchParams({ fecha_desde: this.from, fecha_hasta: this.to });
    try {
      const result = await this.api.request(`/properties/${this.property!.id}/availability?${q}`);
      this.available = result.disponible;
      this.weather = await this.api.request(`/properties/${this.property!.id}/weather?${q}`);
    } catch (e) {
      this.error = message(e);
    } finally {
      this.busy = false;
    }
  }
  async reserve() {
    if (!this.nights || this.available !== true || !this.calendarReady) {
      this.error = 'Elegí una estadía de al menos una noche.';
      return;
    }
    const data = {
      propiedad_id: this.property!.id,
      fecha_desde: this.from,
      fecha_hasta: this.to,
      cantidad_huespedes: this.guests,
    };
    if (!this.auth.user()) {
      localStorage.setItem('rentify-intent', JSON.stringify(data));
      await this.router.navigateByUrl('/auth/login');
      return;
    }
    this.busy = true;
    this.error = '';
    try {
      const r = await this.api.request('/reservations', 'POST', data);
      localStorage.removeItem('rentify-intent');
      await this.router.navigate(['/mis-reservas', r.id]);
    } catch (e) {
      const detail = message(e);
      if (/no está disponible|dejaron de estar disponibles/i.test(detail)) {
        this.error = 'Las fechas seleccionadas dejaron de estar disponibles. Elegí otro período.';
        this.resetAvailability();
        await this.calendar?.reload();
      } else this.error = detail;
    } finally {
      this.busy = false;
    }
  }
  fallback(e: Event) {
    (e.target as HTMLImageElement).src = '/house.svg';
  }
  condition(code: number) {
    return code === 0
      ? 'Despejado'
      : code <= 3
        ? 'Parcialmente nublado'
        : code <= 48
          ? 'Niebla'
          : code <= 67
            ? 'Lluvia'
            : code <= 77
              ? 'Nieve'
              : code <= 82
                ? 'Chaparrones'
                : 'Tormentas';
  }
}
