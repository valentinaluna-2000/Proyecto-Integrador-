import 'zone.js';
import { bootstrapApplication } from '@angular/platform-browser';
import {
  inject,
  provideAppInitializer,
  provideZoneChangeDetection,
  LOCALE_ID,
} from '@angular/core';
import {
  PreloadAllModules,
  Router,
  provideRouter,
  withEnabledBlockingInitialNavigation,
  withInMemoryScrolling,
  withNavigationErrorHandler,
  withPreloading,
} from '@angular/router';
import { registerLocaleData } from '@angular/common';
import es from '@angular/common/locales/es-AR';
import { AppComponent } from './app/app';
import { routes } from './app/routes';
import { Auth } from './app/core';
registerLocaleData(es);
bootstrapApplication(AppComponent, {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    { provide: LOCALE_ID, useValue: 'es-AR' },
    provideRouter(
      routes,
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' }),
      withEnabledBlockingInitialNavigation(),
      withPreloading(PreloadAllModules),
      withNavigationErrorHandler((navigationError) => {
        const router = inject(Router);
        const failedPath = navigationError.url.split('?')[0].split('#')[0];
        if (failedPath === '/error/500') return;
        console.error('No se pudo activar una ruta de Rentify.', navigationError.error);
        return router.createUrlTree(['/error/500'], {
          queryParams: { retry: failedPath },
        });
      }),
    ),
    provideAppInitializer(() => inject(Auth).init()),
  ],
}).catch(() => console.error('No se pudo iniciar la interfaz.'));
