import type { ReportedTurn, TutorReport } from './tutor-report';

/** Test helpers: a turn and a report of «Informar de un problema» (7.4k5), with what each test changes. */

/** A question answered in the general conversation. */
export function reportedTurn(overrides: Partial<ReportedTurn> = {}): ReportedTurn {
  return {
    at: '2026-12-07T10:00:00.000Z',
    trigger: 'question',
    studentMessage: '¿Cuántos me quedan?',
    answer: 'Te quedan tres.',
    hintLevel: null,
    failed: false,
    queries: [],
    actions: [],
    promptVersion: 'g3',
    model: 'flash',
    ...overrides,
  };
}

/** A report of Lucía about the general conversation in Ejercicios, still to review. */
export function tutorReport(overrides: Partial<TutorReport> = {}): TutorReport {
  return {
    id: 'report-1',
    student: { id: 'lucia', name: 'Lucía Martín Gómez' },
    conversation: 'general',
    page: 'catalog',
    turns: [reportedTurn()],
    language: 'es',
    appVersion: '0.9.0',
    browser: 'Firefox',
    createdAt: '2026-12-07T10:05:00.000Z',
    reviewedAt: null,
    ...overrides,
  };
}
