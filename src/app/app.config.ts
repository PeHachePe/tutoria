import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { MAT_ICON_DEFAULT_OPTIONS } from '@angular/material/icon';
import {
  provideRouter,
  TitleStrategy,
  withAutoCleanupInjectors,
  withComponentInputBinding,
  withNavigationErrorHandler,
  withViewTransitions,
} from '@angular/router';

import { environment } from '../environments/environment';
import { routes } from './app.routes';
import { AuthStore } from './auth/auth-store';
import { provideAppErrorHandler } from './core/app-error-handler';
import { provideSnackBarDefaults } from './core/snack-bar-defaults';
import { AppTitleStrategy } from './core/app-title-strategy';
import { HeadingFocus } from './core/heading-focus';
import { PreferencesSync } from './core/preferences/preferences-sync';
import { reloadOnStaleChunk } from './core/stale-chunk-reload';
import { ThemeService } from './core/theme-service';
import { mascotViewTransition } from './student/floating-tutor/mascot-transition';

export const appConfig: ApplicationConfig = {
  providers: [
    // The errors nobody caught, also those of the browser (unhandled rejections), to the console
    // and to the user with a notice (7.2a)
    provideBrowserGlobalErrorListeners(),
    provideAppErrorHandler(),
    // Every notice of the app closes on its own, whoever opens it (7.4k4a, D-021)
    provideSnackBarDefaults(),
    // Route params and data as component inputs; route-provided stores destroyed on leaving (4.5);
    // a tab opened before a deployment loads the new version when a lazy page fails (D-053); and the
    // mascot glides into an exercise and out of it (7.4k3, D-146)
    provideRouter(
      routes,
      withComponentInputBinding(),
      withAutoCleanupInjectors(),
      withNavigationErrorHandler(reloadOnStaleChunk),
      // View transitions are a web standard; only Angular's wrapper is in developer preview, accepted
      // by the author for this glide (D-146)
      // eslint-disable-next-line @angular-eslint/no-developer-preview
      withViewTransitions({
        skipInitialTransition: true,
        onViewTransitionCreated: mascotViewTransition,
      }),
    ),
    // Every tab title ends with the name of the app, without repeating it in each route
    { provide: TitleStrategy, useExisting: AppTitleStrategy },
    // Each environment picks the version of the data services and the dev tools (4.4)
    ...environment.dataProviders,
    ...environment.devProviders,
    // Apply the saved light/dark mode before the first screen renders, and move the focus to the
    // main heading after each navigation
    provideAppInitializer(() => {
      inject(ThemeService);
      inject(HeadingFocus);
    }),
    // Restore the session before the first navigation, so the role guards decide synchronously, and
    // apply the preferences of its account (7.4h2)
    provideAppInitializer(() => {
      const preferences = inject(PreferencesSync);
      return inject(AuthStore)
        .restore()
        .then(() => preferences.restored());
    }),
    // Self-hosted Material Symbols (material-symbols package), not the Google Fonts icon font
    { provide: MAT_ICON_DEFAULT_OPTIONS, useValue: { fontSet: 'material-symbols-outlined' } },
  ],
};
