import { Component, OnInit, OnDestroy, HostListener, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api, Page, Property, message } from './core';
import { PropertyCardComponent, StatusComponent } from './shared';
import { SimpleDatePickerComponent } from './simple-date-picker';

@Component({
  standalone: true,
  imports: [FormsModule, RouterLink, PropertyCardComponent, StatusComponent, SimpleDatePickerComponent],
  template: `<section class="home-hero guest-home-hero">
    <div class="guest-home-copy">
      <span class="eyebrow">ALQUILERES TEMPORARIOS EN ARGENTINA</span>
      <h1>Un lugar para bajar el ritmo y sentirte en casa.</h1>
      <p>Propiedades pensadas para descansar, trabajar o descubrir un lugar nuevo con tranquilidad.</p>
      <a routerLink="/propiedades" class="button">Explorar propiedades <span>↗</span></a>
    </div>
    <div class="guest-home-carousel" (mouseenter)="pauseCarousel()" (mouseleave)="resumeCarousel()" (focusin)="pauseCarousel()" (focusout)="resumeCarousel()">
      @if (activeProperty; as cover) {
        <a class="guest-home-visual" [class.is-transitioning]="transitioning" [routerLink]="['/propiedades', cover.id]" [attr.aria-label]="'Ver alojamiento ' + cover.nombre">
          @if (cover.imagenes[0]?.url) {
            <img [src]="cover.imagenes[0].url" [alt]="cover.nombre" (error)="hideUnavailableImage($event)" />
          }
          <span class="guest-home-caption"><small>ALOJAMIENTO {{ activeIndex + 1 }} DE {{ featured.length }}</small><strong>{{ cover.nombre }}</strong><span>{{ cover.direccion }}</span></span>
        </a>
        @if (featured.length > 1) {
          <nav class="guest-home-carousel-controls" aria-label="Navegación de alojamientos destacados">
            <span>{{ activeIndex + 1 }} / {{ featured.length }}</span>
            <button type="button" aria-label="Alojamiento anterior" [disabled]="transitioning || preloading" (click)="showProperty(-1)">←</button>
            <button type="button" aria-label="Siguiente alojamiento" [disabled]="transitioning || preloading" (click)="showProperty(1)">→</button>
          </nav>
        }
      } @else {
        <div class="guest-home-visual guest-home-empty" role="status">
          @if (loading) {
            <small>RENTIFY · ARGENTINA</small><strong>Buscando alojamientos disponibles…</strong>
          } @else if (error) {
            <small>RENTIFY · ARGENTINA</small><strong>No pudimos cargar los alojamientos.</strong>
          } @else {
            <small>RENTIFY · ARGENTINA</small><strong>Pronto habrá nuevos lugares para descubrir.</strong><span>Mientras tanto, podés explorar el catálogo.</span>
          }
        </div>
      }
    </div>
  </section>

  <section class="home-section quick-search guest-quick-search">
    <div><span class="eyebrow">PLANIFICÁ TU VIAJE</span><h2>¿A dónde vamos?</h2></div>
    <form class="search-panel" (ngSubmit)="search()">
      <label class="wide location-field">Destino
        <div class="location-autocomplete">
          <input name="ubicacion" [(ngModel)]="filters.ubicacion" placeholder="Escribí una ubicación" role="combobox" aria-autocomplete="list" aria-controls="home-location-options" [attr.aria-expanded]="locationOpen && locationSuggestions.length > 0" [attr.aria-activedescendant]="activeLocationIndex >= 0 ? 'home-location-option-' + activeLocationIndex : null" (focus)="openLocationSuggestions()" (input)="onLocationInput()" (keydown)="onLocationKeydown($event)" />
          @if (filters.ubicacion) {
            <button type="button" class="location-clear" aria-label="Limpiar ubicación" (mousedown)="$event.preventDefault()" (click)="clearLocation()">×</button>
          }
          @if (locationOpen && locationSuggestions.length) {
            <div id="home-location-options" class="location-suggestions" role="listbox">
              @for (ubicacion of locationSuggestions; track ubicacion; let i = $index) {
                <button type="button" role="option" [id]="'home-location-option-' + i" [attr.aria-selected]="activeLocationIndex === i" [class.is-active]="activeLocationIndex === i" (mousedown)="$event.preventDefault()" (click)="selectLocation(ubicacion)">{{ ubicacion }}</button>
              }
            </div>
          }
        </div>
      </label>
      <app-simple-date-picker [valor]="dateValue('fecha_desde')" [min]="today" [mostrarAnio]="true" etiquetaAccesible="Ingreso" (fechaElegida)="onCheckInChange($event)" />
      <app-simple-date-picker [valor]="dateValue('fecha_hasta')" [min]="minCheckOut" [mesInicial]="dateMonth('fecha_desde')" [mostrarAnio]="true" etiquetaAccesible="Egreso" (fechaElegida)="onCheckOutChange($event)" />
      <label>Huéspedes<input name="capacidad" type="number" min="1" [(ngModel)]="filters.capacidad" /></label>
      <button>Buscar <span>↗</span></button>
    </form>
  </section>

  <section class="home-section guest-featured">
    <div class="section-heading"><div><span class="eyebrow">DESTACADOS</span><h2>Lugares para quedarte un poco más</h2></div><a routerLink="/propiedades" class="text-link">Ver todas las propiedades</a></div>
    <app-status [loading]="loading" [error]="error" />
    <div class="property-grid">@for (property of featured; track property.id) { <app-property-card [property]="property" /> }</div>
    @if (!loading && !error && !featured.length) {
      <p class="empty guest-featured-empty">Todavía no hay alojamientos publicados. Volvé pronto para descubrir nuevos lugares.</p>
    }
  </section>

  <section class="home-section home-how guest-how">
    <span class="eyebrow">CÓMO FUNCIONA</span><h2>Reservá en cuatro pasos simples.</h2>
    <div class="steps">
      <article class="step-card"><div class="step-card-top"><span class="step-number"><span>01</span></span><span class="step-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><circle cx="10.8" cy="10.8" r="6.3"/><path d="m15.4 15.4 4.2 4.2"/></svg></span></div><h3>Buscá</h3><p>Elegí destino, fechas y cantidad de huéspedes.</p></article>
      <article class="step-card"><div class="step-card-top"><span class="step-number"><span>02</span></span><span class="step-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><rect x="3.5" y="5.5" width="17" height="15" rx="2"/><path d="M7.5 3.5v4M16.5 3.5v4M3.5 10h17M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01"/></svg></span></div><h3>Elegí fechas</h3><p>Consultá el calendario actualizado de cada propiedad.</p></article>
      <article class="step-card"><div class="step-card-top"><span class="step-number"><span>03</span></span><span class="step-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><rect x="5" y="4.5" width="14" height="17" rx="2"/><path d="M9 4.5v-1h6v1M8.5 12l2.2 2.2 4.8-4.8"/></svg></span></div><h3>Reservá</h3><p>Confirmá los detalles de tu estadía.</p></article>
      <article class="step-card"><div class="step-card-top"><span class="step-number"><span>04</span></span><span class="step-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h3"/></svg></span></div><h3>Pagá la seña</h3><p>Completá el pago y prepará el viaje.</p></article>
    </div>
  </section>

  <section class="home-section home-benefits guest-benefits">
    <span class="eyebrow">RENTIFY</span><h2>Todo lo que necesitás para reservar con confianza.</h2>
    <div class="benefits">
      <article class="guest-benefit-card">
        <span class="guest-benefit-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M7.5 3v4M16.5 3v4M3.5 9.5h17M7.5 13h3M7.5 16.5h3"/></svg></span>
        <b>Disponibilidad actualizada</b><p>Fechas claras antes de reservar.</p>
      </article>
      <article class="guest-benefit-card">
        <span class="guest-benefit-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M12 3 20 6v5.5c0 4.6-3.1 7.8-8 9.5-4.9-1.7-8-4.9-8-9.5V6l8-3Z"/><path d="m8.5 12 2.3 2.3 4.8-5"/></svg></span>
        <b>Reservas seguras</b><p>Tu operación queda registrada y protegida.</p>
      </article>
      <article class="guest-benefit-card">
        <span class="guest-benefit-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="m12 2.8 2.5 1.5 2.9-.1 1.2 2.6 2.4 1.7-.7 2.8.7 2.8-2.4 1.7-1.2 2.6-2.9-.1-2.5 1.5-2.5-1.5-2.9.1-1.2-2.6L3 14.1l.7-2.8L3 8.5l2.4-1.7 1.2-2.6 2.9.1L12 2.8Z"/><path d="m8.5 11.8 2.2 2.2 4.8-4.8"/></svg></span>
        <b>Propiedades verificadas</b><p>Información completa de cada alojamiento.</p>
      </article>
      <article class="guest-benefit-card">
        <span class="guest-benefit-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.7"/></svg></span>
        <b>Detalles transparentes</b><p>Precio, seña y políticas a la vista.</p>
      </article>
    </div>
    <a routerLink="/propiedades" class="button guest-benefits-cta">Explorar propiedades <span>↗</span></a>
  </section>`,
})
export class HomeComponent implements OnInit, OnDestroy {
  api = inject(Api);
  router = inject(Router);
  properties: Property[] = [];
  ubicaciones: string[] = [];
  featured: Property[] = [];
  activeIndex = 0;
  transitioning = false;
  preloading = false;
  loading = false;
  error = '';
  private carouselTimer?: ReturnType<typeof setInterval>;
  private transitionTimer?: ReturnType<typeof setTimeout>;
  private settleTimer?: ReturnType<typeof setTimeout>;
  filters: Record<string, string | number> = { ubicacion: '', fecha_desde: '', fecha_hasta: '', capacidad: '' };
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
  get activeProperty() {
    return this.featured[this.activeIndex];
  }
  async ngOnInit() {
    this.loading = true;
    try {
      const limit = 100;
      let page = 1;
      let total = 0;
      do {
        const result = await this.api.request<Page<Property>>('/properties?page=' + page + '&limit=' + limit);
        this.properties = [...this.properties, ...result.items];
        total = result.total;
        page += 1;
        if (!result.items.length) break;
      } while (this.properties.length < total);
    }
    catch (error) { this.error = message(error); }
    finally {
      this.featured = this.properties.slice(0, 6);
      this.loadLocations();
      this.loading = false;
      this.resumeCarousel();
    }
  }
  loadLocations() {
    const unique = new Map<string, string>();
    for (const property of this.properties) {
      const location = property.direccion.trim().replace(/\s+/g, ' ');
      // Evita ofrecer domicilios con números de calle.
      if (!location || /\d/.test(location)) continue;
      const key = this.normalizeLocation(location);
      if (!unique.has(key)) unique.set(key, location);
    }
    this.ubicaciones = [...unique.values()].sort((a, b) => a.localeCompare(b, 'es-AR'));
  }
  ngOnDestroy() {
    this.pauseCarousel();
    if (this.transitionTimer) clearTimeout(this.transitionTimer);
    if (this.settleTimer) clearTimeout(this.settleTimer);
  }
  pauseCarousel() {
    if (this.carouselTimer) clearInterval(this.carouselTimer);
    this.carouselTimer = undefined;
  }
  resumeCarousel() {
    if (this.carouselTimer || this.featured.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.carouselTimer = setInterval(() => this.showProperty(1), 5000);
  }
  showProperty(direction: number) {
    if (this.featured.length < 2 || this.transitioning || this.preloading) return;
    const nextIndex = (this.activeIndex + direction + this.featured.length) % this.featured.length;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const beginTransition = () => {
      if (reducedMotion) {
        this.activeIndex = nextIndex;
        return;
      }
      this.transitioning = true;
      this.transitionTimer = setTimeout(() => {
        this.activeIndex = nextIndex;
        this.settleTimer = setTimeout(() => (this.transitioning = false), 90);
      }, 180);
    };
    const imageUrl = this.featured[nextIndex].imagenes[0]?.url;
    if (!imageUrl) {
      beginTransition();
      return;
    }
    this.preloading = true;
    const preloadedImage = new Image();
    let preloadFinished = false;
    const finishPreload = () => {
      if (preloadFinished) return;
      preloadFinished = true;
      this.preloading = false;
      beginTransition();
    };
    preloadedImage.onload = finishPreload;
    preloadedImage.onerror = finishPreload;
    preloadedImage.src = imageUrl;
    if (preloadedImage.complete) finishPreload();
  }
  async search() {
    const filters = { ...this.filters, ubicacion: this.locationForSearch() };
    const queryParams = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== ''));
    await this.router.navigate(['/propiedades'], { queryParams });
  }
  hideUnavailableImage(event: Event) {
    (event.target as HTMLImageElement).hidden = true;
  }
}
