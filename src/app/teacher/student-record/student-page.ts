import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, resource } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';

import { APP_PATHS, OPENED_FROM_LIVE, TEACHER_PARAMS } from '../../core/app-paths';
import { AppTitleStrategy } from '../../core/app-title-strategy';
import { LanguageService } from '../../core/i18n/language-service';
import { DataError } from '../../data/data-error';
import { groupName, groupTitle } from '../../data/group-name';
import { subjectName } from '../../data/localized-text';
import { schoolYearOf } from '../../data/school-year';
import { StatsService, type StudentGroupRecord } from '../../data/stats-service';
import { EmptyState } from '../../shared/empty-state/empty-state';
import { LoadError } from '../../shared/load-error/load-error';
import { LoadingSkeleton } from '../../shared/skeleton/loading-skeleton';
import { Skeleton } from '../../shared/skeleton/skeleton';
import { GroupPicker, pickGroup } from '../group-picker/group-picker';
import { formatAverage } from '../history/history-figures';
import { ProgressSummary } from './progress-summary';
import { StudentBlocks } from './student-blocks';
import { StudentChart } from './student-chart';
import { blockFigures, studentTrend } from './student-figures';
import { StudentPatterns } from './student-patterns';

/**
 * The page of a student (/docente/alumnos/:studentId?grupo=, ficha 14, 7.4j): everything they did
 * in a group of the user, for two decisions out of class (D-132): whether they gain autonomy (the
 * chart of their hints and the sentence that reads it) and what to talk over with them (their
 * progress, what stands out and every exercise down to its attempt). One group at a time, with the
 * picker of the history when there are several: the blocks are of one subject. It describes and
 * never compares them with the class (D-054). Its state is its own (no store, 4.5): one resource.
 */
@Component({
  selector: 'app-student-page',
  imports: [
    DatePipe,
    NgTemplateOutlet,
    MatButton,
    MatIcon,
    RouterLink,
    EmptyState,
    GroupPicker,
    LoadError,
    LoadingSkeleton,
    Skeleton,
    ProgressSummary,
    StudentBlocks,
    StudentChart,
    StudentPatterns,
  ],
  templateUrl: './student-page.html',
})
export class StudentPage {
  private readonly statsService = inject(StatsService);
  private readonly router = inject(Router);
  private readonly titles = inject(AppTitleStrategy);
  private readonly locale = inject(LanguageService).locale;

  /** From the route, by `withComponentInputBinding()`. */
  readonly studentId = input.required<string>();
  /** The group of the URL. */
  readonly grupo = input<string>();

  /** From the URL: opened from the live panel, it goes back there; otherwise, to the history. */
  readonly desde = input<string>();

  protected readonly fromLive = computed(() => this.desde() === OPENED_FROM_LIVE);
  protected readonly backPath = computed(() =>
    this.fromLive() ? APP_PATHS.teacher.live : APP_PATHS.teacher.history,
  );

  protected readonly record = resource({
    params: () => this.studentId(),
    loader: async ({ params, abortSignal }) => {
      const record = await this.statsService.studentRecord(params);
      // The tab says whose page it is (WCAG 2.4.2): a teacher may open several
      if (!abortSignal.aborted) {
        const name = record.student.name;
        this.titles.setScreenTitle($localize`:@@student.tabTitle:${name}:alumno: · Ficha`);
      }
      return record;
    },
  });

  protected readonly notFound = computed(() => {
    const error = this.record.error();
    return error instanceof DataError && error.kind === 'not_found';
  });

  /** The record once loaded; undefined while it loads or after it failed. */
  protected readonly data = computed(() =>
    this.record.hasValue() ? this.record.value() : undefined,
  );

  private readonly groups = computed(() => this.data()?.groups ?? []);

  /**
   * The group of the URL or, without one (or an unknown one), the one of this year where the student
   * did something last and, without any, the one `pickGroup()` chooses.
   */
  protected readonly group = computed((): StudentGroupRecord | null => {
    const groups = this.groups();
    const today = new Date();
    const current = schoolYearOf(today);
    const latest = groups
      .filter(({ schoolYear, lastAt }) => schoolYear === current && lastAt !== null)
      .sort((a, b) => (b.lastAt as string).localeCompare(a.lastAt as string))[0];
    return (
      groups.find(({ id }) => id === this.grupo()) ?? latest ?? pickGroup(groups, undefined, today)
    );
  });

  protected readonly subject = computed(() => {
    const group = this.group();
    if (!group) return null;
    const { name, locale } = subjectName(group.subject, this.locale);
    return { name, lang: locale === this.locale ? null : locale };
  });

  /** Read, as the two below, only once there is a group: the template shows them under it. */
  private readonly shown = computed(() => this.group() as StudentGroupRecord);

  protected readonly groupLabel = computed(() => groupName(this.shown().name, this.shown().label));

  /** By year in the picker (5.2e), as the history. */
  protected readonly groupOptions = computed(() =>
    this.groups().map((group) => ({
      id: group.id,
      label: groupTitle(group.name, subjectName(group.subject, this.locale).name, group.label),
      schoolYear: group.schoolYear,
    })),
  );

  /** The blocks of the group the student started something in. */
  protected readonly startedBlocks = computed(
    () => this.shown().blocks.filter((block) => blockFigures(block).started > 0).length,
  );

  /** The sentence that reads the chart, or null with fewer than two blocks started. */
  protected readonly trend = computed(() => {
    const trend = studentTrend(this.shown().blocks);
    if (!trend) return null;
    const primero = formatAverage(trend.first, this.locale);
    const ultimo = formatAverage(trend.last, this.locale);
    switch (trend.kind) {
      case 'falling':
        return $localize`:@@student.trend.falling:Sus pistas bajan de ${primero}:primero: a ${ultimo}:ultimo: por ejercicio: recurre cada vez menos a la ayuda.`;
      case 'rising':
        return $localize`:@@student.trend.rising:Sus pistas suben de ${primero}:primero: a ${ultimo}:ultimo: por ejercicio: en los últimos bloques pide más ayuda.`;
      default:
        return $localize`:@@student.trend.steady:Pide las mismas pistas que al principio: unas ${ultimo}:ultimo: por ejercicio.`;
    }
  });

  /** The group shown, merged with the block and the filter the live panel had. */
  protected readonly backQuery = computed(() => ({
    [TEACHER_PARAMS.group]: this.group()?.id,
    [TEACHER_PARAMS.openedFrom]: null,
  }));

  protected selectGroup(groupId: string): void {
    void this.router.navigate([], {
      // The block of the live panel was of the other group
      queryParams: { [TEACHER_PARAMS.group]: groupId, [TEACHER_PARAMS.block]: null },
      queryParamsHandling: 'merge',
    });
  }
}
