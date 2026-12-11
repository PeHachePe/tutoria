import { CallSounds, type RingStyle } from '../../core/speech/call-sounds';
import { Component, computed, ErrorHandler, inject, signal } from '@angular/core';
import { MatButton, MatFabButton, MatIconButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import {
  MatCard,
  MatCardActions,
  MatCardContent,
  MatCardHeader,
  MatCardSubtitle,
  MatCardTitle,
} from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTab, MatTabGroup } from '@angular/material/tabs';
import { MatToolbar } from '@angular/material/toolbar';
import { MatTooltip } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { DemoRibbon } from '../demo-ribbon';
import { DemoTag } from '../../auth/login-page/demo-tag';
import { PUBLIC_DEMO_URL } from '../../core/public-demo';
import { APP_PATHS } from '../../core/app-paths';
import { PALETTE_OPTIONS, ThemeMode, ThemeService } from '../../core/theme-service';
import type { AttemptStatus } from '../../data/attempt';
import { DataError } from '../../data/data-error';
import type { Difficulty } from '../../data/exercise';
import type { Intensity, ReactionKind } from '../../data/tutor';
import type { RunResult } from '../../data/attempt';
import { Splitter } from '../../shared/splitter/splitter';
import { ShowcaseGuide } from './showcase-guide';
import type { SaveStatus } from '../../student/workspace/attempt-store';
import { RunResults } from '../../student/workspace/code-zone/run-results';
import { SaveIndicator } from '../../student/workspace/code-zone/save-indicator';
import { AudioNotice } from '../../student/workspace/tutor/audio-notice';
import { CallBar } from '../../student/workspace/tutor/call-bar';
import { CallSettingsMenu } from '../../student/workspace/tutor/call-settings-menu';
import { TutorBubble, type TutorBubbleState } from '../../student/workspace/tutor/tutor-bubble';
import type { CallState } from '../../student/workspace/voice-call';
import { TutorActions } from '../../student/workspace/tutor/tutor-actions';
import { SuggestedReplies } from '../../student/workspace/tutor/suggested-replies';
import { AnswerRating } from '../../shared/answer-rating/answer-rating';
import { ShownData } from '../../shared/shown-data/shown-data';
import { SAMPLE_REPLIES, TUTOR_DATA_SAMPLES } from './tutor-data-sample';
import { EXAM_MODE_SAMPLES } from './exam-mode-sample';
import { ExamModeNotice } from '../../student/exam-mode/exam-mode-notice';
import { TutorMessage } from '../../shared/tutor-message/tutor-message';
import type { TurnAction } from '../../student/workspace/tutor-store';
import { skeletonBlock } from '../../data/tutor';
import { CodeBlock } from '../../shared/code-block/code-block';
import { Brand } from '../../shared/brand/brand';
import { CodeEditor } from '../../shared/code-editor/code-editor';
import { DifficultyChip } from '../../shared/difficulty-chip/difficulty-chip';
import { EmptyState } from '../../shared/empty-state/empty-state';
import { CreateClassButton } from '../../teacher/teacher-guide/create-class-button';
import { LanguageMenu } from '../../shared/language-menu/language-menu';
import { LoadError } from '../../shared/load-error/load-error';
import { Mascot, MascotMood } from '../../shared/mascot/mascot';
import type { Reaction, ReactionMode } from '../../shared/reactions/reaction';
import { ReactionOverlay } from '../../shared/reactions/reaction-overlay';
import { LoadingSkeleton } from '../../shared/skeleton/loading-skeleton';
import { Skeleton } from '../../shared/skeleton/skeleton';
import { StatusChip } from '../../shared/status-chip/status-chip';
import { SettingsStore } from '../../student/settings/settings-store';
import { confirmAction } from '../../shared/confirm-dialog/confirm-dialog';
import { AttemptEvolution } from '../../teacher/attempt-detail/attempt-evolution';
import { AttemptNowCard } from '../../teacher/attempt-detail/attempt-now-card';
import { CommonFailure } from '../../teacher/live/common-failure';
import { type BarSegment, LiveBar } from '../../teacher/live/live-bar';
import { LiveChip, type LiveReason } from '../../teacher/live/live-reason';
import { LiveClass } from '../../teacher/live/live-class';
import { DeadlineReminder } from '../../teacher/blocks/deadline-reminder';
import { BlockTable } from '../../teacher/history/block-table';
import { HintChart } from '../../teacher/history/hint-chart';
import { StudentTable } from '../../teacher/history/student-table';
import { ProgressSummary } from '../../teacher/student-record/progress-summary';
import { StudentBlocks } from '../../teacher/student-record/student-blocks';
import { StudentChart } from '../../teacher/student-record/student-chart';
import { StudentPatterns } from '../../teacher/student-record/student-patterns';
import {
  nextRun,
  sampleRuns,
  SAMPLE_CLOCK,
  SAMPLE_EVOLUTION,
  SAMPLE_NOW,
  SAMPLE_NOW_SUMMARY,
  SAMPLE_SOLVED,
  SAMPLE_SOLVED_SUMMARY,
} from './attempt-detail-sample';
import {
  SAMPLE_DEADLINE,
  SAMPLE_HISTORY_BLOCKS,
  SAMPLE_HISTORY_STUDENTS,
  SAMPLE_PROGRESS,
} from './history-sample';
import { SAMPLE_OVERVIEW, SAMPLE_STRIP } from './live-class-sample';
import { ShowcaseDialog } from './showcase-dialog';
import { ShowcaseForm } from './showcase-form';
import { ShowcaseTable } from './showcase-table';
import { SAMPLE_STUDENT_GROUP, SAMPLE_STUDENT_ID } from './student-record-sample';

/** How long the sample download of the audio notice takes before failing (7.4m). */
const SAMPLE_INSTALL_MS = 2000;

/** Development-only page (/dev/ui) with the Material components and Tailwind pieces the app uses. */
@Component({
  selector: 'app-showcase-page',
  imports: [
    ExamModeNotice,
    ShowcaseGuide,
    CreateClassButton,
    RouterLink,
    MatToolbar,
    MatButton,
    MatFabButton,
    MatIconButton,
    MatIcon,
    MatTooltip,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    MatButtonToggleGroup,
    MatButtonToggle,
    MatCard,
    MatCardHeader,
    MatCardTitle,
    MatCardSubtitle,
    MatCardContent,
    MatCardActions,
    MatTabGroup,
    MatTab,
    MatProgressBar,
    MatProgressSpinner,
    MatSlideToggle,
    ShowcaseForm,
    ShowcaseTable,
    StatusChip,
    DifficultyChip,
    Brand,
    LanguageMenu,
    Mascot,
    ReactionOverlay,
    EmptyState,
    LoadError,
    LoadingSkeleton,
    Skeleton,
    CodeEditor,
    SaveIndicator,
    CodeBlock,
    TutorMessage,
    TutorActions,
    AnswerRating,
    ShownData,
    SuggestedReplies,
    AudioNotice,
    TutorBubble,
    CallBar,
    CallSettingsMenu,
    RunResults,
    Splitter,
    LiveBar,
    HintChart,
    BlockTable,
    StudentTable,
    ProgressSummary,
    StudentChart,
    StudentPatterns,
    StudentBlocks,
    DeadlineReminder,
    CommonFailure,
    LiveChip,
    DemoRibbon,
    DemoTag,
    LiveClass,
    AttemptEvolution,
    AttemptNowCard,
  ],
  templateUrl: './showcase-page.html',
})
export class ShowcasePage {
  /** The root leads to the home of the signed-in role, or to the login. */
  protected readonly homePath = APP_PATHS.root;
  protected readonly demoUrl = PUBLIC_DEMO_URL;
  protected readonly theme = inject(ThemeService);
  protected readonly palettes = PALETTE_OPTIONS;

  /** The card of a call in each state (6.1c). */
  protected readonly callSamples: readonly {
    readonly state: CallState;
    readonly name: string;
    readonly heard: string;
    readonly saying: string | null;
    readonly microphoneOpen: boolean;
  }[] = [
    { state: 'listening', name: 'Escucha', heard: '', saying: null, microphoneOpen: true },
    {
      state: 'hearing',
      name: 'Te oye',
      heard: '¿Por qué me da undefined la función cuando el bucle acaba?',
      saying: null,
      microphoneOpen: true,
    },
    { state: 'thinking', name: 'Piensa', heard: '', saying: null, microphoneOpen: false },
    {
      state: 'speaking',
      name: 'Habla',
      heard: '',
      saying: 'Fíjate en qué devuelve la función cuando el bucle termina.',
      microphoneOpen: false,
    },
    { state: 'standby', name: 'En espera', heard: '', saying: null, microphoneOpen: false },
  ];

  protected readonly classOverview = SAMPLE_OVERVIEW;
  protected readonly classStrip = SAMPLE_STRIP;
  protected readonly historyBlocks = SAMPLE_HISTORY_BLOCKS;
  /** What the tutor draws under an answer, and the replies it suggests (7.4k4b). */
  protected readonly tutorDataSamples = TUTOR_DATA_SAMPLES;

  /** «¿Te ha ayudado?» (7.4i4): the rating of an answer, which the thumb pressed again takes back. */
  protected readonly rating = signal<boolean | undefined>(undefined);
  protected readonly ratingLabel = computed(() =>
    this.rating() === undefined ? 'nada todavía' : this.rating() ? 'sí, le ha ayudado' : 'no',
  );
  protected readonly examModeSamples = EXAM_MODE_SAMPLES;
  protected readonly sampleReplies = SAMPLE_REPLIES;
  protected readonly pickedReply = signal<string | null>(null);
  protected readonly historyStudents = SAMPLE_HISTORY_STUDENTS;
  protected readonly deadlineSample = [SAMPLE_DEADLINE];
  protected readonly reminderSample = SAMPLE_DEADLINE;
  protected readonly progressSample = SAMPLE_PROGRESS;
  protected readonly studentGroup = SAMPLE_STUDENT_GROUP;
  protected readonly studentId = SAMPLE_STUDENT_ID;

  protected readonly barSample: readonly BarSegment[] = [
    { status: 'not_started', count: 3, names: 'Sin empezar: Iker, Lía y Max' },
    { status: 'in_progress', count: 8, names: 'En curso: Aya, Hugo y 6 más' },
    { status: 'tests_failed', count: 5, names: 'Con fallos: Noa, Pau y 3 más' },
    { status: 'passed', count: 4, names: 'Superado: Rut, Sam y 2 más' },
    { status: 'submitted', count: 4, names: 'Entregado: Teo, Uxue y 2 más' },
  ];
  protected readonly chipSamples: readonly LiveReason[] = [
    { kind: 'called', reason: 'failing', since: 0 },
    { kind: 'hints_exhausted', since: 0 },
    { kind: 'hint_rush', hints: 3, since: 0 },
    { kind: 'away' },
    { kind: 'paste_submit', chars: 400, runs: 0 },
    { kind: 'breakthrough', failures: 5 },
  ];
  protected readonly sampleNow = SAMPLE_NOW;
  protected readonly sampleNowSummary = SAMPLE_NOW_SUMMARY;
  protected readonly sampleSolved = SAMPLE_SOLVED;
  protected readonly sampleSolvedSummary = SAMPLE_SOLVED_SUMMARY;
  protected readonly sampleClock = SAMPLE_CLOCK;
  /** What arrives after this grows: the runs added with «Añadir una ejecución». */
  protected readonly evolutionSince = SAMPLE_EVOLUTION[SAMPLE_EVOLUTION.length - 1].at;
  private readonly evolutionItems = signal(SAMPLE_EVOLUTION);
  protected readonly evolution = computed(() => sampleRuns(this.evolutionItems()));
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly errors = inject(ErrorHandler);
  protected readonly settings = inject(SettingsStore);
  /** The sounds of a call, to hear them (7.4n7a). */
  protected readonly sounds = inject(CallSounds);
  /** The rings to choose from, by ear (7.4n7a). */
  protected readonly ringSamples: readonly { style: RingStyle; name: string }[] = [
    { style: 'trill', name: 'Trino' },
    { style: 'bells', name: 'Campanitas' },
    { style: 'drops', name: 'Gotas' },
    { style: 'melody', name: 'Melodía' },
  ];
  /** An answer while the voice says its second sentence, highlighted (7.4n7a). */
  protected readonly spokenSample = {
    text: 'Vas bien. Fíjate en qué devuelve `sum` cuando la lista está **vacía**. ¿Lo pruebas?',
    said: ['Vas bien.', 'Fíjate en qué devuelve sum cuando la lista está vacía.'],
  };

  protected readonly modes: { value: ThemeMode; label: string; icon: string }[] = [
    { value: 'light', label: 'Claro', icon: 'light_mode' },
    { value: 'dark', label: 'Oscuro', icon: 'dark_mode' },
    { value: 'system', label: 'Sistema', icon: 'contrast' },
  ];

  protected readonly colorRoles = [
    { name: 'primary', classes: 'bg-primary text-on-primary' },
    { name: 'primary-container', classes: 'bg-primary-container text-on-primary-container' },
    { name: 'secondary', classes: 'bg-secondary text-on-secondary' },
    { name: 'secondary-container', classes: 'bg-secondary-container text-on-secondary-container' },
    { name: 'tertiary', classes: 'bg-tertiary text-on-tertiary' },
    { name: 'tertiary-container', classes: 'bg-tertiary-container text-on-tertiary-container' },
    { name: 'error', classes: 'bg-error text-on-error' },
    { name: 'error-container', classes: 'bg-error-container text-on-error-container' },
    { name: 'success', classes: 'bg-success text-on-success' },
    { name: 'success-container', classes: 'bg-success-container text-on-success-container' },
    { name: 'warning', classes: 'bg-warning text-on-warning' },
    { name: 'warning-container', classes: 'bg-warning-container text-on-warning-container' },
    { name: 'info', classes: 'bg-info text-on-info' },
    { name: 'info-container', classes: 'bg-info-container text-on-info-container' },
    { name: 'canvas', classes: 'bg-canvas text-on-surface border border-outline-variant' },
    { name: 'panel', classes: 'bg-panel text-on-surface border border-outline-variant' },
  ];

  protected readonly typeScale = [
    { name: 'headline-medium', classes: 'text-headline-medium' },
    { name: 'headline-small', classes: 'text-headline-small' },
    { name: 'title-large', classes: 'text-title-large' },
    { name: 'title-medium', classes: 'text-title-medium' },
    { name: 'body-large', classes: 'text-body-large' },
    { name: 'body-medium', classes: 'text-body-medium' },
    { name: 'body-small', classes: 'text-body-small text-on-surface-variant' },
    { name: 'label-large', classes: 'text-label-large' },
    { name: 'eyebrow', classes: 'eyebrow' },
  ];

  /** Lines of the scroll-shadows example: more than its height, so it scrolls. */
  protected readonly scrollLines = [1, 2, 3, 4, 5, 6, 7, 8];
  /** The foot of a page with the teacher's mascot and without it, for `above-mascot-*` (7.4o). */
  protected readonly mascotRooms = [
    { label: 'Con la mascota del docente', value: '4rem' },
    { label: 'Sin mascota', value: null },
  ];
  protected readonly sampleCode = [
    '// Suma de los elementos de un vector',
    'function sum(numbers) {',
    '  let total = 0;',
    '  for (const n of numbers) {',
    '    total += n; // acumulador',
    '  }',
    '  return total;',
    '}',
    '',
    "const empty = sum([]) === 0 ? 'sí' : 'no';",
  ].join('\n');
  protected readonly saveStatuses: readonly SaveStatus[] = ['saving', 'saved', 'error', 'too_long'];
  /** The empty skeleton the tutor may give a stuck student (2.5d), alone and in an answer. */
  protected readonly skeletonSample = 'function sum(numbers) {\n}';
  /** What the tutor did with its tools, in every state (2.5e). */
  protected readonly queriedSample = ['getMyProgress', 'searchExercises'];
  /** A download of the language pack that takes a while and fails, to see both states (7.4m). */
  protected readonly failingInstall = (): Promise<boolean> =>
    new Promise((resolve) => setTimeout(() => resolve(false), SAMPLE_INSTALL_MS));
  protected readonly actionSamples: readonly TurnAction[] = [
    { call: { name: 'highlightLines', arguments: { lines: [{ line: 3 }] } }, status: 'done' },
    {
      call: { name: 'updateSettings', arguments: { theme: 'dark' } },
      status: 'done',
      result: { changed: { theme: 'dark' }, previous: { theme: 'light' } },
    },
    { call: { name: 'openExercise', arguments: { exercise: 'next' } }, status: 'pending' },
    { call: { name: 'updateSettings', arguments: { language: 'en' } }, status: 'pending' },
    { call: { name: 'navigate', arguments: { to: 'settings' } }, status: 'failed' },
    { call: { name: 'navigate', arguments: { to: 'data' } }, status: 'past' },
  ];
  protected readonly tutorSample = [
    'Sin prisa, vamos paso a paso. Así empieza la función que pide el enunciado, todavía vacía:',
    skeletonBlock('sum', 1, ['numbers']),
    'Entre las llaves irá tu código: mira la línea 3 y piensa qué tiene que devolver con `[1, 2, 3]`.',
  ].join('\n');

  /** The results panel of the workspace (step 1.5) in its cases, with exercise 3. */
  protected readonly runSamples: readonly { title: string; result: RunResult }[] = [
    {
      title: 'Con fallos: valor, error, tiempo agotado y consola',
      result: {
        status: 'tests_failed',
        loadLogs: { lines: ['sum([1, 2]) → 3'], truncated: false },
        results: [
          {
            testId: 's1',
            passed: true,
            timeout: false,
            input: [[1, 2, 3]],
            expected: 6,
            actual: 6,
          },
          {
            testId: 's2',
            passed: false,
            timeout: false,
            input: [[]],
            expected: 0,
            actual: NaN,
            logs: { lines: ['total: undefined', 'n: undefined'], truncated: false },
          },
          {
            testId: 's3',
            passed: false,
            timeout: false,
            input: [[5]],
            expected: 5,
            error: "TypeError: Cannot read properties of undefined (reading 'length')",
          },
          {
            testId: 's4',
            passed: false,
            timeout: true,
            input: [[-2, 2, 10]],
            expected: 10,
            logs: { lines: ['i = 0', 'i = 0', 'i = 0'], truncated: true },
          },
          { testId: 's5', passed: false, timeout: true },
        ],
      },
    },
    {
      title: 'Todas superadas',
      result: {
        status: 'passed',
        results: [
          {
            testId: 'p1',
            passed: true,
            timeout: false,
            input: [[1, 2, 3]],
            expected: 6,
            actual: 6,
          },
          { testId: 'p2', passed: true, timeout: false, input: [[]], expected: 0, actual: 0 },
          { testId: 'p3', passed: true, timeout: false },
        ],
      },
    },
    {
      title: 'Sin la función',
      result: {
        status: 'tests_failed',
        results: [{ testId: 'm1', passed: false, timeout: false }],
        loadError: { kind: 'missing_function' },
      },
    },
  ];

  protected readonly splitShare = signal(45);

  protected readonly statuses: readonly AttemptStatus[] = [
    'not_started',
    'in_progress',
    'tests_failed',
    'passed',
    'submitted',
  ];
  protected readonly difficulties: readonly Difficulty[] = [
    'initial',
    'medium',
    'advanced',
    'extension',
  ];

  protected readonly mascotMoods: { value: MascotMood; label: string }[] = [
    { value: 'idle', label: 'Reposo' },
    { value: 'chat', label: 'Chat abierto' },
    { value: 'thinking', label: 'Pensando' },
    { value: 'speaking', label: 'Hablando' },
    { value: 'joy', label: 'Alegría' },
  ];
  protected readonly mascotMood = signal<MascotMood>('idle');
  protected readonly mascotHeadset = signal(true);
  protected readonly mascotBowTie = signal(true);

  protected readonly reactionKinds: { value: ReactionKind; label: string; icon: string }[] = [
    { value: 'hearts', label: 'Corazones', icon: 'favorite' },
    { value: 'cheer', label: 'Ánimo', icon: 'thumb_up' },
    { value: 'party', label: 'Fiesta', icon: 'celebration' },
    { value: 'thinking', label: 'Pensando', icon: 'psychology_alt' },
    { value: 'lightbulb', label: 'Bombilla', icon: 'lightbulb' },
    { value: 'rocket', label: 'Cohete', icon: 'rocket_launch' },
    { value: 'fire', label: 'Fuego', icon: 'local_fire_department' },
    { value: 'applause', label: 'Aplausos', icon: 'cheer' },
    { value: 'mind-blown', label: 'Mente explotando', icon: 'psychology' },
    { value: 'laugh', label: 'Risas', icon: 'sentiment_excited' },
    { value: 'wink', label: 'Guiño', icon: 'sentiment_satisfied' },
    { value: 'secret', label: 'Secreto', icon: 'visibility_off' },
    { value: 'seriously', label: '¿En serio?', icon: 'sentiment_neutral' },
    { value: 'throw', label: 'Lanzamiento', icon: 'sports_baseball' },
    { value: 'grumpy', label: 'Enfado de broma', icon: 'sentiment_frustrated' },
    { value: 'eyes', label: 'Ojos vigilantes', icon: 'visibility' },
    { value: 'empathy', label: 'Empatía', icon: 'volunteer_activism' },
    { value: 'sleepy', label: 'Sueño', icon: 'bedtime' },
  ];
  protected readonly intensities: Intensity[] = [1, 2, 3];
  protected readonly reactionModes: { value: ReactionMode; label: string }[] = [
    { value: 'full', label: 'Completas' },
    { value: 'reduced', label: 'Reducidas' },
    { value: 'off', label: 'Desactivadas' },
  ];
  protected readonly reactionIntensity = signal<Intensity>(3);
  /** Each button plays a new reaction, even the same emotion again. */
  protected readonly reaction = signal<Reaction | null>(null);
  protected readonly mascotReaction = computed(() =>
    this.settings.reactions() === 'off' ? null : this.reaction(),
  );

  /** The gallery keeps the rating as the chat does: pressing the chosen thumb takes it back. */
  protected rate(helpful: boolean | null): void {
    this.rating.set(helpful ?? undefined);
  }

  protected react(kind: ReactionKind): void {
    this.reaction.set({ id: crypto.randomUUID(), kind, intensity: this.reactionIntensity() });
  }

  /** The tutor stepping in to help (6.2d): small, even at the top intensity. */
  protected reactAsHelp(): void {
    this.reaction.set({ id: crypto.randomUUID(), kind: 'eyes', intensity: 3, reduced: true });
  }

  /** The bubble of the folded tutor in each of its states (6.2d), and the welcome of the mascot (7.4k). */
  protected readonly bubbleSamples: {
    readonly name: string;
    readonly state: TutorBubbleState;
    readonly text: string;
  }[] = [
    { name: 'Pensando', state: 'thinking', text: '' },
    {
      name: 'Respuesta',
      state: 'answer',
      text: 'Fíjate en qué devuelve `fizzBuzz(0)`: ¿cuántas vueltas da tu bucle cuando `n` vale 0? Prueba a recorrerlo a mano.\n\n```js\nfor (let i = 1; i <= n; i++) {}\n```',
    },
    { name: 'Error', state: 'error', text: '' },
    {
      name: 'Bienvenida de la mascota',
      state: 'answer',
      text: '¿Te ayudo a elegir ejercicio?',
    },
  ];

  protected readonly dialogResult = signal<string | undefined>(undefined);

  /** The question before what cannot be undone (4.3), as the exercise bank asks it. */
  protected async openConfirm(): Promise<void> {
    const confirmed = await confirmAction(this.dialog, {
      title: '¿Borrar «Año bisiesto»?',
      text: 'Nadie lo ha empezado todavía. No se puede deshacer.',
      confirm: 'Borrar',
    });
    this.dialogResult.set(confirmed ? 'Ejercicio borrado' : 'Borrado cancelado');
  }

  protected async openDialog(): Promise<void> {
    const confirmed = await firstValueFrom(this.dialog.open(ShowcaseDialog).afterClosed());
    this.dialogResult.set(confirmed ? 'Ejercicio entregado' : 'Entrega cancelada');
  }

  private readonly loadingKey = signal(0);
  /**
   * A list of one loading keyed by its number: a new key creates the skeleton again, to replay its
   * wait. Tracked by a field, as by identity Angular takes the re-creation for a mistake (NG0956).
   */
  protected readonly loadings = computed(() => [{ id: this.loadingKey() }]);
  protected readonly sampleError = new DataError('network');
  protected readonly retries = signal(0);

  protected addRun(): void {
    this.evolutionItems.update((items) => [...items, nextRun(items)]);
  }

  protected replayLoading(): void {
    this.loadingKey.update((key) => key + 1);
  }

  protected showSnackBar(): void {
    this.snackBar.open('Código guardado', 'Cerrar', { duration: 4000 });
  }

  /** An error nobody catches, as the app's error handler hears it (7.2a). */
  protected raiseError(): void {
    this.errors.handleError(new Error('Error provocado desde el muestrario'));
  }
}
