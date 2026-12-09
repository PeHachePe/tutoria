import { NgTemplateOutlet } from '@angular/common';
import {
  afterRenderEffect,
  Component,
  computed,
  DOCUMENT,
  type ElementRef,
  inject,
  input,
  linkedSignal,
  resource,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatAnchor, MatButton } from '@angular/material/button';
import { MatFormField, MatLabel, MatPrefix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatTabLink, MatTabNav, MatTabNavPanel } from '@angular/material/tabs';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';

import { AuthStore } from '../../auth/auth-store';
import { APP_PATHS, STUDENT_PARAMS } from '../../core/app-paths';
import { LanguageService } from '../../core/i18n/language-service';
import type { AttemptStatus } from '../../data/attempt';
import type { AssignedGroup, ClassBlock, Exercise } from '../../data/exercise';
import { ExerciseService } from '../../data/exercise-service';
import { blockTitle, exerciseText, subjectName } from '../../data/localized-text';
import { groupName } from '../../data/group-name';
import { DifficultyChip } from '../../shared/difficulty-chip/difficulty-chip';
import { DueLabel } from '../../shared/due-label/due-label';
import { EmptyState } from '../../shared/empty-state/empty-state';
import { LoadError } from '../../shared/load-error/load-error';
import { Mascot } from '../../shared/mascot/mascot';
import { LoadingSkeleton } from '../../shared/skeleton/loading-skeleton';
import { Skeleton } from '../../shared/skeleton/skeleton';
import { StatusChip } from '../../shared/status-chip/status-chip';
import { catalogAction } from './catalog-action';
import { type CatalogFilters, hasFilters, matchesFilters, STATUS_FILTERS } from './catalog-filter';
import {
  countByStatus,
  currentAttempt,
  groupByBlock,
  groupByGroup,
  isPassed,
  nextExercise,
} from './catalog-blocks';
import { GUIDE_ANCHORS, GuideAnchor } from '../../core/guide/guide-anchor';
import { exerciseFrom } from './exercise-from';

/** Colour tokens of the marker in front of each exercise and of the dots of each block. */
const STATUS_TONES: Record<AttemptStatus, { readonly marker: string; readonly dot: string }> = {
  not_started: {
    marker: 'border-2 border-outline-variant text-on-surface-variant',
    dot: 'border border-outline',
  },
  in_progress: { marker: 'bg-info-container text-on-info-container', dot: 'bg-info' },
  tests_failed: { marker: 'bg-warning-container text-on-warning-container', dot: 'bg-warning' },
  passed: {
    marker: 'bg-success-container text-on-success-container',
    dot: 'bg-success-container border border-success',
  },
  submitted: { marker: 'bg-success text-on-success', dot: 'bg-success' },
};

/** The id of the link to an exercise in its block, to come back to it (7.4n4). */
function exerciseLinkId(assignmentId: string): string {
  return `exercise-${assignmentId}`;
}

/** Cards drawn while the catalog loads: about one block's worth. */
const SKELETON_CARDS = [1, 2, 3];

/** A text in the language of the interface, with `lang` when it fell back to its source one. */
interface ShownText {
  readonly text: string;
  readonly lang: string | null;
}

/**
 * The student's home (/alumno, ficha 02): the exercises assigned to their groups, a tab per group
 * with the name of its subject when there is more than one (2.5c), by block, with their difficulty,
 * status and progress (RF-02). No store: it only reads, so it keeps its state (4.5).
 */
@Component({
  selector: 'app-catalog-page',
  imports: [
    GuideAnchor,
    NgTemplateOutlet,
    RouterLink,
    MatAnchor,
    MatButton,
    MatFormField,
    MatLabel,
    MatPrefix,
    MatInput,
    MatSelect,
    MatOption,
    MatIcon,
    MatProgressBar,
    MatTabNav,
    MatTabLink,
    MatTabNavPanel,
    DifficultyChip,
    DueLabel,
    StatusChip,
    EmptyState,
    LoadError,
    LoadingSkeleton,
    Skeleton,
    Mascot,
  ],
  templateUrl: './catalog-page.html',
})
export class CatalogPage {
  protected readonly anchors = GUIDE_ANCHORS;
  private readonly exercises = inject(ExerciseService);
  private readonly auth = inject(AuthStore);
  private readonly locale = inject(LanguageService).locale;
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);

  protected readonly skeletonCards = SKELETON_CARDS;

  /**
   * The exercise the student comes from, if any (7.4n4): once the list loads again, its block stays
   * unfolded and the focus goes to its link. Nothing is kept: the router knows the previous page.
   */
  private readonly cameFrom = exerciseFrom(
    this.router.currentNavigation()?.previousNavigation?.finalUrl,
  );
  /** Whether the focus still has to go back to it: only once, when the list first shows. */
  private returnPending = this.cameFrom !== null;

  protected readonly entries = resource({
    params: () => this.auth.userId(), // string | undefined; undefined → idle
    loader: ({ params: userId }) => this.exercises.listAssigned(userId),
    defaultValue: [],
  });

  /** The group of the tab in the URL (`?grupo=`), so a reload or «Atrás» keeps it. */
  private readonly groupParam = toSignal(
    inject(ActivatedRoute).queryParamMap.pipe(map((params) => params.get(STUDENT_PARAMS.group))),
    { initialValue: null },
  );

  /** The day the catalog opens: the groups of past school years go last (7.4b). */
  private readonly today = new Date();
  private readonly groups = computed(() => groupByGroup(this.entries.value(), this.today));

  /**
   * The tabs, only with more than one group: the name of its subject, and the group if repeated in
   * its school year; those of past years, last and with it (7.4b).
   */
  protected readonly tabs = computed(() => {
    const groups = this.groups();
    if (groups.length < 2) return [];
    const names = groups.map(({ group }) => this.subjectOf(group));
    return groups.map(({ group, past }, index) => {
      const repeated =
        groups.filter(
          (other, at) =>
            other.group.schoolYear === group.schoolYear && names[at].text === names[index].text,
        ).length > 1;
      const name = repeated
        ? `${names[index].text} · ${groupName(group.name, group.label)}`
        : names[index].text;
      return {
        id: group.id,
        label: past ? `${name} · ${group.schoolYear}` : name,
        lang: names[index].lang,
        active: group.id === this.selectedId(),
        queryParams: { [STUDENT_PARAMS.group]: group.id },
      };
    });
  });

  /** The group shown: the one in the URL or, without it (or unknown), the first: one of this year. */
  private readonly selectedId = computed(() => {
    const ids = this.groups().map(({ group }) => group.id);
    const asked = this.groupParam();
    return asked && ids.includes(asked) ? asked : ids[0];
  });

  /** The filters, from the query parameters of the URL (withComponentInputBinding), as in Users. */
  readonly buscar = input<string>();
  readonly estado = input<string>();

  protected readonly statusFilters = STATUS_FILTERS;
  /** The value of the status select for every status: it has no parameter. */
  protected readonly allStatuses = '';
  protected readonly filters = computed<CatalogFilters>(() => ({
    search: this.buscar() ?? '',
    status: STATUS_FILTERS.find(({ param }) => param === this.estado()) ?? null,
  }));
  protected readonly filtered = computed(() => hasFilters(this.filters()));
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  private readonly shown = computed(() =>
    this.entries.value().filter((entry) => entry.group.id === this.selectedId()),
  );

  /**
   * Blocks of the group shown, with their cards, ready for the template. With a filter, only the
   * cards it keeps, each with its number in the block, and only the blocks with any.
   */
  protected readonly blocks = computed(() => {
    const filters = this.filters();
    const filtered = hasFilters(filters);
    return this.allBlocks()
      .map((block) => ({
        ...block,
        cards: filtered ? block.cards.filter((card) => matchesFilters(card, filters)) : block.cards,
      }))
      .filter((block) => !filtered || block.cards.length > 0);
  });

  /** How many exercises the filters keep in the group shown. */
  protected readonly matching = computed(() =>
    this.blocks().reduce((count, block) => count + block.cards.length, 0),
  );

  private readonly allBlocks = computed(() =>
    groupByBlock(this.shown()).map(({ block, entries, passed, complete }) => ({
      id: block.id,
      title: this.titleOf(block),
      passed,
      complete,
      total: entries.length,
      dots: entries.map(({ assignmentId, status }) => ({
        key: assignmentId,
        classes: STATUS_TONES[status].dot,
      })),
      cards: entries.map((entry, index) => ({
        key: entry.assignmentId,
        number: index + 1,
        marker: STATUS_TONES[entry.status].marker,
        done: isPassed(entry.status),
        ready: entry.status === 'passed',
        ...this.texts(entry.exercise),
        difficulty: entry.exercise.difficulty,
        status: entry.status,
        hintCount: entry.hintCount,
        hintLevel: entry.hintLevel,
        repetitions: entry.repetitions,
        // Once submitted, the due date says nothing more (D-054)
        dueAt: entry.status === 'submitted' ? null : entry.dueAt,
        action: catalogAction(currentAttempt(entry).status),
        path: APP_PATHS.student.exercise(entry.assignmentId),
        linkId: exerciseLinkId(entry.assignmentId),
      })),
    })),
  );

  /**
   * Blocks folded away: at first, the complete ones of every group; then whatever the student
   * toggles. A filter unfolds them all, so what it finds is in sight, and folds them back without it.
   */
  protected readonly folded = linkedSignal<ReadonlySet<string>>(() =>
    this.filtered()
      ? new Set()
      : new Set(
          groupByBlock(this.entries.value())
            .filter(
              ({ complete, entries }) =>
                complete && !entries.some(({ assignmentId }) => assignmentId === this.cameFrom),
            )
            .map(({ block }) => block.id),
        ),
  );

  protected readonly total = computed(() => this.entries.value().length);
  /** Loaded, and nothing assigned: not while it loads or after a failure. */
  protected readonly isEmpty = computed(
    () => !this.entries.isLoading() && !this.entries.error() && this.total() === 0,
  );
  /** What the summary counts: the group of the tab. */
  protected readonly shownTotal = computed(() => this.shown().length);
  protected readonly passed = computed(
    () => this.shown().filter((entry) => isPassed(entry.status)).length,
  );
  /** Exercises by status, for the counters of the summary. */
  protected readonly counts = computed(() => countByStatus(this.shown()));

  /** First name for the greeting: the seed and the admin store the full name. */
  protected readonly firstName = computed(() => this.auth.user()?.name.split(' ')[0] ?? '');

  /**
   * The card «Continúa donde lo dejaste» or «Tu siguiente ejercicio», among all the groups, with the
   * subject when there are several; null once all is submitted.
   */
  protected readonly next = computed(() => {
    const next = nextExercise(this.entries.value());
    if (!next) return null;
    const { entry, kind } = next;
    const status = currentAttempt(entry).status;
    return {
      kind,
      ...this.texts(entry.exercise),
      subject: this.groups().length > 1 ? this.subjectOf(entry.group) : null,
      block: this.titleOf(entry.block),
      status,
      repetitions: entry.repetitions,
      dueAt: entry.status === 'submitted' ? null : entry.dueAt,
      action: catalogAction(status),
      path: APP_PATHS.student.exercise(entry.assignmentId),
    };
  });

  /**
   * Title and topics in the language of the interface, or in the source one without a translation:
   * `lang` then tells it to the screen reader (WCAG 3.1.2, D-045).
   */
  private texts(exercise: Exercise): { title: string; topics: string; lang: string | null } {
    const text = exerciseText(exercise, this.locale);
    return {
      title: text.title,
      topics: text.topics.join(' · '),
      lang: this.langOf(text.locale),
    };
  }

  private titleOf(block: ClassBlock): ShownText {
    const { title, locale } = blockTitle(block, this.locale);
    return { text: title, lang: this.langOf(locale) };
  }

  private subjectOf(group: AssignedGroup): ShownText {
    const { name, locale } = subjectName(group.subject, this.locale);
    return { text: name, lang: this.langOf(locale) };
  }

  private langOf(locale: string): string | null {
    return locale === this.locale ? null : locale;
  }

  protected toggle(blockId: string): void {
    this.folded.update((folded) => {
      const next = new Set(folded);
      if (!next.delete(blockId)) {
        next.add(blockId);
      }
      return next;
    });
  }

  protected onSearch(event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    this.setFilter(STUDENT_PARAMS.search, text.trim() === '' ? null : text);
  }

  protected selectStatus(param: string): void {
    this.setFilter(STUDENT_PARAMS.status, param === this.allStatuses ? null : param);
  }

  private setFilter(param: string, value: string | null): void {
    void this.router.navigate([], {
      queryParams: { [param]: value },
      queryParamsHandling: 'merge',
      // Typing a search should not fill the history with one entry per letter
      replaceUrl: true,
    });
  }

  /** The button that cleared them goes with them: the focus goes to the search (7.4e). */
  protected clearFilters(): void {
    void this.router.navigate([], {
      queryParams: { [STUDENT_PARAMS.search]: null, [STUDENT_PARAMS.status]: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
    this.searchInput()?.nativeElement.focus();
  }

  /**
   * Focus and scrolling are imperative APIs of the DOM, and the link is only there once the list has
   * loaded and rendered: then, once, the exercise the student comes from is put in sight and
   * focused, as a dialog gives the focus back to what opened it (7.4n4). Not while it loads, nor if
   * a filter or another tab hides it.
   */
  private readonly returnToExercise = afterRenderEffect(() => {
    if (!this.returnPending || this.entries.status() !== 'resolved') return;
    this.returnPending = false;
    const link = this.document.getElementById(exerciseLinkId(this.cameFrom!));
    if (!link) return;
    link.focus({ preventScroll: true });
    link.scrollIntoView({ block: 'center' });
  });

  /** Value of the progress bar, from 0 to 100; the bar only shows when there are exercises. */
  protected readonly percent = computed(() => (this.passed() / this.shownTotal()) * 100);
}
