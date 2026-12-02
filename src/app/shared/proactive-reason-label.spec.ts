import { proactiveReasonLabel } from './proactive-reason-label';

describe('proactiveReasonLabel', () => {
  it.each([
    ['failures', 'tras varios fallos seguidos'],
    ['idle', 'tras un rato sin actividad'],
    ['achievement', 'por un avance'],
  ] as const)('says why the tutor stepped in for %s', (reason, label) => {
    expect(proactiveReasonLabel(reason)).toBe(label);
  });
});
