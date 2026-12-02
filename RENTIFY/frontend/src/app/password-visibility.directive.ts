import { Directive, ElementRef, Input, OnChanges, OnDestroy, OnInit, Renderer2, SimpleChanges } from '@angular/core';

@Directive({
  selector: 'input[appPasswordVisibility]',
  standalone: true,
})
export class PasswordVisibilityDirective implements OnChanges, OnDestroy, OnInit {
  @Input() passwordVisibilityMode = '';
  private readonly input: HTMLInputElement;
  private label?: HTMLLabelElement;
  private button?: HTMLButtonElement;
  private slash?: SVGPathElement;
  private unlisten: (() => void)[] = [];
  private visible = false;

  constructor(element: ElementRef<HTMLInputElement>, private renderer: Renderer2) {
    this.input = element.nativeElement;
  }

  ngOnInit() {
    this.input.type = 'password';
    this.label = this.input.closest('label') ?? undefined;
    if (!this.label) return;

    this.renderer.addClass(this.label, 'password-visibility-host');
    this.renderer.addClass(this.input, 'password-visibility-input');
    this.button = this.renderer.createElement('button');
    this.renderer.setAttribute(this.button, 'type', 'button');
    this.renderer.setAttribute(this.button, 'class', 'password-visibility-toggle');
    this.renderer.setAttribute(this.button, 'aria-label', 'Mostrar contraseña');
    this.renderer.setAttribute(this.button, 'aria-pressed', 'false');

    const icon = this.renderer.createElement('svg', 'svg');
    this.renderer.setAttribute(icon, 'viewBox', '0 0 24 24');
    this.renderer.setAttribute(icon, 'fill', 'none');
    this.renderer.setAttribute(icon, 'aria-hidden', 'true');
    const eye = this.renderer.createElement('path', 'svg');
    this.renderer.setAttribute(eye, 'd', 'M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z');
    const pupil = this.renderer.createElement('circle', 'svg');
    this.renderer.setAttribute(pupil, 'cx', '12');
    this.renderer.setAttribute(pupil, 'cy', '12');
    this.renderer.setAttribute(pupil, 'r', '2.7');
    this.slash = this.renderer.createElement('path', 'svg');
    this.renderer.setAttribute(this.slash, 'd', 'm4 4 16 16');
    this.renderer.setAttribute(this.slash, 'display', 'none');
    this.renderer.appendChild(icon, eye);
    this.renderer.appendChild(icon, pupil);
    this.renderer.appendChild(icon, this.slash);
    this.renderer.appendChild(this.button, icon);
    this.renderer.appendChild(this.label, this.button);

    this.unlisten.push(
      this.renderer.listen(this.button, 'mousedown', (event: MouseEvent) => event.preventDefault()),
      this.renderer.listen(this.button, 'click', (event: MouseEvent) => {
        event.preventDefault();
        event.stopPropagation();
        this.toggleVisibility();
      }),
    );
    const form = this.input.closest('form');
    if (form) this.unlisten.push(this.renderer.listen(form, 'reset', () => this.hidePassword()));
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['passwordVisibilityMode'] && !changes['passwordVisibilityMode'].firstChange) this.hidePassword();
  }

  ngOnDestroy() {
    for (const stopListening of this.unlisten) stopListening();
    this.unlisten = [];
    if (this.label && this.button) this.renderer.removeChild(this.label, this.button);
    if (this.label) this.renderer.removeClass(this.label, 'password-visibility-host');
    this.renderer.removeClass(this.input, 'password-visibility-input');
  }

  private toggleVisibility() {
    const start = this.input.selectionStart;
    const end = this.input.selectionEnd;
    const direction = this.input.selectionDirection;
    this.visible = !this.visible;
    this.input.type = this.visible ? 'text' : 'password';
    this.renderer.setAttribute(this.button!, 'aria-label', this.visible ? 'Ocultar contraseña' : 'Mostrar contraseña');
    this.renderer.setAttribute(this.button!, 'aria-pressed', String(this.visible));
    this.renderer.setAttribute(this.slash!, 'display', this.visible ? 'inline' : 'none');
    this.input.focus();
    if (start !== null && end !== null) this.input.setSelectionRange(start, end, direction ?? undefined);
  }

  private hidePassword() {
    this.visible = false;
    this.input.type = 'password';
    if (!this.button || !this.slash) return;
    this.renderer.setAttribute(this.button, 'aria-label', 'Mostrar contraseña');
    this.renderer.setAttribute(this.button, 'aria-pressed', 'false');
    this.renderer.setAttribute(this.slash, 'display', 'none');
  }
}
