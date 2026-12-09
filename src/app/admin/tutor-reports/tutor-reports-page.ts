import { DatePipe } from '@angular/common';
import { Component, computed, ElementRef, inject, Injector, input, viewChild } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormField, MatLabel, MatPrefix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatPaginator, type PageEvent } from '@angular/material/paginator';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { REPORT_PARAMS, REPORT_STATUS_PARAMS } from '../../core/app-paths';
import { GUIDE_ANCHORS, GuideAnchor } from '../../core/guide/guide-anchor';
import { LanguageService } from '../../core/i18n/language-service';
import type { TutorReport } from '../../data/tutor-report';
import { EmptyState } from '../../shared/empty-state/empty-state';
import { LoadError } from '../../shared/load-error/load-error';
import { pageOf } from '../../shared/page-of';
import { LoadingSkeleton } from '../../shared/skeleton/loading-skeleton';
import { Skeleton } from '../../shared/skeleton/skeleton';
import {
  filterReports,
  type ReportFilters,
  type ReportStatusFilter,
  REPORTS_PAGE_SIZE,
} from './report-filter';
import { reportPlace } from './report-labels';
import { TutorReportDialog } from './tutor-report-dialog';
import { TutorReportsStore } from './tutor-reports-store';

const STATUS_OPTIONS: readonly { readonly status: ReportStatusFilter; readonly label: string }[] = [
  { status: 'pending', label: $localize`:@@tutorReports.status.pending:Sin revisar` },
  { status: 'reviewed', label: $localize`:@@tutorReports.status.reviewed:Revisados` },
  { status: 'all', label: $localize`:@@tutorReports.status.all:Todos` },
];

/** The value of each status in the URL; the ones to review, the usual view, need none. */
const STATUS_PARAMS: Readonly<Record<ReportStatusFilter, string | null>> = {
  pending: null,
  reviewed: REPORT_STATUS_PARAMS.reviewed,
  all: REPORT_STATUS_PARAMS.all,
};

/** Rows drawn while the reports load. */
const SKELETON_ROWS = [0, 1, 2];

interface ReportRow {
  readonly report: TutorReport;
  readonly place: string;
  readonly viewLabel: string;
}

/**
 * «Informes del tutor» (7.4k5, D-148, ficha 16): what the students sent with «Informar de un
 * problema», newest first, those still to review by default. Each one with who, when, where, what
 * they wrote and whether it was reviewed; «Ver» opens it whole. The filters live in the URL, and the
 * list is filtered here: the store has it whole, as the menu needs it to count.
 */
@Component({
  selector: 'app-tutor-reports-page',
  imports: [
    DatePipe,
    MatButton,
    MatFormField,
    MatLabel,
    MatPrefix,
    MatInput,
    MatIcon,
    MatSelect,
    MatOption,
    MatPaginator,
    EmptyState,
    GuideAnchor,
    LoadError,
    LoadingSkeleton,
    Skeleton,
  ],
  templateUrl: './tutor-reports-page.html',
})
export class TutorReportsPage {
  /** The filters, from the query parameters of the URL (withComponentInputBinding). */
  readonly buscar = input<string>();
  readonly estado = input<string>();
  /** The page, from 1. */
  readonly pagina = input<string>();

  protected readonly anchors = GUIDE_ANCHORS;
  protected readonly store = inject(TutorReportsStore);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly locale = inject(LanguageService).locale;

  // A field, not a constructor: the ones sent since the last visit appear on coming in
  private readonly refresh = this.store.reload();

  protected readonly statusOptions = STATUS_OPTIONS;
  protected readonly skeletonRows = SKELETON_ROWS;
  protected readonly pageSize = REPORTS_PAGE_SIZE;
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  protected readonly filters = computed<ReportFilters>(() => ({
    search: this.buscar() ?? '',
    status:
      this.estado() === REPORT_STATUS_PARAMS.reviewed
        ? 'reviewed'
        : this.estado() === REPORT_STATUS_PARAMS.all
          ? 'all'
          : 'pending',
  }));

  /** The reports of the filters, all of them: how many, and what the paginator counts. */
  protected readonly matching = computed(() =>
    filterReports(this.store.reports(), this.filters(), this.locale),
  );

  /** The page asked for in the URL, or the last one if the list shrank under it. */
  protected readonly page = computed(() =>
    pageOf(this.matching(), Number(this.pagina() ?? 1) - 1, REPORTS_PAGE_SIZE),
  );

  protected readonly rows = computed<ReportRow[]>(() =>
    this.page().rows.map((report) => ({
      report,
      place: reportPlace(report, this.locale),
      viewLabel: $localize`:@@tutorReports.viewLabel:Ver el informe de ${report.student.name}:name:`,
    })),
  );

  /** Every report, whatever the filters: the count says «3 informes de 27» with them. */
  protected readonly total = computed(() => this.store.reports().length);

  /** Whether the search or the status hide some: then «Quitar los filtros» brings them back. */
  protected readonly filtered = computed(
    () => this.store.reports().length > 0 && this.matching().length < this.store.reports().length,
  );

  protected onSearch(event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    this.setFilter(REPORT_PARAMS.search, text.trim() === '' ? null : text);
  }

  protected selectStatus(status: ReportStatusFilter): void {
    this.setFilter(REPORT_PARAMS.status, STATUS_PARAMS[status]);
  }

  /** All of them again; the focus goes to the search, as the button that cleared them is gone. */
  protected clearFilters(): void {
    void this.router.navigate([], {
      queryParams: {
        [REPORT_PARAMS.search]: null,
        [REPORT_PARAMS.status]: REPORT_STATUS_PARAMS.all,
        [REPORT_PARAMS.page]: null,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
    this.searchInput()?.nativeElement.focus();
  }

  protected async open(report: TutorReport): Promise<void> {
    const ref = this.dialog.open<TutorReportDialog, TutorReport, string | null>(TutorReportDialog, {
      data: report,
      injector: this.injector,
      width: '40rem',
    });
    const reviewedAt = await firstValueFrom(ref.afterClosed());
    if (reviewedAt && !report.reviewedAt) {
      this.snackBar.open($localize`:@@tutorReports.reviewedDone:Informe marcado como revisado`);
    }
  }

  /** The next page starts at its first report, so the focus goes back to the list (5.4). */
  protected goToPage(event: PageEvent, list: HTMLElement): void {
    void this.router.navigate([], {
      queryParams: { [REPORT_PARAMS.page]: event.pageIndex === 0 ? null : event.pageIndex + 1 },
      queryParamsHandling: 'merge',
    });
    list.scrollTop = 0;
    list.focus();
  }

  /** A new filter starts again at the first page: the one shown may not exist with it. */
  private setFilter(param: string, value: string | null): void {
    void this.router.navigate([], {
      queryParams: { [param]: value, [REPORT_PARAMS.page]: null },
      queryParamsHandling: 'merge',
      // Typing a search should not fill the history with one entry per letter
      replaceUrl: true,
    });
  }
}
