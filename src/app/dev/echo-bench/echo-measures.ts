import { words } from '../../student/workspace/is-echo';

/**
 * The share of the words of a sentence that the recognition transcribed (7.4n7b): for the tutor's,
 * how much of its voice got through the microphone; for the student's, how much of it was heard.
 */
export function wordsHeard(sentence: string, transcript: string): number {
  const said = new Set(words(sentence));
  if (!said.size) return 0;
  const heard = new Set(words(transcript));
  let found = 0;
  for (const word of said) if (heard.has(word)) found++;
  return found / said.size;
}
