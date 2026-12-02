import { Component, ElementRef, HostListener, inject, OnInit, OnDestroy, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { coordinates, createPropertyMap, onMapFailure } from './google-maps';
import Decimal from 'decimal.js';
import { Api, Auth, Page, Property, message, money } from './core';
import { PropertyCardComponent, StatusComponent } from './shared';
import { AvailabilityCalendarComponent } from './calendar';
import { SimpleDatePickerComponent } from './simple-date-picker';
@Component({
  standalone: true,
  imports: [FormsModule, PropertyCardComponent, StatusComponent, SimpleDatePickerComponent],
  template: ` <section class="page catalog-page">
      <div class="section-heading">
        <div>
          <span class="eyebrow">CATÁLOGO DE PROPIEDADES</span>
          <h1>Encontrá el lugar indicado para tu estadía.</h1>
        </div>
        <span class="muted">{{ total }} alojamientos encontrados</span>
      </div>
      <form class="search-panel" (ngSubmit)="search()">
        <label class="wide location-field catalog-location-field"
          >¿A dónde vamos?<div class="location-autocomplete">
            <input name="ubicacion" [(ngModel)]="filters.ubicacion" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Escribí una ubicación" role="combobox" aria-autocomplete="list" aria-controls="catalog-location-options" [attr.aria-expanded]="locationOpen && locationSuggestions.length > 0" [attr.aria-activedescendant]="activeLocationIndex >= 0 ? 'catalog-location-option-' + activeLocationIndex : null" (focus)="openLocationSuggestions()" (input)="onLocationInput()" (keydown)="onLocationKeydown($event)" />
            @if (filters.ubicacion) {
              <button type="button" class="location-clear" aria-label="Limpiar ubicación" (mousedown)="$event.preventDefault()" (click)="clearLocation()">×</button>
            }
            @if (locationOpen && locationSuggestions.length) {
              <div id="catalog-location-options" class="location-suggestions" role="listbox">
                @for (ubicacion of locationSuggestions; track ubicacion; let i = $index) {
                  <button type="button" role="option" [id]="'catalog-location-option-' + i" [attr.aria-selected]="activeLocationIndex === i" [class.is-active]="activeLocationIndex === i" (mousedown)="$event.preventDefault()" (click)="selectLocation(ubicacion)">{{ ubicacion }}</button>
                }
              </div>
            }
          </div></label
        ><div class="catalog-date-range">
          <app-simple-date-picker [valor]="dateValue('fecha_desde')" [min]="today" [mostrarAnio]="true" etiquetaAccesible="Ingreso" (fechaElegida)="onCheckInChange($event)" />
          <app-simple-date-picker [valor]="dateValue('fecha_hasta')" [min]="minCheckOut" [mesInicial]="dateMonth('fecha_desde')" [mostrarAnio]="true" etiquetaAccesible="Egreso" (fechaElegida)="onCheckOutChange($event)" />
        </div><label class="catalog-guests-field"
          >Huéspedes<input
            name="capacidad"
            type="number"
            min="1"
            [(ngModel)]="filters.capacidad"
            placeholder="2" /></label
        ><button class="catalog-search-button" [disabled]="loading">Buscar <span>↗</span></button>
        <details class="filter-details" (click)="$event.stopPropagation()">
          <summary (click)="$event.stopPropagation()">Más filtros</summary>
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
  readonly today = this.localDateString(new Date());
  dateValue(key: 'fecha_desde' | 'fecha_hasta') { return String(this.filters[key] || ''); }
  dateMonth(key: 'fecha_desde' | 'fecha_hasta') { return this.dateValue(key).slice(0, 7); }
  get minCheckOut() {
    const ingreso = String(this.filters.fecha_desde || '');
    return this.addLocalDays(ingreso || this.today, 1);
  }
  onCheckInChange(value: string | number) {
    const ingreso = String(value || '');
    this.filters.fecha_desde = ingreso;
    const egreso = String(this.filters.fecha_hasta || '');
    if (ingreso && egreso && ingreso >= egreso) this.filters.fecha_hasta = '';
  }
  onCheckOutChange(value: string) { this.filters.fecha_hasta = value; }
  private localDateString(date: Date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
  private addLocalDays(value: string, days: number) {
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(year, month - 1, day, 12);
    date.setDate(date.getDate() + days);
    return this.localDateString(date);
  }
  get pageCount() {
    return Math.max(1, Math.ceil(this.total / this.limit));
  }
  loading = false;
  error = '';
  ubicaciones: string[] = [];
  filters: Record<string, any> = { ubicacion: '', mascotas: '', menores: '' };
  locationOpen = false;
  activeLocationIndex = -1;
  get locationSuggestions() {
    const query = this.normalizeLocation(String(this.filters.ubicacion || ''));
    return this.ubicaciones
      .filter((location) => !query || this.normalizeLocation(location).includes(query))
      .slice(0, 8);
  }
  // Compara ubicaciones ignorando mayúsculas, tildes y espacios repetidos.
  private normalizeLocation(value: string) {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es-AR').trim().replace(/\s+/g, ' ');
  }
  openLocationSuggestions() {
    this.locationOpen = true;
  }
  onLocationInput() {
    this.locationOpen = true;
    this.activeLocationIndex = -1;
  }
  clearLocation() {
    this.filters.ubicacion = '';
    this.locationOpen = true;
    this.activeLocationIndex = -1;
  }
  selectLocation(location: string) {
    this.filters.ubicacion = location;
    this.locationOpen = false;
    this.activeLocationIndex = -1;
  }
  onLocationKeydown(event: KeyboardEvent) {
    const count = this.locationSuggestions.length;
    if (event.key === 'Escape') {
      this.locationOpen = false;
      this.activeLocationIndex = -1;
    } else if (event.key === 'ArrowDown' && count) {
      event.preventDefault();
      this.locationOpen = true;
      this.activeLocationIndex = (this.activeLocationIndex + 1) % count;
    } else if (event.key === 'ArrowUp' && count) {
      event.preventDefault();
      this.locationOpen = true;
      this.activeLocationIndex = this.activeLocationIndex <= 0 ? count - 1 : this.activeLocationIndex - 1;
    } else if (event.key === 'Enter' && this.locationOpen && this.activeLocationIndex >= 0) {
      event.preventDefault();
      this.selectLocation(this.locationSuggestions[this.activeLocationIndex]);
    }
  }
  @HostListener('document:click', ['$event'])
  closeLocationSuggestionsOutside(event: MouseEvent) {
    if (event.target instanceof Element && event.target.closest('.location-autocomplete')) return;
    this.locationOpen = false;
    this.activeLocationIndex = -1;
  }
  private locationForSearch() {
    const query = String(this.filters.ubicacion || '');
    if (!query.trim()) return '';
    const normalized = this.normalizeLocation(query);
    const matches = this.ubicaciones.filter((location) => this.normalizeLocation(location).includes(normalized));
    return matches.length === 1 ? matches[0] : query;
  }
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
        const key = this.normalizeLocation(location);
        if (!unique.has(key)) unique.set(key, location);
      }
      this.ubicaciones = [...unique.values()].sort((a, b) => a.localeCompare(b, 'es-AR'));
    } catch {
      // La búsqueda del catálogo sigue disponible si falla la carga de ubicaciones.
      this.ubicaciones = [];
    }
  }
  async search() {
    this.page = 1;
    this.filters.ubicacion = this.locationForSearch();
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
          <span class="eyebrow">{{ propertyTypeLabel(p.tipo) }} · {{ p.capacidad }} HUÉSPEDES</span>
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
          <section class="detail-section map-section">
            <h2>Por acá vas a estar</h2>
            <p>{{ p.direccion }}</p>
            @if (mapStatus !== 'unavailable') {
              <div class="property-map-frame">
                <div
                  #mapContainer
                  class="property-map"
                  role="region"
                  aria-label="Ubicación de la propiedad en Google Maps"
                ></div>
              </div>
            } @else {
              <p class="notice">
                El mapa no está disponible. Podés consultar la dirección indicada arriba.
              </p>
            }
          </section>
          <section class="detail-section weather-section">
            <h2>El clima durante tu estadía</h2>
            @if (weather?.disponible) {
              <div class="weather-days">
                @for (day of weather.daily.time; track day; let i = $index) {
                  @let conditionText = condition(weather.daily.weather_code[i]);
                  @let conditionFamily = weatherConditionFamily(conditionText);
                  <div class="weather-day">
                    <b>{{ weatherDate(day) }}</b>
                    <div class="weather-day__main">
                      <span class="weather-day__icon-wrap" aria-hidden="true">
                        <svg class="weather-day__icon" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7" aria-hidden="true" focusable="false">
                          @switch (conditionFamily) {
                            @case ('sunny') {
                              <g class="weather-icon--sun">
                                <circle cx="12" cy="12" r="3.5" />
                                <path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2.5 12h2m15 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
                              </g>
                            }
                            @case ('partly-cloudy') {
                              <g class="weather-icon--sun">
                                <circle cx="16" cy="7.5" r="2.7" />
                                <path d="M16 2.5v1.2m0 7.6v1.2m5-5h-1.2m-7.6 0H11m8.5-3.5-.9.9m-5.2 5.2-.9.9" />
                              </g>
                              <path class="weather-icon--cloud" d="M5 18.5h11a3.5 3.5 0 0 0 .2-7 4.8 4.8 0 0 0-9.2 1.2A2.9 2.9 0 0 0 5 18.5Z" />
                            }
                            @case ('cloudy') {
                              <path class="weather-icon--cloud" d="M5 18.5h13a4 4 0 0 0 .2-8 5.5 5.5 0 0 0-10.6 1.3A3.4 3.4 0 0 0 5 18.5Z" />
                            }
                            @case ('rain') {
                              <path class="weather-icon--cloud" d="M5 15.5h13a4 4 0 0 0 .2-8 5.5 5.5 0 0 0-10.6 1.3A3.4 3.4 0 0 0 5 15.5Z" />
                              <g class="weather-icon--rain">
                                <path d="M6.8 17.1c0 .9.6 1.6 1.3 1.6s1.3-.7 1.3-1.6-1.3-2.3-1.3-2.3-1.3 1.4-1.3 2.3Z" />
                                <path d="M12 18.1c0 .9.6 1.6 1.3 1.6s1.3-.7 1.3-1.6-1.3-2.3-1.3-2.3-1.3 1.4-1.3 2.3Z" />
                                <path d="M17.2 17.1c0 .9.6 1.6 1.3 1.6s1.3-.7 1.3-1.6-1.3-2.3-1.3-2.3-1.3 1.4-1.3 2.3Z" />
                              </g>
                            }
                            @case ('storm') {
                              <path class="weather-icon--cloud" d="M5 14.5h13a4 4 0 0 0 .2-8 5.5 5.5 0 0 0-10.6 1.3A3.4 3.4 0 0 0 5 14.5Z" />
                              <path class="weather-icon--bolt" d="m13 13.5-3 4h3l-1 3 4-5h-3l1-2" />
                            }
                            @case ('snow') {
                              <path class="weather-icon--cloud" d="M5 14h13a4 4 0 0 0 .2-8A5.5 5.5 0 0 0 7.6 7.3 3.4 3.4 0 0 0 5 14Z" />
                              <g class="weather-icon--snow">
                                <path d="M8 16v5m-2-3.5 4 2m0-2-4 2m10-3.5v5m-2-3.5 4 2m0-2-4 2" />
                                <circle cx="8" cy="18.5" r=".8" />
                                <circle cx="16" cy="18.5" r=".8" />
                              </g>
                            }
                            @case ('fog') {
                              <path class="weather-icon--fog" d="M4 8h15M3 12h17M5 16h14M7 20h10" />
                            }
                            @default {
                              <path class="weather-icon--cloud" d="M5 17.5h13a4 4 0 0 0 .2-8 5.5 5.5 0 0 0-10.6 1.3A3.4 3.4 0 0 0 5 17.5Z" />
                            }
                          }
                        </svg>
                      </span>
                      <span class="weather-day__temperatures">
                        {{ displayTemperature(weather.daily.temperature_2m_min[i]) }}° /
                        {{ displayTemperature(weather.daily.temperature_2m_max[i]) }}°C
                      </span>
                    </div>
                    <small class="weather-day__condition">{{ conditionText }}</small>
                    <small class="weather-day__metrics">
                      <span>{{ weather.daily.precipitation_sum[i] }} mm</span>
                      <span>{{ weather.daily.wind_speed_10m_max[i] }} km/h</span>
                    </small>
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
          <strong class="price">{{ money(p.precio_noche) }} <small>{{ p.tipo_cobro === 'POR_PERSONA' ? '/ persona / noche' : '/ noche' }}</small></strong>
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
            @if (validQuote) {
              <dl class="costs">
                <div>
                  <dt>{{ money(p.precio_noche) }} × {{ p.tipo_cobro === 'POR_PERSONA' ? guests + (guests === 1 ? ' persona × ' : ' personas × ') : '' }}{{ nights }} {{ nights === 1 ? 'noche' : 'noches' }}</dt>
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
            @if (needsRegistration) {
              <p class="small center registration-prompt" role="status">
                Para reservar, <a routerLink="/auth/registro">creá una cuenta</a> y luego iniciá sesión.
              </p>
            }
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
  needsRegistration = false;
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
  private releaseMapMarker(marker = this.mapMarker) {
    if (!marker) return;
    if (marker === this.mapMarker) this.mapMarker = undefined;
    try {
      marker.map = null;
    } catch {
      // Google Maps can throw while detaching a marker after its host element is removed.
    }
  }
  propertyTypeLabel(type: string) {
    const labels: Record<string, string> = {
      cabaña: 'CABAÑA',
      quinta: 'QUINTA',
      departamento: 'DEPARTAMENTO',
      casa: 'CASA',
    };
    const normalizedType = type?.trim().toLocaleLowerCase('es');
    return normalizedType ? labels[normalizedType] || normalizedType.toLocaleUpperCase('es') : '';  }
  money = money;
  get nights() {
    return this.from && this.to
      ? Math.max(0, Math.round((Date.parse(this.to) - Date.parse(this.from)) / 86400000))
      : 0;
  }
  get total() {
    return new Decimal(this.property?.precio_noche || 0).mul(this.nights).mul(this.property?.tipo_cobro === 'POR_PERSONA' ? this.guests : 1).toFixed(2);
  }
  get validQuote() {
    const validDate = (value: string) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const time = Date.parse(value);
      return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
    };
    return !!this.property && Number.isInteger(this.guests) && this.guests >= 1 && this.guests <= this.property.capacidad &&
      validDate(this.from) && validDate(this.to) && Number.isFinite(this.nights) && this.nights > 0;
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
    this.releaseMapMarker();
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
    this.releaseMapMarker();
    const position = coordinates(this.property?.latitud, this.property?.longitud);
    if (!position || !this.auth.mapsJavascriptKey) { this.mapStatus = 'unavailable'; return; }
    this.removeMapFailureListener?.();
    this.removeMapFailureListener = onMapFailure(() => {
      this.mapVersion++;
      this.releaseMapMarker();
      this.mapStatus = 'unavailable';
    });
    try {
      const marker = await createPropertyMap(element, position, this.auth.mapsJavascriptKey);
      if (version !== this.mapVersion) { this.releaseMapMarker(marker); return; }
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
    this.releaseMapMarker();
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
      this.needsRegistration = true;
      return;
    }
    this.needsRegistration = false;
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
  // Normaliza el texto visible para elegir una familia de ícono y tinte.
  weatherConditionFamily(text: string) {
    const normalized = text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('es-AR');
    if (normalized.includes('despejado') || normalized.includes('soleado')) return 'sunny';
    if (normalized.includes('parcialmente nublado')) return 'partly-cloudy';
    if (normalized.includes('tormenta')) return 'storm';
    if (normalized.includes('lluvia') || normalized.includes('chaparron') || normalized.includes('llovizna')) return 'rain';
    if (normalized.includes('nieve')) return 'snow';
    if (normalized.includes('niebla')) return 'fog';
    if (normalized.includes('nublado')) return 'cloudy';
    return 'neutral';
  }
  // Redondea solo para mostrar y evita el resultado "-0".
  displayTemperature(value: number) {
    const rounded = Math.round(value);
    return Object.is(rounded, -0) ? 0 : rounded;
  }
  // Formatea fechas completas en horario local y no inventa año para MM-DD.
  weatherDate(value: string) {
    const parts = value.split('-');
    const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    if (parts.length === 2 && parts.every((part) => /^\d+$/.test(part))) {
      const month = Number(parts[0]);
      const day = Number(parts[1]);
      return month >= 1 && month <= 12 && day >= 1 && day <= 31 ? `${day} ${months[month - 1]}` : value;
    }
    if (parts.length === 3 && parts.every((part) => /^\d+$/.test(part))) {
      const [year, month, day] = parts.map(Number);
      const localDate = new Date(year, month - 1, day, 12);
      if (
        month < 1 || month > 12 || day < 1 ||
        localDate.getFullYear() !== year || localDate.getMonth() !== month - 1 || localDate.getDate() !== day
      ) return value;
      return new Intl.DateTimeFormat('es-AR', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      }).format(localDate).replace(',', '');
    }
    return value;
  }
}
