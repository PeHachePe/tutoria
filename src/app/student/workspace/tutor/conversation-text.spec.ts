import type { TurnAction, TutorTurn } from '../tutor-store';
import { actionView } from './action-labels';
import { conversationCopyText, conversationFileName, conversationText } from './conversation-text';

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

describe('conversationCopyText (7.4k5)', () => {
  const navigate: TurnAction = {
    call: { name: 'navigate', arguments: { page: 'settings' } },
    status: 'pending',
  };
  const highlight: TurnAction = {
    call: { name: 'highlightLines', arguments: { lines: [{ line: 2, note: 'Aquí' }] } },
    status: 'done',
  };

  it('writes the general conversation as it is seen: who, when, what it looked up and did', () => {
    const text = conversationCopyText({
      at: new Date('2026-12-07T10:30:00.000Z'),
      locale: 'es',
      turns: [
        turn({
          studentMessage: '¿Cuántos me quedan?',
          answer: 'Tres. ¿Vamos a los ajustes?',
          hintLevel: null,
          queried: ['getMyProgress'],
          actions: [navigate, highlight],
        }),
        // A failed one says so; one still arriving is not there yet
        turn({ studentMessage: '¿Y ahora?', status: 'failed', createdAt: '2026-12-07T09:10:00Z' }),
        turn({ trigger: 'hint', status: 'failed', createdAt: '2026-12-07T09:12:00Z' }),
        turn({ studentMessage: 'Hola', answer: 'Ho', status: 'answering' }),
      ],
    });

    expect(text.split('\n')).toEqual([
      'Conversación con el tutor de TutorIA',
      'Conversación general',
      'Copiada el 7 dic 2026, 11:30:00',
      '',
      '[10:05] Tú: ¿Cuántos me quedan?',
      '[10:05] Tutor: Tres. ¿Vamos a los ajustes?',
      '  Ha consultado tu progreso',
      `  Botón: ${actionView(navigate).text}`,
      `  ${actionView(highlight).text}`,
      '',
      '[10:10] Tú: ¿Y ahora?',
      '[10:10] La respuesta no llegó.',
      '',
      '[10:12] La respuesta no llegó.',
      '',
    ]);
  });

  it('says what the tutor drew as text, and the replies it suggested (7.4k4b)', () => {
    const counts = {
      assigned: 4,
      passed: 2,
      submitted: 1,
      readyToSubmit: 1,
      toPass: 2,
      inProgress: 1,
      failing: 0,
      notStarted: 1,
    };
    const shown = (data: unknown): TurnAction => ({
      call: { name: 'showData', arguments: { query: 'getMyProgress', as: 'progress' }, data },
      status: 'done',
    });
    const text = conversationCopyText({
      at: new Date('2026-12-07T10:30:00.000Z'),
      locale: 'es',
      turns: [
        turn({
          studentMessage: '¿Cuántos me quedan?',
          answer: 'Dos.',
          hintLevel: null,
          actions: [
            shown({ total: counts, subjects: [] }),
            // Data that draw nothing say nothing either
            shown('nothing'),
            {
              call: { name: 'suggestReplies', arguments: { replies: ['Ponme otro', 'Gracias'] } },
              status: 'done',
            },
          ],
        }),
      ],
    });

    expect(text.split('\n').slice(4)).toEqual([
      '[10:05] Tú: ¿Cuántos me quedan?',
      '[10:05] Tutor: Dos.',
      '  Tu progreso',
      '  - Total: 2 de 4 superados; listos para entregar: 1; entregados: 1; por superar: 2',
      '  Respuestas sugeridas: Ponme otro · Gracias',
      '',
    ]);
  });

  it('heads it with the exercise, and says a fix against the code as it is now', () => {
    const text = conversationCopyText({
      title: 'Suma de un vector',
      at: new Date('2026-12-07T10:30:00.000Z'),
      locale: 'es',
      turns: [turn({ trigger: 'hint', answer: 'Mira el bucle.' })],
      code: 'function sum(v) {}',
    });

    expect(text.split('\n').slice(1, 2)).toEqual(['Ejercicio: Suma de un vector']);
    expect(text).toContain('[10:05] Pediste una pista.');
    expect(text).toContain('[10:05] Tutor (pista nivel 1 de 3): Mira el bucle.');
  });
});
