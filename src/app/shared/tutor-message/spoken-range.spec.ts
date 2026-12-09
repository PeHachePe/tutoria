import { spokenRange } from './spoken-range';

/** What the range covers in the texts, put together. */
function covered(texts: readonly string[], said: readonly string[]): string | null {
  const range = spokenRange(texts, said);
  return range ? texts.join('').slice(range[0], range[1]) : null;
}

describe('spokenRange', () => {
  const answer = ['Fíjate en el bucle. ¿Qué devuelve la función? Pruébalo.'];

  it('is the sentence that sounds, the last one said', () => {
    expect(covered(answer, ['Fíjate en el bucle.'])).toBe('Fíjate en el bucle.');
    expect(covered(answer, ['Fíjate en el bucle.', '¿Qué devuelve la función?'])).toBe(
      '¿Qué devuelve la función?',
    );
  });

  it('finds it without the marks the voice drops, which go with the words they touch', () => {
    const texts = ['1. Usa ', 'sum', ' con **cuidado** 🙂.', '\n2. Después, prueba.'];
    expect(covered(texts, ['1, Usa sum con cuidado.'])).toBe('1. Usa sum con **cuidado**');
    expect(covered(texts, ['1, Usa sum con cuidado.', '2, Después, prueba.'])).toBe(
      '2. Después, prueba.',
    );
  });

  it('tells a sentence said twice by its place: the next after the one before', () => {
    const texts = ['Bien. Mira la línea 3. Bien.'];
    const range = spokenRange(texts, ['Bien.', 'Mira la línea 3.', 'Bien.']);
    expect(range).toEqual([23, 28]);
  });

  it('is nothing for a sentence that is not in the text, as the closing of the answer', () => {
    expect(covered(answer, ['Pruébalo.', 'Te dejo el código en el chat.'])).toBeNull();
  });

  it('is nothing with nothing said', () => {
    expect(spokenRange(answer, [])).toBeNull();
    expect(spokenRange(answer, ['🙂'])).toBeNull();
  });
});
