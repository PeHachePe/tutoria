import { computed, Service, signal } from '@angular/core';

import { DataError, type DataErrorKind } from '../data-error';

/** Wait before each simulated answer, in milliseconds. */
export interface LatencyRange {
  readonly min: number;
  readonly max: number;
}

export const DEFAULT_LATENCY: LatencyRange = { min: 200, max: 600 };

export const MOCK_NETWORK_STORAGE_KEY = 'tutoria.mock-latency';

/**
 * Requests the dev toolbar can fail on their own, when failing the next one of any kind would hit
 * another first: the conversation of the tutor loads right after the attempt (7.1a3), and the
 * dialog of the list of new students loads the classes before it creates anything (7.1c1).
 */
export type FailableOperation = 'conversation' | 'createStudents';

/**
 * What the next request throws: a kind of error, or `daily_limit`, a `rate_limited` that asks to
 * wait hours, as `execute` and `tutor` do past their limit of the day (7.2b).
 */
export type SimulatedFailure = DataErrorKind | 'daily_limit';

interface PendingFailure {
  readonly kind: SimulatedFailure;
  /** Only this operation fails; without it, the next request of any kind. */
  readonly operation: FailableOperation | null;
}

/**
 * The simulated network every mock service goes through (4.3): a random latency, saved in localStorage
 * so it survives a reload, and a switch that fails the next request to design the error states, or
 * the next one of a named operation.
 */
@Service()
export class MockNetwork {
  private readonly latencyState = signal(readSavedLatency());
  private readonly failNextState = signal<PendingFailure | null>(null);

  readonly latency = this.latencyState.asReadonly();
  /** Kind of error the next request will throw, or null. */
  readonly failNext = computed(() => this.failNextState()?.kind ?? null);
  /** The only operation that will throw it, or null for any request. */
  readonly failNextOperation = computed(() => this.failNextState()?.operation ?? null);

  setLatency(range: LatencyRange): void {
    const { min, max } = range;
    if (!isLatencyRange(range)) {
      throw new RangeError(`Invalid latency: ${min}-${max} ms`);
    }
    this.latencyState.set(range);
    try {
      localStorage.setItem(MOCK_NETWORK_STORAGE_KEY, JSON.stringify(range));
    } catch {
      // Storage unavailable: the latency still applies until the page is closed.
    }
  }

  failNextRequest(kind: SimulatedFailure | null, operation: FailableOperation | null = null): void {
    this.failNextState.set(kind ? { kind, operation } : null);
  }

  /**
   * Waits for the latency and then runs `operation`, or throws the pending failure without running
   * it. `name` lets a failure meant for that operation alone find it.
   */
  async request<T>(operation: () => T, name?: FailableOperation): Promise<T> {
    const pending = this.failNextState();
    const failure =
      pending && (!pending.operation || pending.operation === name) ? pending.kind : null;
    if (failure) {
      this.failNextState.set(null);
    }
    await wait(this.latencyState());
    if (failure) {
      throw simulatedError(failure);
    }
    return operation();
  }
}

/** The wait a simulated limit asks for, short enough to see the countdown end. */
const SIMULATED_RETRY_AFTER_SECONDS = 10;

/** The wait the simulated limit of the day asks for: the app says it as a time. */
const SIMULATED_DAILY_RETRY_AFTER_SECONDS = 2 * 60 * 60;

/** The error of a simulated failure, with the wait the runner and the tutor ask for (Retry-After). */
function simulatedError(failure: SimulatedFailure): DataError {
  switch (failure) {
    case 'daily_limit':
      return new DataError('rate_limited', 'Simulated failure: daily limit', {
        retryAfterSeconds: SIMULATED_DAILY_RETRY_AFTER_SECONDS,
      });
    case 'rate_limited':
      return new DataError(failure, `Simulated failure: ${failure}`, {
        retryAfterSeconds: SIMULATED_RETRY_AFTER_SECONDS,
      });
    default:
      return new DataError(failure, `Simulated failure: ${failure}`);
  }
}

function wait({ min, max }: LatencyRange): Promise<void> {
  const ms = Math.round(min + Math.random() * (max - min));
  if (ms === 0) {
    return Promise.resolve();
  }
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readSavedLatency(): LatencyRange {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(MOCK_NETWORK_STORAGE_KEY) ?? 'null');
    return isLatencyRange(saved) ? saved : DEFAULT_LATENCY;
  } catch {
    return DEFAULT_LATENCY;
  }
}

function isLatencyRange(value: unknown): value is LatencyRange {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const { min, max } = value as Record<string, unknown>;
  return typeof min === 'number' && typeof max === 'number' && min >= 0 && min <= max;
}
