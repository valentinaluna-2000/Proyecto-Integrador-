import { AbstractControl, ControlValueAccessor, NG_VALIDATORS, NG_VALUE_ACCESSOR, ValidationErrors, Validator } from '@angular/forms';
import { booleanAttribute, Component, ElementRef, forwardRef, HostBinding, HostListener, inject, Input, ViewChild } from '@angular/core';

type TimePart = 'hour' | 'minute' | 'period';

@Component({
  selector: 'app-time-picker',
  standalone: true,
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => TimePickerComponent), multi: true },
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => TimePickerComponent), multi: true },
  ],
  template: `
    <div class="rentify-time-field" (click)="togglePicker()" (keydown.escape)="closePicker(true, $event)">
      <span class="rentify-time-label" [id]="labelId">{{ label }}</span>
      <button
        #trigger
        type="button"
        class="rentify-time-trigger"
        [disabled]="disabled"
        [attr.aria-labelledby]="labelId + ' ' + valueId"
        aria-haspopup="dialog"
        [attr.aria-expanded]="open"
      >
        <span [id]="valueId">{{ displayValue }}</span>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="8.25" stroke="currentColor" stroke-width="1.7" />
          <path d="M12 7.5v4.8l3.1 1.8M12 2.5v2M21.5 12h-2M4.5 12h-2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
        </svg>
      </button>

      @if (open) {
        <section #popover class="rentify-time-popover" role="dialog" [attr.aria-label]="label + ': selector de horario'" (click)="$event.stopPropagation()">
          <header class="rentify-time-popover__header">
            <span>Seleccioná la hora</span>
            <button type="button" class="rentify-time-close" aria-label="Cerrar selector" (click)="closePicker()">×</button>
          </header>
          <div class="rentify-time-columns">
            <section class="rentify-time-column" aria-label="Horas">
              <h3>Horas</h3>
              <div class="rentify-time-options" role="group" aria-label="Elegir hora">
                @for (option of hours; track option; let index = $index) {
                  <button #hourOption type="button" class="rentify-time-option" [class.is-selected]="option === selectedHour" [attr.aria-pressed]="option === selectedHour" [tabIndex]="option === selectedHour ? 0 : -1" (click)="selectPart('hour', option)" (keydown)="moveWithArrows($event, 'hour', index)">{{ option }}</button>
                }
              </div>
            </section>
            <section class="rentify-time-column" aria-label="Minutos">
              <h3>Minutos</h3>
              <div class="rentify-time-options" role="group" aria-label="Elegir minutos">
                @for (option of minutes; track option; let index = $index) {
                  <button type="button" class="rentify-time-option" [class.is-selected]="option === selectedMinute" [attr.aria-pressed]="option === selectedMinute" [tabIndex]="option === selectedMinute ? 0 : -1" (click)="selectPart('minute', option)" (keydown)="moveWithArrows($event, 'minute', index)">{{ option }}</button>
                }
              </div>
            </section>
            <section class="rentify-time-column rentify-time-column--period" aria-label="Período">
              <h3>AM / PM</h3>
              <div class="rentify-time-options" role="group" aria-label="Elegir período">
                @for (option of periods; track option; let index = $index) {
                  <button type="button" class="rentify-time-option" [class.is-selected]="option === selectedPeriod" [attr.aria-pressed]="option === selectedPeriod" [tabIndex]="option === selectedPeriod ? 0 : -1" (click)="selectPart('period', option)" (keydown)="moveWithArrows($event, 'period', index)">{{ option }}</button>
                }
              </div>
            </section>
          </div>
          <p class="rentify-time-popover__hint">Elegí horas, minutos y período.</p>
        </section>
      }
    </div>
  `,
})
export class TimePickerComponent implements ControlValueAccessor, Validator {
  @Input() label = 'Horario';
  @Input() set min(value: string | null | undefined) {
    this.minimum = value || '';
    this.validatorChanged();
  }
  get min() { return this.minimum; }
  @Input({ transform: booleanAttribute }) set required(value: boolean) {
    this.isRequired = value;
    this.validatorChanged();
  }
  get required() { return this.isRequired; }
  @HostBinding('class.time-picker-open') get isOpen() { return this.open; }
  @HostBinding('class.time-picker-align-end') alignEnd = false;
  @HostBinding('class.time-picker-open-up') openUp = false;

  readonly hours = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, '0'));
  readonly minutes = Array.from({ length: 60 }, (_, index) => String(index).padStart(2, '0'));
  readonly periods = ['AM', 'PM'];
  readonly labelId = `rentify-time-label-${Math.random().toString(36).slice(2, 9)}`;
  readonly valueId = `${this.labelId}-value`;
  value = '';
  open = false;
  disabled = false;
  private minimum = '';
  private isRequired = false;
  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};
  private validatorChanged: () => void = () => {};
  private host = inject(ElementRef<HTMLElement>);
  @ViewChild('trigger') trigger?: ElementRef<HTMLButtonElement>;
  @ViewChild('popover') set popover(element: ElementRef<HTMLElement> | undefined) {
    if (!element) return;
    requestAnimationFrame(() => {
      const trigger = this.trigger?.nativeElement.getBoundingClientRect();
      if (trigger) {
        const spaceAbove = trigger.top - 16;
        const spaceBelow = window.innerHeight - trigger.bottom - 16;
        const desiredHeight = Math.min(element.nativeElement.scrollHeight, 420);
        this.openUp = spaceBelow < desiredHeight && spaceAbove > spaceBelow;
        const availableSpace = this.openUp ? spaceAbove : spaceBelow;
        element.nativeElement.style.maxHeight = `${Math.max(160, Math.min(window.innerHeight - 32, availableSpace))}px`;
      }
      const columns = element.nativeElement.querySelectorAll<HTMLElement>('.rentify-time-options');
      columns.forEach((column) => {
        const selected = column.querySelector('.is-selected') as HTMLElement | null;
        if (selected) {
          const selectedTop = selected.getBoundingClientRect().top - column.getBoundingClientRect().top + column.scrollTop;
          column.scrollTop = selectedTop - (column.clientHeight - selected.clientHeight) / 2;
        }
      });
    });
  }

  get selectedHour() { return this.parts.hour; }
  get selectedMinute() { return this.parts.minute; }
  get selectedPeriod() { return this.parts.period; }
  get displayValue() { return `${this.parts.hour}:${this.parts.minute} ${this.parts.period}`; }

  private get parts() {
    const [hourValue = '12', minuteValue = '00'] = (this.value || '12:00').split(':');
    const hour24 = Number(hourValue) || 0;
    return {
      hour: String(hour24 % 12 || 12).padStart(2, '0'),
      minute: String(minuteValue).padStart(2, '0'),
      period: hour24 >= 12 ? 'PM' : 'AM',
    };
  }

  writeValue(value: string | null) { this.value = value || ''; }
  registerOnChange(fn: (value: string) => void) { this.onChange = fn; }
  registerOnTouched(fn: () => void) { this.onTouched = fn; }
  setDisabledState(disabled: boolean) { this.disabled = disabled; }
  registerOnValidatorChange(fn: () => void) { this.validatorChanged = fn; }

  validate(control: AbstractControl): ValidationErrors | null {
    if (this.required && !control.value) return { required: true };
    if (control.value && this.min && control.value < this.min) return { min: { min: this.min, actual: control.value } };
    return null;
  }

  togglePicker() {
    if (this.disabled) return;
    this.open = !this.open;
    this.onTouched();
    this.openUp = false;
    if (this.open) {
      const rect = this.host.nativeElement.getBoundingClientRect();
      const panelWidth = Math.min(340, window.innerWidth - 32);
      this.alignEnd = rect.left + panelWidth > window.innerWidth - 16;
    }
  }

  closePicker(returnFocus = false, event?: Event) {
    event?.stopPropagation();
    this.open = false;
    if (returnFocus) this.trigger?.nativeElement.focus();
  }

  selectPart(part: TimePart, selection: string) {
    const current = this.parts;
    const hour12 = Number(part === 'hour' ? selection : current.hour);
    const minute = part === 'minute' ? selection : current.minute;
    const period = part === 'period' ? selection : current.period;
    const hour24 = period === 'PM' ? (hour12 % 12) + 12 : hour12 % 12;
    this.value = `${String(hour24).padStart(2, '0')}:${minute}`;
    this.onChange(this.value);
    this.onTouched();
    if (part === 'period') this.closePicker(true);
  }

  moveWithArrows(event: KeyboardEvent, part: TimePart, index: number) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const options = part === 'hour' ? this.hours : part === 'minute' ? this.minutes : this.periods;
    const direction = event.key === 'ArrowDown' ? 1 : -1;
    const nextIndex = (index + direction + options.length) % options.length;
    this.selectPart(part, options[nextIndex]);
    const group = (event.currentTarget as HTMLElement).parentElement;
    group?.querySelectorAll<HTMLButtonElement>('.rentify-time-option')[nextIndex]?.focus();
  }

  @HostListener('document:click', ['$event'])
  closeOnOutsideClick(event: MouseEvent) {
    if (this.open && !this.host.nativeElement.contains(event.target as Node)) this.closePicker();
  }
}
