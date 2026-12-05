import type { AttemptStatus } from '../../data/attempt';
import { searchable } from '../../shared/searchable';

/** A choice of the «Estado» filter of the catalog (7.4h1): its value in the URL and what it keeps. */
export interface StatusFilter {
  /** Its value of `?estado=`. */
  readonly param: string;
  readonly label: string;
  readonly statuses: readonly AttemptStatus[];
}

/**
 * The statuses the student can filter by: first what is left to do, then each status with the label
 * of its chip, so the filter and the cards say the same.
 */
export const STATUS_FILTERS: readonly StatusFilter[] = [
  {
    param: 'sin-entregar',
    label: $localize`:@@catalog.filter.pending:Sin entregar`,
    statuses: ['not_started', 'in_progress', 'tests_failed', 'passed'],
  },
  {
    param: 'sin-empezar',
    label: $localize`:@@status.notStarted:Sin empezar`,
    statuses: ['not_started'],
  },
  { param: 'en-curso', label: $localize`:@@status.inProgress:En curso`, statuses: ['in_progress'] },
  {
    param: 'con-fallos',
    label: $localize`:@@status.testsFailed:Con fallos`,
    statuses: ['tests_failed'],
  },
  { param: 'superados', label: $localize`:@@status.passed:Superado`, statuses: ['passed'] },
  { param: 'entregados', label: $localize`:@@status.submitted:Entregado`, statuses: ['submitted'] },
];

/** The filters of the catalog: the text searched for and the status, if any. */
export interface CatalogFilters {
  readonly search: string;
  readonly status: StatusFilter | null;
}

/** What the filters look at in an exercise: its texts as shown, and its status. */
export interface FilteredExercise {
  readonly title: string;
  readonly topics: string;
  readonly status: AttemptStatus;
}

/** Whether a filter is on: a search of only spaces looks for nothing. */
export function hasFilters({ search, status }: CatalogFilters): boolean {
  return search.trim() !== '' || status !== null;
}

/**
 * Whether the exercise is one the filters keep: every word searched for is in its title or its
 * contents, without minding accents or capitals, and its status is one of those of the filter.
 */
export function matchesFilters(exercise: FilteredExercise, filters: CatalogFilters): boolean {
  if (filters.status && !filters.status.statuses.includes(exercise.status)) return false;
  const text = searchable(`${exercise.title} ${exercise.topics}`);
  return searchable(filters.search)
    .split(/\s+/)
    .every((word) => text.includes(word));
}
