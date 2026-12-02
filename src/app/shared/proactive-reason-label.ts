import type { ProactiveReason } from './proactive-reason';

/** Why the tutor stepped in on its own (2.7), as the teacher reads it after «El tutor intervino». */
const LABELS: Record<ProactiveReason, string> = {
  failures: $localize`:@@proactiveReason.failures:tras varios fallos seguidos`,
  idle: $localize`:@@proactiveReason.idle:tras un rato sin actividad`,
  achievement: $localize`:@@proactiveReason.achievement:por un avance`,
};

/** «tras varios fallos seguidos»: the reason of an intervention, in a few words (6.2b). */
export function proactiveReasonLabel(reason: ProactiveReason): string {
  return LABELS[reason];
}
