import { Component, inject, signal } from '@angular/core';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationStart,
  Router,
  RouterOutlet,
  RouterLink,
  RouterLinkActive,
} from '@angular/router';
import { Auth } from './core';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `@if (auth.user()?.role === 'ADMINISTRADOR') {
  <div class="admin-shell">
    <header class="admin-topbar">
      <a routerLink="/" class="brand" aria-label="Rentify inicio">
        <img src="/branding/rentify-logo.webp" alt="Rentify" />
      </a>
      <div class="admin-topbar-context">
        <span class="eyebrow">ESPACIO DE ADMINISTRACIÓN</span>
        <span>Gestión de alojamientos</span>
      </div>
      <div class="admin-account-nav">
        <span class="admin-account-name">{{ auth.user()?.nombre }}</span>
        <a
          routerLink="/cuenta"
          class="avatar"
          [attr.aria-label]="'Perfil de ' + auth.user()?.nombre"
        >{{ auth.user()?.nombre?.charAt(0) }}</a>
        <button class="text-button" (click)="auth.logout()">Salir</button>
      </div>
    </header>
    <aside class="admin-sidebar">
      <nav class="admin-nav admin-nav-home" aria-label="Inicio de administración">
        <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Inicio</a>
      </nav>
      <span class="admin-sidebar-label">Tu operación</span>
      <nav class="admin-nav" aria-label="Administración">
        <a routerLink="/admin" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Dashboard</a>
        <a routerLink="/admin/propiedades" routerLinkActive="active">Propiedades</a>
        <a routerLink="/admin/reservas" routerLinkActive="active">Reservas</a>
        <a routerLink="/admin/pagos" routerLinkActive="active">Pagos</a>
        <a routerLink="/admin/cancelaciones" routerLinkActive="active">Cancelaciones</a>
        <a routerLink="/admin/reportes" routerLinkActive="active">Reportes</a>
      </nav>
    </aside>
    <div class="admin-main"><main [attr.aria-busy]="navigationPending()">
      @if (navigationPending()) { <div class="notice route-navigation-status" role="status"><span class="spinner"></span>Estamos cargando esta pantalla…</div> }
      <router-outlet />
    </main></div>
  </div>
} @else {
  <header class="public-header">
    <a routerLink="/" class="brand" aria-label="Rentify inicio"><img src="/branding/rentify-logo.webp" alt="Rentify" /></a>
    <nav aria-label="Navegación principal">
      <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Inicio</a>
      <a routerLink="/propiedades" routerLinkActive="active">Propiedades</a>
    </nav>
    <div class="account-nav">
      @if (auth.user(); as user) {
        <a [routerLink]="user.role === 'ADMINISTRADOR' ? '/admin' : '/mis-reservas'">
          {{ user.role === 'ADMINISTRADOR' ? 'Administración' : 'Mis reservas' }}
        </a>
        <a routerLink="/cuenta" class="avatar" [attr.aria-label]="'Perfil de ' + user.nombre">{{ user.nombre.charAt(0) }}</a>
        <button class="text-button" (click)="auth.logout()">Salir</button>
      } @else {
        <a routerLink="/auth/login">Iniciar sesión</a>
        <a routerLink="/auth/registro" class="button small-button">Registrate ↗</a>
      }
    </div>
  </header>
  <main [attr.aria-busy]="navigationPending()">
    @if (navigationPending()) { <div class="notice route-navigation-status" role="status"><span class="spinner"></span>Estamos cargando esta pantalla…</div> }
    <router-outlet />
  </main>
  <footer>
    <div class="footer-brand-group">
      <a routerLink="/" class="brand footer-brand" aria-label="Rentify inicio"><img src="/branding/rentify-house-mark.webp" alt="" /></a>
      <p class="footer-signoff"><span>Tu lugar por un tiempo,</span><strong>tus recuerdos para siempre.</strong></p>
    </div>
    <div>
      <strong>Un viaje más simple.</strong>
      <a routerLink="/propiedades">Encontrá un alojamiento</a>
      <a routerLink="/cuenta">Mi cuenta</a>
    </div>
    <div class="footer-bottom">
      <span>© {{ year }} Rentify · Alquileres temporarios</span>
      <span>Hecho para disfrutar Argentina. ↗</span>
    </div>
  </footer>
}`,
})
export class AppComponent {
  auth = inject(Auth);
  private router = inject(Router);
  navigationPending = signal(false);
  year = new Date().getFullYear();

  constructor() {
    this.router.events.subscribe((event) => {
      if (event instanceof NavigationStart) this.navigationPending.set(true);
      else if (
        event instanceof NavigationEnd ||
        event instanceof NavigationCancel ||
        event instanceof NavigationError
      ) this.navigationPending.set(false);
    });
  }
}
