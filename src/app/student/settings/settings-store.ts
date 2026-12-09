import { inject, linkedSignal, Service, type Signal, type WritableSignal } from '@angular/core';

import { AuthStore } from '../../auth/auth-store';
import { AccountPreferences } from '../../core/preferences/account-preferences';
import { RING_STYLES, type RingStyle } from '../../core/speech/call-sounds';
import { SPEECH_RATES, type SpeechRate } from '../../core/speech/speech-service';
import type { UserPreferences } from '../../data/user-preferences';
import { REACTION_MODES, type ReactionMode } from '../../shared/reactions/reaction';

/** Name of each setting in localStorage, before the user id; in the account, the key itself. */
const STORAGE_KEYS = {
  reactions: 'tutoria.reactions',
  reactionEmojis: 'tutoria.reaction-emojis',
  proactive: 'tutoria.proactive',
  mascotHeadset: 'tutoria.mascot-headset',
  mascotBowTie: 'tutoria.mascot-bow-tie',
  mascotBoneCursor: 'tutoria.mascot-bone-cursor',
  voice: 'tutoria.voice',
  tutorVoice: 'tutoria.tutor-voice',
  speechRate: 'tutoria.speech-rate',
  readAloud: 'tutoria.read-aloud',
  audioNoticeSeen: 'tutoria.audio-notice-seen',
  interruptBySpeaking: 'tutoria.interrupt-by-speaking',
  controlInterrupts: 'tutoria.control-interrupts',
  ringStyle: 'tutoria.ring-style',
  mascotEverywhere: 'tutoria.mascot-everywhere',
  mascotWelcomeSeen: 'tutoria.mascot-welcome-seen',
  mascotHistory: 'tutoria.mascot-history',
} as const;

export type SettingName = keyof typeof STORAGE_KEYS & keyof UserPreferences;

/** Every setting, as PreferencesSync takes them to an account that has none yet. */
export const SETTING_NAMES = Object.keys(STORAGE_KEYS) as SettingName[];

/** Where a user's setting is kept: each user of the browser has their own. */
export function settingKey(setting: SettingName, userId: string): string {
  return `${STORAGE_KEYS[setting]}.${userId}`;
}

/**
 * The student's settings (4.5, ficha 05), saved in their account (7.4h2, D-127), which wins, and per
 * user in this browser, which serves until the account answers or without it: how the tutor's
 * reactions show (1.8), whether the tutor may speak first (it does from step 6.2) and the mascot's
 * accessories, and the voice (2.11): whether it is on, the tutor's voice (none until the student
 * chooses one), its speed, whether new answers are read aloud and whether the student was told where
 * the audio of the dictation goes, and whether speaking or Control alone interrupts the tutor in a call; and whether
 * the mascot goes with the student outside the exercises, its welcome was seen (7.4k) and its
 * conversation is kept in the account (7.4k2). The colour mode is for the whole browser, because the login uses it too:
 * ThemeService keeps it. Whether the data notice was seen is part of the user (AuthStore, RF-07).
 */
@Service()
export class SettingsStore {
  private readonly userId = inject(AuthStore).userId;
  private readonly account = inject(AccountPreferences);

  private readonly reactionsState = this.setting<ReactionMode>('reactions', (saved) =>
    toReactionMode(saved),
  );
  /** The animated emoji of the reactions; without them, the same ones still, a few KB (D-043). */
  private readonly reactionEmojisState = this.flag('reactionEmojis', true);
  private readonly proactiveState = this.flag('proactive', true);
  private readonly mascotHeadsetState = this.flag('mascotHeadset', true);
  private readonly mascotBowTieState = this.flag('mascotBowTie', true);
  private readonly mascotBoneCursorState = this.flag('mascotBoneCursor', true);
  private readonly voiceState = this.flag('voice', false);
  /** Its `voiceURI`, one for every language; no default: the app does not choose for the student. */
  private readonly tutorVoiceState = this.setting<string | null>(
    'tutorVoice',
    (saved) => saved || null,
  );
  private readonly speechRateState = this.setting<SpeechRate>('speechRate', (saved) =>
    toSpeechRate(saved),
  );
  private readonly readAloudState = this.flag('readAloud', false);
  /** The student was told where the audio goes before dictating for the first time (2.11). */
  private readonly audioNoticeSeenState = this.flag('audioNoticeSeen', false);
  /**
   * In a call, the microphone stays open while the tutor speaks, and speaking over it silences it
   * (2.11). Off by default: with speakers the microphone may hear the tutor, and in a classroom, the
   * others.
   */
  private readonly interruptBySpeakingState = this.flag('interruptBySpeaking', false);
  /**
   * In a call, Control alone silences the tutor (D-087). On by default; off for whoever cuts it by
   * mistake with a shortcut begun and dropped halfway (7.4m, D-155).
   */
  private readonly controlInterruptsState = this.flag('controlInterrupts', true);
  /** The ring while a call gets ready (7.4n7a); the trill until the student chooses another. */
  private readonly ringStyleState = this.setting<RingStyle>('ringStyle', (saved) =>
    toRingStyle(saved),
  );
  private readonly mascotEverywhereState = this.flag('mascotEverywhere', true);
  private readonly mascotWelcomeSeenState = this.flag('mascotWelcomeSeen', false);
  /**
   * The general conversation kept in the account, so it follows the student (7.4k2, D-140). Without
   * it, only in this tab while it is open.
   */
  private readonly mascotHistoryState = this.flag('mascotHistory', true);

  readonly reactions = this.reactionsState.asReadonly();
  readonly reactionEmojis = this.reactionEmojisState.asReadonly();
  readonly proactive = this.proactiveState.asReadonly();
  readonly mascotHeadset = this.mascotHeadsetState.asReadonly();
  readonly mascotBowTie = this.mascotBowTieState.asReadonly();
  readonly mascotBoneCursor = this.mascotBoneCursorState.asReadonly();
  readonly voice = this.voiceState.asReadonly();
  readonly tutorVoice = this.tutorVoiceState.asReadonly();
  readonly speechRate = this.speechRateState.asReadonly();
  readonly readAloud = this.readAloudState.asReadonly();
  readonly audioNoticeSeen = this.audioNoticeSeenState.asReadonly();
  readonly interruptBySpeaking = this.interruptBySpeakingState.asReadonly();
  readonly controlInterrupts = this.controlInterruptsState.asReadonly();
  readonly ringStyle = this.ringStyleState.asReadonly();
  readonly mascotEverywhere = this.mascotEverywhereState.asReadonly();
  readonly mascotWelcomeSeen = this.mascotWelcomeSeenState.asReadonly();
  readonly mascotHistory = this.mascotHistoryState.asReadonly();

  private readonly states: Record<SettingName, Signal<string | boolean | null>> = {
    reactions: this.reactionsState,
    reactionEmojis: this.reactionEmojisState,
    proactive: this.proactiveState,
    mascotHeadset: this.mascotHeadsetState,
    mascotBowTie: this.mascotBowTieState,
    mascotBoneCursor: this.mascotBoneCursorState,
    voice: this.voiceState,
    tutorVoice: this.tutorVoiceState,
    speechRate: this.speechRateState,
    readAloud: this.readAloudState,
    audioNoticeSeen: this.audioNoticeSeenState,
    interruptBySpeaking: this.interruptBySpeakingState,
    controlInterrupts: this.controlInterruptsState,
    ringStyle: this.ringStyleState,
    mascotEverywhere: this.mascotEverywhereState,
    mascotWelcomeSeen: this.mascotWelcomeSeenState,
    mascotHistory: this.mascotHistoryState,
  };

  setReactions(mode: ReactionMode): void {
    this.update('reactions', this.reactionsState, mode);
  }

  setReactionEmojis(on: boolean): void {
    this.update('reactionEmojis', this.reactionEmojisState, on);
  }

  setProactive(on: boolean): void {
    this.update('proactive', this.proactiveState, on);
  }

  setMascotHeadset(on: boolean): void {
    this.update('mascotHeadset', this.mascotHeadsetState, on);
  }

  setMascotBowTie(on: boolean): void {
    this.update('mascotBowTie', this.mascotBowTieState, on);
  }

  setMascotBoneCursor(on: boolean): void {
    this.update('mascotBoneCursor', this.mascotBoneCursorState, on);
  }

  setVoice(on: boolean): void {
    this.update('voice', this.voiceState, on);
  }

  setTutorVoice(id: string): void {
    this.update('tutorVoice', this.tutorVoiceState, id);
  }

  setSpeechRate(rate: SpeechRate): void {
    this.update('speechRate', this.speechRateState, rate);
  }

  setReadAloud(on: boolean): void {
    this.update('readAloud', this.readAloudState, on);
  }

  /** «Entendido» on the notice of where the audio goes: it does not show again for this user. */
  setAudioNoticeSeen(): void {
    this.update('audioNoticeSeen', this.audioNoticeSeenState, true);
  }

  setInterruptBySpeaking(on: boolean): void {
    this.update('interruptBySpeaking', this.interruptBySpeakingState, on);
  }

  /** «Interrumpir al tutor con la tecla Control» (7.4m, D-155). */
  setControlInterrupts(on: boolean): void {
    this.update('controlInterrupts', this.controlInterruptsState, on);
  }

  /** «Tono de llamada» (7.4n7a). */
  setRingStyle(style: RingStyle): void {
    this.update('ringStyle', this.ringStyleState, style);
  }

  /** «Mostrar la mascota fuera de los ejercicios» (7.4k, D-138). */
  setMascotEverywhere(on: boolean): void {
    this.update('mascotEverywhere', this.mascotEverywhereState, on);
  }

  /** «Guardar la conversación en tu cuenta» (7.4k2, D-140). */
  setMascotHistory(on: boolean): void {
    this.update('mascotHistory', this.mascotHistoryState, on);
  }

  /** The welcome of the mascot was answered or closed: it does not show again for this user. */
  setMascotWelcomeSeen(): void {
    this.update('mascotWelcomeSeen', this.mascotWelcomeSeenState, true);
  }

  /**
   * The value of a setting this browser keeps for the signed-in user, or null if it keeps none: to
   * take it to an account that has none yet (PreferencesSync).
   */
  savedValueOf(name: SettingName): string | boolean | null {
    return read(this.userId(), name) === null ? null : this.states[name]();
  }

  /**
   * Read again for each user who signs in and when their account answers, which wins over the
   * browser; a choice without a user lasts until the page closes.
   */
  private setting<T>(name: SettingName, parse: (saved: string | null) => T): WritableSignal<T> {
    return linkedSignal(() => {
      const inAccount = this.account.saved()?.[name];
      return parse(inAccount === undefined ? read(this.userId(), name) : String(inAccount));
    });
  }

  private flag(name: SettingName, byDefault: boolean): WritableSignal<boolean> {
    return this.setting(name, (saved) => (saved === null ? byDefault : saved === 'true'));
  }

  /** Always with a value: the voice of the tutor, the only one that starts as null, once chosen. */
  private update<T extends string | boolean>(
    name: SettingName,
    state: WritableSignal<T> | WritableSignal<T | null>,
    value: T,
  ): void {
    state.set(value);
    const userId = this.userId();
    if (!userId) return;
    this.account.save({ [name]: value });
    try {
      localStorage.setItem(settingKey(name, userId), String(value));
    } catch {
      // Storage unavailable: the choice lasts until the page is closed
    }
  }
}

function toReactionMode(saved: string | null): ReactionMode {
  return REACTION_MODES.find((mode) => mode === saved) ?? 'full';
}

function toRingStyle(saved: string | null): RingStyle {
  return RING_STYLES.find((style) => style === saved) ?? 'trill';
}

function toSpeechRate(saved: string | null): SpeechRate {
  return SPEECH_RATES.find((rate) => rate === saved) ?? 'normal';
}

/** What the user saved, or null without a user, a value or storage. */
function read(userId: string | undefined, name: SettingName): string | null {
  if (!userId) return null;
  try {
    return localStorage.getItem(settingKey(name, userId));
  } catch {
    return null;
  }
}
