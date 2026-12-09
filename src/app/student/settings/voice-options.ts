import type { AppLocale } from '../../core/i18n/locale';
import type { SpeechVoice } from '../../core/speech/speech-service';
import { isNoveltyVoice } from '../../core/speech/voice-quality';

/**
 * How many voices the quick choice of the chat offers (7.4m, D-155): the most natural ones, enough
 * to change without scrolling a menu; the rest are in the settings.
 */
export const QUICK_VOICES = 5;

/**
 * The region of a voice («España» for `es-ES`), to tell apart voices with the same name; none when
 * its name already says it, as Chrome's do («Eddy (español (España))»).
 */
export function voiceRegion(voice: SpeechVoice, locale: AppLocale): string | undefined {
  const region = voice.lang.split('-')[1];
  if (!region || !/^[A-Za-z]{2}$/.test(region)) return undefined;
  const name = new Intl.DisplayNames(locale, { type: 'region' }).of(region.toUpperCase());
  return name && !voice.name.includes(name) ? name : undefined;
}

/**
 * The voices of the quick choice in the chat (7.4m, D-155): the first ones of the list, which comes
 * the most natural first (D-078), without the robotic and joke ones, and always the tutor's, last if
 * it is not among them, so the choice in sight is the one that sounds.
 */
export function quickVoices(
  voices: readonly SpeechVoice[],
  currentId: string | undefined,
): readonly SpeechVoice[] {
  const first = voices.filter((voice) => !isNoveltyVoice(voice)).slice(0, QUICK_VOICES);
  const current = voices.find((voice) => voice.id === currentId);
  return current && !first.includes(current) ? [...first, current] : first;
}
