import { render, screen } from '@testing-library/angular';

import type { DeadlineStats } from '../../data/stats-service';
import { deadlineStats } from '../history/history-testing';
import { DeadlineReminder, isRecentDeadline, RECENT_DEADLINE_DAYS } from './deadline-reminder';

const NOW = Date.parse('2026-11-18T10:00:00.000Z');
const DAY = 86_400_000;

function text(element: Element | null): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

describe('isRecentDeadline', () => {
  it('takes the dates of the last and the next days, not those further away', () => {
    const at = (days: number) => deadlineStats('b1', new Date(NOW + days * DAY).toISOString());

    expect(isRecentDeadline(at(-RECENT_DEADLINE_DAYS), NOW)).toBe(true);
    expect(isRecentDeadline(at(RECENT_DEADLINE_DAYS), NOW)).toBe(true);
    expect(isRecentDeadline(at(-RECENT_DEADLINE_DAYS - 1), NOW)).toBe(false);
    expect(isRecentDeadline(at(RECENT_DEADLINE_DAYS + 1), NOW)).toBe(false);
  });
});

describe('DeadlineReminder', () => {
  beforeEach(() => vi.useFakeTimers({ now: NOW, toFake: ['Date'] }));
  afterEach(() => vi.useRealTimers());

  async function setup(deadline: DeadlineStats): Promise<string> {
    const { fixture } = await render(DeadlineReminder, { inputs: { deadline, students: 24 } });
    return text(fixture.nativeElement as HTMLElement);
  }

  it('says how many submitted everything and who is missing, by name', async () => {
    const shown = await setup(
      deadlineStats('b1', '2026-11-20T22:59:00.000Z', {
        assignments: 3,
        onTime: 50,
        missing: [
          { student: { id: 's1', name: 'Ana López' }, pending: 3 },
          { student: { id: 's2', name: 'Bruno Gil' }, pending: 1 },
        ],
      }),
    );

    expect(shown).toMatch(/^event Entrega: vie 20 nov, 23:59 ?· ?en 2 días/);
    expect(shown).toContain(
      '22 de 24 lo han entregado todo · Faltan 2: Ana López y Bruno Gil (falta 1 de 3)',
    );
  });

  it('says nobody submitted instead of naming the whole class', async () => {
    const shown = await setup(
      deadlineStats('b1', '2026-11-13T22:59:00.000Z', {
        missing: [{ student: { id: 's1', name: 'Ana López' }, pending: 2 }],
      }),
    );

    expect(shown).toContain('Nadie ha entregado todavía');
    expect(shown).not.toContain('Ana López');
    expect(screen.queryByText(/lo han entregado todo/)).toBeNull();
  });

  it('says everybody submitted', async () => {
    const shown = await setup(
      deadlineStats('b1', '2026-11-13T22:59:00.000Z', { onTime: 40, late: 8 }),
    );

    expect(shown).toContain('Todos lo han entregado');
  });
});
