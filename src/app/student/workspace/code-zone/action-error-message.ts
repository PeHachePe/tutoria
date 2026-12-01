import { DataError } from '../../../data/data-error';
import { isLongWait } from '../../../shared/is-long-wait';
import type { ActionError } from '../attempt-store';

const FAILED: Record<ActionError['action'], string> = {
  run: $localize`:@@workspace.runFailed:No se han podido ejecutar las pruebas.`,
  submit: $localize`:@@workspace.submitFailed:No se ha podido entregar.`,
  retry: $localize`:@@workspace.retryFailed:No se ha podido empezar otro intento.`,
};

/** What to do about it, from the kind of error (4.2); the code is never lost. */
function advice(error: unknown): string {
  switch (error instanceof DataError ? error.kind : 'unknown') {
    case 'network':
      return $localize`:@@workspace.actionError.network:Comprueba la conexión e inténtalo de nuevo.`;
    case 'rate_limited':
      if (isLongWait(error, Date.now())) {
        return $localize`:@@workspace.actionError.dailyLimit:Has llegado al límite de ejecuciones de hoy: podrás volver a ejecutar más tarde.`;
      }
      return $localize`:@@workspace.actionError.rateLimited:Has ejecutado muchas veces seguidas: espera un momento.`;
    case 'forbidden':
      // The block was hidden or the student left the group (403 of `execute`, D-063)
      return $localize`:@@workspace.actionError.notOpen:Este ejercicio ya no está abierto: pregunta a tu docente.`;
    case 'unauthorized':
      return $localize`:@@workspace.actionError.unauthorized:Tu sesión ha caducado: vuelve a entrar para continuar.`;
    case 'unavailable':
      return $localize`:@@workspace.actionError.unavailable:Este servicio no está disponible ahora mismo: inténtalo más tarde.`;
    default:
      return $localize`:@@workspace.actionError.unknown:Inténtalo de nuevo.`;
  }
}

/** Message for a run, a submission or a new attempt that failed (CU-01, 4b): what failed and what to do. */
export function actionErrorMessage({ action, error }: ActionError): string {
  return `${FAILED[action]} ${advice(error)}`;
}
