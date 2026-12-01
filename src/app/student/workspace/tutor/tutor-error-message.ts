import { DataError } from '../../../data/data-error';
import { isLongWait } from '../../../shared/is-long-wait';

/** What to do about it, from the kind of error (4.2); what the student asked is never lost. */
function advice(error: unknown): string {
  switch (error instanceof DataError ? error.kind : 'unknown') {
    case 'network':
      return $localize`:@@tutor.error.network:Comprueba la conexión e inténtalo de nuevo.`;
    case 'rate_limited':
      if (isLongWait(error, Date.now())) {
        return $localize`:@@tutor.error.dailyLimit:Has llegado al límite de preguntas de hoy: podrás volver a preguntar más tarde.`;
      }
      return $localize`:@@tutor.error.rateLimited:Has preguntado muchas veces seguidas: espera un momento.`;
    case 'unauthorized':
      return $localize`:@@tutor.error.unauthorized:Tu sesión ha caducado: vuelve a entrar para continuar.`;
    case 'forbidden':
      // The block was hidden or the student left the group (403 of `tutor`, D-063)
      return $localize`:@@tutor.error.notOpen:Este ejercicio ya no está abierto: pregunta a tu docente.`;
    case 'unavailable':
      return $localize`:@@tutor.error.unavailable:Ahora mismo no está disponible: inténtalo más tarde.`;
    default:
      return $localize`:@@tutor.error.unknown:Inténtalo de nuevo.`;
  }
}

/** Message for an answer of the tutor that did not arrive (CU-02): what failed and what to do. */
export function tutorErrorMessage(error: unknown): string {
  return `${$localize`:@@tutor.error:El tutor no ha podido responder.`} ${advice(error)}`;
}
