import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

@Component({
  standalone: true,
  imports: [RouterLink],
  template: `<section class="page error-page" aria-labelledby="error-title">
    <div class="error-page__content">
      <span class="error-page__eyebrow">Error</span>
      <p class="error-page__code">{{ code }}</p>
      <svg class="error-page__illustration" viewBox="0 0 200 130" aria-hidden="true" focusable="false">
        <circle cx="100" cy="65" r="54" fill="var(--surface-secondary)" />
        <path d="M44 68 100 25l56 43M57 59v48h86V59M87 107V77h26v30" fill="none" stroke="var(--rentify-primary)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />
        <path d="M151 30h17m-8-8v17" fill="none" stroke="var(--color-accent)" stroke-width="4" stroke-linecap="round" />
      </svg>
      <h1 id="error-title">{{ code === 500 ? 'Algo salió mal' : 'Oops!' }}</h1>
      <p>{{ code === 500 ? 'Tuvimos un problema interno. Intentá nuevamente en unos minutos.' : 'No pudimos encontrar esta página.' }}</p>
      @if (retryUrl) { <a class="button secondary" [routerLink]="retryUrl">Reintentar</a> }
      <a class="text-link" routerLink="/">Volver al inicio</a>
    </div>
  </section>`,
})
export class ErrorPageComponent {
  private route = inject(ActivatedRoute);
  code = this.route.snapshot.data['code'] === 500 ? 500 : 404;
  private retryTarget = this.route.snapshot.queryParamMap.get('retry');
  retryUrl = this.retryTarget?.startsWith('/') && !this.retryTarget.startsWith('//')
    ? this.retryTarget
    : null;
}
