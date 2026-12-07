import { LOCALE_NAMES } from '../../core/i18n/locale-names';
import { exerciseText } from '../../data/localized-text';
import type { ReportedTurn, TutorReport } from '../../data/tutor-report';
import type { ContentLocale } from '../../data/localized-text';

/** The pages of the student's area, as the menu names them. */
const PAGES: Readonly<Record<string, string>> = {
  catalog: $localize`:@@tutorReports.page.catalog:Ejercicios`,
  settings: $localize`:@@tutorReports.page.settings:Ajustes`,
  data: $localize`:@@tutorReports.page.data:Datos registrados`,
};

/**
 * Where the student was (7.4k5): the exercise in the language of the interface, or the general
 * conversation with its page, if it is one the tutor can go to.
 */
export function reportPlace(report: TutorReport, locale: ContentLocale): string {
  if (report.exercise) {
    const { title } = exerciseText(report.exercise, locale);
    return $localize`:@@tutorReports.place.exercise:Ejercicio «${title}:title:»`;
  }
  const page = report.page && PAGES[report.page];
  return page
    ? $localize`:@@tutorReports.place.generalPage:Conversación general, en ${page}:page:`
    : $localize`:@@tutorReports.place.general:Conversación general`;
}

/** What the student asked in a turn, or how it started without a question. */
export function turnOpening(turn: ReportedTurn): string {
  if (turn.studentMessage !== null) return turn.studentMessage;
  return turn.trigger === 'hint'
    ? $localize`:@@tutorReports.turn.hint:Pidió una pista.`
    : $localize`:@@tutorReports.turn.proactive:El tutor intervino sin que se lo pidiera.`;
}

/** «Español», or the code if the report brought another one. */
export function languageName(language: string): string {
  return LOCALE_NAMES[language as ContentLocale] ?? language;
}
