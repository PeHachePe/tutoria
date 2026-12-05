import { proactiveReasonLabel } from '../../shared/proactive-reason-label';
import type { ProcessEvent } from '../../data/process-event';

/** Short description of a process event in Spanish, for the dev toolbar. */
export function describeEvent(event: ProcessEvent): string {
  switch (event.type) {
    case 'run':
      return `Ejecución: ${event.detail.passed}/${event.detail.passed + event.detail.failed} superadas`;
    case 'submit':
      return 'Entrega';
    case 'hint_requested':
      return `Pista de nivel ${event.detail.level}`;
    case 'proactive_intervention':
      return `Intervención proactiva${event.detail.silent ? ' (calla)' : ''} · ${proactiveReasonLabel(event.detail.reason)}`;
    case 'paste':
      return `${event.detail.via === 'drop' ? 'Arrastre' : 'Pegado'} de ${event.detail.length} caracteres`;
    case 'focus_lost':
      return 'Sale de la ventana';
    case 'focus_gained':
      return `Vuelve tras ${describeDuration(event.detail.awayMs)}`;
    case 'help_requested':
      return `Llama al profesor · ${event.detail.reason}`;
    case 'help_cancelled':
      return 'Cancela la llamada al profesor';
  }
}

/** A time away in seconds or minutes, rounded to the second: «45 s», «1 min 20 s». */
function describeDuration(ms: number): string {
  const totalSeconds = Math.round(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes === 0) return `${seconds} s`;
  return seconds === 0 ? `${minutes} min` : `${minutes} min ${seconds} s`;
}
