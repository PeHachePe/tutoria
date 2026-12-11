import { formatDate } from '@angular/common';

import { MAX_HINT_LEVEL, type ToolRequest } from '../../../data/tutor';
import { TUTOR_TOOL } from '../../../data/tutor/tutor-tools';
import { dataView, dataViewText } from '../../../shared/shown-data/data-view';
import type { TutorTurn } from '../tutor-store';
import type { ToolLabels } from '../../../mascot/mascot-area';
import { actionView, queriedText } from './action-labels';

/** What «Descargar la conversación» writes. */
export interface ConversationFile {
  /** The title of the exercise, as the screen shows it. */
  readonly title: string;
  /** When it is downloaded. */
  readonly at: Date;
  readonly locale: string;
  readonly turns: readonly TutorTurn[];
}

/** What «Copiar la conversación» copies (7.4k5): of an exercise or of the general conversation. */
export interface ConversationCopy {
  /** The title of the exercise, as the screen shows it; none in the general conversation. */
  readonly title?: string;
  /** When it is copied. */
  readonly at: Date;
  readonly locale: string;
  readonly turns: readonly TutorTurn[];
  /** The code as it is now, which a fix of the tutor is said against (2.5f), as in the chat. */
  readonly code?: string;
  /** How the area says what its own tools did (7.4o), as in the chat. */
  readonly labels?: ToolLabels;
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
    lines.push(...turnLines(turn, locale), '');
  }
  return lines.join('\n');
}

/**
 * The conversation as it is seen, to paste it anywhere without sending anything (7.4k5): who says
 * each thing and when, and under each answer what the tutor looked up and the buttons it offered or
 * what it did, as the chat says them, with what it drew as text and the replies it suggested
 * (7.4k4b). A turn whose answer did not arrive says so.
 */
export function conversationCopyText({
  title,
  at,
  locale,
  turns,
  code,
  labels,
}: ConversationCopy): string {
  const lines = [
    $localize`:@@tutor.download.heading:Conversación con el tutor de TutorIA`,
    title === undefined
      ? $localize`:@@tutor.copy.general:Conversación general`
      : $localize`:@@tutor.download.exercise:Ejercicio: ${title}:title:`,
    $localize`:@@tutor.copy.date:Copiada el ${formatDate(at, 'medium', locale)}:date:`,
    '',
  ];
  for (const turn of turns) {
    if (turn.status === 'answering') continue;
    if (turn.status === 'failed') {
      const time = timeOf(turn, locale);
      if (turn.studentMessage !== null) lines.push(studentLine(time, turn.studentMessage));
      lines.push(`${time} ` + $localize`:@@tutor.copy.failed:La respuesta no llegó.`, '');
      continue;
    }
    lines.push(...turnLines(turn, locale));
    const queried = queriedText(turn.queried, labels);
    if (queried) lines.push(`  ${queried}`);
    for (const action of turn.actions) {
      const shown = shownLines(action.call, locale);
      if (shown) {
        lines.push(...shown.map((line) => `  ${line}`));
        continue;
      }
      const view = actionView(action, code, labels);
      lines.push(
        `  ` +
          (view.kind === 'button'
            ? $localize`:@@tutor.copy.button:Botón: ${view.text}:action:`
            : view.text),
      );
    }
    lines.push('');
  }
  return lines.join('\n');
}

/**
 * What the chat draws, as text (7.4k4b): the data of a `showData`, and the replies suggested. Null
 * for any other action, which the chat says as usual; nothing for data that draw nothing.
 */
function shownLines(call: ToolRequest, locale: string): string[] | null {
  if (call.name === TUTOR_TOOL.showData.name) {
    const view = dataView(call, locale);
    return view ? dataViewText(view) : [];
  }
  if (call.name === TUTOR_TOOL.suggestReplies.name) {
    const replies = (call.arguments['replies'] as readonly string[]).join(' · ');
    return [$localize`:@@tutor.copy.replies:Respuestas sugeridas: ${replies}:replies:`];
  }
  return null;
}

/** The question, or the hint asked for, and the answer with its time and its level. */
function turnLines(turn: TutorTurn, locale: string): string[] {
  const lines: string[] = [];
  const time = timeOf(turn, locale);
  if (turn.studentMessage !== null) {
    lines.push(studentLine(time, turn.studentMessage));
  } else if (turn.trigger === 'hint') {
    lines.push(`${time} ` + $localize`:@@tutor.download.hint:Pediste una pista.`);
  }
  const { hintLevel: level, answer } = turn;
  lines.push(
    `${time} ` +
      (level === null
        ? $localize`:@@tutor.download.tutorWithoutLevel:Tutor: ${answer}:answer:`
        : $localize`:@@tutor.download.tutor:Tutor (pista nivel ${level}:level: de ${MAX_HINT_LEVEL}:max:): ${answer}:answer:`),
  );
  return lines;
}

function timeOf(turn: TutorTurn, locale: string): string {
  return `[${formatDate(turn.createdAt, 'shortTime', locale)}]`;
}

function studentLine(time: string, message: string): string {
  return `${time} ` + $localize`:@@tutor.download.student:Tú: ${message}:message:`;
}

/** `tutor-Suma-de-un-vector-2026-12-02.txt`: the exercise and the day, with what a name can hold. */
export function conversationFileName(title: string, at: Date, locale: string): string {
  const name = title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  return `tutor-${name}-${formatDate(at, 'yyyy-MM-dd', locale)}.txt`;
}
