import { inject } from '@angular/core';
import { Router } from '@angular/router';

import { AuthStore } from '../../auth/auth-store';
import { APP_PATHS, STUDENT_PARAMS } from '../../core/app-paths';
import { LanguageService } from '../../core/i18n/language-service';
import type { RingStyle } from '../../core/speech/call-sounds';
import type { SpeechRate } from '../../core/speech/speech-service';
import { type ThemePalette, ThemeService } from '../../core/theme-service';
import { type AppTool, appTool, ToolError } from '../../core/tools/app-tool';
import { ExerciseService } from '../../data/exercise-service';
import { exerciseText } from '../../data/localized-text';
import { type StudentPage, TUTOR_TOOL } from '../../data/tutor/tutor-tools';
import { SettingsStore } from '../settings/settings-store';
import { ofSubject, pickAssigned, progressSummary, searchAssigned } from './assigned-queries';

/** Every setting a tool can change (2.5e, 7.4l), by the names of the contract. */
export interface StudentSettings {
  readonly theme: 'light' | 'dark' | 'system';
  readonly palette: ThemePalette;
  readonly language: 'es' | 'en' | 'ca';
  readonly reactions: 'full' | 'reduced' | 'off';
  readonly animatedEmojis: boolean;
  readonly proactive: boolean;
  readonly mascotHeadset: boolean;
  readonly mascotBowTie: boolean;
  readonly mascotBoneCursor: boolean;
  readonly speechRate: SpeechRate;
  readonly readAloud: boolean;
  readonly ringStyle: RingStyle;
  readonly controlInterrupts: boolean;
}

/**
 * What `getSettings` reads besides (7.4l): turning the voice on asks the browser for it and,
 * interrupting by speaking, the microphone of the call (voiceStart, VoiceCall); hiding the mascot or
 * not keeping its conversation is the student's choice. So only the student changes them.
 */
export interface ReadOnlySettings {
  readonly voice: boolean;
  readonly interruptBySpeaking: boolean;
  readonly mascotEverywhere: boolean;
  readonly mascotHistory: boolean;
}

/** What `updateSettings` did: the settings it changed and how they were, to undo it. */
export interface SettingsChange {
  readonly changed: Partial<StudentSettings>;
  readonly previous: Partial<StudentSettings>;
}

/**
 * The tools of the student's area (2.5e), provided by its route: the queries of their exercises and
 * settings, opening an exercise, going to another page and changing the settings. Open to WebMCP as
 * the contract says; none of them touches the code (D-047).
 */
/** Where each page of the area the tutor goes to is (7.4k2). */
const STUDENT_PAGE_PATHS: Readonly<Record<StudentPage, string>> = {
  catalog: APP_PATHS.student.catalog,
  settings: APP_PATHS.student.settings,
  data: APP_PATHS.student.data,
};

/** The page of the area at a URL of the app, without its query; none if the tutor cannot go there. */
export function studentPageAt(url: string): StudentPage | undefined {
  const path = url.split(/[?#]/)[0];
  return (Object.keys(STUDENT_PAGE_PATHS) as StudentPage[]).find(
    (page) => STUDENT_PAGE_PATHS[page] === path,
  );
}

export function studentTools(): AppTool[] {
  const exercises = inject(ExerciseService);
  const userId = inject(AuthStore).userId;
  const locale = inject(LanguageService).locale;
  const router = inject(Router);
  const settings = studentSettings();

  const assigned = () => {
    const id = userId();
    if (!id) throw new ToolError('The student is not signed in');
    return exercises.listAssigned(id);
  };

  return [
    appTool(TUTOR_TOOL.getMyProgress, async ({ subject }) =>
      progressSummary(await assigned(), locale, subject),
    ),
    appTool(TUTOR_TOOL.searchExercises, async (filters) => ({
      exercises: searchAssigned(await assigned(), filters, locale),
    })),
    appTool(TUTOR_TOOL.getSettings, () => settings.read()),
    appTool(TUTOR_TOOL.openExercise, async ({ exercise, text, difficulty, subject, attempt }) => {
      if (exercise === undefined && text === undefined && !difficulty && !subject) {
        throw new ToolError('Say which exercise to open');
      }
      const pool = subject ? await ofNamedSubject(subject) : await assigned();
      const entry = pickAssigned(pool, { exercise, text, difficulty }, locale);
      if (!entry) {
        // Not a failure of the tool: nothing the student has matches, which the chat says (7.4i5)
        const asked = [exercise, text, difficulty].filter(Boolean).join(', ');
        return { opened: null, reason: `No assigned exercise matches «${asked}»` };
      }
      await router.navigate([APP_PATHS.student.exercise(entry.assignmentId)], {
        queryParams: attempt ? { [STUDENT_PARAMS.attempt]: attempt } : {},
      });
      return { opened: exerciseText(entry.exercise, locale).title };
    }),
    appTool(TUTOR_TOOL.navigate, async ({ to, subject }) => {
      if (to !== 'catalog') {
        await router.navigateByUrl(STUDENT_PAGE_PATHS[to]);
        return { opened: to };
      }
      const group = subject ? await groupOf(subject) : undefined;
      await router.navigate([APP_PATHS.student.catalog], {
        queryParams: group ? { [STUDENT_PARAMS.group]: group } : {},
      });
      return { opened: to };
    }),
    appTool(TUTOR_TOOL.updateSettings, (changes) => settings.apply(changes)),
  ];

  /** The exercises of the subject named, which the student must have. */
  async function ofNamedSubject(subject: string) {
    const entries = ofSubject(await assigned(), subject, locale);
    if (!entries.length) throw new ToolError(`The student has no subject called «${subject}»`);
    return entries;
  }

  /** The group of the subject named, for the tab of the catalog. */
  async function groupOf(subject: string): Promise<string> {
    return (await ofNamedSubject(subject))[0].group.id;
  }
}

/**
 * Reads and changes the settings of the student by the names of the contract: the colour mode and
 * the palette (ThemeService), the language (LanguageService, which reloads the page) and the rest (SettingsStore).
 */
export function studentSettings() {
  const theme = inject(ThemeService);
  const language = inject(LanguageService);
  const store = inject(SettingsStore);

  const changeable = (): StudentSettings => ({
    theme: theme.mode(),
    palette: theme.palette(),
    language: language.locale,
    reactions: store.reactions(),
    animatedEmojis: store.reactionEmojis(),
    proactive: store.proactive(),
    mascotHeadset: store.mascotHeadset(),
    mascotBowTie: store.mascotBowTie(),
    mascotBoneCursor: store.mascotBoneCursor(),
    speechRate: store.speechRate(),
    readAloud: store.readAloud(),
    ringStyle: store.ringStyle(),
    controlInterrupts: store.controlInterrupts(),
  });

  const read = (): StudentSettings & ReadOnlySettings => ({
    ...changeable(),
    voice: store.voice(),
    interruptBySpeaking: store.interruptBySpeaking(),
    mascotEverywhere: store.mascotEverywhere(),
    mascotHistory: store.mascotHistory(),
  });

  const setters: { [Key in keyof StudentSettings]: (value: StudentSettings[Key]) => void } = {
    theme: (mode) => theme.setMode(mode),
    palette: (palette) => theme.setPalette(palette),
    language: (locale) => void language.setLocale(locale),
    reactions: (mode) => store.setReactions(mode),
    animatedEmojis: (on) => store.setReactionEmojis(on),
    proactive: (on) => store.setProactive(on),
    mascotHeadset: (on) => store.setMascotHeadset(on),
    mascotBowTie: (on) => store.setMascotBowTie(on),
    mascotBoneCursor: (on) => store.setMascotBoneCursor(on),
    speechRate: (rate) => store.setSpeechRate(rate),
    readAloud: (on) => store.setReadAloud(on),
    ringStyle: (style) => store.setRingStyle(style),
    controlInterrupts: (on) => store.setControlInterrupts(on),
  };

  /** Changes what differs; the language last, because it reloads the page. */
  const apply = (changes: Partial<StudentSettings>): SettingsChange => {
    const before = changeable();
    const keys = (Object.keys(changes) as (keyof StudentSettings)[])
      .filter((key) => changes[key] !== undefined && changes[key] !== before[key])
      .sort((a, b) => Number(a === 'language') - Number(b === 'language'));
    const changed: Record<string, unknown> = {};
    const previous: Record<string, unknown> = {};
    for (const key of keys) {
      changed[key] = changes[key];
      previous[key] = before[key];
      (setters[key] as (value: unknown) => void)(changes[key]);
    }
    return { changed, previous } as SettingsChange;
  };

  return { read, apply };
}
