import { CallSounds, type RingStyle } from '../../core/speech/call-sounds';
import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatAnchor, MatButton, MatIconButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatIcon } from '@angular/material/icon';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { MatTooltip } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { DataDeletionRequest } from '../registered-data/data-deletion-request';
import { map } from 'rxjs';

import { APP_PATHS } from '../../core/app-paths';
import { LanguageService } from '../../core/i18n/language-service';
import { AppLocale, LANGUAGE_OPTIONS } from '../../core/i18n/locale';
import { LOCALE_NAMES } from '../../core/i18n/locale-names';
import type { SpeechRate } from '../../core/speech/speech-service';
import { isNoveltyVoice } from '../../core/speech/voice-quality';
import { PALETTE_OPTIONS, ThemeMode, ThemePalette, ThemeService } from '../../core/theme-service';
import type { Intensity, ReactionKind } from '../../data/tutor';
import { AuthStore } from '../../auth/auth-store';
import { ChangePassword } from '../../shared/change-password/change-password';
import { Mascot } from '../../shared/mascot/mascot';
import type { Reaction, ReactionMode } from '../../shared/reactions/reaction';
import { ReactionOverlay } from '../../shared/reactions/reaction-overlay';
import { MascotConversation } from './mascot-conversation';
import { SettingsStore } from './settings-store';
import { StudentVoice } from './student-voice';
import { UNSUPPORTED_REASONS } from './unsupported-reason';
import { voiceRegion } from './voice-options';
import { GUIDE_ANCHORS, GuideAnchor } from '../../core/guide/guide-anchor';

/** Short labels for the toggle: the heading already says it is the theme. */
/**
 * Below it, the groups «Tema» and «Reacciones del tutor» do not fit across their card and stack
 * up (WCAG 1.4.10, 7.1d): at 320 px, «Sistema» and «Desactivadas» were cut.
 */
export const NARROW_SETTINGS_QUERY = '(max-width: 359.98px)';

const THEME_CHOICES: readonly {
  readonly mode: ThemeMode;
  readonly label: string;
  readonly icon: string;
}[] = [
  { mode: 'light', label: $localize`:@@settings.theme.light:Claro`, icon: 'light_mode' },
  { mode: 'dark', label: $localize`:@@settings.theme.dark:Oscuro`, icon: 'dark_mode' },
  { mode: 'system', label: $localize`:@@settings.theme.system:Sistema`, icon: 'contrast' },
];

const RATE_CHOICES: readonly { readonly rate: SpeechRate; readonly label: string }[] = [
  { rate: 'slow', label: $localize`:@@settings.voice.rate.slow:Lenta` },
  { rate: 'normal', label: $localize`:@@settings.voice.rate.normal:Normal` },
  { rate: 'fast', label: $localize`:@@settings.voice.rate.fast:Rápida` },
];

const RING_CHOICES: readonly { readonly style: RingStyle; readonly label: string }[] = [
  { style: 'trill', label: $localize`:@@settings.voice.ring.trill:Trino` },
  { style: 'bells', label: $localize`:@@settings.voice.ring.bells:Campanitas` },
  { style: 'drops', label: $localize`:@@settings.voice.ring.drops:Gotas` },
  { style: 'melody', label: $localize`:@@settings.voice.ring.melody:Melodía` },
];

const REACTION_CHOICES: readonly {
  readonly mode: ReactionMode;
  readonly label: string;
  readonly hint: string;
}[] = [
  {
    mode: 'full',
    label: $localize`:@@settings.reactions.full:Completas`,
    hint: $localize`:@@settings.reactions.full.hint:Emojis, confeti y efectos de 2 a 3 segundos.`,
  },
  {
    mode: 'reduced',
    label: $localize`:@@settings.reactions.reduced:Reducidas`,
    hint: $localize`:@@settings.reactions.reduced.hint:Solo un emoji pequeño, sin efectos alrededor.`,
  },
  {
    mode: 'off',
    label: $localize`:@@settings.reactions.off:Desactivadas`,
    hint: $localize`:@@settings.reactions.off.hint:El tutor responde sin reacciones.`,
  },
];

/** Cheerful reactions for «Probar», one after another so each try shows a different one. */
const SAMPLE_REACTIONS: readonly ReactionKind[] = [
  'party',
  'hearts',
  'rocket',
  'applause',
  'lightbulb',
];

/** From the smallest to the biggest: the tutor picks one for each answer, so the tries show them all. */
const SAMPLE_INTENSITIES: readonly Intensity[] = [1, 2, 3];

/** What the n-th try (from 0) plays: each one another reaction and the next intensity. */
export function sampleReaction(tryIndex: number): Omit<Reaction, 'id'> {
  return {
    kind: SAMPLE_REACTIONS[tryIndex % SAMPLE_REACTIONS.length],
    intensity: SAMPLE_INTENSITIES[tryIndex % SAMPLE_INTENSITIES.length],
  };
}

/**
 * The student's settings (/alumno/ajustes, ficha 05): appearance, the tutor's reactions, the
 * mascot and the tutor, with its voice (2.11). Each choice applies and is saved at once, so there is
 * no form to submit.
 */
@Component({
  selector: 'app-settings-page',
  imports: [
    DataDeletionRequest,
    GuideAnchor,
    MatAnchor,
    MatButton,
    MatButtonToggle,
    MatButtonToggleGroup,
    MatIcon,
    MatIconButton,
    MatTooltip,
    MatRadioButton,
    MatRadioGroup,
    MatSlideToggle,
    RouterLink,
    Mascot,
    MascotConversation,
    ReactionOverlay,
  ],
  templateUrl: './settings-page.html',
})
export class SettingsPage {
  protected readonly anchors = GUIDE_ANCHORS;
  protected readonly settings = inject(SettingsStore);
  private readonly theme = inject(ThemeService);
  private readonly language = inject(LanguageService);
  protected readonly voice = inject(StudentVoice);
  /** Said where a toggle of the call cannot work in this browser (7.4n7a, D-163). */
  protected readonly noRecognition = UNSUPPORTED_REASONS['no-recognition'];
  private readonly password = inject(ChangePassword);
  private readonly user = inject(AuthStore).user;
  protected readonly email = computed(() => this.user()?.email ?? '');

  /** Too narrow for some choices side by side. BreakpointObserver is already an Observable (4.8). */
  protected readonly narrow = toSignal(
    inject(BreakpointObserver)
      .observe(NARROW_SETTINGS_QUERY)
      .pipe(map((state) => state.matches)),
    { requireSync: true },
  );

  protected readonly themeChoices = THEME_CHOICES;
  protected readonly themeMode = this.theme.mode;
  protected readonly paletteOptions = PALETTE_OPTIONS;
  protected readonly palette = this.theme.palette;
  protected readonly paletteName = computed(
    () => PALETTE_OPTIONS.find((option) => option.palette === this.palette())?.label,
  );
  protected readonly languageOptions = LANGUAGE_OPTIONS;
  protected readonly locale = this.language.locale;
  protected readonly reactionChoices = REACTION_CHOICES;
  protected readonly reactionHint = computed(
    () => REACTION_CHOICES.find((choice) => choice.mode === this.settings.reactions())?.hint,
  );
  protected readonly dataPath = APP_PATHS.student.data;
  protected readonly rateChoices = RATE_CHOICES;
  protected readonly ringChoices = RING_CHOICES;
  private readonly sounds = inject(CallSounds);
  protected readonly sampleRingLabel = $localize`:@@settings.voice.ring.sample:Probar el tono`;

  /** A ring chosen sounds once, as the voices do with «Probar» (7.4n7a). */
  protected chooseRing(style: RingStyle): void {
    this.settings.setRingStyle(style);
    this.sounds.sample(style);
  }

  /** «Probar el tono»: the one chosen, once; disabled but reachable where it cannot call. */
  protected sampleRing(): void {
    if (this.voice.recognitionUnsupported()) return;
    this.sounds.sample(this.settings.ringStyle());
  }
  protected readonly localeName = LOCALE_NAMES[this.locale];
  /** The robotic and joke voices of macOS, hidden until asked for, unless it is the tutor's. */
  protected readonly showAllVoices = signal(false);
  private readonly shownVoices = computed(() =>
    this.voice
      .voices()
      .filter(
        (voice) =>
          this.showAllVoices() ||
          !isNoveltyVoice(voice) ||
          voice.id === this.voice.tutorVoice()?.id,
      ),
  );
  protected readonly hiddenVoices = computed(
    () => this.voice.voices().length - this.shownVoices().length,
  );
  protected readonly voiceOptions = computed(() =>
    this.shownVoices().map((voice) => ({
      ...voice,
      region: voiceRegion(voice, this.locale),
      tryLabel: $localize`:@@settings.voice.tryLabel:Probar la voz ${voice.name}:nombre:`,
      stopLabel: $localize`:@@settings.voice.stopLabel:Parar la prueba de la voz ${voice.name}:nombre:`,
    })),
  );

  constructor() {
    // A voice being tried does not follow the student out of the settings (2.11)
    inject(DestroyRef).onDestroy(() => {
      if (this.voice.sampling()) this.voice.stop();
    });
  }

  private samples = 0;
  protected readonly sample = signal<Reaction | null>(null);

  protected setTheme(mode: ThemeMode): void {
    this.theme.setMode(mode);
  }

  protected setPalette(palette: ThemePalette): void {
    this.theme.setPalette(palette);
  }

  protected changePassword(): void {
    void this.password.open();
  }

  protected setLocale(locale: AppLocale): void {
    void this.language.setLocale(locale);
  }

  protected setVoice(on: boolean): void {
    // Silenced first: without the voice, the speech is unloaded
    if (!on) this.voice.stop();
    this.settings.setVoice(on);
  }

  protected chooseVoice(id: string): void {
    this.settings.setTutorVoice(id);
    void this.voice.sample(id);
  }

  /** «Probar», or «Parar» while that voice sounds. */
  protected tryVoice(id: string): void {
    if (this.voice.sampling() === id) this.voice.stop();
    else void this.voice.sample(id);
  }

  /**
   * «Reconocer la voz en este equipo». The button goes when it is done, so the focus moves to the
   * heading of the line, which now says where it transcribes.
   */
  protected async installRecognition(heading: HTMLElement): Promise<void> {
    await this.voice.installRecognition();
    heading.focus();
  }

  protected trySample(): void {
    this.sample.set({ id: crypto.randomUUID(), ...sampleReaction(this.samples++) });
  }
}
