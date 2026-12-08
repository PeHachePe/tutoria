import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { DataError } from '../../data/data-error';
import type { AssignedGroup } from '../../data/exercise';
import { TutorService } from '../../data/tutor-service';
import { EXAM_MODE, provideExamMode } from './exam-mode';

const GROUP: AssignedGroup = {
  id: 'web',
  name: '1.º DAW A',
  label: null,
  subject: { id: 's', name: 'Desarrollo web', sourceLocale: 'es', translations: {} },
  schoolYear: '2026/27',
};

describe('the exam mode of the student area (D-150)', () => {
  let groups: () => Promise<readonly AssignedGroup[]>;
  let changed: () => void;
  let stop: ReturnType<typeof vi.fn<() => void>>;

  function setUp() {
    stop = vi.fn<() => void>();
    const tutor: Partial<TutorService> = {
      examGroups: () => groups(),
      watchExamGroups: (onChange) => {
        changed = onChange;
        return stop;
      },
    };
    TestBed.configureTestingModule({
      providers: [{ provide: TutorService, useValue: tutor }, provideExamMode()],
    });
    return TestBed.inject(EXAM_MODE);
  }

  async function settle() {
    await TestBed.inject(ApplicationRef).whenStable();
  }

  it('is off without groups in exam mode, and on with one', async () => {
    groups = () => Promise.resolve([]);
    const examMode = setUp();
    await settle();
    expect(examMode.on()).toBe(false);
    expect(examMode.groups()).toEqual([]);

    groups = () => Promise.resolve([GROUP]);
    examMode.check();
    await settle();

    expect(examMode.on()).toBe(true);
    expect(examMode.groups()).toEqual([GROUP]);
  });

  it('reads them again when Realtime tells a change, and stops watching with the area', async () => {
    groups = () => Promise.resolve([]);
    const examMode = setUp();
    await settle();

    groups = () => Promise.resolve([GROUP]);
    changed();
    await settle();
    expect(examMode.on()).toBe(true);

    expect(stop).not.toHaveBeenCalled();
    TestBed.resetTestingModule();
    expect(stop).toHaveBeenCalledOnce();
  });

  it('keeps the tutors on when the groups fail to load: the server refuses them anyway', async () => {
    groups = () => Promise.reject(new DataError('network'));
    const examMode = setUp();
    await settle();

    expect(examMode.on()).toBe(false);
    expect(examMode.groups()).toEqual([]);
  });
});
