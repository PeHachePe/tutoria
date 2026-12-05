import { signal } from '@angular/core';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import type { NewProcessEvent, ProcessEvent } from '../../../data/process-event';
import { testEvents as e } from '../../../data/process-event-testing';
import { AttemptStore } from '../attempt-store';
import { BrowserSignals } from '../browser-signals';
import { TutorStore } from '../tutor-store';
import { CallTeacher } from './call-teacher';

const AT = Date.parse('2026-12-05T09:00:00.000Z');

async function setup(
  options: { loaded?: readonly ProcessEvent[]; editable?: boolean; attempt?: boolean } = {},
) {
  const calls = signal<readonly NewProcessEvent[]>([]);
  const signals = {
    calls,
    callTeacher: vi.fn((reason) =>
      calls.update((list) => [...list, e.helpRequested('a1', AT, reason)]),
    ),
    cancelCall: vi.fn(() => calls.update((list) => [...list, e.helpCancelled('a1', AT + 1000)])),
  };
  await render(CallTeacher, {
    providers: [
      {
        provide: AttemptStore,
        useValue: {
          attempt: signal(options.attempt === false ? undefined : { id: 'a1' }),
          editable: signal(options.editable ?? true),
        },
      },
      { provide: TutorStore, useValue: { loadedEvents: signal(options.loaded ?? []) } },
      { provide: BrowserSignals, useValue: signals },
    ],
  });
  return signals;
}

describe('CallTeacher', () => {
  it('calls the teacher with the reason the student picks', async () => {
    const signals = await setup();

    await userEvent.click(screen.getByRole('button', { name: 'Llamar al profesor' }));
    expect(screen.getByText('¿Para qué lo necesitas?')).toBeTruthy();
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent?.trim())).toEqual([
      'No entiendo el enunciado',
      'Mi código falla y no sé por qué',
      'Lo que me dice el tutor no me ayuda',
      'Otra cosa',
    ]);
    await userEvent.click(
      screen.getByRole('menuitem', { name: 'Mi código falla y no sé por qué' }),
    );

    expect(signals.callTeacher).toHaveBeenCalledWith('failing');
    expect(screen.getByText('Has llamado al profesor')).toBeTruthy();
    expect(screen.getByText('Has llamado al profesor. Te verá en su lista.')).toBeTruthy();
  });

  it('lets the student take it back, and call again', async () => {
    const signals = await setup();
    await userEvent.click(screen.getByRole('button', { name: 'Llamar al profesor' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Otra cosa' }));

    await userEvent.click(screen.getByRole('button', { name: 'Ya no hace falta' }));

    expect(signals.cancelCall).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Llamar al profesor' })).toBeTruthy();
  });

  it('remembers a call made before reloading the page', async () => {
    await setup({
      loaded: [e.helpRequested('a1', AT - 60_000, 'tutor'), e.helpRequested('other', AT, 'tutor')],
    });

    expect(screen.getByText('Has llamado al profesor')).toBeTruthy();
  });

  it('ignores the calls of other attempts', async () => {
    await setup({ loaded: [e.helpRequested('other', AT)] });

    expect(screen.getByRole('button', { name: 'Llamar al profesor' })).toBeTruthy();
  });

  it('shows no call waiting on an attempt that is not open for changes, or without one', async () => {
    await setup({ loaded: [e.helpRequested('a1', AT)], editable: false });
    expect(screen.queryByText('Has llamado al profesor')).toBeNull();
  });

  it('shows no call waiting without an attempt', async () => {
    await setup({ loaded: [e.helpRequested('a1', AT)], attempt: false });
    expect(screen.queryByText('Has llamado al profesor')).toBeNull();
  });
});
