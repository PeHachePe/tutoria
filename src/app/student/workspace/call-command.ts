import type { AppLocale } from '../../core/i18n/locale';
import { words } from './is-echo';

/** What the student can tell the call aloud (7.4n7a). */
export type CallCommand = 'hang-up' | 'repeat' | 'slower' | 'faster';

/** The ways of saying each order, as the words `words()` gives, in each language. */
const COMMANDS: Readonly<Record<AppLocale, Readonly<Record<CallCommand, readonly string[]>>>> = {
  es: {
    'hang-up': ['cuelga', 'colgar', 'adios'],
    repeat: ['repite', 'repitelo', 'repetir', 'otra vez'],
    slower: ['mas despacio', 'mas lento', 'despacio'],
    faster: ['mas deprisa', 'mas rapido', 'deprisa'],
  },
  en: {
    'hang-up': ['hang up', 'goodbye', 'bye'],
    repeat: ['repeat', 'repeat that', 'say that again', 'say it again', 'again'],
    slower: ['slower', 'slow down', 'more slowly'],
    faster: ['faster', 'speed up', 'quicker'],
  },
  ca: {
    'hang-up': ['penja', 'penjar', 'adeu'],
    repeat: ['repeteix', 'repeteix ho', 'repetir', 'una altra vegada'],
    slower: ['mes a poc a poc', 'mes lent', 'a poc a poc'],
    faster: ['mes de pressa', 'mes depressa', 'mes rapid', 'de pressa'],
  },
};

/** Words of courtesy that may go around an order and do not make it a question. */
const COURTESY: Readonly<Record<AppLocale, readonly string[]>> = {
  es: ['por favor', 'gracias', 'vale', 'oye', 'tutor'],
  en: ['please', 'thank you', 'thanks', 'ok', 'okay', 'hey', 'tutor'],
  ca: ['si us plau', 'gracies', 'vale', 'd acord', 'escolta', 'tutor'],
};

/**
 * The order the student said in a call (7.4n7a), or null if it was a question for the tutor. An
 * order counts only said alone, with at most some courtesy around it: inside a sentence («repite la
 * última pista») it is part of what the student asks. Only the orders of the language of the call,
 * which is the one the recognition listens for.
 */
export function callCommand(heard: string, locale: AppLocale): CallCommand | null {
  let said = ` ${words(heard).join(' ')} `;
  for (const courtesy of COURTESY[locale]) said = said.replaceAll(` ${courtesy} `, ' ');
  const order = said.trim();
  if (!order) return null;
  const found = Object.entries(COMMANDS[locale]).find(([, ways]) => ways.includes(order));
  return found ? (found[0] as CallCommand) : null;
}
