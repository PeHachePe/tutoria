import type { ContentLocale } from '../../data/localized-text';
import type { TutorReport } from '../../data/tutor-report';
import { searchable } from '../../shared/searchable';
import { reportPlace } from './report-labels';

/** Reports in a page of the list: those of a day or two, with what each one says, in sight. */
export const REPORTS_PAGE_SIZE = 10;

/** Which reports the page shows: those still to review, those reviewed or all. */
export type ReportStatusFilter = 'pending' | 'reviewed' | 'all';

export interface ReportFilters {
  readonly search: string;
  readonly status: ReportStatusFilter;
}

/**
 * The reports of the status chosen whose student, place or comment holds every word searched for,
 * without accents nor capitals (7.4k5): «lucia bucles» finds Lucía's report about an exercise of
 * loops.
 */
export function filterReports(
  reports: readonly TutorReport[],
  { search, status }: ReportFilters,
  locale: ContentLocale,
): TutorReport[] {
  const words = searchable(search).split(/\s+/).filter(Boolean);
  return reports.filter((report) => {
    if (status === 'pending' && report.reviewedAt !== null) return false;
    if (status === 'reviewed' && report.reviewedAt === null) return false;
    if (words.length === 0) return true;
    const text = searchable(
      [report.student.name, reportPlace(report, locale), report.comment ?? ''].join(' '),
    );
    return words.every((word) => text.includes(word));
  });
}
