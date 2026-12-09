import { HINT_WAIT_MS, hintSecondsLeft, hintWaitEnd, type HintWaitTurn } from './hint-wait';

function turn(
  trigger: HintWaitTurn['trigger'],
  createdAt: string,
  status: HintWaitTurn['status'] = 'done',
): HintWaitTurn {
  return { trigger, createdAt, status };
}

const FIRST_HINT = '2026-12-09T10:00:00.000Z';
const FIRST_HINT_AT = Date.parse(FIRST_HINT);

describe('hintWaitEnd', () => {
  it('makes nobody wait for the first hint', () => {
    expect(hintWaitEnd([])).toBeNull();
    expect(hintWaitEnd([turn('question', FIRST_HINT)])).toBeNull();
  });

  it('ends a short time after the last hint was asked', () => {
    const turns = [turn('hint', '2026-12-09T09:00:00.000Z'), turn('hint', FIRST_HINT)];
    expect(hintWaitEnd(turns)).toBe(FIRST_HINT_AT + HINT_WAIT_MS);
  });

  it('ignores what is not a hint: questions and interventions of the tutor leave no wait', () => {
    const turns = [
      turn('hint', FIRST_HINT),
      turn('question', '2026-12-09T10:05:00.000Z'),
      turn('proactive', '2026-12-09T10:06:00.000Z'),
    ];
    expect(hintWaitEnd(turns)).toBe(FIRST_HINT_AT + HINT_WAIT_MS);
  });

  it('does not count a hint that failed: the student got no help to think about', () => {
    expect(hintWaitEnd([turn('hint', FIRST_HINT, 'failed')])).toBeNull();
    const turns = [turn('hint', '2026-12-09T09:00:00.000Z'), turn('hint', FIRST_HINT, 'failed')];
    expect(hintWaitEnd(turns)).toBe(Date.parse('2026-12-09T09:00:00.000Z') + HINT_WAIT_MS);
  });

  it('counts a hint that is still arriving', () => {
    expect(hintWaitEnd([turn('hint', FIRST_HINT, 'answering')])).toBe(FIRST_HINT_AT + HINT_WAIT_MS);
  });
});

describe('hintSecondsLeft', () => {
  const end = FIRST_HINT_AT + HINT_WAIT_MS;

  it('is 0 with no wait or once it is over', () => {
    expect(hintSecondsLeft(null, FIRST_HINT_AT)).toBe(0);
    expect(hintSecondsLeft(end, end)).toBe(0);
    expect(hintSecondsLeft(end, end + 5000)).toBe(0);
  });

  it('counts whole seconds up, so it never says 0 while there is still time', () => {
    expect(hintSecondsLeft(end, FIRST_HINT_AT)).toBe(HINT_WAIT_MS / 1000);
    expect(hintSecondsLeft(end, end - 1500)).toBe(2);
    expect(hintSecondsLeft(end, end - 1)).toBe(1);
  });

  it('never says more than the wait itself, even with a clock that has not ticked yet', () => {
    expect(hintSecondsLeft(end, FIRST_HINT_AT - 60_000)).toBe(HINT_WAIT_MS / 1000);
  });
});
