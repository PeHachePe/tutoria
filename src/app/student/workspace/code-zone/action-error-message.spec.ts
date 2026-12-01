import { DataError } from '../../../data/data-error';
import { actionErrorMessage } from './action-error-message';

describe('actionErrorMessage', () => {
  afterEach(() => vi.useRealTimers());

  it.each([
    [
      'network',
      'No se han podido ejecutar las pruebas. Comprueba la conexión e inténtalo de nuevo.',
    ],
    [
      'rate_limited',
      'No se han podido ejecutar las pruebas. Has ejecutado muchas veces seguidas: espera un momento.',
    ],
    [
      'unauthorized',
      'No se han podido ejecutar las pruebas. Tu sesión ha caducado: vuelve a entrar para continuar.',
    ],
    [
      'unavailable',
      'No se han podido ejecutar las pruebas. Este servicio no está disponible ahora mismo: inténtalo más tarde.',
    ],
    [
      'forbidden',
      'No se han podido ejecutar las pruebas. Este ejercicio ya no está abierto: pregunta a tu docente.',
    ],
    ['unknown', 'No se han podido ejecutar las pruebas. Inténtalo de nuevo.'],
  ] as const)('explains a failed run with %s', (kind, message) => {
    expect(actionErrorMessage({ action: 'run', error: new DataError(kind) })).toBe(message);
  });

  it('tells the limit of runs of the day apart from the one of the minute', () => {
    vi.useFakeTimers({ now: Date.parse('2026-11-10T10:00:00Z') });
    const waiting = (seconds: number) =>
      new DataError('rate_limited', 'Too many runs', { retryAfterSeconds: seconds });

    expect(actionErrorMessage({ action: 'run', error: waiting(3600) })).toBe(
      'No se han podido ejecutar las pruebas. Has llegado al límite de ejecuciones de hoy: podrás volver a ejecutar más tarde.',
    );
    expect(actionErrorMessage({ action: 'run', error: waiting(40) })).toBe(
      'No se han podido ejecutar las pruebas. Has ejecutado muchas veces seguidas: espera un momento.',
    );
  });

  it('explains a failed submission', () => {
    expect(actionErrorMessage({ action: 'submit', error: new DataError('network') })).toBe(
      'No se ha podido entregar. Comprueba la conexión e inténtalo de nuevo.',
    );
  });

  it('treats any other error as unknown', () => {
    expect(actionErrorMessage({ action: 'submit', error: new Error('x') })).toBe(
      'No se ha podido entregar. Inténtalo de nuevo.',
    );
  });
});
