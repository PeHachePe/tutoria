import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AuthStore } from '../../auth/auth-store';
import { GENERAL_CONVERSATION_SHOWN, type GeneralInteraction } from '../../data/tutor';
import { SESSION_CONVERSATION_KEY, SessionConversation } from './session-conversation';

const TURN: GeneralInteraction = {
  id: 's1',
  studentMessage: 'Hola',
  transcript: '¡Hola!',
  emotion: 'joy',
  intensity: 2,
  elusion: false,
  promptVersion: '',
  createdAt: '2026-12-06T10:00:00.000Z',
};

describe('SessionConversation', () => {
  let userId: ReturnType<typeof signal<string | undefined>>;
  let signOut: () => void;
  let session: SessionConversation;

  beforeEach(() => {
    sessionStorage.clear();
    userId = signal<string | undefined>('u1');
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthStore,
          useValue: {
            userId,
            afterSignOut: (task: () => void) => {
              signOut = task;
              return () => undefined;
            },
          },
        },
      ],
    });
    session = TestBed.inject(SessionConversation);
  });

  afterEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('keeps the latest turns of each user in this tab, and clears them', () => {
    const turns = Array.from({ length: GENERAL_CONVERSATION_SHOWN + 1 }, (_, index) => ({
      ...TURN,
      id: `s${index}`,
    }));

    session.save(turns);

    expect(session.read()).toEqual(turns.slice(1));
    userId.set('u2');
    expect(session.read()).toEqual([]);
    userId.set('u1');
    session.clear();
    expect(session.read()).toEqual([]);
  });

  it('reads nothing from what it cannot understand', () => {
    sessionStorage.setItem(`${SESSION_CONVERSATION_KEY}.u1`, '{');
    expect(session.read()).toEqual([]);
    sessionStorage.setItem(`${SESSION_CONVERSATION_KEY}.u1`, '{"id":"s1"}');
    expect(session.read()).toEqual([]);
  });

  it('keeps nothing in a full or blocked storage, without failing', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });

    expect(() => session.save([TURN])).not.toThrow();
    expect(session.read()).toEqual([]);
  });

  it('forgets every conversation of the tab on signing out, and nothing else', () => {
    session.save([TURN]);
    userId.set('u2');
    session.save([TURN]);
    sessionStorage.setItem('tutoria.other', 'kept');

    signOut();

    expect(session.read()).toEqual([]);
    userId.set('u1');
    expect(session.read()).toEqual([]);
    expect(sessionStorage.getItem('tutoria.other')).toBe('kept');
  });

  it('keeps the turns of nobody signed in apart', () => {
    userId.set(undefined);
    session.save([TURN]);

    expect(sessionStorage.getItem(`${SESSION_CONVERSATION_KEY}.`)).not.toBeNull();
  });
});
