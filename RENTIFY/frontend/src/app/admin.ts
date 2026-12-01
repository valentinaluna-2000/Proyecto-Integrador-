import { AfterViewInit, Component, Directive, DoCheck, ElementRef, HostListener, inject, NgZone, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, ActivatedRoute, Router } from '@angular/router';
import { Api, Auth, Page, Property, message, money, dateLabel } from './core';
import { StatusComponent } from './shared';
import { SimpleDatePickerComponent } from './simple-date-picker';
import { createLocationSelector, numericCoordinates, onMapFailure, Coordinates } from './google-maps';

@Directive({ selector: 'textarea.expanding-textarea', standalone: true })
export class ExpandingTextareaDirective implements AfterViewInit, DoCheck, OnDestroy {
  private observer?: ResizeObserver;
  private lastValue = '';
  constructor(private element: ElementRef<HTMLTextAreaElement>) {}
  ngAfterViewInit() {
    this.resize();
    requestAnimationFrame(() => this.resize());
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(this.element.nativeElement);
  }
  ngDoCheck() {
    const value = this.element.nativeElement.value;
    if (value !== this.lastValue) this.resize();
  }
  @HostListener('input') onInput() {
    this.resize();
  }
  ngOnDestroy() {
    this.observer?.disconnect();
  }
  private resize() {
    const textarea = this.element.nativeElement;
    this.lastValue = textarea.value;
    textarea.style.height = '47px';
    textarea.style.height = `${Math.max(47, textarea.scrollHeight)}px`;
  }
}
@Component({
  standalone: true,
imports: [RouterLink, StatusComponent],
  template: `<div class="page admin-view admin-dashboard admin-dashboard-home">
    <div class="admin-page-heading">
      <div>
        <span class="eyebrow">VISTA GENERAL</span>
        <h1>Hola, {{ auth.user()?.nombre }}</h1>
        <p>Agenda próxima, pendientes y actividad reciente de tus alojamientos.</p>
      </div>
      <a routerLink="/admin/propiedades/nueva" class="button admin-primary-action">Nueva propiedad <span aria-hidden="true">+</span></a>
    </div>
    <app-status [error]="error" [loading]="loading" />
    @if (!loading && !error) {
      <section class="admin-dashboard__metrics" aria-label="Pendientes operativos">
        <div class="metric-grid">
          <article class="admin-metric admin-metric--reservations">
            <small>MOVIMIENTOS EN 7 DÍAS</small><strong>{{ upcomingEvents.length }}</strong><span>Ingresos y egresos próximos</span>
          </article>
          <article class="admin-metric admin-metric--income">
            <small>RESERVAS TEMPORALES</small><strong>{{ pendingReservations.length }}</strong><span>Pendientes de confirmación</span>
          </article>
          <article class="admin-metric admin-metric--occupancy">
            <small>PAGOS A REVISAR</small><strong>{{ paymentsToReview.length }}</strong><span>Requieren conciliación</span>
          </article>
          <article class="admin-metric admin-metric--cancellations">
            <small>REINTEGROS A REVISAR</small><strong>{{ refundsToReview.length }}</strong><span>Cancelaciones con pago aprobado</span>
          </article>
        </div>
      </section>
      <div class="admin-dashboard-operations">
        <article class="surface admin-dashboard__report-card">
          <div class="admin-report-heading"><div><span class="eyebrow">AGENDA</span><h2>Próximos ingresos y egresos</h2></div><span class="admin-report-context">Próximos 7 días</span></div>
          @if (upcomingEvents.length) {
            <div class="admin-dashboard-list">
              @for (event of upcomingEvents; track event.key) {
                <a class="admin-dashboard-list-item" [routerLink]="['/admin/reservas', event.reservation.id]">
                  <span class="admin-dashboard-list-date">{{ date(event.date) }}</span>
                  <span class="admin-dashboard-list-main"><strong>{{ event.type }} · {{ event.reservation.propiedad_nombre }}</strong><small>Reserva #{{ event.reservation.id }} · {{ event.reservation.estado }}</small></span>
                  <span class="admin-dashboard-list-arrow" aria-hidden="true">↗</span>
                </a>
              }
            </div>
          } @else {
            <p class="empty">No hay ingresos o egresos programados para los próximos 7 días.</p>
          }
        </article>
        <article class="surface admin-dashboard__report-card">
          <div class="admin-report-heading"><div><span class="eyebrow">PARA RESOLVER</span><h2>Pendientes de acción</h2></div><span class="admin-report-context">{{ dashboardTasks.length }} pendientes</span></div>
          @if (dashboardTasks.length) {
            <div class="admin-dashboard-list">
              @for (task of dashboardTasks; track task.key) {
                <a class="admin-dashboard-list-item" [routerLink]="task.link">
                  <span class="admin-dashboard-task-dot" [attr.data-kind]="task.kind"></span>
                  <span class="admin-dashboard-list-main"><strong>{{ task.title }}</strong><small>{{ task.description }}</small></span>
                  <span class="admin-dashboard-list-arrow" aria-hidden="true">↗</span>
                </a>
              }
            </div>
          } @else {
            <p class="empty">No hay acciones pendientes.</p>
          }
        </article>
      </div>
      <article class="surface admin-dashboard__report-card admin-dashboard-activity">
        <div class="admin-report-heading"><div><span class="eyebrow">ÚLTIMOS MOVIMIENTOS</span><h2>Actividad reciente</h2></div><span class="admin-report-context">Reservas, pagos y cancelaciones</span></div>
        @if (recentActivity.length) {
          <div class="admin-dashboard-list">
            @for (item of recentActivity; track item.key) {
              <a class="admin-dashboard-list-item" [routerLink]="['/admin/reservas', item.reservationId]">
                <span class="admin-dashboard-activity-kind" [attr.data-kind]="item.kind">{{ item.kindLabel }}</span>
                <span class="admin-dashboard-list-main"><strong>{{ item.title }}</strong><small>{{ item.description }}</small></span>
                <time>{{ date(item.date) }}</time>
                <span class="admin-dashboard-list-arrow" aria-hidden="true">↗</span>
              </a>
            }
          </div>
        } @else {
          <p class="empty">Todavía no hay actividad registrada.</p>
        }
      </article>
    }
  </div>`,
})
export class AdminDashboardComponent implements OnInit {
  api = inject(Api);
  auth = inject(Auth);
  reservations: any[] = [];
  payments: any[] = [];
  cancellations: any[] = [];
  loading = true;
  error = '';
  date = dateLabel;

  async ngOnInit() {
    try {
      const [reservationPage, payments, cancellations] = await Promise.all([
        this.api.request<Page<any>>('/admin/reservations?page=1&limit=100'),
        this.api.request<any[]>('/admin/payments'),
        this.api.request<any[]>('/admin/cancellations'),
      ]);
      this.reservations = reservationPage.items;
      this.payments = payments;
      this.cancellations = cancellations;
    } catch (error) {
      this.error = message(error);
    } finally {
      this.loading = false;
    }
  }

  get pendingReservations() {
    const now = Date.now();
    return this.reservations.filter(
      (reservation) =>
        reservation.estado === 'TEMPORAL' &&
        new Date(reservation.fecha_vencimiento_temporal).getTime() > now,
    );
  }

  get paymentsToReview() {
    return this.payments.filter((payment) => payment.requiere_revision);
  }

  get refundsToReview() {
    return this.cancellations.filter((cancellation) => cancellation.requiere_reintegro);
  }

  get upcomingEvents() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const lastDay = new Date(today);
    lastDay.setDate(lastDay.getDate() + 7);
    const start = this.dateInputValue(today);
    const end = this.dateInputValue(lastDay);
    return this.reservations
      .filter((reservation) => reservation.estado === 'CONFIRMADA')
      .flatMap((reservation) => [
        { key: `${reservation.id}-ingreso`, date: reservation.fecha_desde, type: 'Ingreso', reservation },
        { key: `${reservation.id}-egreso`, date: reservation.fecha_hasta, type: 'Egreso', reservation },
      ])
      .filter((event) => event.date >= start && event.date < end)
      .sort((a, b) => a.date.localeCompare(b.date) || a.reservation.id - b.reservation.id)
      .slice(0, 8);
  }

  get dashboardTasks() {
    type Task = {
      key: string;
      kind: string;
      title: string;
      property: string;
      actions: Set<string>;
      link: (string | number)[];
    };
    const byReservation = new Map<number, Task>();
    const addAction = (
      reservationId: number,
      property: string,
      action: string,
      kind: string,
    ) => {
      let task = byReservation.get(reservationId);
      if (!task) {
        task = {
          key: `reservation-${reservationId}`,
          kind,
          title: `Reserva #${reservationId}`,
          property,
          actions: new Set<string>(),
          link: ['/admin/reservas', reservationId],
        };
        byReservation.set(reservationId, task);
      }
      if (task.actions.size > 0 && task.kind !== kind) task.kind = 'combined';
      else if (task.actions.size === 0) task.kind = kind;
      task.actions.add(action);
    };

    for (const reservation of this.pendingReservations) {
      addAction(
        reservation.id,
        reservation.propiedad_nombre,
        `Confirmar reserva · vence ${this.date(reservation.fecha_vencimiento_temporal)}`,
        'reservation',
      );
    }
    for (const payment of this.paymentsToReview) {
      addAction(
        payment.reserva_id,
        payment.propiedad_nombre,
        `Conciliar pago · ${this.date(payment.fecha)}`,
        'payment',
      );
    }
    for (const cancellation of this.refundsToReview) {
      addAction(
        cancellation.reserva_id,
        cancellation.propiedad_nombre,
        `Revisar reintegro · ${this.date(cancellation.fecha)}`,
        'refund',
      );
    }

    return [...byReservation.values()]
      .map((task) => ({
        ...task,
        title: `${task.title} · ${task.property}`,
        description: [...task.actions].join(' · '),
      }))
      .slice(0, 8);
  }

  get recentActivity() {
    const items = [
      ...this.reservations.slice(0, 8).map((reservation) => ({
        key: `reservation-${reservation.id}`,
        kind: 'reservation',
        kindLabel: 'Reserva',
        title: `Reserva #${reservation.id} · ${reservation.propiedad_nombre}`,
        description: `Estado: ${reservation.estado} · ${reservation.fecha_desde} al ${reservation.fecha_hasta}`,
        date: reservation.fecha_creacion,
        reservationId: reservation.id,
      })),
      ...this.payments.slice(0, 8).map((payment) => ({
        key: `payment-${payment.id}`,
        kind: 'payment',
        kindLabel: 'Pago',
        title: `Pago de reserva #${payment.reserva_id}`,
        description: `${payment.propiedad_nombre} · ${payment.estado}`,
        date: payment.fecha,
        reservationId: payment.reserva_id,
      })),
      ...this.cancellations.slice(0, 8).map((cancellation) => ({
        key: `cancellation-${cancellation.id}`,
        kind: 'cancellation',
        kindLabel: 'Cancelación',
        title: `Reserva #${cancellation.reserva_id} · ${cancellation.propiedad_nombre}`,
        description: cancellation.motivo,
        date: cancellation.fecha,
        reservationId: cancellation.reserva_id,
      })),
    ];
    return items
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 8);
  }

  private dateInputValue(date: Date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
@Component({
  standalone: true,
  imports: [RouterLink, StatusComponent, FormsModule, SimpleDatePickerComponent],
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
      <label>Período rápido
        <select name="period" [ngModel]="period" (ngModelChange)="setPeriod($event)">
          <option value="week">Última semana</option>
          <option value="month">Último mes</option>
          <option value="bimester">Último bimestre</option>
          <option value="quarter">Último trimestre</option>
          <option value="semester">Último semestre</option>
          <option value="year">Último año</option>
          <option value="custom">Rango personalizado</option>
        </select>
      </label>
      <app-simple-date-picker name="desde" [(ngModel)]="from" (ngModelChange)="period = 'custom'" etiquetaAccesible="Desde" [mostrarAnio]="true" [permitirPasado]="true" [mostrarLimpiar]="true" />
      <app-simple-date-picker name="hasta" [(ngModel)]="to" (ngModelChange)="period = 'custom'" etiquetaAccesible="Hasta (exclusivo)" [mostrarAnio]="true" [permitirPasado]="true" [mostrarLimpiar]="true" />
      <label>Propiedad
        <select name="property" [(ngModel)]="propertyId">
          <option value="">Todas</option>
          @for (p of properties; track p.id) {
            <option [value]="p.id">{{ p.nombre }}</option>
          }
        </select>
      </label>
      <label>Reporte
        <select name="kind" [ngModel]="kind" (ngModelChange)="selectKind($event)">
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
      @if (reportKind === 'performance') {
      <section class="admin-dashboard__metrics" aria-label="Resumen del período">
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
      } @else if (reportKind === 'reservations') {
        <section class="admin-dashboard__metrics" aria-label="Resumen de reservas"><div class="metric-grid">
          <article class="admin-metric admin-metric--reservations"><small>RESERVAS EN EL PERÍODO</small><strong>{{ report.filas.length }}</strong><span>Estadías que se cruzan con el período</span></article>
          <article class="admin-metric admin-metric--income"><small>CONFIRMADAS</small><strong>{{ countStatus('CONFIRMADA') }}</strong><span>Reservas confirmadas</span></article>
          <article class="admin-metric admin-metric--occupancy"><small>TEMPORALES</small><strong>{{ countStatus('TEMPORAL') }}</strong><span>Pendientes de confirmación</span></article>
          <article class="admin-metric admin-metric--cancellations"><small>CANCELADAS O VENCIDAS</small><strong>{{ countStatus('CANCELADA') + countStatus('VENCIDA') }}</strong><span>Reservas sin vigencia</span></article>
        </div></section>
      } @else if (reportKind === 'income') {
        <section class="admin-dashboard__metrics" aria-label="Resumen de ingresos"><div class="metric-grid">
          <article class="admin-metric admin-metric--reservations"><small>TOTAL COBRADO</small><strong>{{ money(report.resumen.ingresos) }}</strong><span>Pagos aprobados en el período</span></article>
          <article class="admin-metric admin-metric--income"><small>PAGOS APROBADOS</small><strong>{{ report.filas.length }}</strong><span>Señas recibidas</span></article>
          <article class="admin-metric admin-metric--occupancy"><small>PROMEDIO POR PAGO</small><strong>{{ money(averageIncome()) }}</strong><span>Promedio de cada seña</span></article>
          <article class="admin-metric admin-metric--cancellations"><small>PROPIEDADES CON INGRESOS</small><strong>{{ countIncomeProperties() }}</strong><span>Con al menos un pago</span></article>
        </div></section>
      } @else if (reportKind === 'occupancy') {
        <section class="admin-dashboard__metrics" aria-label="Resumen de ocupación"><div class="metric-grid">
          <article class="admin-metric admin-metric--reservations"><small>NOCHES OCUPADAS</small><strong>{{ report.resumen.noches_ocupadas }}</strong><span>Por reservas confirmadas</span></article>
          <article class="admin-metric admin-metric--income"><small>NOCHES DISPONIBLES</small><strong>{{ report.resumen.noches_disponibles }}</strong><span>En las propiedades seleccionadas</span></article>
          <article class="admin-metric admin-metric--occupancy"><small>OCUPACIÓN GENERAL</small><strong>{{ report.resumen.ocupacion }}<small>%</small></strong><span>{{ report.resumen.noches_ocupadas }} de {{ report.resumen.noches_disponibles }} noches</span></article>
          <article class="admin-metric admin-metric--cancellations"><small>PROPIEDADES MEDIDAS</small><strong>{{ report.filas.length }}</strong><span>Incluidas en el cálculo</span></article>
        </div></section>
      } @else {
        <section class="admin-dashboard__metrics" aria-label="Resumen de cancelaciones"><div class="metric-grid">
          <article class="admin-metric admin-metric--reservations"><small>CANCELACIONES</small><strong>{{ report.filas.length }}</strong><span>Registradas en el período</span></article>
          <article class="admin-metric admin-metric--income"><small>DE CLIENTES</small><strong>{{ countCancellationActor('CLIENTE') }}</strong><span>Solicitadas por clientes</span></article>
          <article class="admin-metric admin-metric--occupancy"><small>DE ADMINISTRADORES</small><strong>{{ countCancellationActor('ADMINISTRADOR') }}</strong><span>Gestionadas por administración</span></article>
          <article class="admin-metric admin-metric--cancellations"><small>REQUIEREN REINTEGRO</small><strong>{{ countFlag('requiere_reintegro') }}</strong><span>Revisión administrativa</span></article>
        </div></section>
      }
      <article class="surface admin-dashboard__report-card">
        <div class="admin-report-heading">
          <div>
            <span class="eyebrow">{{ reportEyebrow(reportKind) }}</span>
            <h2>{{ reportTitle(reportKind) }}</h2>
          </div>
          <span class="admin-report-context">{{ reportDescription(reportKind) }}</span>
        </div>
        @if (reportKind === 'performance') {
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
        @if (reportKind !== 'performance') {
          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  @for (column of columns; track column.key) {
                    <th>{{ column.label }}</th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (row of report.filas; track $index) {
                  <tr>
                    @for (column of columns; track column.key) {
                      <td>{{ cell(row[column.key], column.key) }}</td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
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
  reportKind = 'performance';
  period = 'month';
  from = '';
  to = '';
  propertyId = '';
  loading = false;
  error = '';
  money = money;
  get columns(): { key: string; label: string }[] {
    const layouts: Record<string, { key: string; label: string }[]> = {
      performance: [
        { key: 'propiedad', label: 'Propiedad' },
        { key: 'reservas_confirmadas', label: 'Reservas confirmadas' },
        { key: 'noches_ocupadas', label: 'Noches ocupadas' },
        { key: 'ocupacion', label: 'Ocupación' },
      ],
      occupancy: [
        { key: 'propiedad', label: 'Propiedad' },
        { key: 'reservas_confirmadas', label: 'Reservas confirmadas' },
        { key: 'noches_ocupadas', label: 'Noches ocupadas' },
        { key: 'ocupacion', label: 'Ocupación' },
      ],
      reservations: [
        { key: 'propiedad_nombre', label: 'Propiedad' },
        { key: 'fecha_desde', label: 'Ingreso' },
        { key: 'fecha_hasta', label: 'Egreso' },
        { key: 'estado', label: 'Estado' },
        { key: 'cantidad_huespedes', label: 'Huéspedes' },
        { key: 'importe_total', label: 'Total de estadía' },
        { key: 'importe_sena', label: 'Seña' },
      ],
      income: [
        { key: 'propiedad_nombre', label: 'Propiedad' },
        { key: 'fecha', label: 'Fecha de pago' },
        { key: 'monto', label: 'Monto' },
        { key: 'estado', label: 'Estado' },
      ],
      cancellations: [
        { key: 'propiedad_nombre', label: 'Propiedad' },
        { key: 'fecha', label: 'Fecha de cancelación' },
        { key: 'tipo_usuario', label: 'Quién canceló' },
        { key: 'motivo', label: 'Motivo' },
        { key: 'es_excepcional', label: 'Excepcional' },
        { key: 'requiere_reintegro', label: 'Requiere reintegro' },
      ],
    };
    return layouts[this.reportKind] ?? [];
  }
  async ngOnInit() {
    this.setPeriod(this.period);
    try {
      this.properties = await this.api.request("/admin/properties/options");
    } catch (e) {
      this.error = message(e);
    }
    await this.load();
  }
  setPeriod(period: string) {
    this.period = period;
    if (period === 'custom') return;

    const end = new Date();
    end.setDate(end.getDate() + 1);
    const start = new Date(end);
    if (period === 'week') start.setDate(start.getDate() - 7);
    else {
      const months = { month: 1, bimester: 2, quarter: 3, semester: 6, year: 12 } as const;
      const amount = months[period as keyof typeof months] ?? 1;
      const day = start.getDate();
      start.setDate(1);
      start.setMonth(start.getMonth() - amount);
      const lastDay = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
      start.setDate(Math.min(day, lastDay));
    }
    this.from = this.dateInputValue(start);
    this.to = this.dateInputValue(end);
  }
  private dateInputValue(date: Date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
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
      this.reportKind = this.kind;
    } catch (e) {
      this.error = message(e);
    } finally {
      this.loading = false;
    }
  }
  label(key: string) {
    return key.replaceAll('_', ' ');
  }
  selectKind(kind: string) {
    this.kind = kind;
    void this.load();
  }
  countFlag(key: string) {
    return (this.report?.filas ?? []).filter((row: any) => row[key] === true).length;
  }
  countStatus(status: string) {
    return (this.report?.filas ?? []).filter((row: any) => row.estado === status).length;
  }
  countCancellationActor(actor: string) {
    return (this.report?.filas ?? []).filter((row: any) => row.tipo_usuario === actor).length;
  }
  averageIncome() {
    const rows = this.report?.filas ?? [];
    return rows.length
      ? rows.reduce((total: number, row: any) => total + Number(row.monto), 0) / rows.length
      : 0;
  }
  countIncomeProperties() {
    return new Set((this.report?.filas ?? []).map((row: any) => row.propiedad_nombre)).size;
  }
  reportEyebrow(kind: string) {
    return ({ performance: 'VISTA GENERAL', reservations: 'ESTADÍAS', income: 'PAGOS APROBADOS', occupancy: 'DISPONIBILIDAD', cancellations: 'GESTIÓN DE CANCELACIONES' } as Record<string, string>)[kind] ?? 'REPORTE';
  }
  reportTitle(kind: string) {
    return ({ performance: 'Desempeño por propiedad', reservations: 'Detalle de reservas', income: 'Detalle de ingresos', occupancy: 'Ocupación por propiedad', cancellations: 'Detalle de cancelaciones' } as Record<string, string>)[kind] ?? 'Detalle del reporte';
  }
  reportDescription(kind: string) {
    return ({ performance: 'Reservas confirmadas y ocupación por alojamiento', reservations: 'Estadías que se superponen con el período', income: 'Señas aprobadas según su fecha de pago', occupancy: 'Noches ocupadas sobre noches disponibles', cancellations: 'Cancelaciones registradas según su fecha' } as Record<string, string>)[kind] ?? '';
  }
  cell(value: any, key = '') {
    if (typeof value === 'boolean') return value ? 'Sí' : 'No';
    if (value == null) return '—';
    if (['importe_total', 'importe_sena', 'monto'].includes(key)) return money(value);
    if (key === 'ocupacion') return `${value}%`;
    if (key === 'fecha' || key === 'fecha_desde' || key === 'fecha_hasta') return dateLabel(value);
    return value;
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
            <th>Tarifa publicada</th>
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
              <td>{{ money(p.precio_noche) }} {{ p.tipo_cobro === 'POR_PERSONA' ? '/ persona / noche' : '/ noche' }}</td>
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
  imports: [FormsModule, RouterLink, StatusComponent, ExpandingTextareaDirective, SimpleDatePickerComponent],
  template: `<div class="page property-editor-page" [class.property-editor-page--create]="!id">
    <a routerLink="/admin/propiedades" class="back">← Propiedades</a>
    <h1>{{ id ? 'Editar propiedad' : 'Nuevo lugar, nuevas historias' }}</h1>
    <app-status [loading]="loading" [error]="error" [success]="success" />
    <div class="editor-layout">
      <article class="surface">
        <h2>Información del alojamiento</h2>
        <form #propertyForm="ngForm" (ngSubmit)="propertyForm.valid && save()">
          <div class="form-grid">
            <label
              >Nombre<textarea name="nombre" [(ngModel)]="data.nombre" required minlength="1" maxlength="120" rows="1" class="expanding-textarea"></textarea></label
            ><label
              >Tipo<select name="tipo" [(ngModel)]="data.tipo">
                <option value="casa">CASA</option>
                <option value="departamento">DEPARTAMENTO</option>
                <option value="cabaña">CABAÑA</option>
                <option value="quinta">QUINTA</option>
              </select></label
            >
          </div>
          <label
            >Descripción<textarea
              name="descripcion"
              [(ngModel)]="data.descripcion"
              required
              minlength="1"
              maxlength="5000"
              rows="1"
              class="expanding-textarea"
            ></textarea></label
          ><label
            >Dirección<textarea name="direccion" [(ngModel)]="data.direccion" required minlength="1" maxlength="250" rows="1" class="expanding-textarea"></textarea></label>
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
            ><label class="time-picker-label" (click)="openTimePicker($event)"
              >Hora de ingreso<input
                name="checkin"
                type="time"
                [(ngModel)]="data.hora_checkin"
                required /></label
            ><label class="time-picker-label" (click)="openTimePicker($event)"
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
            <fieldset class="charge-type">
              <legend>Modalidad de cobro</legend>
              <div class="input-affix charge-type__options">
                <label class="checkbox"><input type="radio" name="tipo_cobro" [(ngModel)]="data.tipo_cobro" value="POR_NOCHE" required /> Por noche</label>
                <label class="checkbox"><input type="radio" name="tipo_cobro" [(ngModel)]="data.tipo_cobro" value="POR_PERSONA" required /> Por persona y noche</label>
              </div>
            </fieldset>
            <label>{{ data.tipo_cobro === 'POR_PERSONA' ? 'Precio por persona y noche (ARS)' : 'Precio por noche (ARS)' }}
              <span class="input-affix">
                <span aria-hidden="true">$</span>
                <input
                  name="precio"
                  type="text"
                  inputmode="decimal"
                  [ngModel]="priceDisplay"
                  (ngModelChange)="onPriceInput($event)"
                  pattern="(?=.*[1-9])(?:\\d+|\\d{1,3}(?:\\.\\d{3})+)(?:,\\d{1,2})?"
                  required />
              </span>
            </label>
            <label>Seña (%)
              <span class="input-affix input-affix--suffix">
                <input name="sena" type="number" min="0.01" max="100" step="0.01" [(ngModel)]="data.porcentaje_sena" required />
                <span aria-hidden="true">%</span>
              </span>
            </label>
          </div>
          <label
            >Estado<select name="estado" [(ngModel)]="data.estado">
              <option value="ACTIVA">Activa</option>
              <option value="INACTIVA">Inactiva</option>
            </select></label
          ><button [disabled]="busy || propertyForm.invalid">Guardar propiedad</button>
        </form>
      </article>
        <aside>
          <article class="surface">
            <h2>Imágenes</h2>
            <p class="small muted">{{ id ? 'Agregá imágenes JPG o PNG de hasta 5 MB cada una.' : 'Seleccioná imágenes JPG o PNG de hasta 5 MB; se cargarán al guardar la propiedad.' }}</p>
            <label class="upload property-image-picker">
              <span class="property-image-picker__button">{{ id ? '＋ Agregar imágenes' : '＋ Elegir imágenes' }}</span>
              <span class="property-image-picker__hint">Podés seleccionar varias</span>
              <input
                type="file"
                accept="image/jpeg,image/png"
                multiple
                [attr.aria-label]="id ? 'Agregar imágenes a la propiedad' : 'Elegir imágenes para la propiedad'"
                (change)="upload($event)"
                [disabled]="busy"
              />
            </label>
            @if (id) {
              <div class="image-manager">
                @for (img of images; track img.id) {
                  <div>
                    <img [src]="img.url" alt="Imagen de la propiedad" /><label
                      >Orden<input
                        type="number"
                        min="0"
                        [ngModel]="img.orden"
                        (ngModelChange)="orderImage(img.id, $event)" /></label
                    ><button type="button" class="text-button" (click)="removeImage(img.id)" [disabled]="busy">
                      Eliminar
                    </button>
                  </div>
                }
              </div>
            }
            @if (pendingImages.length) {
              <ul class="pending-image-list">
                @for (file of pendingImages; track $index) {
                  <li><span>{{ file.name }}</span><button type="button" class="text-button" (click)="removePendingImage(file)" [disabled]="busy">Quitar</button></li>
                }
              </ul>
            }
          </article>
          @if (id) {
          <article class="surface">
            <h2>Períodos bloqueados</h2>
            <form #blockForm="ngForm" (ngSubmit)="blockForm.valid && saveBlock()">
              <app-simple-date-picker
                name="block_from"
                [(ngModel)]="block.fecha_desde"
                etiquetaAccesible="Desde"
                [mostrarAnio]="true"
                [permitirPasado]="true"
                required
              /><app-simple-date-picker
                name="block_to"
                [(ngModel)]="block.fecha_hasta"
                etiquetaAccesible="Hasta (exclusivo)"
                [mostrarAnio]="true"
                [permitirPasado]="true"
                required
              />
              <label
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
                <button type="button" class="text-button" (click)="editBlock(b)">Editar</button
                ><button type="button" class="text-button" (click)="removeBlock(b.id)" [disabled]="busy">
                  Eliminar
                </button>
              </div>
            }
          </article>
          }
        </aside>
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
    tipo_cobro: 'POR_NOCHE',
    porcentaje_sena: '30',
    estado: 'ACTIVA',
  };
  priceDisplay = '50.000';
  images: any[] = [];
  pendingImages: File[] = [];
  blocks: any[] = [];
  block = { fecha_desde: '', fecha_hasta: '', motivo: '' };
  blockId = 0;
  createdDuringThisSession = false;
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
  openTimePicker(event: MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    const input = (event.currentTarget as HTMLLabelElement).querySelector<HTMLInputElement>('input[type="time"]');
    if (!input) return;
    const picker = input as HTMLInputElement & { showPicker?: () => void };
    if (picker.showPicker) {
      try {
        picker.showPicker();
        return;
      } catch {
        // Keep the native control focused when the browser blocks the picker.
      }
    }
    input.focus();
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
    this.priceDisplay = this.formatPriceDisplay(this.data['precio_noche']);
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
      const isNew = !this.id;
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
      if (isNew) {
        this.id = p.id;
        this.createdDuringThisSession = true;
      }
      await this.uploadPendingImages();
      await this.reload();
      this.success = 'Propiedad guardada.';
      if (this.createdDuringThisSession) {
        await this.router.navigate(['/admin/propiedades', this.id]);
        this.createdDuringThisSession = false;
      }
    });
  }
  onPriceInput(value: string) {
    const input = document.activeElement instanceof HTMLInputElement ? document.activeElement : undefined;
    const cursor = input?.selectionStart ?? value.length;
    const digitsBeforeCursor = value.slice(0, cursor).replace(/\D/g, '').length;
    const decimalBeforeCursor = value.slice(0, cursor).includes(',');
    const commaIndex = value.indexOf(',');
    const integerPart = (commaIndex < 0 ? value : value.slice(0, commaIndex)).replace(/\D/g, '');
    const decimalPart = commaIndex < 0 ? '' : value.slice(commaIndex + 1).replace(/\D/g, '').slice(0, 2);
    const hasDecimalSeparator = commaIndex >= 0;
    const formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const formatted = formattedInteger + (hasDecimalSeparator ? `,${decimalPart}` : '');
    this.priceDisplay = formatted;
    this.data['precio_noche'] = integerPart + (decimalPart ? `.${decimalPart}` : '');
    if (input) {
      input.value = formatted;
      let nextCursor = 0;
      let digits = 0;
      while (nextCursor < formatted.length && digits < digitsBeforeCursor) {
        if (/\d/.test(formatted[nextCursor])) digits++;
        nextCursor++;
      }
      const formattedCommaIndex = formatted.indexOf(',');
      if (decimalBeforeCursor && formattedCommaIndex >= 0) nextCursor = Math.max(nextCursor, formattedCommaIndex + 1);
      input.setSelectionRange(nextCursor, nextCursor);
    }
  }
  private formatPriceDisplay(value: unknown) {
    const [integerPart = '', decimalPart] = String(value ?? '').replace(',', '.').split('.');
    const formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return decimalPart === undefined ? formattedInteger : `${formattedInteger},${decimalPart}`;
  }
  upload(event: Event) {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;
    return this.action(async () => {
      for (const file of files) this.validateImage(file);
      if (!this.id) {
        this.pendingImages = [...this.pendingImages, ...files];
        this.success = `${files.length} imagen${files.length === 1 ? '' : 'es'} lista${files.length === 1 ? '' : 's'} para cargar al guardar.`;
        return;
      }
      for (const file of files) await this.uploadImage(file);
      await this.reload();
      this.success = `${files.length} imagen${files.length === 1 ? '' : 'es'} agregada${files.length === 1 ? '' : 's'}.`;
    });
  }
  private validateImage(file: File) {
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      throw new Error('Cada archivo debe ser una imagen JPG o PNG.');
    }
    if (!file.size || file.size > 5 * 1024 * 1024) {
      throw new Error('Cada imagen debe pesar más de 0 y hasta 5 MB.');
    }
  }
  private async uploadImage(file: File) {
    const form = new FormData();
    form.append('file', file);
    await this.api.request(`/admin/properties/${this.id}/images`, 'POST', form);
  }
  private async uploadPendingImages() {
    while (this.pendingImages.length) {
      const file = this.pendingImages[0];
      await this.uploadImage(file);
      this.pendingImages = this.pendingImages.slice(1);
    }
  }
  removePendingImage(file: File) {
    this.pendingImages = this.pendingImages.filter((pending) => pending !== file);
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
