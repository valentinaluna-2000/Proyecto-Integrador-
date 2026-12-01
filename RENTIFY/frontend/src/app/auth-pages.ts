import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Api, Auth, message } from './core';
import { StatusComponent } from './shared';
import { PasswordVisibilityDirective } from './password-visibility.directive';
@Component({
  standalone: true,
  imports: [FormsModule, RouterLink, StatusComponent, PasswordVisibilityDirective],
  template: `@if (mode === 'login' || mode === 'registro') {
    <div class="auth-page">
      <div class="auth-card" [class.is-register]="mode === 'registro'">
        <div class="auth-forms-track">
          <section class="auth-panel auth-register-panel" [attr.aria-hidden]="mode !== 'registro'">
            <div [hidden]="mode !== 'registro'">
              <a routerLink="/" class="back">← Volver al inicio</a>
              <span class="eyebrow">UN LUGAR PARA CADA VIAJE</span>
              <h1 tabindex="-1">Creá tu cuenta</h1>
              <p class="auth-description">Guardá tus datos y encontrá más rápido tu próxima estadía.</p>
              <app-status [error]="error" [success]="success" [loading]="busy" />
              <form #registrationForm="ngForm" (ngSubmit)="registrationForm.valid && submit()">
                <div class="form-grid">
                  <label>Nombre<input name="nombre" [(ngModel)]="data.nombre" minlength="2" maxlength="80" required autocomplete="given-name" /></label>
                  <label>Apellido<input name="apellido" [(ngModel)]="data.apellido" minlength="2" maxlength="80" required autocomplete="family-name" /></label>
                  <label>Documento<input name="documento" [(ngModel)]="data.documento" minlength="5" maxlength="30" required autocomplete="off" /></label>
                  <label>Teléfono (sin 0 ni 15)<input #telefono="ngModel" name="telefono" [(ngModel)]="data.telefono" (input)="sanitizePhone($event)" type="tel" inputmode="numeric" required autocomplete="tel" maxlength="10" pattern="[0-9]{10}" placeholder="351 1234567" />
                  </label>
                </div>
                <label>Fecha de nacimiento<input name="fecha_nacimiento" [(ngModel)]="data.fecha_nacimiento" type="date" required autocomplete="bday" /></label>
                <label>Correo electrónico<input name="email" type="email" [(ngModel)]="data.email" autocomplete="email" required placeholder="vos@ejemplo.com" /></label>
                <div class="form-grid">
                  <label>Contraseña<input appPasswordVisibility [passwordVisibilityMode]="mode" name="password" type="password" [(ngModel)]="data.password" autocomplete="new-password" minlength="8" maxlength="72" required /></label>
                  <label>Repetir contraseña<input appPasswordVisibility [passwordVisibilityMode]="mode" name="confirmar" type="password" [(ngModel)]="data.confirmar_password" autocomplete="new-password" required /></label>
                </div>
                <p class="small muted auth-hint">Al menos 8 caracteres, una letra y un número.</p>
                <button class="full auth-submit" [disabled]="busy || transitioning || registrationForm.invalid">Crear mi cuenta</button>
              </form>
            </div>
          </section>
          <section class="auth-panel auth-login-panel" [attr.aria-hidden]="mode !== 'login'">
            <div [hidden]="mode !== 'login'">
              <a routerLink="/" class="back">← Volver al inicio</a>
              <span class="eyebrow">BIENVENIDO A RENTIFY</span>
              <h1 tabindex="-1">Qué bueno verte de nuevo</h1>
              <p class="auth-description">Iniciá sesión para continuar con tus reservas y escapadas.</p>
              <app-status [error]="error" [success]="success" [loading]="busy" />
              <form #loginForm="ngForm" (ngSubmit)="loginForm.valid && submit()">
                <label>Correo electrónico<input name="email" type="email" [(ngModel)]="data.email" autocomplete="email" required placeholder="vos@ejemplo.com" /></label>
                <label>Contraseña<input appPasswordVisibility [passwordVisibilityMode]="mode" name="password" type="password" [(ngModel)]="data.password" autocomplete="current-password" minlength="8" maxlength="72" required /></label>
                <a class="auth-forgot" routerLink="/auth/recuperar">¿Olvidaste tu contraseña?</a>
                <button class="full auth-submit" [disabled]="busy || transitioning || loginForm.invalid">Iniciar sesión</button>
              </form>
            </div>
          </section>
        </div>
        <aside class="auth-promo" aria-live="polite">
          <img src="/house.svg" alt="" aria-hidden="true" />
          <div class="auth-promo-copy">
            <span class="eyebrow">{{ mode === 'login' ? 'DESCUBRÍ RENTIFY' : 'QUÉ BUENO TENERTE DE VUELTA' }}</span>
            <h2>{{ mode === 'login' ? 'Tu próxima estadía empieza acá.' : 'Volvé a tus planes.' }}</h2>
            <p>{{ mode === 'login' ? 'Creá una cuenta para guardar tus datos y gestionar tus reservas en un solo lugar.' : 'Ingresá para seguir organizando tus viajes y consultar tus reservas.' }}</p>
            <button type="button" class="auth-toggle-button" [disabled]="busy || transitioning" (click)="switchAuthMode(mode === 'login' ? 'registro' : 'login')">
              {{ mode === 'login' ? 'Crear una cuenta' : 'Iniciar sesión' }} <span>↗</span>
            </button>
          </div>
          <span class="auth-promo-mark" aria-hidden="true">R</span>
        </aside>
      </div>
    </div>
  } @else if (mode === 'recuperar' || mode === 'reenviar' || mode === 'restablecer' || mode === 'cambiar') {
    <div class="auth-page auth-utility-page">
      <div class="auth-card auth-utility-card">
        <div class="auth-forms-track">
          <section class="auth-panel auth-login-panel auth-utility-panel">
            <div>
              <a routerLink="/" class="back">← Volver al inicio</a>
              <span class="eyebrow">BIENVENIDO A RENTIFY</span>
              <h1>{{ title }}</h1>
              <app-status [error]="error" [success]="success" [loading]="busy" />
              <form #utilityForm="ngForm" (ngSubmit)="utilityForm.valid && submit()">
                @if (!passwordMode) {
                  <label>Correo electrónico<input name="email" type="email" [(ngModel)]="data.email" autocomplete="email" required placeholder="vos@ejemplo.com" /></label>
                }
                @if (passwordMode) {
                  <label>{{ mode === 'cambiar' || mode === 'restablecer' ? 'Nueva contraseña' : 'Contraseña' }}<input appPasswordVisibility [passwordVisibilityMode]="mode" name="password" type="password" [(ngModel)]="data.password" autocomplete="new-password" minlength="8" maxlength="72" required /></label>
                }
                @if (passwordMode) {
                  <label>Repetir contraseña<input appPasswordVisibility [passwordVisibilityMode]="mode" name="confirmar" type="password" [(ngModel)]="data.confirmar_password" autocomplete="new-password" required /></label>
                  <p class="small muted">Al menos 8 caracteres, una letra y un número.</p>
                }
                <button class="full auth-submit" [disabled]="busy || utilityForm.invalid">{{ button }} ↗</button>
              </form>
              <a class="text-link" routerLink="/auth/login">Volver a iniciar sesión</a>
            </div>
          </section>
        </div>
        <!-- Panel visual de marca compartido por las pantallas utilitarias. -->
        <aside class="auth-promo auth-utility-promo" aria-live="polite">
          <img src="/house.svg" alt="" aria-hidden="true" />
          <div class="auth-promo-copy">
            <span class="eyebrow">SEGURIDAD DE TU CUENTA</span>
            <h2>{{ promoTitle }}</h2>
            <p>{{ promoDescription }}</p>
          </div>
          <span class="auth-promo-mark" aria-hidden="true">R</span>
        </aside>
      </div>
    </div>
  } @else {
    <div class="auth-page auth-utility-page">
      <div class="auth-card auth-utility-card">
        <div class="auth-forms-track">
          <section class="auth-panel auth-login-panel auth-utility-panel">
            <div>
              <a routerLink="/" class="back">← Volver al inicio</a>
              <span class="eyebrow">BIENVENIDO A RENTIFY</span>
              <h1>{{ title }}</h1>
              <app-status [error]="error" [success]="success" [loading]="busy" />
              @if (mode === 'revisa') {
                <p>Tu cuenta fue creada. Revisá tu correo para verificarla. Si no lo encontrás, revisá la carpeta de spam.</p>
                <a class="button" routerLink="/auth/login">Ir a iniciar sesión</a>
                <a class="text-link" routerLink="/auth/reenviar">Reenviar correo de verificación</a>
              } @else if (mode === 'verificado') {
                <p>{{ verified ? 'Tu correo fue verificado correctamente. Ya podés iniciar sesión.' : 'Estamos comprobando el enlace de verificación…' }}</p>
                @if (verified) { <a class="button" routerLink="/auth/login">Iniciar sesión</a> }
                <a class="text-link" routerLink="/auth/reenviar">Solicitar otro enlace</a>
              } @else {
                <form #utilityForm="ngForm" (ngSubmit)="utilityForm.valid && submit()">
                  @if (!passwordMode) {
                    <label>Correo electrónico<input name="email" type="email" [(ngModel)]="data.email" autocomplete="email" required placeholder="vos@ejemplo.com" /></label>
                  }
                  @if (passwordMode) {
                    <label>{{ mode === 'cambiar' || mode === 'restablecer' ? 'Nueva contraseña' : 'Contraseña' }}<input appPasswordVisibility [passwordVisibilityMode]="mode" name="password" type="password" [(ngModel)]="data.password" autocomplete="new-password" minlength="8" maxlength="72" required /></label>
                  }
                  @if (passwordMode) {
                    <label>Repetir contraseña<input appPasswordVisibility [passwordVisibilityMode]="mode" name="confirmar" type="password" [(ngModel)]="data.confirmar_password" autocomplete="new-password" required /></label>
                    <p class="small muted">Al menos 8 caracteres, una letra y un número.</p>
                  }
                  <button class="full" [disabled]="busy || utilityForm.invalid">{{ button }} ↗</button>
                </form>
                <a class="text-link" routerLink="/auth/login">Volver a iniciar sesión</a>
              }
            </div>
          </section>
        </div>
        <!-- Panel de marca reutilizado para revisar y verificar el correo. -->
        <aside class="auth-promo auth-utility-promo" aria-live="polite">
          <img src="/house.svg" alt="" aria-hidden="true" />
          <div class="auth-promo-copy">
            <span class="eyebrow">SEGURIDAD DE TU CUENTA</span>
            <h2>{{ promoTitle }}</h2>
            <p>{{ promoDescription }}</p>
          </div>
          <span class="auth-promo-mark" aria-hidden="true">R</span>
        </aside>
      </div>
    </div>
  }`,
})
export class AuthPageComponent implements OnInit {
  auth = inject(Auth);
  api = inject(Api);
  route = inject(ActivatedRoute);
  router = inject(Router);
  mode = this.route.snapshot.paramMap.get('mode') || this.route.snapshot.data['mode'] || 'login';
  data: Record<string, string> = {};
  error = '';
  success = '';
  busy = false;
  transitioning = false;
  verified = false;
  get passwordMode() {
    return ['restablecer', 'cambiar'].includes(this.mode);
  }
  get title() {
    return (
      {
        login: 'Qué bueno verte de nuevo',
        registro: 'Creá tu cuenta',
        revisa: 'Revisá tu correo',
        verificado: 'Verificación de correo',
        recuperar: 'Recuperá tu contraseña',
        reenviar: 'Un nuevo enlace',
        restablecer: 'Elegí una nueva contraseña',
        cambiar: 'Cambiar contraseña',
      } as Record<string, string>
    )[this.mode];
  }
  get button() {
    return (
      {
        login: 'Iniciar sesión',
        registro: 'Crear mi cuenta',
        recuperar: 'Enviar instrucciones',
        reenviar: 'Reenviar verificación',
        restablecer: 'Guardar contraseña',
        cambiar: 'Guardar contraseña',
      } as Record<string, string>
    )[this.mode];
  }
  get promoTitle() {
    if (this.mode === 'revisa') return 'Ya casi estás.';
    if (this.mode === 'verificado') {
      if (this.verified) return '¡Cuenta verificada!';
      if (this.error) return 'No pudimos verificar el enlace.';
      return 'Estamos verificando tu cuenta.';
    }
    return (
      {
        recuperar: 'Recuperá el acceso a tu cuenta.',
        reenviar: 'Verificá tu correo electrónico.',
        restablecer: 'Elegí una nueva contraseña.',
        cambiar: 'Actualizá tu contraseña.',
      } as Record<string, string>
    )[this.mode];
  }
  get promoDescription() {
    if (this.mode === 'revisa') return 'Te enviamos un enlace para confirmar tu cuenta.';
    if (this.mode === 'verificado') {
      if (this.verified)
        return 'Ya podés iniciar sesión y empezar a reservar tu próxima estadía.';
      if (this.error)
        return 'Puede haber vencido. Solicitá uno nuevo para confirmar tu cuenta.';
      return 'Estamos comprobando el enlace para confirmar tu correo.';
    }
    return (
      {
        recuperar: 'Ingresá tu correo y te enviamos las instrucciones para crear una nueva contraseña.',
        reenviar: 'Te enviamos un nuevo enlace para confirmar tu cuenta y acceder a Rentify.',
        restablecer: 'Creá una contraseña segura para volver a ingresar a tu cuenta.',
        cambiar: 'Elegí una nueva clave para mantener protegida tu cuenta.',
      } as Record<string, string>
    )[this.mode];
  }
  async switchAuthMode(mode: 'login' | 'registro') {
    if (this.busy || this.transitioning || this.mode === mode) return;
    this.error = '';
    this.success = '';
    this.data = { email: this.data['email'] || '' };
    this.transitioning = true;
    this.mode = mode;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    await this.router.navigateByUrl(`/auth/${mode}`);
    requestAnimationFrame(() => {
      const panel = mode === 'login' ? 'login' : 'register';
      document.querySelector<HTMLElement>(`.auth-${panel}-panel h1`)?.focus();
    });
    window.setTimeout(() => (this.transitioning = false), reducedMotion ? 0 : 410);
  }
  async ngOnInit() {
    this.route.paramMap.subscribe((params) => {
      const nextMode = params.get('mode');
      if ((nextMode === 'login' || nextMode === 'registro') && this.mode !== nextMode) {
        this.mode = nextMode;
        this.data = { email: this.data['email'] || '' };
        this.error = '';
        this.success = '';
      }
    });
    this.error = this.auth.configError();
    if (this.route.snapshot.queryParamMap.get('passwordUpdated') === '1') {
      this.success = 'Contraseña actualizada correctamente. Iniciá sesión con tu nueva contraseña.';
    }
    if (this.mode === 'verificado') {
      if (!this.auth.client) return;
      try {
        const hash = new URLSearchParams(location.hash.slice(1));
        if (hash.has('error')) {
          this.error = 'El enlace es inválido o ya venció. Solicitá uno nuevo.';
          return;
        }
        const { data } = await this.auth.client.auth.getUser();
        if (data.user?.email_confirmed_at) {
          this.verified = true;
          await this.auth.client.auth.signOut();
        } else this.error = 'No pudimos verificar el enlace. Solicitá uno nuevo.';
      } catch {
        this.error = 'No pudimos verificar el enlace. Solicitá uno nuevo.';
      } finally {
        history.replaceState(null, '', location.pathname);
      }
    }
  }
  // Conserva únicamente los diez dígitos del teléfono mientras se escribe.
  sanitizePhone(event: Event) {
    const input = event.target as HTMLInputElement;
    const value = input.value.replace(/\D/g, '').slice(0, 10);
    input.value = value;
    this.data['telefono'] = value;
  }
  async submit() {
    this.error = '';
    this.success = '';
    if (
      (this.mode === 'registro' || this.passwordMode) &&
      (!/^(?=.*[A-Za-z])(?=.*\d).{8,72}$/.test(this.data['password'] || '') ||
        this.data['password'] !== this.data['confirmar_password'])
    ) {
      this.error =
        'Las contraseñas deben coincidir y tener al menos 8 caracteres, una letra y un número.';
      return;
    }
    this.busy = true;
    try {
      if (this.mode === 'login') await this.auth.login(this.data['email'], this.data['password']);
      else if (this.mode === 'registro') {
        await this.api.request('/auth/register', 'POST', this.data);
        await this.router.navigateByUrl('/auth/revisa-tu-correo');
      } else if (this.mode === 'cambiar') {
        await this.auth.changePassword(this.data['password']);
        this.success = 'Contraseña actualizada correctamente. Podés continuar usando Rentify.';
      } else if (this.mode === 'restablecer') {
        await this.auth.completeRecoveryPassword(this.data['password']);
        await this.router.navigate(['/auth/login'], { queryParams: { passwordUpdated: 1 } });
      } else {
        const res = await this.api.request(
          `/auth/${this.mode === 'recuperar' ? 'recover' : 'resend-verification'}`,
          'POST',
          { email: this.data['email'] },
        );
        this.success = res.message;
      }
    } catch (e) {
      this.error = message(e);
    } finally {
      this.busy = false;
    }
  }
}
