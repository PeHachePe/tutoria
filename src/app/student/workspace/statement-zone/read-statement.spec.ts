import { computed, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import { AuthStore } from '../../../auth/auth-store';
import { FakeAuthService } from '../../../auth/auth-testing';
import { AuthService } from '../../../data/auth-service';
import { SettingsStore } from '../../settings/settings-store';
import { StudentVoice } from '../../settings/student-voice';
import type { VoiceReadiness } from '../../settings/student-voice';
import { TutorSpeaker } from '../tutor-speaker';
import { TutorStore } from '../tutor-store';
import { READ_STATEMENT_QUESTION, ReadStatement } from './read-statement';

interface Setup {
  /** Without a speaker, as in a teacher's try. */
  speaker?: boolean;
  /** Without a tutor around, as the zone draws in a test of its own. */
  tutor?: boolean;
  general?: boolean;
  off?: boolean;
  readonly?: boolean;
  canAsk?: boolean;
  readiness?: VoiceReadiness;
}

async function setup({
  speaker = true,
  tutor = true,
  general = false,
  off = false,
  readonly = false,
  canAsk = true,
  readiness = 'ready',
}: Setup = {}) {
  localStorage.clear();
  const askTutor = vi.fn();
  const readNext = vi.fn();
  // What the browser says once the voice is on: preparing, until the test says otherwise
  const speakReadiness = signal<VoiceReadiness>(readiness === 'off' ? 'preparing' : readiness);
  const view = await render(ReadStatement, {
    on: { askTutor },
    providers: [
      { provide: AuthStore, useValue: { userId: signal('u1') } },
      { provide: AuthService, useValue: new FakeAuthService() },
      {
        provide: StudentVoice,
        useFactory: () => {
          const settings = inject(SettingsStore);
          return {
            speakReadiness: computed(() => (settings.voice() ? speakReadiness() : 'off')),
          };
        },
      },
      tutor
        ? {
            provide: TutorStore,
            useValue: {
              general,
              canAsk: signal(canAsk),
              off: signal(off),
              readonly: signal(readonly),
            },
          }
        : [],
      speaker ? { provide: TutorSpeaker, useValue: { readNext } } : [],
    ],
  });
  const settings = TestBed.inject(SettingsStore);
  if (readiness !== 'off') settings.setVoice(true);
  return { ...view, askTutor, readNext, speakReadiness, settings };
}

const button = () => screen.getByRole('button', { name: /Léeme el enunciado|Preparando la voz/ });

describe('ReadStatement', () => {
  it('asks the tutor to read the statement and explain it, and has the answer read aloud', async () => {
    const { askTutor, readNext } = await setup();

    await userEvent.setup().click(button());

    expect(readNext).toHaveBeenCalledOnce();
    expect(askTutor).toHaveBeenCalledExactlyOnceWith(READ_STATEMENT_QUESTION);
    expect(READ_STATEMENT_QUESTION).toBe('Léeme el enunciado y explícamelo');
  });

  it.each([
    ['in a teacher’s try, which has no voice', { speaker: false }],
    ['without a tutor around', { tutor: false }],
    ['in the general conversation', { general: true }],
    ['in an exam, with the tutor off', { off: true }],
    ['in a submitted attempt', { readonly: true }],
  ])('is not there %s', async (_where, options) => {
    await setup(options);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('does nothing while the tutor cannot be asked, and keeps the button in reach', async () => {
    const { askTutor, readNext } = await setup({ canAsk: false });

    expect(button().getAttribute('aria-disabled')).toBe('true');
    await userEvent.setup().click(button());

    expect(askTutor).not.toHaveBeenCalled();
    expect(readNext).not.toHaveBeenCalled();
  });

  it('turns the voice on when it is off, says so, and reads once the browser is ready', async () => {
    const { askTutor, readNext, settings, speakReadiness, fixture } = await setup({
      readiness: 'off',
    });

    await userEvent.setup().click(button());
    fixture.detectChanges();

    expect(settings.voice()).toBe(true);
    expect(screen.getByRole('status').textContent).toContain('He activado la voz del tutor');
    // Waiting for the browser, the button says so, busy and in reach
    expect(button().textContent).toContain('Preparando la voz…');
    expect(button().getAttribute('aria-busy')).toBe('true');
    expect(askTutor).not.toHaveBeenCalled();

    speakReadiness.set('ready');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(readNext).toHaveBeenCalledOnce();
    expect(askTutor).toHaveBeenCalledExactlyOnceWith(READ_STATEMENT_QUESTION);
    expect(settings.voice()).toBe(true);
    expect(button().textContent).toContain('Léeme el enunciado');
  });

  it('says there is no voice of the language, turns the voice off again and explains in writing', async () => {
    const { askTutor, readNext, settings, speakReadiness, fixture } = await setup({
      readiness: 'off',
    });

    await userEvent.setup().click(button());
    speakReadiness.set('no-voice');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(screen.getByRole('status').textContent).toContain('no tiene una voz en este idioma');
    expect(settings.voice()).toBe(false);
    expect(readNext).not.toHaveBeenCalled();
    expect(askTutor).toHaveBeenCalledExactlyOnceWith(READ_STATEMENT_QUESTION);
  });

  it('says the voice could not be prepared, and explains in writing', async () => {
    const { askTutor, readNext, speakReadiness, fixture } = await setup({ readiness: 'off' });

    await userEvent.setup().click(button());
    speakReadiness.set('failed');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(screen.getByRole('status').textContent).toContain('No he podido preparar la voz');
    expect(readNext).not.toHaveBeenCalled();
    expect(askTutor).toHaveBeenCalledOnce();
  });

  it('forgets the notice of a voice that failed the next time it is pressed', async () => {
    const { speakReadiness, fixture } = await setup({ readiness: 'off' });
    const user = userEvent.setup();

    await user.click(button());
    speakReadiness.set('failed');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(screen.getByRole('status')).toBeTruthy();

    speakReadiness.set('ready');
    await user.click(button());
    fixture.detectChanges();

    // The voice went off with the failure, so this press turns it on and says so instead
    expect(screen.queryByText(/No he podido preparar la voz/)).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('He activado la voz del tutor');
  });
});
