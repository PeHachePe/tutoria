import { wordsHeard } from './echo-measures';

describe('wordsHeard', () => {
  it('is the share of the words of a sentence that the transcript has', () => {
    expect(wordsHeard('El bucle acaba antes de tiempo', 'el bucle acaba')).toBeCloseTo(0.5);
  });

  it('compares without case, accents or punctuation, each word once', () => {
    expect(wordsHeard('¿Qué devuelve? Devuelve -1.', 'que DEVUELVE 1')).toBe(1);
  });

  it('is 0 when nothing was heard, and for a sentence without words', () => {
    expect(wordsHeard('Hola, tutor.', '')).toBe(0);
    expect(wordsHeard('…', 'hola')).toBe(0);
  });
});
