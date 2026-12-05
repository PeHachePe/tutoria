import type { HelpReason } from '../data/process-event';

/** Why a student called the teacher, as the teacher reads it (7.4h3): «no entiende el enunciado». */
export function helpReasonLabel(reason: HelpReason): string {
  switch (reason) {
    case 'statement':
      return $localize`:@@help.reason.statement:no entiende el enunciado`;
    case 'failing':
      return $localize`:@@help.reason.failing:su código falla y no sabe por qué`;
    case 'tutor':
      return $localize`:@@help.reason.tutor:lo que le dice el tutor no le ayuda`;
    case 'other':
      return $localize`:@@help.reason.other:otra cosa`;
  }
}
