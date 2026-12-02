import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, input, resource } from '@angular/core';
import { Router } from '@angular/router';

import { TEACHER_PARAMS } from '../../core/app-paths';
import { AppTitleStrategy } from '../../core/app-title-strategy';
import { LanguageService } from '../../core/i18n/language-service';
import { BlockService } from '../../data/block-service';
import { subjectName } from '../../data/localized-text';
import { groupTitle } from '../../data/group-name';
import { schoolYearOf } from '../../data/school-year';
import { type GroupHistory, StatsService } from '../../data/stats-service';
import { EmptyState } from '../../shared/empty-state/empty-state';
import { LoadError } from '../../shared/load-error/load-error';
import { LoadingSkeleton } from '../../shared/skeleton/loading-skeleton';
import { Skeleton } from '../../shared/skeleton/skeleton';
import { GroupPicker, pickGroup } from '../group-picker/group-picker';
import { BlockTable } from './block-table';
import { HintChart } from './hint-chart';
import { hintTrend } from './hint-trend';
import { averageHints, formatAverage, isStarted } from './history-figures';
import { StudentTable } from './student-table';
import { GUIDE_ANCHORS, GuideAnchor } from '../../core/guide/guide-anchor';
import { CreateClassButton } from '../teacher-guide/create-class-button';

const EMPTY_HISTORY: GroupHistory = { students: 0, progress: [], blocks: [], deadlines: [] };

/**
 * The history of a group (/docente/historico?grupo=&bloque=, ficha 09, D-073): what already
 * happened, for two decisions out of class (D-068). Whether the group gains autonomy: the chart of
 * hints, block by block, and the sentence that reads it. What to go over: the chosen block, with its
 * figures, its due date and who missed it (D-054), and its exercises one by one. Nothing ranks
 * anybody: lists of people go by name. Its state is its own (no store, 4.5): two resources, and
 * picking a block asks the server nothing.
 */
@Component({
  selector: 'app-history-page',
  imports: [
    GuideAnchor,
    CreateClassButton,
    NgTemplateOutlet,
    GroupPicker,
    BlockTable,
    StudentTable,
    EmptyState,
    HintChart,
    LoadError,
    LoadingSkeleton,
    Skeleton,
  ],
  templateUrl: './history-page.html',
})
export class HistoryPage {
  protected readonly anchors = GUIDE_ANCHORS;
  private readonly blockService = inject(BlockService);
  private readonly statsService = inject(StatsService);
  private readonly router = inject(Router);
  private readonly locale = inject(LanguageService).locale;

  /** The group of the URL (withComponentInputBinding). */
  readonly grupo = input<string>();

  /** The groups and the one with the latest activity, at once: the page opens in it. */
  protected readonly groups = resource({
    loader: async () => {
      const [groups, latestId] = await Promise.all([
        this.blockService.listGroups(),
        this.statsService.latestGroupId(),
      ]);
      return { groups, latestId };
    },
    defaultValue: { groups: [], latestId: null },
  });

  /** The groups once loaded; none while they fail, when reading the value would throw. */
  private readonly groupList = computed(() =>
    this.groups.hasValue() ? this.groups.value().groups : [],
  );

  /**
   * The group of the URL or, without one (or an unknown one), the one with the latest activity of
   * this year and, without any, the first of this year (5.2e).
   */
  protected readonly group = computed(() => {
    const groups = this.groupList();
    const today = new Date();
    const latestId = this.groups.hasValue() ? this.groups.value().latestId : null;
    const current = schoolYearOf(today);
    return (
      groups.find(({ id }) => id === this.grupo()) ??
      groups.find(({ id, schoolYear }) => id === latestId && schoolYear === current) ??
      pickGroup(groups, undefined, today)
    );
  });

  protected readonly subject = computed(() => {
    const group = this.group();
    if (!group) return null;
    const { name, locale } = subjectName(group.subject, this.locale);
    return { name, lang: locale === this.locale ? null : locale };
  });

  /** By year in the picker (5.2e): within one, the name of the group is enough. */
  protected readonly groupOptions = computed(() =>
    this.groupList().map((group) => ({
      id: group.id,
      label: groupTitle(group.name, subjectName(group.subject, this.locale).name, group.label),
      schoolYear: group.schoolYear,
    })),
  );

  protected readonly history = resource({
    params: () => this.group()?.id,
    loader: ({ params }) => this.statsService.groupHistory(params),
    defaultValue: EMPTY_HISTORY,
  });

  /** Only read once the history arrives: the template shows its error instead. */
  private readonly data = computed(() => this.history.value());

  protected readonly students = computed(() => this.data().students);

  /** The blocks somebody started, in order: the bars of the chart. */
  protected readonly started = computed(() => this.data().blocks.filter(isStarted));

  protected readonly progress = computed(() => this.data().progress);

  /** The sentence that reads the chart, or null with fewer than two blocks to compare. */
  protected readonly trend = computed(() => {
    const trend = hintTrend(this.data().blocks, this.students());
    if (!trend) return null;
    const primero = formatAverage(averageHints(trend.first), this.locale);
    const ultimo = formatAverage(averageHints(trend.last), this.locale);
    switch (trend.kind) {
      case 'falling':
        return $localize`:@@history.trend.falling:Las pistas bajan de ${primero}:primero: a ${ultimo}:ultimo: por ejercicio: el grupo recurre cada vez menos a la ayuda.`;
      case 'rising':
        return $localize`:@@history.trend.rising:Las pistas suben de ${primero}:primero: a ${ultimo}:ultimo: por ejercicio: los últimos bloques piden más ayuda.`;
      default:
        return $localize`:@@history.trend.steady:El grupo pide las mismas pistas que al principio: unas ${ultimo}:ultimo: por ejercicio.`;
    }
  });

  protected readonly deadlines = computed(() => this.data().deadlines);

  constructor() {
    // effect(): the boundary with the title of the document, which the router writes too (4.8),
    // as in the live panel: the group loads after the navigation, and the strategy keeps this
    // title while only the query changes (another group, another block).
    const titles = inject(AppTitleStrategy);
    effect(() => {
      const group = this.group();
      if (group)
        titles.setScreenTitle($localize`:@@history.tabTitle:${group.name}:grupo: · Histórico`);
    });
  }

  protected selectGroup(groupId: string): void {
    void this.router.navigate([], {
      queryParams: { [TEACHER_PARAMS.group]: groupId, [TEACHER_PARAMS.block]: null },
      queryParamsHandling: 'merge',
    });
  }
}
