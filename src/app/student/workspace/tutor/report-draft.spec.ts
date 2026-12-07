import { REPORT_TURNS } from '../../../data/tutor-report';
import type { TutorTurn } from '../tutor-store';
import { browserOf, hasReportableTurns, reportDraft, reportedTurns } from './report-draft';

function turn(overrides: Partial<TutorTurn> = {}): TutorTurn {
  return {
    id: 't',
    trigger: 'question',
    studentMessage: '¿Cuántos me quedan?',
    answer: 'Tres.',
    hintLevel: null,
    emotion: 'joy',
    intensity: 1,
    reaction: null,
    elusion: false,
    createdAt: '2026-12-07T10:00:00.000Z',
    status: 'done',
    fresh: true,
    actions: [],
    queried: [],
    ...overrides,
  };
}

const CONTEXT = { comment: '', language: 'es', appVersion: '0.9.0', browser: 'Firefox' } as const;

describe('report draft (7.4k5)', () => {
  it('carries each turn as it was seen: what answered, what it looked up and got, and did', () => {
    const results = [{ name: 'getMyProgress', arguments: {}, result: { left: 3 } }];
    const [reported] = reportedTurns([
      turn({
        queried: ['getMyProgress'],
        queryResults: results,
        actions: [
          { call: { name: 'navigate', arguments: { page: 'settings' } }, status: 'pending' },
        ],
        answeredBy: { promptVersion: 'g3', model: 'flash' },
      }),
    ]);

    expect(reported).toEqual({
      at: '2026-12-07T10:00:00.000Z',
      trigger: 'question',
      studentMessage: '¿Cuántos me quedan?',
      answer: 'Tres.',
      hintLevel: null,
      failed: false,
      queries: ['getMyProgress'],
      results,
      actions: [{ name: 'navigate', arguments: { page: 'settings' }, status: 'pending' }],
      promptVersion: 'g3',
      model: 'flash',
    });
  });

  it('carries the data of what the chat drew, which a past turn keeps (7.4k4b)', () => {
    const shown = {
      name: 'showData',
      arguments: { query: 'getDeadlines', as: 'table' },
      data: { deadlines: [] },
    };
    const [reported] = reportedTurns([turn({ actions: [{ call: shown, status: 'done' }] })]);
    expect(reported.actions).toEqual([{ ...shown, status: 'done' }]);
  });

  it('marks the one that failed, and leaves out what is not known or still arriving', () => {
    const reported = reportedTurns([
      turn({ status: 'failed', answer: '' }),
      turn({ answeredBy: { promptVersion: 'v10' }, queryResults: [] }),
      turn({ status: 'answering' }),
    ]);

    expect(reported).toHaveLength(2);
    expect(reported[0]).toMatchObject({ failed: true, answer: '' });
    expect(reported[0]).not.toHaveProperty('promptVersion');
    expect(reported[1]).toMatchObject({ promptVersion: 'v10' });
    expect(reported[1]).not.toHaveProperty('model');
    expect(reported[1]).not.toHaveProperty('results');
  });

  it(`keeps the latest ${REPORT_TURNS}, oldest first`, () => {
    const turns = Array.from({ length: REPORT_TURNS + 3 }, (_, index) =>
      turn({ answer: `Respuesta ${index}` }),
    );

    const reported = reportedTurns(turns);

    expect(reported).toHaveLength(REPORT_TURNS);
    expect(reported[0].answer).toBe('Respuesta 3');
    expect(reported.at(-1)?.answer).toBe(`Respuesta ${REPORT_TURNS + 2}`);
  });

  it('is about the attempt in an exercise, without a page, and with the comment trimmed', () => {
    const draft = reportDraft([turn()], {
      ...CONTEXT,
      attemptId: 'a1',
      page: 'catalog',
      comment: '  Me dio la solución  ',
    });

    expect(draft).toEqual({
      conversation: 'exercise',
      attemptId: 'a1',
      comment: 'Me dio la solución',
      turns: reportedTurns([turn()]),
      language: 'es',
      appVersion: '0.9.0',
      browser: 'Firefox',
    });
  });

  it('is about the general conversation outside one, with its page and no blank comment', () => {
    expect(reportDraft([turn()], { ...CONTEXT, page: 'settings', comment: '   ' })).toEqual({
      conversation: 'general',
      page: 'settings',
      turns: reportedTurns([turn()]),
      language: 'es',
      appVersion: '0.9.0',
      browser: 'Firefox',
    });
    expect(reportDraft([turn()], CONTEXT)).not.toHaveProperty('page');
  });

  it('names the browser as it names itself, or nothing without a window', () => {
    expect(browserOf({ navigator: { userAgent: 'Firefox' } })).toBe('Firefox');
    expect(browserOf(null)).toBe('');
  });

  it('has something to report once a turn is whole or failed', () => {
    expect(hasReportableTurns([])).toBe(false);
    expect(hasReportableTurns([turn({ status: 'answering' })])).toBe(false);
    expect(hasReportableTurns([turn({ status: 'failed' })])).toBe(true);
  });
});
