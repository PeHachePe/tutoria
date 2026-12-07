import { TestBed } from '@angular/core/testing';

import { provideSessionOf, restoreSession } from '../../auth/auth-testing';
import { AdminService } from '../../data/admin-service';
import { DataError } from '../../data/data-error';
import type { TutorReport } from '../../data/tutor-report';
import { tutorReport } from '../../data/tutor-report-testing';
import type { Role } from '../../data/user';
import { TutorReportsStore } from './tutor-reports-store';

describe('TutorReportsStore (7.4k5)', () => {
  let reports: TutorReport[];
  let listTutorReports: ReturnType<typeof vi.fn<AdminService['listTutorReports']>>;
  let reviewTutorReport: ReturnType<typeof vi.fn<AdminService['reviewTutorReport']>>;

  async function storeAs(role: Role): Promise<TutorReportsStore> {
    TestBed.configureTestingModule({
      providers: [
        provideSessionOf(role),
        { provide: AdminService, useValue: { listTutorReports, reviewTutorReport } },
      ],
    });
    await restoreSession();
    return TestBed.inject(TutorReportsStore);
  }

  async function loaded(store: TutorReportsStore): Promise<void> {
    await vi.waitFor(() => {
      TestBed.tick();
      expect(store.isLoading()).toBe(false);
    });
  }

  beforeEach(() => {
    reports = [
      tutorReport({ id: 'a' }),
      tutorReport({ id: 'b' }),
      tutorReport({ id: 'c', reviewedAt: '2026-12-07T11:00:00.000Z' }),
    ];
    listTutorReports = vi.fn(() => Promise.resolve(reports));
    reviewTutorReport = vi.fn(() => Promise.resolve('2026-12-07T12:00:00.000Z'));
  });

  it('loads nothing for a teacher, whose menu has no reports', async () => {
    const store = await storeAs('teacher');
    TestBed.tick();

    expect(listTutorReports).not.toHaveBeenCalled();
    expect(store.reports()).toEqual([]);
    expect(store.pendingCount()).toBe(0);
  });

  it('loads them for the administration, counting those still to review', async () => {
    const store = await storeAs('admin');
    expect(store.firstLoad()).toBe(true);
    await loaded(store);

    expect(store.firstLoad()).toBe(false);
    expect(store.reports().map((report) => report.id)).toEqual(['a', 'b', 'c']);
    expect(store.pendingCount()).toBe(2);
  });

  it('marks one as reviewed in place, which lowers the count at once', async () => {
    const store = await storeAs('admin');
    await loaded(store);

    expect(await store.review('a')).toBe('2026-12-07T12:00:00.000Z');

    expect(reviewTutorReport).toHaveBeenCalledWith('a');
    expect(store.reports()[0].reviewedAt).toBe('2026-12-07T12:00:00.000Z');
    expect(store.reports()[1].reviewedAt).toBeNull();
    expect(store.pendingCount()).toBe(1);
  });

  it('loads them again, keeping the list in sight, and says when they do not load', async () => {
    const store = await storeAs('admin');
    await loaded(store);
    reports = [...reports, tutorReport({ id: 'd' })];

    expect(store.reload()).toBe(true);
    expect(store.firstLoad()).toBe(false);
    await loaded(store);
    expect(store.pendingCount()).toBe(3);

    listTutorReports.mockRejectedValueOnce(new DataError('unavailable'));
    store.reload();
    await loaded(store);
    expect(store.error()).toEqual(new DataError('unavailable'));
  });
});
