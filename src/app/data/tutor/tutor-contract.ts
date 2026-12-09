/**
 * What the tutor is and answers, shared by the app, the scripted tutor and the Edge Function `tutor`
 * (2.6): the events of an answer, the catalog of reactions and how the server decides the hint level.
 * The Edge Function imports this file as it is, so it must not import anything: the Edge Runtime
 * resolves every import, also those of types, and only with their extension (D-042).
 */

export type HintLevel = 1 | 2 | 3;

/**
 * The header of a refusal of the tutor switched off (`exam`, the exam mode, D-150), so the app
 * shows it is off instead of an error.
 */
export const TUTOR_OFF_HEADER = 'X-Tutor-Off';

/** The most concrete hint: asking for another one stays there (2.6). */
export const MAX_HINT_LEVEL: HintLevel = 3;

export const TUTOR_TRIGGERS = ['question', 'hint', 'proactive'] as const;

export type TutorTrigger = (typeof TUTOR_TRIGGERS)[number];

export const EMOTIONS = ['joy', 'surprise', 'encouragement', 'celebration'] as const;

export type Emotion = (typeof EMOTIONS)[number];

export type Intensity = 1 | 2 | 3;

/**
 * The visual reactions the tutor can choose for an answer (1.8, D-035): each one has its own
 * choreography on screen. The emotion is the data the teacher analyses; the reaction is only how
 * it looks, so it is optional and falls back to the one of the emotion.
 */
export const REACTION_KINDS = [
  'hearts',
  'cheer',
  'party',
  'thinking',
  'lightbulb',
  'rocket',
  'fire',
  'applause',
  'mind-blown',
  'laugh',
  'wink',
  'secret',
  'seriously',
  'throw',
  'grumpy',
  'eyes',
  'empathy',
  'sleepy',
] as const;

export type ReactionKind = (typeof REACTION_KINDS)[number];

/** The jokes the tutor takes turns with when asked for the solution, in this order (2.5). */
export const ELUSION_REACTIONS: readonly ReactionKind[] = [
  'wink',
  'secret',
  'seriously',
  'throw',
  'grumpy',
];

/**
 * The joke for one more request of the solution in the attempt: each time a different one, a wink,
 * the monkeys, «seriously?», something thrown, then a mock anger, and again. The server chooses it
 * rather than the model, which repeats the same one; the scripted tutor too (2.5).
 */
export function elusionReaction(previous: readonly { readonly elusion: boolean }[]): ReactionKind {
  const elusions = previous.filter((turn) => turn.elusion).length;
  return ELUSION_REACTIONS[elusions % ELUSION_REACTIONS.length];
}

/**
 * When the tutor should choose each reaction: the real tutor gets this list in its prompt (2.6). The
 * jokes (wink to grumpy) are play acting with affection, open to any relaxed moment, never when the
 * student is frustrated (D-043, which widens D-036 and D-037).
 */
export const REACTION_USES: Record<ReactionKind, string> = {
  hearts: 'Warmth: the student understood something, or thanks the tutor.',
  cheer: 'Encouragement to start or to keep going.',
  party: 'Celebration: every test passes or the exercise is done.',
  thinking: 'A hint that makes the student think: a question back, a detail to look at.',
  lightbulb: 'An idea that switches on: the key of a hint.',
  rocket: 'A big step forward: much progress at once.',
  fire: 'On a roll: several good steps in a row.',
  applause: 'Good reasoning or a good question.',
  'mind-blown': 'Admiration: a brilliant idea or solution of the student.',
  laugh: 'Humour: the student made a joke, or something funny happened.',
  wink: 'A playful «nice try» or «I see what you did there»: a cheeky shortcut, a guess, a trick.',
  secret: '«My lips are sealed»: the student asks for the solution, or for something to keep.',
  seriously:
    'A mock «seriously?»: the same slip again, an odd idea, a joke of the student, or asking for the solution again.',
  throw:
    'Something thrown at the screen, playfully: a slip repeated once too often, a cheeky remark, insisting on the solution.',
  grumpy:
    'A mock anger, as play acting: a rebel semicolon, a slip the tutor «fights» with, insisting on the solution. It blows up only at intensity 3.',
  eyes: 'The tutor looks in on its own initiative, to see how it goes.',
  empathy: 'The student is stuck or frustrated: understanding before the help.',
  sleepy: 'A long time without activity: «are you still there?».',
};

/** The reaction of each emotion, when the tutor does not choose one. */
export const EMOTION_REACTIONS: Record<Emotion, ReactionKind> = {
  joy: 'hearts',
  surprise: 'mind-blown',
  encouragement: 'cheer',
  celebration: 'party',
};

/**
 * Turns of the tutor a user may ask for in a minute: it is what spends the quota and the money of
 * the provider. A student asks, reads and thinks, so a handful is plenty. A turn is counted before
 * the model is called (D-063), whatever comes of it; the data the model asks the app for come back
 * in the same turn. The general conversation counts with the same ones (D-138).
 */
export const TUTOR_CALLS_PER_MINUTE = 6;

/**
 * The data of the queries that come back (2.5e): room for the record of a student with many
 * exercises (7.4k4a), well below what would make the call expensive. A report carries them as they
 * went (7.4k5).
 */
export const MAX_RESULTS_LENGTH = 20_000;

/**
 * Turns of the tutor a user may ask for in a day (the last 24 hours): the free plans of the providers
 * limit the calls of the whole project in a day, so no student may spend the quota of the rest. A
 * long session of practice is far below it.
 */
export const TUTOR_CALLS_PER_DAY = 60;

/**
 * A call to one of the tools of the tutor (2.5e, `tutor-tools.ts`): its name and its arguments,
 * checked by the server against the contract before they reach the app.
 */
export interface ToolRequest {
  readonly name: string;
  readonly arguments: Readonly<Record<string, unknown>>;
  /**
   * What `showData` draws (7.4k4b, D-149): the result of its query in that answer, which the server
   * adds, never the model. Kept with the turn, so it draws the same after a reload.
   */
  readonly data?: unknown;
}

/** What a query gave, run by the app and sent back with the same request (2.5e, D-051). */
export interface ToolResult extends ToolRequest {
  /** The data of the query, or why it failed (`{ error }`). */
  readonly result: unknown;
}

/**
 * A turn of the general conversation as the app sends it when the student chose not to keep it in
 * their account (7.4k2, D-140): the server keeps nothing, and the model reads these turns as the
 * recent conversation, as data.
 */
export interface SessionTurn {
  readonly studentMessage: string;
  readonly transcript: string;
  /** Whether the student asked for the code of an exercise: the jokes take turns with it (2.5). */
  readonly elusion: boolean;
}

/**
 * The turns of the session the app sends at most, the latest: as many as the model sees of a
 * conversation kept in the account (2.5d).
 */
export const SESSION_TURNS = 10;

/** The longest answer of the tutor the app sends back in a turn of the session: far above any. */
export const MAX_SESSION_TRANSCRIPT_LENGTH = 6_000;

/**
 * Each answer arrives as `meta` → `delta`(s) → `done`. When the model needs data of the student
 * first, the answer is only `query`: the app runs those queries and asks again with their results
 * (2.5e).
 */
export type TutorEvent =
  | {
      readonly type: 'meta';
      readonly emotion: Emotion;
      readonly intensity: Intensity;
      readonly hintLevel: HintLevel;
      /** How the reaction looks; without it, the one of the emotion. */
      readonly reaction?: ReactionKind;
      /**
       * The student tried to get the solution: the chat offers the ways that do help, a hint or the
       * statement (D-044). Without it, false.
       */
      readonly elusion?: boolean;
      /**
       * What the tutor does with its tools (2.5e): the views at once, the rest with a button the
       * student presses. Without it, none.
       */
      readonly actions?: readonly ToolRequest[];
    }
  | { readonly type: 'delta'; readonly text: string }
  | { readonly type: 'query'; readonly calls: readonly ToolRequest[] }
  | {
      readonly type: 'done';
      readonly interactionId: string | null;
      /** The model chose not to intervene. */
      readonly silent: boolean;
      /**
       * What answered, for «Informar de un problema» (7.4k5, D-148): the version of the prompt and
       * the model. None when the tutor kept quiet, and none for an answer kept without its model.
       */
      readonly answeredBy?: AnsweredBy;
    };

/** The version of the prompt and the model that gave an answer (7.4k5). */
export interface AnsweredBy {
  readonly promptVersion: string;
  /** None for answers kept before the model was (2.5). */
  readonly model?: string;
}

/** What the level depends on: the earlier turns of the attempt, by kind, level and what was said. */
export interface LeveledTurn {
  readonly trigger: TutorTrigger;
  /** Null while the answer has not said it. */
  readonly hintLevel: HintLevel | null;
  /** What the student wrote; null for a hint or an intervention of the tutor. */
  readonly studentMessage: string | null;
}

/**
 * The level the help has reached: the highest of the hints so far, 0 before the first. An answer that
 * was not a hint counts once it went past level 1, which only being stuck does (2.5d).
 */
export function reachedHintLevel(previous: readonly LeveledTurn[]): HintLevel | 0 {
  return previous.reduce<HintLevel | 0>(
    (level, turn) =>
      turn.hintLevel !== null &&
      (turn.trigger === 'hint' || turn.hintLevel > 1) &&
      turn.hintLevel > level
        ? turn.hintLevel
        : level,
    0,
  );
}

/**
 * The level of the next answer, decided by the server (2.6): a hint raises it, up to 3; a question
 * or an intervention of the tutor is answered at the current one, at least 1. Saying again that they
 * are stuck («no sé», «no me acuerdo») raises it too, without waiting for «Pedir pista» (2.5d).
 */
export function answerHintLevel(
  kind: TutorTrigger,
  previous: readonly LeveledTurn[],
  message?: string,
): HintLevel {
  const reached = reachedHintLevel(previous);
  const current = Math.max(reached, 1);
  if (kind === 'hint') return Math.min(reached + 1, MAX_HINT_LEVEL) as HintLevel;
  if (kind === 'question' && stuckAgain(previous, message)) {
    return Math.min(current + 1, MAX_HINT_LEVEL) as HintLevel;
  }
  return current as HintLevel;
}

/** Opens and closes a block of code in an answer, as the chat shows it. */
const CODE_FENCE = '```';

/** A name a parameter can have: a plain identifier, no default value nor destructuring. */
const PARAMETER_NAME = /^[A-Za-z_$][\w$]*$/;

/** For the parameters the suggested names do not cover. */
const FALLBACK_PARAMETER_NAMES = 'abcdefgh';

/**
 * The empty skeleton of a function in a block of code (2.5d): its signature and its closing brace,
 * nothing inside. It is the only code the tutor gives, and the server writes it, never the model: with
 * the names the model suggests when they are plain identifiers, and letters for any missing.
 */
export function skeletonBlock(
  functionName: string,
  parameters: number,
  names: readonly string[] = [],
): string {
  const code = skeletonCode(functionName, skeletonParameters(parameters, names));
  return [`${CODE_FENCE}js`, code, CODE_FENCE].join('\n');
}

/**
 * The names of the parameters of the skeleton: those suggested that are plain identifiers, and
 * letters for any missing. They also go with «Insertar» (`insertSkeleton`, 2.5f).
 */
export function skeletonParameters(parameters: number, names: readonly string[] = []): string[] {
  const valid = names.filter((name) => PARAMETER_NAME.test(name));
  return Array.from(
    { length: parameters },
    (_, index) => valid[index] ?? FALLBACK_PARAMETER_NAMES[index],
  );
}

/** The empty function, as the block shows it and «Insertar» writes it in the editor (2.5f). */
export function skeletonCode(functionName: string, parameters: readonly string[]): string {
  return `function ${functionName}(${parameters.join(', ')}) {\n}`;
}

/** Whether a turn got more help than the level reached before it without a hint being asked. */
export function raisesHintLevel(turn: LeveledTurn, before: readonly LeveledTurn[]): boolean {
  return (
    turn.trigger !== 'hint' &&
    turn.hintLevel !== null &&
    turn.hintLevel > Math.max(reachedHintLevel(before), 1)
  );
}

/**
 * Ways of saying «I don't know», «I don't remember» or «I'm stuck» in the three languages of the
 * interface (D-033), compared in lower case and without accents. A bare «no se» needs an ending that
 * makes it «no sé» («no se como seguir»), as «no se ejecuta» is not being stuck.
 */
const STUCK_PATTERNS: readonly RegExp[] = [
  /\bno (?:lo |ho )?se(?= *(?:$|[.,;:!?)]|hacer|seguir|continuar|empezar|fer|(?:como|por donde|por on|que|nada|ni|com)\b))/,
  /\b(?:ni|no) idea\b/,
  /\bno (?:me |me'n |men )?(?:acuerdo|recuerdo|recordo)\b/,
  /\bno (?:lo |la |ho )?(?:entiendo|pillo|capto|entenc)\b/,
  /\b(?:atascad|bloquead|encallad|encallat|bloquejat)/,
  /\bsigo sin (?:saber|entender)/,
  /\b(?:do ?n'?t|do not|didn'?t) (?:know|remember|understand|get it)\b/,
  /\b(?:can'?t|cannot) remember\b/,
  /\bstuck\b/,
];

/** Whether the student says they do not know how to go on (2.5d). */
export function isStuckMessage(message: string | null | undefined): boolean {
  if (!message) return false;
  const text = message
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\u2018\u2019\u00b4`]/g, "'");
  return STUCK_PATTERNS.some((pattern) => pattern.test(text));
}

/**
 * The ways of asking the tutor to read or explain the statement, in the three languages (7.4n1,
 * D-157): a verb of reading or explaining and the word «statement». It is the question of the button
 * «Léeme el enunciado», and what a student would type too. «No entiendo el enunciado» is not one: it
 * has no verb, and it is being stuck.
 */
const READ_STATEMENT_VERB =
  /\b(?:leeme|leer|lee|lees|leas|expli[cq]\w*|read|explain\w*|llegeix\w*|llegir)\b/;
const STATEMENT_WORD = /\b(?:enunciado|enunciat|statement)\b/;

/** Whether the student asks to be read the statement and have it explained (7.4n1). */
export function asksToReadStatement(message: string | null | undefined): boolean {
  if (!message) return false;
  const text = message
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return READ_STATEMENT_VERB.test(text) && STATEMENT_WORD.test(text);
}

/** Stuck now and the last time they said something, past the interventions of the tutor. */
function stuckAgain(previous: readonly LeveledTurn[], message: string | undefined): boolean {
  const said = previous.filter((turn) => turn.trigger !== 'proactive').at(-1);
  return (
    isStuckMessage(message) && said?.trigger === 'question' && isStuckMessage(said.studentMessage)
  );
}
