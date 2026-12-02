import type { TutorTurn } from '../tutor-store';
import { conversationFileName, conversationText } from './conversation-text';

function turn(overrides: Partial<TutorTurn>): TutorTurn {
  return {
    id: 't',
    trigger: 'question',
    studentMessage: null,
    answer: '',
    hintLevel: 1,
    emotion: 'encouragement',
    intensity: 1,
    reaction: null,
    elusion: false,
    createdAt: '2026-12-02T09:05:00.000Z',
    status: 'done',
    fresh: false,
    actions: [],
    queried: [],
    ...overrides,
  };
}

describe('conversationText (6.1c)', () => {
  it('writes the exercise, the date and each question and answer with its time and level', () => {
    const text = conversationText({
      title: 'Suma de un vector',
      at: new Date('2026-12-02T10:30:00.000Z'),
      locale: 'es',
      turns: [
        turn({ studentMessage: '¿Por dónde empiezo?', answer: 'Mira el bucle.', hintLevel: 1 }),
        turn({
          trigger: 'hint',
          answer: '¿Qué vale el total al empezar?',
          hintLevel: 2,
          createdAt: '2026-12-02T09:10:00.000Z',
        }),
        turn({ trigger: 'proactive', answer: '¿Te ayudo?', createdAt: '2026-12-02T09:20:00.000Z' }),
        turn({ trigger: 'proactive', answer: 'Sigue así.', hintLevel: null }),
        // Neither the one that failed nor the one still arriving
        turn({ studentMessage: '¿Y ahora?', status: 'failed' }),
        turn({ studentMessage: '¿Y ahora?', answer: 'Mi', status: 'answering' }),
      ],
    });

    expect(text.split('\n')).toEqual([
      'Conversación con el tutor de TutorIA',
      'Ejercicio: Suma de un vector',
      'Descargada el 2 dic 2026, 11:30:00',
      '',
      '[10:05] Tú: ¿Por dónde empiezo?',
      '[10:05] Tutor (pista nivel 1 de 3): Mira el bucle.',
      '',
      '[10:10] Pediste una pista.',
      '[10:10] Tutor (pista nivel 2 de 3): ¿Qué vale el total al empezar?',
      '',
      '[10:20] Tutor (pista nivel 1 de 3): ¿Te ayudo?',
      '',
      '[10:05] Tutor: Sigue así.',
      '',
    ]);
  });

  it('names the file after the exercise, without what a file name cannot hold', () => {
    expect(conversationFileName('¿Suma / resta?', new Date('2026-12-02T10:30:00.000Z'), 'es')).toBe(
      'tutor-Suma-resta-2026-12-02.txt',
    );
  });
});
