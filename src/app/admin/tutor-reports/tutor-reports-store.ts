import { computed, inject, linkedSignal, resource, Service } from '@angular/core';

import { AuthStore } from '../../auth/auth-store';
import { AdminService } from '../../data/admin-service';
import type { TutorReport } from '../../data/tutor-report';

/**
 * The reports of «Informar de un problema» (7.4k5, D-148), shared by their page and the menu of the
 * staff, which shows how many are still to review in every page of the administration and of
 * teaching (4.5): reviewing one there lowers the number at once. Only for the administration: for a
 * teacher, nothing loads.
 */
@Service()
export class TutorReportsStore {
  private readonly admin = inject(AdminService);
  private readonly role = inject(AuthStore).role;

  private readonly loaded = resource({
    params: () => (this.role() === 'admin' ? true : undefined),
    loader: () => this.admin.listTutorReports(),
  });

  /** Newest first, marked in place as they are reviewed until the next load. */
  private readonly reportsState = linkedSignal<readonly TutorReport[]>(() =>
    this.loaded.hasValue() ? this.loaded.value() : [],
  );
  readonly reports = this.reportsState.asReadonly();

  readonly isLoading = this.loaded.isLoading;
  readonly error = computed(() => this.loaded.error());
  /** The first load: a reload keeps the list in sight. */
  readonly firstLoad = computed(() => this.loaded.isLoading() && !this.loaded.hasValue());

  /** How many are still to review: the number of the menu. */
  readonly pendingCount = computed(
    () => this.reportsState().filter((report) => report.reviewedAt === null).length,
  );

  /** Loads them again: on opening their page, the ones sent since then appear. */
  reload(): boolean {
    return this.loaded.reload();
  }

  /** «Marcar como revisado»: answers when it was, and the list and the menu show it. */
  async review(reportId: string): Promise<string> {
    const reviewedAt = await this.admin.reviewTutorReport(reportId);
    this.reportsState.update((reports) =>
      reports.map((report) => (report.id === reportId ? { ...report, reviewedAt } : report)),
    );
    return reviewedAt;
  }
}
