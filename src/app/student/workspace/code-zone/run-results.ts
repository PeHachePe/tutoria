import { NgTemplateOutlet } from '@angular/common';
import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatTooltip } from '@angular/material/tooltip';

import type { RunResult, TestResult } from '../../../data/attempt';
import { MAX_LOG_LINES } from '../../../data/code-runner/run-result';
import { formatCall, formatValue, isMultilineText } from '../../../shared/format-value';
import type { Pointer } from '../tutor-store';
import { type FailingExample, failureQuestion, loadErrorQuestion } from './failure-question';
import { GUIDE_ANCHORS, GuideAnchor } from '../../../core/guide/guide-anchor';

/**
 * How a test ended: passed, a wrong value, an error thrown, out of time, or never started because
 * an earlier one ran out of time (all the tests run in one program, here and on the server).
 */
export type TestState = 'passed' | 'failed' | 'error' | 'timeout' | 'notRun';

interface StateStyle {
  readonly label: string;
  readonly icon: string;
  readonly colour: string;
}

/** The icon tells the state too, never only the colour; the label is for screen readers. */
const STATES: Record<TestState, StateStyle> = {
  passed: {
    label: $localize`:@@runResults.passed:Superada`,
    icon: 'check_circle',
    colour: 'text-success',
  },
  failed: {
    label: $localize`:@@runResults.failed:No superada`,
    icon: 'cancel',
    colour: 'text-error',
  },
  error: {
    label: $localize`:@@runResults.error:Error`,
    icon: 'report',
    colour: 'text-error',
  },
  timeout: {
    label: $localize`:@@runResults.timeout:Tiempo agotado`,
    icon: 'timer_off',
    colour: 'text-error',
  },
  notRun: {
    label: $localize`:@@runResults.state.notRun:Sin ejecutar`,
    icon: 'pending',
    colour: 'text-on-surface-variant',
  },
};

/**
 * The state of each test, in order. Only the first one out of time is the one that did not end:
 * the ones after it never started, so «Tiempo agotado» would point at the wrong test.
 */
let nextId = 0;

export function testStates(results: readonly TestResult[]): TestState[] {
  let timedOut = false;
  return results.map((result) => {
    if (result.passed) return 'passed';
    if (result.timeout) {
      const state = timedOut ? 'notRun' : 'timeout';
      timedOut = true;
      return state;
    }
    return result.error === undefined ? 'failed' : 'error';
  });
}

/**
 * «Pregúntale al tutor» beside each failing example (6.2d): not there with the attempt submitted,
 * and not pressable while the tutor answers.
 */
export type TutorShortcut = 'hidden' | 'disabled' | 'enabled';

/** The states of an example the tutor can be asked about: those that ran and failed. */
function isFailing(state: TestState): state is FailingExample['state'] {
  return state === 'failed' || state === 'error' || state === 'timeout';
}

/** A value as the student would write it; a text with line breaks, as a block (exercise 2). */
function shown(value: unknown): { readonly text: string; readonly block: boolean } {
  return isMultilineText(value)
    ? { text: value, block: true }
    : { text: formatValue(value), block: false };
}

/**
 * The results of the last run (2.5, figure 17): the summary, and then each example with its call,
 * the expected value and what the code returned, the error it threw or that it ran out of time;
 * the hidden checks, only whether they passed. If the code did not load, only why. It folds to the
 * summary.
 */
@Component({
  selector: 'app-run-results',
  imports: [GuideAnchor, NgTemplateOutlet, MatIcon, MatIconButton, MatTooltip],
  templateUrl: './run-results.html',
  host: { class: 'flex flex-col gap-3' },
})
export class RunResults {
  protected readonly anchors = GUIDE_ANCHORS;
  readonly result = input.required<RunResult>();
  /** Name of the function of the exercise, to write each call. */
  readonly functionName = input.required<string>();
  /** The student changed the code after this run. */
  readonly outdated = input(false);
  /** Where the tutor points: the first test that fails, or the hidden checks (2.5e). */
  readonly pointer = input<Pointer | null>(null);
  /** «Pregúntale al tutor» beside each visible example that fails (6.2d). */
  readonly tutorShortcut = input<TutorShortcut>('hidden');
  /** The question of the shortcut pressed, ready to send. */
  readonly askTutor = output<string>();

  protected readonly states = STATES;
  protected readonly maxLogLines = MAX_LOG_LINES;
  protected readonly bodyId = `app-run-results-body-${nextId++}`;

  /**
   * Folded, only the summary shows and the editor gets the room. Each new run unfolds it, so the
   * student sees what changed: derived from the result, it needs no effect. So does the tutor
   * pointing at it.
   */
  protected readonly open = linkedSignal({
    source: () => [this.result(), this.pointer()],
    computation: () => true,
  });

  /** The example the tutor points at: the first one that does not pass. */
  protected readonly pointedExample = computed(() =>
    this.pointer()?.target === 'failingTest'
      ? this.examples().find((example) => example.state !== 'passed')?.key
      : undefined,
  );
  protected readonly pointedHidden = computed(() => this.pointer()?.target === 'hiddenTests');

  constructor() {
    const host: HTMLElement = inject(ElementRef).nativeElement;
    // The boundary with the DOM: what the tutor points at scrolls into sight, each time it points
    afterRenderEffect(() => {
      if (!this.pointer()) return;
      host.querySelector('[data-pointed]')?.scrollIntoView({ block: 'nearest' });
    });
  }

  protected toggle(): void {
    this.open.update((open) => !open);
  }

  /**
   * The shortcut shows beside the examples that ran and failed, while the results describe the code
   * as it is: once it changes, what they say is about an earlier version.
   */
  protected readonly showsShortcut = computed(
    () => this.tutorShortcut() !== 'hidden' && !this.outdated(),
  );

  protected ask(question: string): void {
    if (this.tutorShortcut() === 'enabled') this.askTutor.emit(question);
  }

  protected readonly summary = computed(() => {
    const { results, loadError } = this.result();
    const passed = results.filter((result) => result.passed).length;
    return {
      passed,
      total: results.length,
      allPassed: !loadError && passed === results.length,
      anyTimeout: results.some((result) => result.timeout),
    };
  });

  /** Each test with its state, in order. */
  private readonly entries = computed(() => {
    const { results } = this.result();
    const states = testStates(results);
    return results.map((result, index) => ({ result, state: states[index] }));
  });

  /** Visible tests carry their input; hidden ones only say whether they passed. */
  protected readonly examples = computed(() =>
    this.entries()
      .flatMap(({ result, state }) =>
        result.input === undefined ? [] : [{ result, state, input: result.input }],
      )
      .map(({ result, state, input }, index) => {
        const call = formatCall(this.functionName(), input);
        const number = index + 1;
        return {
          key: result.testId,
          state,
          call,
          expected: shown(result.expected),
          actual: shown(result.actual),
          error: result.error,
          line: result.line,
          logs: result.logs,
          // «Pregúntale al tutor», only for an example that ran and failed: what it asks, and a name
          // that tells its row apart («… por qué falla el ejemplo 2»)
          shortcut: isFailing(state)
            ? {
                question: failureQuestion(
                  {
                    state,
                    call,
                    expected: result.expected,
                    actual: result.actual,
                    error: result.error,
                    line: result.line,
                  },
                  number,
                ),
                label: $localize`:@@runResults.askTutorLabel:Pregúntale al tutor por qué falla el ejemplo ${number}:n:`,
              }
            : null,
        };
      }),
  );

  /** «Pregúntale al tutor» about code that does not run, at the line of its error if known (2.5). */
  protected readonly loadErrorQuestion = loadErrorQuestion;

  protected readonly hiddenChecks = computed(() =>
    this.entries()
      .filter(({ result }) => result.input === undefined)
      .map(({ result, state }, index) => ({ key: result.testId, number: index + 1, state })),
  );
}
