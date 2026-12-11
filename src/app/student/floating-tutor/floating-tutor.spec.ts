import { BreakpointObserver, type BreakpointState } from '@angular/cdk/layout';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { of } from 'rxjs';

import { provideSessionOf, restoreSession } from '../../auth/auth-testing';
import { GuideStore } from '../../core/guide/guide-store';
import { AttemptService } from '../../data/attempt-service';
import type { GeneralInteraction, TutorEvent } from '../../data/tutor';
import { TutorService } from '../../data/tutor-service';
import { SettingsStore } from '../settings/settings-store';
import { TutorSpeaker } from '../workspace/tutor-speaker';
import { TutorStore } from '../workspace/tutor-store';
import { FloatingTutor } from './floating-tutor';
import { provideStudentMascotArea } from './student-mascot-area';
import { MASCOT_AREA, type MascotArea } from '../../mascot/mascot-area';

/** A promise the test resolves when it wants. */
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => (resolve = done));
  return { promise, resolve };
}

const PAST: GeneralInteraction = {
  id: 'g0',
  studentMessage: '¿Qué es un bucle?',
  transcript: 'Una forma de repetir.',
  emotion: 'joy',
  intensity: 1,
  elusion: false,
  promptVersion: 'v0',
  createdAt: '2026-11-09T10:05:00.000Z',
};

interface Setup {
  /** The general conversation so far. */
  past?: GeneralInteraction[];
  phone?: boolean;
  noticeSeen?: boolean;
  /** Where the guided help is: read, with its welcome due, with a tour running. */
  guide?: { loaded?: boolean; welcomeDue?: boolean; running?: boolean };
  /** The answer waits for this before its words. */
  hold?: Promise<void>;
  speaking?: string | null;
  /** An area with no welcome to say, as the teacher's (7.4o). */
  noWelcome?: boolean;
}

async function renderMascot({
  past = [],
  phone = false,
  noticeSeen = true,
  guide = {},
  hold,
  speaking = null,
  noWelcome = false,
}: Setup = {}) {
  const converse = vi.fn<TutorService['converse']>(async function* (): AsyncGenerator<TutorEvent> {
    yield { type: 'meta', emotion: 'joy', intensity: 1, hintLevel: 1, reaction: 'applause' };
    await hold;
    yield { type: 'delta', text: 'Te quedan 3 `ejercicios`.' };
    yield { type: 'done', interactionId: 'g1', silent: false };
  });
  const guideState = {
    loaded: signal(guide.loaded ?? true),
    welcomeDue: signal(guide.welcomeDue ?? false),
    running: signal(guide.running ?? false),
  };
  const view = await render(FloatingTutor, {
    providers: [
      ...provideSessionOf(
        'student',
        noticeSeen ? { privacyNoticeSeenAt: '2026-09-01T08:00:00.000Z' } : {},
      ),
      TutorStore,
      provideStudentMascotArea(),
      { provide: AttemptService, useValue: {} },
      {
        provide: TutorService,
        useValue: { conversation: () => Promise.resolve(past), converse },
      },
      { provide: GuideStore, useValue: guideState },
      {
        provide: BreakpointObserver,
        useValue: { observe: () => of({ matches: phone, breakpoints: {} } as BreakpointState) },
      },
      noWelcome
        ? [
            {
              provide: MASCOT_AREA,
              useValue: {
                kept: signal(false),
                storage: 'teacher',
                pageAt: () => undefined,
                converse,
                goesWhereItIs: () => false,
                intro: 'Pregúntame por tus grupos.',
                suggestions: [],
              } satisfies MascotArea,
            },
          ]
        : [],
      speaking === null
        ? []
        : [
            {
              provide: TutorSpeaker,
              useValue: { speakingTurnId: signal(speaking), available: signal(false) },
            },
          ],
    ],
  });
  await restoreSession();
  await view.fixture.whenStable();
  return { ...view, converse, guideState };
}

function mascot(): HTMLElement {
  return screen.getByRole('button', {
    name: /^(Abrir el tutor(, respuesta nueva)?|Cerrar el tutor)$/,
  });
}

/** Asks from the open panel, and folds it before the answer arrives. */
async function askAndFold(question: string): Promise<void> {
  await userEvent.click(mascot());
  await userEvent.type(screen.getByRole('textbox', { name: 'Pregunta al tutor' }), question);
  await userEvent.keyboard('{Enter}');
  await userEvent.click(screen.getByRole('button', { name: 'Minimizar el tutor' }));
}

describe('FloatingTutor', () => {
  // The settings of the student, such as the welcome seen, are kept in this browser too
  beforeEach(() => localStorage.clear());

  it('folds the general conversation into the mascot, which opens it with the focus on the question', async () => {
    await renderMascot({ past: [PAST] });

    expect(mascot().ariaExpanded).toBe('false');
    expect(screen.queryByRole('region', { name: 'Tutor' })).toBeNull();

    await userEvent.click(mascot());

    expect(mascot().ariaExpanded).toBe('true');
    expect(mascot().getAttribute('aria-label')).toBe('Cerrar el tutor');
    const panel = screen.getByRole('region', { name: 'Tutor' });
    expect(within(panel).getByText('Una forma de repetir.')).toBeTruthy();
    expect(document.activeElement).toBe(
      within(panel).getByRole('textbox', { name: 'Pregunta al tutor' }),
    );
  });

  it('folds again with «Minimizar», Esc or the mascot, with the focus back on the mascot', async () => {
    await renderMascot({ past: [PAST] });

    await userEvent.click(mascot());
    await userEvent.click(screen.getByRole('button', { name: 'Minimizar el tutor' }));
    expect(screen.queryByRole('region', { name: 'Tutor' })).toBeNull();
    expect(document.activeElement).toBe(mascot());

    await userEvent.click(mascot());
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Tutor' })).toBeNull();
    expect(document.activeElement).toBe(mascot());

    await userEvent.click(mascot());
    await userEvent.click(mascot());
    expect(screen.queryByRole('region', { name: 'Tutor' })).toBeNull();
  });

  it('shows a new answer that arrives folded in a bubble, with a dot, and announces it', async () => {
    const answer = deferred();
    const { fixture } = await renderMascot({ past: [PAST], hold: answer.promise });

    await askAndFold('¿Qué me queda?');
    expect(fixture.debugElement.nativeElement.querySelector('app-mascot')).toBeTruthy();
    answer.resolve();
    await fixture.whenStable();

    const bubble = await screen.findByRole('button', { name: /^Abrir el tutor: Te quedan 3/ });
    expect(mascot().getAttribute('aria-label')).toBe('Abrir el tutor, respuesta nueva');
    expect(bubble).toBeTruthy();
    expect(document.querySelector('[aria-live="polite"]')?.textContent).toContain('Te quedan 3');

    // Closed, the dot stays and the focus goes to the mascot
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar el aviso' }));
    expect(screen.queryByRole('button', { name: /^Abrir el tutor: / })).toBeNull();
    expect(mascot().getAttribute('aria-label')).toBe('Abrir el tutor, respuesta nueva');
    expect(document.activeElement).toBe(mascot());

    // Opened, it is seen
    await userEvent.click(mascot());
    await userEvent.click(screen.getByRole('button', { name: 'Minimizar el tutor' }));
    expect(mascot().getAttribute('aria-label')).toBe('Abrir el tutor');
  });

  it('opens the tutor from the bubble of an answer', async () => {
    const answer = deferred();
    const { fixture } = await renderMascot({ past: [PAST], hold: answer.promise });
    await askAndFold('¿Qué me queda?');
    answer.resolve();
    await fixture.whenStable();

    await userEvent.click(
      await screen.findByRole('button', { name: /^Abrir el tutor: Te quedan 3/ }),
    );

    expect(screen.getByRole('region', { name: 'Tutor' })).toBeTruthy();
  });

  it('thinks while the tutor answers, and listens with the tutor open', async () => {
    const answer = deferred();
    const { fixture } = await renderMascot({ past: [PAST], hold: answer.promise });
    const component = fixture.componentInstance as unknown as { mood: () => string };
    expect(component.mood()).toBe('idle');

    await askAndFold('¿Qué me queda?');
    expect(component.mood()).toBe('thinking');

    await userEvent.click(mascot());
    expect(component.mood()).toBe('chat');
    answer.resolve();
    await fixture.whenStable();
  });

  it('speaks with the mascot while the tutor reads aloud', async () => {
    const { fixture } = await renderMascot({ past: [PAST], speaking: 'g0' });

    const component = fixture.componentInstance as unknown as { mood: () => string };
    expect(component.mood()).toBe('speaking');
  });

  it('moves with the reaction its parent plays over the screen, unless they are off', async () => {
    const { fixture } = await renderMascot({ past: [PAST] });
    const component = fixture.componentInstance as unknown as {
      mascotReaction: () => unknown;
    };
    expect(component.mascotReaction()).toBeNull();

    fixture.componentRef.setInput('reaction', { id: 'r1', kind: 'applause', intensity: 1 });
    expect(component.mascotReaction()).toMatchObject({ kind: 'applause' });

    TestBed.inject(SettingsStore).setReactions('off');
    expect(component.mascotReaction()).toBeNull();
  });

  describe('one mascot, in an exercise and out of it (7.4k3)', () => {
    it('says which conversation its panel holds', async () => {
      await renderMascot({ past: [PAST] });

      await userEvent.click(mascot());

      const panel = screen.getByRole('region', { name: 'Tutor' });
      expect(panel.getAttribute('aria-describedby')).toBe('tutor-context');
      expect(within(panel).getByText('Conversación general')).toBeTruthy();
    });

    it('keeps an answer seen with its conversation, so made again it is not new', async () => {
      const { fixture } = await renderMascot({ past: [PAST] });
      await askAndFold('¿Qué me queda?');
      await fixture.whenStable();
      await userEvent.click(mascot());
      await userEvent.click(screen.getByRole('button', { name: 'Minimizar el tutor' }));
      const store = TestBed.inject(TutorStore);
      expect(store.seenAnswerId()).toBe(store.latestAnswerId());
    });

    it('marks what it showed as seen when it goes open, as into an exercise', async () => {
      const answer = deferred();
      const { fixture } = await renderMascot({ past: [PAST], hold: answer.promise });
      await askAndFold('¿Qué me queda?');
      await userEvent.click(mascot());
      answer.resolve();
      await fixture.whenStable();
      const store = TestBed.inject(TutorStore);
      expect(store.seenAnswerId()).not.toBe(store.latestAnswerId());

      fixture.destroy();

      expect(store.seenAnswerId()).toBe(store.latestAnswerId());
    });

    it('leaves what it had seen when it goes folded: an answer on its way is still new', async () => {
      const answer = deferred();
      const { fixture } = await renderMascot({ past: [PAST], hold: answer.promise });
      await askAndFold('¿Qué me queda?');
      const store = TestBed.inject(TutorStore);
      const seen = store.seenAnswerId();

      fixture.destroy();
      answer.resolve();
      await store.settled();

      expect(store.seenAnswerId()).toBe(seen);
      expect(store.latestAnswerId()).not.toBe(seen);
    });
  });

  describe('its welcome (D-138)', () => {
    it('says it once, with no conversation yet, and opening the tutor counts as seen', async () => {
      await renderMascot();

      expect(screen.getByRole('button', { name: /¿Te ayudo a elegir ejercicio\?/ })).toBeTruthy();
      await userEvent.click(screen.getByRole('button', { name: /¿Te ayudo a elegir ejercicio\?/ }));

      expect(screen.getByRole('region', { name: 'Tutor' })).toBeTruthy();
      expect(TestBed.inject(SettingsStore).mascotWelcomeSeen()).toBe(true);
    });

    it('goes for good when closed', async () => {
      await renderMascot();

      await userEvent.click(screen.getByRole('button', { name: 'Cerrar el aviso' }));

      expect(screen.queryByRole('button', { name: /¿Te ayudo/ })).toBeNull();
      expect(TestBed.inject(SettingsStore).mascotWelcomeSeen()).toBe(true);
      expect(document.activeElement).toBe(mascot());
    });

    it('is not said with a conversation already, nor once seen', async () => {
      await renderMascot({ past: [PAST] });
      expect(screen.queryByRole('button', { name: /¿Te ayudo/ })).toBeNull();
    });

    it('waits for the notice on the data and for the welcome of the guided help', async () => {
      const { fixture, guideState } = await renderMascot({
        guide: { loaded: false, welcomeDue: true, running: true },
      });
      expect(screen.queryByRole('button', { name: /¿Te ayudo/ })).toBeNull();

      guideState.loaded.set(true);
      guideState.welcomeDue.set(false);
      fixture.detectChanges();
      expect(screen.queryByRole('button', { name: /¿Te ayudo/ })).toBeNull();

      guideState.running.set(false);
      fixture.detectChanges();
      expect(screen.getByRole('button', { name: /¿Te ayudo/ })).toBeTruthy();
    });

    it('waits for the notice on the data', async () => {
      await renderMascot({ noticeSeen: false });
      expect(screen.queryByRole('button', { name: /¿Te ayudo/ })).toBeNull();
    });

    it('is not said in an area without one, as the teacher’s (7.4o)', async () => {
      await renderMascot({ noWelcome: true });
      expect(screen.queryByRole('button', { name: /¿Te ayudo/ })).toBeNull();

      await userEvent.click(mascot());

      expect(screen.getByRole('region', { name: 'Tutor' })).toBeTruthy();
      expect(TestBed.inject(SettingsStore).mascotWelcomeSeen()).toBe(false);
    });
  });

  it('takes the whole screen on a phone, where «Minimizar» folds it', async () => {
    const { fixture } = await renderMascot({ past: [PAST], phone: true });

    await userEvent.click(mascot());

    const wrapper = fixture.nativeElement.querySelector('div') as HTMLElement;
    expect(wrapper.classList).toContain('inset-0');
    expect(
      screen.queryByRole('button', {
        name: /^(Abrir el tutor(, respuesta nueva)?|Cerrar el tutor)$/,
      }),
    ).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Minimizar el tutor' }));
    expect(wrapper.classList).not.toContain('inset-0');
    expect(mascot()).toBeTruthy();
  });
});
