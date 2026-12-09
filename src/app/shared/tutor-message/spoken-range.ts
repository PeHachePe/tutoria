/** A letter or a digit: what the voice keeps of a text, whatever marks it drops. */
const WORD_CHAR = /[\p{L}\p{N}]/u;
const SPACE = /\s/;

/** A character as compared: lower case and without its accent. */
function keyOf(char: string): string {
  return char.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * Where the sentence that sounds is in the text of an answer (7.4n7a), to highlight it: the last of
 * `said`, the sentences said so far as the voice says them (`speakableSentences()`), found in order
 * so that one said twice is told by its place. The voice drops marks (code, emphasis, numbering,
 * emojis), so only the letters and digits are compared; the marks that touch the sentence go with
 * it. `texts` are the pieces of text of the answer, in order; the range is over them put together.
 * Null with nothing said, or when the sentence is not in the text (the closing of the answer).
 */
export function spokenRange(
  texts: readonly string[],
  said: readonly string[],
): readonly [number, number] | null {
  const text = texts.join('');
  let keys = '';
  const at: number[] = [];
  // By UTF-16 units, as the offsets go: the halves of an emoji are no letters
  for (const [index, char] of text.split('').entries()) {
    if (!WORD_CHAR.test(char)) continue;
    const key = keyOf(char);
    keys += key;
    // One place per character of the key: a letter may give more than one («ß» stays one)
    at.push(...Array.from({ length: key.length }, () => index));
  }
  let from = 0;
  let found: readonly [number, number] | null = null;
  for (const sentence of said) {
    const sought = [...sentence]
      .filter((char) => WORD_CHAR.test(char))
      .map(keyOf)
      .join('');
    const start = sought ? keys.indexOf(sought, from) : -1;
    if (start < 0) {
      found = null;
      continue;
    }
    from = start + sought.length;
    found = widened(text, at[start], at[from - 1] + 1);
  }
  return found;
}

/** The marks that touch the words of the sentence, with no space between, are part of it. */
function widened(text: string, start: number, end: number): readonly [number, number] {
  while (start > 0 && !SPACE.test(text[start - 1])) start--;
  while (end < text.length && !SPACE.test(text[end])) end++;
  return [start, end];
}
