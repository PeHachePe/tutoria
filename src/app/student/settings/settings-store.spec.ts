import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AuthStore } from '../../auth/auth-store';
import { FakeAuthService } from '../../auth/auth-testing';
import { AccountPreferences } from '../../core/preferences/account-preferences';
import { AuthService } from '../../data/auth-service';
import { SETTING_NAMES, SettingsStore, settingKey } from './settings-store';

describe('SettingsStore', () => {
  let userId: ReturnType<typeof signal<string | undefined>>;
  let store: SettingsStore;

  beforeEach(() => {
    userId = signal<string | undefined>('u1');
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthStore, useValue: { userId } },
        { provide: AuthService, useValue: new FakeAuthService() },
      ],
    });
    store = TestBed.inject(SettingsStore);
  });

  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('starts with the defaults', () => {
    expect(store.reactions()).toBe('full');
    expect(store.reactionEmojis()).toBe(true);
    expect(store.proactive()).toBe(true);
    expect(store.mascotHeadset()).toBe(true);
    expect(store.mascotBowTie()).toBe(true);
    expect(store.mascotBoneCursor()).toBe(true);
    expect(store.mascotEverywhere()).toBe(true);
    expect(store.mascotWelcomeSeen()).toBe(false);
  });

  it('remembers the reactions each user chose', () => {
    store.setReactions('reduced');

    expect(store.reactions()).toBe('reduced');
    expect(localStorage.getItem(settingKey('reactions', 'u1'))).toBe('reduced');

    userId.set('u2');
    expect(store.reactions()).toBe('full');

    store.setReactions('off');
    userId.set('u1');
    expect(store.reactions()).toBe('reduced');
  });

  it('ignores a saved value that is not a mode', () => {
    localStorage.setItem(settingKey('reactions', 'u1'), 'loud');
    userId.set(undefined);
    userId.set('u1');

    expect(store.reactions()).toBe('full');
  });

  it('keeps the choice until the page closes without a user or without storage', () => {
    userId.set(undefined);
    store.setReactions('off');
    store.setProactive(false);
    expect(store.reactions()).toBe('off');
    expect(store.proactive()).toBe(false);
    expect(localStorage.length).toBe(0);

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    userId.set('u3');
    expect(store.reactions()).toBe('full');
    expect(store.proactive()).toBe(true);
    store.setReactions('reduced');
    store.setMascotBowTie(false);
    expect(store.reactions()).toBe('reduced');
    expect(store.mascotBowTie()).toBe(false);
  });

  it.each([
    ['reactionEmojis', (on: boolean) => store.setReactionEmojis(on), () => store.reactionEmojis()],
    ['proactive', (on: boolean) => store.setProactive(on), () => store.proactive()],
    ['mascotHeadset', (on: boolean) => store.setMascotHeadset(on), () => store.mascotHeadset()],
    ['mascotBowTie', (on: boolean) => store.setMascotBowTie(on), () => store.mascotBowTie()],
    [
      'mascotBoneCursor',
      (on: boolean) => store.setMascotBoneCursor(on),
      () => store.mascotBoneCursor(),
    ],
    [
      'mascotEverywhere',
      (on: boolean) => store.setMascotEverywhere(on),
      () => store.mascotEverywhere(),
    ],
    ['mascotHistory', (on: boolean) => store.setMascotHistory(on), () => store.mascotHistory()],
  ] as const)('remembers per user who turns %s off', (name, set, get) => {
    set(false);
    expect(get()).toBe(false);
    expect(localStorage.getItem(settingKey(name, 'u1'))).toBe('false');

    userId.set('u2');
    expect(get()).toBe(true);
    userId.set('u1');
    expect(get()).toBe(false);

    set(true);
    expect(get()).toBe(true);
  });

  it('remembers per user that the welcome of the mascot was seen (7.4k)', () => {
    store.setMascotWelcomeSeen();
    expect(store.mascotWelcomeSeen()).toBe(true);
    expect(localStorage.getItem(settingKey('mascotWelcomeSeen', 'u1'))).toBe('true');

    userId.set('u2');
    expect(store.mascotWelcomeSeen()).toBe(false);
  });

  it('keeps the voice off, with no voice chosen, the normal speed and nothing read aloud', () => {
    expect(store.voice()).toBe(false);
    expect(store.tutorVoice()).toBeNull();
    expect(store.speechRate()).toBe('normal');
    expect(store.readAloud()).toBe(false);
  });

  it('remembers per user the voice, its speed and reading aloud', () => {
    store.setVoice(true);
    store.setTutorVoice('jorge');
    store.setSpeechRate('slow');
    store.setReadAloud(true);
    expect(localStorage.getItem(settingKey('tutorVoice', 'u1'))).toBe('jorge');
    expect(localStorage.getItem(settingKey('speechRate', 'u1'))).toBe('slow');

    userId.set('u2');
    expect([store.voice(), store.tutorVoice(), store.speechRate(), store.readAloud()]).toEqual([
      false,
      null,
      'normal',
      false,
    ]);
    userId.set('u1');
    expect([store.voice(), store.tutorVoice(), store.speechRate(), store.readAloud()]).toEqual([
      true,
      'jorge',
      'slow',
      true,
    ]);
  });

  it('rings with the trill until the student chooses another ring, per user (7.4n7a)', () => {
    expect(store.ringStyle()).toBe('trill');
    store.setRingStyle('melody');
    expect(store.ringStyle()).toBe('melody');
    expect(localStorage.getItem(settingKey('ringStyle', 'u1'))).toBe('melody');
    localStorage.setItem(settingKey('ringStyle', 'u2'), 'pulses');
    userId.set('u2');
    expect(store.ringStyle()).toBe('trill');
    userId.set('u1');
    expect(store.ringStyle()).toBe('melody');
  });

  it('takes an unknown saved speed as normal and an empty voice as none', () => {
    localStorage.setItem(settingKey('speechRate', 'u2'), 'turbo');
    localStorage.setItem(settingKey('tutorVoice', 'u2'), '');
    userId.set('u2');
    expect(store.speechRate()).toBe('normal');
    expect(store.tutorVoice()).toBeNull();
  });

  it('remembers per user that the notice of the audio was seen', () => {
    expect(store.audioNoticeSeen()).toBe(false);

    store.setAudioNoticeSeen();
    expect(store.audioNoticeSeen()).toBe(true);
    expect(localStorage.getItem(settingKey('audioNoticeSeen', 'u1'))).toBe('true');

    userId.set('u2');
    expect(store.audioNoticeSeen()).toBe(false);
    userId.set('u1');
    expect(store.audioNoticeSeen()).toBe(true);
  });

  it('remembers per user interrupting the tutor by speaking, off by default', () => {
    expect(store.interruptBySpeaking()).toBe(false);

    store.setInterruptBySpeaking(true);
    expect(store.interruptBySpeaking()).toBe(true);
    expect(localStorage.getItem(settingKey('interruptBySpeaking', 'u1'))).toBe('true');

    userId.set('u2');
    expect(store.interruptBySpeaking()).toBe(false);
  });

  it('remembers per user whether Control alone interrupts the tutor, on by default (7.4m)', () => {
    expect(store.controlInterrupts()).toBe(true);

    store.setControlInterrupts(false);
    expect(store.controlInterrupts()).toBe(false);
    expect(localStorage.getItem(settingKey('controlInterrupts', 'u1'))).toBe('false');

    userId.set('u2');
    expect(store.controlInterrupts()).toBe(true);
  });

  describe('in the account (7.4h2)', () => {
    let auth: FakeAuthService;
    let account: AccountPreferences;

    beforeEach(() => {
      auth = TestBed.inject(AuthService) as FakeAuthService;
      account = TestBed.inject(AccountPreferences);
    });

    it('saves each choice in the account too', async () => {
      store.setVoice(true);
      store.setTutorVoice('monica');
      await account.flush();

      expect(auth.savePreferences).toHaveBeenLastCalledWith({ voice: true, tutorVoice: 'monica' });
    });

    it('follows those of the account, which win over the browser', async () => {
      localStorage.setItem(settingKey('reactions', 'u1'), 'off');
      auth.preferences.mockResolvedValue({ reactions: 'reduced', readAloud: true });

      await account.load();

      expect(store.reactions()).toBe('reduced');
      expect(store.readAloud()).toBe(true);
      // What the account does not have, from the browser
      expect(store.proactive()).toBe(true);
    });

    it('tells only the settings this browser keeps for the user', () => {
      localStorage.setItem(settingKey('speechRate', 'u1'), 'fast');

      const saved = SETTING_NAMES.filter((name) => store.savedValueOf(name) !== null);

      expect(saved).toEqual(['speechRate']);
      expect(store.savedValueOf('speechRate')).toBe('fast');
    });
  });
});
