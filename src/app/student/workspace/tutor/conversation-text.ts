import { formatDate } from '@angular/common';

import { MAX_HINT_LEVEL } from '../../../data/tutor';
import type { TutorTurn } from '../tutor-store';

/** What «Descargar la conversación» writes. */
export interface ConversationFile {
  /** The title of the exercise, as the screen shows it. */
  readonly title: string;
  /** When it is downloaded. */
  readonly at: Date;
  readonly locale: string;
  readonly turns: readonly TutorTurn[];
}

/**
 * The conversation as a text file, to keep the explanations as notes (6.1c): the exercise, the date
 * and each question and answer with its time and its hint level. Only the answers that arrived
 * whole: not one that failed or is still arriving.
 */
export function conversationText({ title, at, locale, turns }: ConversationFile): string {
  const lines = [
    $localize`:@@tutor.download.heading:Conversación con el tutor de TutorIA`,
    $localize`:@@tutor.download.exercise:Ejercicio: ${title}:title:`,
    $localize`:@@tutor.download.date:Descargada el ${formatDate(at, 'medium', locale)}:date:`,
    '',
  ];
  for (const turn of turns) {
    if (turn.status !== 'done' || !turn.answer) continue;
    const time = `[${formatDate(turn.createdAt, 'shortTime', locale)}]`;
    if (turn.studentMessage !== null) {
      lines.push(
        `${time} ` + $localize`:@@tutor.download.student:Tú: ${turn.studentMessage}:message:`,
      );
    } else if (turn.trigger === 'hint') {
      lines.push(`${time} ` + $localize`:@@tutor.download.hint:Pediste una pista.`);
    }
    const { hintLevel: level, answer } = turn;
    lines.push(
      `${time} ` +
        (level === null
          ? $localize`:@@tutor.download.tutorWithoutLevel:Tutor: ${answer}:answer:`
          : $localize`:@@tutor.download.tutor:Tutor (pista nivel ${level}:level: de ${MAX_HINT_LEVEL}:max:): ${answer}:answer:`),
      '',
    );
  }
  return lines.join('\n');
}

/** `tutor-Suma-de-un-vector-2026-12-02.txt`: the exercise and the day, with what a name can hold. */
export function conversationFileName(title: string, at: Date, locale: string): string {
  const name = title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  return `tutor-${name}-${formatDate(at, 'yyyy-MM-dd', locale)}.txt`;
}
