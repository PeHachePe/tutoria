import { testEvents as e } from '../data/process-event-testing';
import { pendingCall } from './pending-call';

const at = (minute: number) => Date.UTC(2026, 11, 5, 9, minute);

describe('pendingCall', () => {
  it('is null without any call', () => {
    expect(pendingCall([e.run('a1', at(1)), e.paste('a1', at(2))])).toBeNull();
  });

  it('is the last call, with its reason', () => {
    const last = e.helpRequested('a1', at(5), 'tutor');

    expect(pendingCall([e.helpRequested('a1', at(1), 'statement'), last])).toBe(last);
  });

  it('is null once the student took it back', () => {
    expect(pendingCall([e.helpRequested('a1', at(1)), e.helpCancelled('a1', at(2))])).toBeNull();
  });

  it('goes by time, not by the order of the list: loaded and recorded events mix', () => {
    const call = e.helpRequested('a1', at(3));

    expect(pendingCall([call, e.helpCancelled('a1', at(2))])).toBe(call);
  });
});
