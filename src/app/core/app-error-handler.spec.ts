import type { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { Component, ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBarHarness } from '@angular/material/snack-bar/testing';

import { AuthStore } from '../auth/auth-store';
import { DataError } from '../data/data-error';
import { ERROR_NOTICE_PAUSE_MS, errorNotice, provideAppErrorHandler } from './app-error-handler';
import { PageReloader } from './page-reloader';
import { LONG_SNACK_BAR_DURATION_MS } from './snack-bar-defaults';

describe('errorNotice', () => {
  it('tells the user something went wrong for any error nobody caught', () => {
    expect(errorNotice(new TypeError("Cannot read properties of undefined (reading 'id')"))).toBe(
      'generic',
    );
    expect(errorNotice('a rejected promise with a string')).toBe('generic');
    expect(errorNotice(new DataError('forbidden'))).toBe('generic');
  });

  it('says the session expired or the server cannot be reached when the data says so', () => {
    expect(errorNotice(new DataError('unauthorized'))).toBe('session');
    expect(errorNotice(new DataError('network'))).toBe('network');
  });

  it('keeps quiet about what is not a failure', () => {
    // A request cancelled on leaving a screen
    expect(errorNotice(new DOMException('The operation was aborted.', 'AbortError'))).toBeNull();
    // What Angular makes of an ErrorEvent without an error (provideBrowserGlobalErrorListeners)
    expect(
      errorNotice(new Error('ResizeObserver loop completed with undelivered notifications.')),
    ).toBeNull();
    // A script of another origin, such as a browser extension, whose details the browser hides
    expect(errorNotice(new Error('Script error.'))).toBeNull();
  });
});

@Component({ template: '' })
class Host {}

describe('AppErrorHandler', () => {
  const reload = vi.fn();
  const signInAgain = vi.fn(() => Promise.resolve());
  let handler: ErrorHandler;
  let overlays: HarnessLoader;

  beforeEach(() => {
    vi.useFakeTimers({ now: Date.parse('2026-11-30T10:00:00Z'), shouldAdvanceTime: true });
    reload.mockClear();
    signInAgain.mockClear();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    TestBed.configureTestingModule({
      providers: [
        provideAppErrorHandler(),
        { provide: PageReloader, useValue: { reload } },
        { provide: AuthStore, useValue: { signInAgain } },
      ],
    });
    handler = TestBed.inject(ErrorHandler);
    overlays = TestbedHarnessEnvironment.documentRootLoader(TestBed.createComponent(Host));
  });
  afterEach(() => vi.useRealTimers());

  /** The notice opens once the code that failed has finished (a microtask later). */
  async function fail(error: unknown): Promise<void> {
    handler.handleError(error);
    await vi.advanceTimersByTimeAsync(0);
  }

  async function notices(): Promise<MatSnackBarHarness[]> {
    return overlays.getAllHarnesses(MatSnackBarHarness);
  }

  it('still writes the error to the console', async () => {
    const error = new Error('boom');

    await fail(error);

    expect(console.error).toHaveBeenCalledWith('ERROR', error);
  });

  it('tells the user and offers to reload the page', async () => {
    await fail(new Error('boom'));

    const [notice] = await notices();
    expect(await notice.getMessage()).toBe(
      'Algo no ha ido bien. Si vuelve a pasar, recarga la página.',
    );
    expect(await notice.getActionDescription()).toBe('Recargar');
    await notice.dismissWithAction();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('offers to sign in again when the session expired', async () => {
    await fail(new DataError('unauthorized'));

    const [notice] = await notices();
    expect(await notice.getMessage()).toBe('Tu sesión ha caducado.');
    await notice.dismissWithAction();
    expect(signInAgain).toHaveBeenCalledOnce();
  });

  it('asks to check the network when the server cannot be reached, with nothing to press', async () => {
    await fail(new DataError('network'));

    const [notice] = await notices();
    expect(await notice.getMessage()).toBe('No hay conexión con el servidor. Comprueba la red.');
    expect(await notice.hasAction()).toBe(false);
  });

  it('logs what is not a failure without telling the user', async () => {
    await fail(new DOMException('The operation was aborted.', 'AbortError'));

    expect(console.error).toHaveBeenCalledOnce();
    expect(await notices()).toHaveLength(0);
  });

  it('closes the notice in time to read it', async () => {
    await fail(new DataError('network'));

    await vi.advanceTimersByTimeAsync(LONG_SNACK_BAR_DURATION_MS + 1000);

    expect(await notices()).toHaveLength(0);
  });

  it('tells it once when the same error repeats in a loop, such as a template on every render', async () => {
    for (let i = 0; i < 50; i++) handler.handleError(new Error('boom'));
    await vi.advanceTimersByTimeAsync(0);

    expect(await notices()).toHaveLength(1);
    expect(console.error).toHaveBeenCalledTimes(50);
  });

  it('does not replace the notice in sight, nor tell again right after it', async () => {
    await fail(new Error('boom'));
    await fail(new DataError('network'));
    expect(await (await notices())[0].getMessage()).toContain('Algo no ha ido bien');

    await vi.advanceTimersByTimeAsync(LONG_SNACK_BAR_DURATION_MS + 1000);
    await fail(new Error('boom'));
    expect(await notices()).toHaveLength(0);
  });

  it('tells another kind of failure once the notice in sight has closed', async () => {
    await fail(new Error('boom'));
    await vi.advanceTimersByTimeAsync(LONG_SNACK_BAR_DURATION_MS + 1000);

    await fail(new DataError('unauthorized'));

    const [notice] = await notices();
    expect(await notice.getMessage()).toBe('Tu sesión ha caducado.');
  });

  it('tells the same failure again once the pause is over', async () => {
    await fail(new Error('boom'));
    await vi.advanceTimersByTimeAsync(ERROR_NOTICE_PAUSE_MS);

    await fail(new Error('boom'));

    expect(await notices()).toHaveLength(1);
  });
});
