import type { NewProcessEvent, ProcessEvent } from '../data/process-event';

type CallEvent = Extract<NewProcessEvent, { type: 'help_requested' }>;

/**
 * The call to the teacher still waiting (7.4h3): the last `help_requested` of the attempt, unless a
 * `help_cancelled` came after it. The student sees it in the workspace and the teacher in the
 * queue. Stored events and those not sent yet fit; the order is that of their time.
 */
export function pendingCall(events: readonly (ProcessEvent | NewProcessEvent)[]): CallEvent | null {
  const last = events
    .filter((event) => event.type === 'help_requested' || event.type === 'help_cancelled')
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp))
    .at(-1);
  return last?.type === 'help_requested' ? last : null;
}
