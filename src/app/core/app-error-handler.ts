import { ErrorHandler, inject, Injector, type Provider } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';

import { AuthStore } from '../auth/auth-store';
import { DataError } from '../data/data-error';
import { PageReloader } from './page-reloader';
import { LONG_SNACK_BAR_DURATION_MS } from './snack-bar-defaults';

/** What the user is told about an error nobody caught. */
export type ErrorNotice = 'generic' | 'session' | 'network';

/**
 * How long the same notice waits before it is told again: a failure that repeats every few seconds
 * says so once, not all the time.
 */
export const ERROR_NOTICE_PAUSE_MS = 30_000;

/**
 * What the browser and Angular report that is not a failure of the app: the loop of a
 * ResizeObserver, which the browser solves in the next frame, and a script of another origin (a
 * browser extension), whose details it hides.
 */
const NOT_A_FAILURE = /^ResizeObserver loop|^Script error\.?$/;

/** The notice for an error, or none when it is not a failure the user should hear about. */
export function errorNotice(error: unknown): ErrorNotice | null {
  if (error instanceof DataError) {
    if (error.kind === 'unauthorized') return 'session';
    if (error.kind === 'network') return 'network';
    return 'generic';
  }
  if (error instanceof Error || error instanceof DOMException) {
    // A request cancelled on leaving a screen
    if (error.name === 'AbortError') return null;
    if (NOT_A_FAILURE.test(error.message)) return null;
  }
  return 'generic';
}

/**
 * The global error handler (7.2a, D-107): every screen shows its own errors next to the action
 * that failed, so this only hears what nobody caught. As Angular's, it writes them to the console;
 * besides, it tells the user with a notice, so a button that failed does not just do nothing.
 * One notice at a time and the same one not again within a pause: an error in a template repeats
 * on every render.
 */
export class AppErrorHandler extends ErrorHandler {
  // Read when needed: the error handler is created before the rest of the app, and the snack bar
  // and the session must not depend on it in turn
  private readonly injector = inject(Injector);
  private inSight: ErrorNotice | null = null;
  private readonly toldAt = new Map<ErrorNotice, number>();

  override handleError(error: unknown): void {
    super.handleError(error);
    const notice = errorNotice(error);
    if (
      !notice ||
      this.inSight ||
      Date.now() - (this.toldAt.get(notice) ?? 0) < ERROR_NOTICE_PAUSE_MS
    ) {
      return;
    }
    this.inSight = notice;
    this.toldAt.set(notice, Date.now());
    // Once the code that failed has finished: it may be in the middle of rendering
    queueMicrotask(() => this.tell(notice));
  }

  private tell(notice: ErrorNotice): void {
    const { message, action, act } = this.noticeOf(notice);
    const ref = this.injector
      .get(MatSnackBar)
      .open(message, action, { duration: LONG_SNACK_BAR_DURATION_MS });
    if (act) ref.onAction().subscribe(act);
    ref.afterDismissed().subscribe(() => (this.inSight = null));
  }

  private noticeOf(notice: ErrorNotice): { message: string; action?: string; act?: () => void } {
    switch (notice) {
      case 'session':
        return {
          message: $localize`:@@errorNotice.session:Tu sesión ha caducado.`,
          action: $localize`:@@errorNotice.signInAgain:Volver a entrar`,
          act: () => void this.injector.get(AuthStore).signInAgain(),
        };
      case 'network':
        return {
          message: $localize`:@@errorNotice.network:No hay conexión con el servidor. Comprueba la red.`,
        };
      case 'generic':
        return {
          message: $localize`:@@errorNotice.generic:Algo no ha ido bien. Si vuelve a pasar, recarga la página.`,
          action: $localize`:@@errorNotice.reload:Recargar`,
          act: () => this.injector.get(PageReloader).reload(),
        };
    }
  }
}

/** The app's error handler in place of Angular's (app.config.ts). */
export function provideAppErrorHandler(): Provider {
  return { provide: ErrorHandler, useClass: AppErrorHandler };
}
