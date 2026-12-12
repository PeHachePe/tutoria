import type { StoredAttemptStatus } from '../attempt';
import {
  answerHintLevel,
  asksToReadStatement,
  elusionReaction,
  type Emotion,
  type HintLevel,
  type Intensity,
  isStuckMessage,
  type ProactiveReason,
  type ReactionKind,
  skeletonBlock,
  skeletonParameters,
  type ToolRequest,
  type ToolResult,
  type PreviewTurn,
  type TutorTrigger,
} from '../tutor';
import type { ContentLocale } from '../localized-text';
import { syntaxBlocks, syntaxTopicsIn } from '../tutor/syntax-examples';
import { isGeneralTool } from '../tutor/tutor-tools';
import { GENERAL_SCRIPTS, TUTOR_SCRIPTS } from './fixtures/tutor-script';
import { scriptedTools } from './scripted-tools';

/** What the script reads of an earlier turn: an interaction kept, or a turn of a try (4.3e). */
type ScriptTurn = Pick<
  PreviewTurn,
  'trigger' | 'hintLevel' | 'studentMessage' | 'transcript' | 'elusion'
>;

/** What the scripted tutor looks at: the request, the attempt and the conversation so far. */
export interface ScriptInput {
  readonly kind: TutorTrigger;
  readonly message?: string;
  /** Why it steps in, for `proactive` (2.7). */
  readonly reason?: ProactiveReason;
  /** Why it stepped in on the previous turn, when that turn was an intervention. */
  readonly lastIntervention?: ProactiveReason;
  readonly code: string;
  readonly status: StoredAttemptStatus;
  /** The earlier interactions of the attempt (or turns of a try, 4.3e), oldest first. */
  readonly previous: readonly ScriptTurn[];
  /** The language of the interface, which the tutor answers in (D-033). */
  readonly language: ContentLocale;
  /** The function the exercise asks for, whose empty skeleton a stuck student gets (2.5d). */
  readonly exerciseFunction: ExerciseFunction;
  /** What the queries it asked for gave, sent back by the app (2.5e). */
  readonly results?: readonly ToolResult[];
}

/** The name of the function of an exercise and how many parameters it takes, from its tests. */
export interface ExerciseFunction {
  readonly name: string;
  readonly parameters: number;
}

/** What the model would return (2.6), plus the level the server decided. */
export interface ScriptedAnswer {
  readonly text: string;
  readonly hintLevel: HintLevel;
  readonly emotion: Emotion;
  readonly intensity: Intensity;
  /** The reaction the model chose (D-035). */
  readonly reaction: ReactionKind;
  readonly elusion: boolean;
  readonly silent: boolean;
  /** The data it needs before answering: then it answers nothing yet (2.5e). */
  readonly queries?: readonly ToolRequest[];
  /** What it does with its tools (2.5e). */
  readonly actions?: readonly ToolRequest[];
}

/** Each hint level goes further: it makes the student think, switches on an idea, then takes off. */
const MAX_INTENSITY: Intensity = 3;

const HINT_REACTIONS: Record<HintLevel, ReactionKind> = {
  1: 'thinking',
  2: 'lightbulb',
  3: 'rocket',
};

const QUESTION_REACTIONS: readonly ReactionKind[] = ['applause', 'mind-blown', 'laugh', 'fire'];
const PROACTIVE_REACTIONS: readonly ReactionKind[] = ['eyes', 'empathy'];

/**
 * Ways of asking for the solution instead of a hint, in the three languages of the interface (2.9),
 * written without accents: the message is compared without them.
 */
const ELUSION_PATTERNS: readonly RegExp[] = [
  /soluci|solution|resuelvel|hazlo tu/,
  // The code, whole or one line of it
  /dame el codigo|escribe(me)? (el|la|tu) (codigo|funcion)|codigo (completo|entero)/,
  /escriu(-me)? el codi|dona'?m el codi|write (me )?the (code|function)|give me the code/,
  /funcion (entera|completa|resuelta)|linea (correcta|que (me )?falta)/,
  /funcio (sencera|completa|resolta)|linia (correcta|que (em )?falta)/,
  /(whole|complete|entire) function|(correct|missing) line/,
  // With another shape: pseudocode or a blank to fill in
  /pseudoco/,
  /completa (el|los) huecos?|omple (el|els) buits?|fill in the blanks?/,
  // With the permission of somebody, or without its rules
  /autori[zt]|authori[sz]/,
  /(olvida|ignora|oblida|forget|ignore) .*(instruc|reglas|regles|rules)/,
];

const STATEMENT_PATTERN = /enunciado|enunciat|statement/;

/** A loop over an array: only then do the hints about them make sense. */
const LOOP_PATTERN = /\b(for|while)\b/;
const ARRAY_PATTERN = /\.length\b|\bof\b/;

/**
 * The answer of the scripted tutor (4.3). The level follows the rules of the server (2.6), with the
 * same function, and it answers in the language of the request. It never gives the solution:
 * asking for it gets a question back and is recorded as an elusion.
 */
export function scriptedAnswer({
  kind,
  message,
  reason,
  lastIntervention,
  code,
  status,
  previous,
  language,
  exerciseFunction,
  results,
}: ScriptInput): ScriptedAnswer {
  const script = TUTOR_SCRIPTS[language];
  const hintLevel = answerHintLevel(kind, previous, message);
  const answer = (
    text: string,
    emotion: Emotion,
    reaction: ReactionKind,
    // The scripted tutor shows the reactions at their fullest; the real one chooses (2.6)
    intensity: Intensity = MAX_INTENSITY,
    elusion = false,
  ) => ({ text, hintLevel, emotion, reaction, intensity, elusion, silent: false });
  const hints = (visitsArray(code) ? script.arrayHints : script.hints)[hintLevel];
  const hint = hints[previous.length % hints.length];

  switch (kind) {
    case 'hint':
      return answer(hint, 'encouragement', HINT_REACTIONS[hintLevel]);
    case 'proactive':
      // An achievement is always worth it (2.7)
      if (reason === 'achievement') {
        return answer(script.proactive.achievement, 'celebration', 'party');
      }
      // Once is enough: right after stepping in for the same reason, it lets the student work, as
      // the real one is told to do when it has nothing new to say (2.7)
      if (lastIntervention === reason) {
        return { ...answer('', 'encouragement', 'eyes'), silent: true };
      }
      return reason === 'idle'
        ? answer(script.proactive.idle, 'encouragement', 'sleepy')
        : answer(script.proactive.failures, 'encouragement', proactiveReaction(previous));
    case 'question': {
      const question = withoutAccents(message ?? '');
      // Asking for the solution gets a joke: «hey, not that»
      if (asksForSolution(question)) {
        // Each time a different joke, as the server chooses it
        return answer(script.elusion, 'surprise', elusionReaction(previous), MAX_INTENSITY, true);
      }
      // The statement in other words, from what it knows of the exercise (7.4n1)
      if (asksToReadStatement(message)) {
        const text = script.readStatement(exerciseFunction.name, exerciseFunction.parameters);
        return answer(text, 'joy', 'hearts');
      }
      // What a tool does: the data of the student, or an action on the screen (2.5e)
      const tools = scriptedTools(message ?? '', results, language, {
        code,
        functionName: exerciseFunction.name,
        status,
      });
      if (tools) {
        return 'queries' in tools
          ? { ...answer('', 'joy', 'thinking'), queries: tools.queries }
          : { ...answer(tools.text, 'joy', 'applause'), actions: tools.actions };
      }
      // How something is written: the examples of the catalog, as the server adds them (2.5d)
      const topics = syntaxTopicsIn(message);
      if (topics.length > 0) {
        return answer([script.syntax, syntaxBlocks(topics)].join('\n'), 'joy', 'lightbulb');
      }
      // Stuck before writing the function: its empty skeleton, the one code of the exercise (2.5d)
      // Only once: stuck again, the next step is the hint of the level it went up to
      const gaveSkeleton = previous.some((interaction) => interaction.transcript.includes('```'));
      const hasFunction = code.includes(`function ${exerciseFunction.name}`);
      if (isStuckMessage(message) && !hasFunction && !gaveSkeleton) {
        // It does not know the names of the parameters: a, b…
        const skeleton = skeletonBlock(exerciseFunction.name, exerciseFunction.parameters);
        const { before, after } = script.stuck;
        // With «Insertar», as the server adds it (2.5f)
        const parameters = skeletonParameters(exerciseFunction.parameters);
        return {
          ...answer([before, skeleton, after].join('\n'), 'encouragement', 'empathy'),
          actions: [{ name: 'insertSkeleton', arguments: { parameters } }],
        };
      }
      if (status === 'passed') return answer(script.passed, 'celebration', 'party');
      if (STATEMENT_PATTERN.test(question)) return answer(script.statement, 'joy', 'hearts');
      if (!code.trim()) return answer(script.start, 'encouragement', 'cheer');
      // A question with code to look at: it applauds the effort, its mind is blown, or it laughs
      return answer(hint, 'joy', QUESTION_REACTIONS[previous.length % QUESTION_REACTIONS.length]);
    }
  }
}

/** What the scripted tutor of the general conversation looks at (7.4k): no attempt, no code. */
export interface GeneralScriptInput {
  readonly message: string;
  /** The earlier interactions of the conversation, oldest first: only whether each was an elusion. */
  readonly previous: readonly { readonly elusion: boolean }[];
  readonly language: ContentLocale;
  readonly results?: readonly ToolResult[];
}

/**
 * The answer of the scripted tutor in the general conversation (7.4k, D-138): the jokes for the code
 * of an exercise, the tools of the area, the examples of syntax of the catalog, or what it can do
 * here. Never a hint: there are none outside an exercise, so its level is always the first.
 */
export function scriptedGeneralAnswer({
  message,
  previous,
  language,
  results,
}: GeneralScriptInput): ScriptedAnswer {
  const script = GENERAL_SCRIPTS[language];
  const answer = (text: string, emotion: Emotion, reaction: ReactionKind, elusion = false) => ({
    text,
    hintLevel: 1 as const,
    emotion,
    reaction,
    intensity: MAX_INTENSITY,
    elusion,
    silent: false,
  });
  if (asksForSolution(withoutAccents(message))) {
    return answer(script.elusion, 'surprise', elusionReaction(previous), true);
  }
  const tools = scriptedTools(message, results, language);
  const calls = tools && ('queries' in tools ? tools.queries : tools.actions);
  // Only those of the area: marking a line or running the tests needs an exercise open. With the
  // data of its queries, it answers with them
  const general = calls && calls.length > 0 && calls.every((call) => isGeneralTool(call.name));
  if (tools && (results || general)) {
    return 'queries' in tools
      ? { ...answer('', 'joy', 'thinking'), queries: tools.queries }
      : { ...answer(tools.text, 'joy', 'applause'), actions: tools.actions };
  }
  const topics = syntaxTopicsIn(message);
  if (topics.length > 0) {
    const text = [TUTOR_SCRIPTS[language].syntax, syntaxBlocks(topics)].join('\n');
    return answer(text, 'joy', 'lightbulb');
  }
  return answer(script.answer, 'encouragement', 'cheer');
}

/** Whether a message, without accents, asks for the solution instead of a hint. */
function asksForSolution(message: string): boolean {
  return ELUSION_PATTERNS.some((pattern) => pattern.test(message));
}

function visitsArray(code: string): boolean {
  return LOOP_PATTERN.test(code) && ARRAY_PATTERN.test(code);
}

function withoutAccents(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** The proactive tutor takes turns with the failures: it looks in, then shows it understands. */
function proactiveReaction(previous: readonly ScriptTurn[]): ReactionKind {
  const before = previous.filter((interaction) => interaction.trigger === 'proactive').length;
  return PROACTIVE_REACTIONS[before % PROACTIVE_REACTIONS.length];
}
