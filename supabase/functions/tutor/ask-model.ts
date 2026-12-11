import type { ToolResult } from '../../../src/app/data/tutor/tutor-contract.ts';
import {
  TUTOR_TOOL,
  type ToolCall,
  toolCallsOf,
  type TutorToolDefinition,
  TUTOR_TOOLS,
  withShownData,
} from '../../../src/app/data/tutor/tutor-tools.ts';
import type { AnswerFormat, ChatMessage, LlmProvider } from '../_shared/llm-provider.ts';
import {
  type AnswerProblem,
  type AnswerRules,
  checkAnswer,
  type ModelAnswer,
  queriesIn,
} from './model-answer.ts';

/** One more call if the first answer is not good enough; then, the friendly default (2.6). */
export const MODEL_CALLS = 2;

/** What the model is asked, and how its answer is checked: of an exercise or of the general one. */
export interface ModelAsk {
  readonly messages: ChatMessage[];
  readonly format: AnswerFormat;
  readonly rules: AnswerRules;
  /** A question without the data of its queries yet may ask for them first (2.5e). */
  readonly mayQuery: boolean;
  /**
   * What the queries of this answer gave, run by the app: `showData` draws them, so the server adds
   * them to it, and drops one without them (7.4k4b, D-149).
   */
  readonly shown?: readonly ToolResult[];
  /** What the tutor says if the model fails twice; null keeps quiet (an intervention, D-043). */
  readonly fallback: string | null;
  /** The messages to ask once more, reinforcing the rule that was broken. */
  readonly retry: (
    messages: readonly ChatMessage[],
    rejected: string,
    problem: AnswerProblem,
  ) => ChatMessage[];
}

/** The answer the student gets, and how many answers of the model the validator turned down. */
export interface CheckedAnswer {
  /** `null` means keeping quiet. */
  readonly answer: ModelAnswer | null;
  readonly rejected: number;
}

/** The model asked for data of the student before answering (2.5e). */
export interface AskedQueries {
  readonly queries: readonly ToolCall[];
}

/**
 * The model's answer, once checked: if it is not valid JSON or it has code, the model is asked once
 * more reinforcing the rule; if it fails again, the default answer, or silence for an intervention
 * of the tutor (a generic message would interrupt for nothing). The answers turned down are counted,
 * to tell the prompt that held from the validator that stopped the model (D-044).
 */
export async function askModel(
  provider: LlmProvider,
  { messages: first, format, rules, mayQuery, shown, fallback, retry }: ModelAsk,
): Promise<CheckedAnswer | AskedQueries> {
  let messages = first;
  let elusion = false;
  for (let call = 1; call <= MODEL_CALLS; call++) {
    const raw = await provider.complete(messages, format);
    // A question may need data of the student, once: with the results, it answers (2.5e)
    if (mayQuery) {
      const queries = queriesIn(raw, rules.catalog);
      if (queries.length > 0) return { queries };
    }
    const check = checkAnswer(raw, rules);
    const rejected = call - 1;
    if (check.ok) {
      // Drawing data it has not looked up yet: the queries first, and with their data it answers
      if (mayQuery) {
        const queries = queriesToShow(check.answer, rules.catalog);
        if (queries.length > 0) return { queries };
      }
      return { answer: check.answer.message ? withData(check.answer, shown) : null, rejected };
    }
    console.warn(`Answer ${call} of the model rejected: ${check.problem}`);
    // An elusion stays recorded even if the default answer takes the place of the model's (2.6)
    elusion ||= check.elusion === true;
    messages = retry(messages, raw, check.problem);
  }
  if (fallback === null) return { answer: null, rejected: MODEL_CALLS };
  return {
    answer: { message: fallback, emotion: 'encouragement', intensity: 1, elusion },
    rejected: MODEL_CALLS,
  };
}

/** The answer with the data of each `showData`; with no action left, one that does nothing. */
function withData(answer: ModelAnswer, shown: readonly ToolResult[] | undefined): ModelAnswer {
  if (!answer.actions) return answer;
  const { actions: asked, ...rest } = answer;
  const actions = withShownData(asked, shown);
  return actions.length > 0 ? { ...rest, actions } : rest;
}

/**
 * The queries of the `showData` of an answer that could still ask for data (7.4k4b, D-149): the model
 * often draws without looking the data up in the same answer, which would draw nothing, so the
 * server asks for them in its place.
 */
function queriesToShow(
  answer: ModelAnswer,
  catalog: readonly TutorToolDefinition[] = TUTOR_TOOLS,
): ToolCall[] {
  const asked = (answer.actions ?? [])
    .filter((action) => action.name === TUTOR_TOOL.showData.name)
    .map((action) => [action.arguments['query'] as string, {}]);
  return [...toolCallsOf(Object.fromEntries(asked), 'query', catalog).calls];
}
