import { Component, ElementRef, EventEmitter, forwardRef, HostBinding, HostListener, Input, OnChanges, Output, SimpleChanges, ViewChild } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { monthDays } from './calendar-domain';

@Component({
  selector: 'app-simple-date-picker',
  standalone: true,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SimpleDatePickerComponent), multi: true }],
  template: `<div class="simple-date-picker" #root>
    <label class="simple-date-field">
      <span>{{ etiquetaAccesible }}</span>
      <button #trigger type="button" class="simple-date-trigger" [class.is-active]="open" [class.has-value]="!!valor" [disabled]="disabled" aria-haspopup="dialog" [attr.aria-expanded]="open" [attr.aria-label]="etiquetaAccesible + (valor ? ': ' + formatDate(valor, mostrarAnio) : ': Agregar fecha')" (click)="toggle($event)">
        {{ valor ? formatDate(valor, mostrarAnio) : 'Agregar fecha' }}
      </button>
    </label>
    @if (open) {
      <section class="simple-date-panel" role="dialog" [attr.aria-label]="'Calendario de ' + etiquetaAccesible" [class.align-right]="alignRight" [class.mobile-panel]="mobilePanel" [style.top.px]="mobilePanel ? panelTop : null" [style.left.px]="mobilePanel ? panelLeft : null">
        <div class="simple-date-header">
          <button type="button" class="simple-date-nav" aria-label="Mes anterior" [disabled]="disabled || !canMove(-1)" (click)="move(-1)">‹</button>
          <strong>{{ monthLabel }}</strong>
          <button type="button" class="simple-date-nav" aria-label="Mes siguiente" [disabled]="disabled" (click)="move(1)">›</button>
        </div>
        <div class="simple-date-weekdays" aria-hidden="true"><span>Lun</span><span>Mar</span><span>Mié</span><span>Jue</span><span>Vie</span><span>Sáb</span><span>Dom</span></div>
        <div class="simple-date-grid">
          @for (day of days; track $index) {
            @if (day) {
              <button type="button" class="simple-date-day" [class.is-today]="day === today" [class.is-selected]="day === valor" [disabled]="disabled || day < min" [tabIndex]="day === focusedDay ? 0 : -1" [attr.data-date]="day" [attr.aria-label]="dayLabel(day)" (focus)="focusedDay = day" (keydown)="onDayKeydown($event, day)" (click)="select(day)">{{ day.slice(8) }}</button>
            } @else { <span class="simple-date-blank"></span> }
          }
        </div>
        @if (mostrarLimpiar) {
          <div class="simple-date-footer">
            <button type="button" class="simple-date-clear" [disabled]="disabled" (click)="clear()">Limpiar</button>
          </div>
        }
      </section>
    }
  </div>`,
})
export class SimpleDatePickerComponent implements OnChanges, ControlValueAccessor {
  @Input() valor = '';
  @Input() min = '';
  @Input() etiquetaAccesible = '';
  @Input() mesInicial = '';
  @Input() mostrarAnio = false;
  @Input() permitirPasado = false;
  @Input() mostrarLimpiar = false;
  @Output() fechaElegida = new EventEmitter<string>();
  @ViewChild('root') root?: ElementRef<HTMLElement>;
  @ViewChild('trigger') trigger?: ElementRef<HTMLButtonElement>;
  @HostBinding('class.is-open') get hostOpen() { return this.open; }

  readonly today = this.localDateString(new Date());
  open = false;
  month = this.today.slice(0, 7);
  focusedDay = this.today;
  alignRight = false;
  mobilePanel = false;
  panelTop = 0;
  panelLeft = 0;
  disabled = false;
  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(value: string | null | undefined) {
    this.valor = typeof value === 'string' ? value : '';
  }
  registerOnChange(fn: (value: string) => void) { this.onChange = fn; }
  registerOnTouched(fn: () => void) { this.onTouched = fn; }
  setDisabledState(isDisabled: boolean) { this.disabled = isDisabled; }

  ngOnChanges(changes: SimpleChanges) {
    if ((changes['valor'] || changes['min'] || changes['mesInicial']) && !this.open) {
      const initialDate = this.valor || this.mesInicial || this.min || this.today;
      this.month = initialDate.slice(0, 7);
      this.focusedDay = this.valor || this.min || this.today;
    }
  }

  get days() { return monthDays(this.month); }
  get monthLabel() {
    const [year, month] = this.month.split('-').map(Number);
    const parts = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' }).formatToParts(new Date(year, month - 1, 1, 12));
    const name = parts.find((part) => part.type === 'month')?.value || '';
    const labelYear = parts.find((part) => part.type === 'year')?.value || '';
    return `${name.charAt(0).toLocaleUpperCase('es-AR')}${name.slice(1)} ${labelYear}`;
  }

  toggle(event: MouseEvent) {
    if (this.disabled) return;
    if (this.open) {
      this.close();
      return;
    }
    const date = this.valor || this.mesInicial || this.min || this.today;
    this.month = date.slice(0, 7);
    this.focusedDay = this.valor || this.min || this.today;
    this.mobilePanel = window.matchMedia('(max-width: 700px)').matches;
    const rect = (event.currentTarget as HTMLButtonElement).getBoundingClientRect();
    const rootRect = this.root?.nativeElement.getBoundingClientRect();
    this.panelTop = rootRect ? rect.bottom - rootRect.top + 8 : rect.bottom + 8;
    this.panelLeft = rootRect ? 12 - rootRect.left : 12;
    this.alignRight = !this.mobilePanel && rect.left + Math.min(320, window.innerWidth - 24) > window.innerWidth - 12;
    this.open = true;
    setTimeout(() => this.focusCurrentDay());
  }

  close(restoreFocus = true) {
    if (!this.open) return;
    this.open = false;
    this.onTouched();
    if (restoreFocus) setTimeout(() => this.trigger?.nativeElement.focus());
  }

  @HostListener('document:keydown.escape', ['$event'])
  onEscape(event: Event) {
    if (!this.open) return;
    event.preventDefault();
    this.close();
  }

  @HostListener('document:click', ['$event'])
  onOutsideClick(event: MouseEvent) {
    if (!this.open || (event.target instanceof Node && this.root?.nativeElement.contains(event.target))) return;
    const clickedOtherPicker = event.target instanceof Element && !!event.target.closest('app-simple-date-picker');
    this.close(!clickedOtherPicker);
  }

  move(delta: number) {
    const [year, month] = this.month.split('-').map(Number);
    this.month = this.localDateString(new Date(year, month - 1 + delta, 1, 12)).slice(0, 7);
  }
  canMove(delta: number) {
    const [year, month] = this.month.split('-').map(Number);
    const next = this.localDateString(new Date(year, month - 1 + delta, 1, 12)).slice(0, 7);
    const earliestMonth = this.min ? this.min.slice(0, 7) : this.permitirPasado ? '' : this.today.slice(0, 7);
    return !earliestMonth || next >= earliestMonth;
  }
  formatDate(value: string, includeYear = false) {
    const [year, month, day] = value.split('-').map(Number);
    const formatted = new Intl.DateTimeFormat('es-AR', {
      weekday: 'short', day: 'numeric', month: 'short', year: includeYear ? 'numeric' : undefined,
    }).format(new Date(year, month - 1, day, 12)).replace(',', '');
    return includeYear ? formatted.replace(/ de (\d{4})$/, ' $1') : formatted;
  }
  dayLabel(day: string) {
    const formatted = this.formatDate(day);
    if (day === this.valor) return `${formatted}, seleccionado`;
    return `${formatted}${day < this.min ? ', no disponible' : ''}`;
  }
  select(day: string) {
    if (this.disabled || day < this.min) return;
    this.valor = day;
    this.onChange(day);
    this.onTouched();
    this.fechaElegida.emit(day);
    this.close();
  }
  clear() {
    if (this.disabled) return;
    this.valor = '';
    this.onChange('');
    this.onTouched();
    this.fechaElegida.emit('');
    this.close();
  }
  onDayKeydown(event: KeyboardEvent, day: string) {
    if (event.key === 'Enter') {
      event.preventDefault();
      this.select(day);
      return;
    }
    const offsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    const offset = offsets[event.key];
    if (!offset) return;
    event.preventDefault();
    const [year, month, date] = day.split('-').map(Number);
    const nextDate = new Date(year, month - 1, date + offset, 12);
    const target = this.localDateString(nextDate);
    if (target < this.min) return;
    this.focusedDay = target;
    this.month = target.slice(0, 7);
    setTimeout(() => this.focusCurrentDay());
  }

  private localDateString(date: Date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
  private focusCurrentDay() {
    this.root?.nativeElement.querySelector<HTMLButtonElement>(`[data-date="${this.focusedDay}"]`)?.focus();
  }
}
