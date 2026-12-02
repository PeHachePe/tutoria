import { TestBed } from '@angular/core/testing';

import { SEED } from './fixtures/seed';
import {
  ADMIN_ID,
  DAM_ADVANCED_GROUP_ID,
  DAM_GROUP_ID,
  DAW_GROUP_ID,
  DAW_STUDENT_IDS,
  DAW_WEB_GROUP_ID,
  OTHER_TEACHER_ID,
  TEACHER_ID,
} from './fixtures/users';
import { groupHistoryOf } from './group-history';
import { MockDb } from './mock-db';
import { MockNetwork } from './mock-network';
import { MockStatsService } from './mock-stats-service';

describe('MockStatsService', () => {
  let service: MockStatsService;
  let db: MockDb;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [MockStatsService] });
    TestBed.inject(MockNetwork).setLatency({ min: 0, max: 0 });
    db = TestBed.inject(MockDb);
    service = TestBed.inject(MockStatsService);
  });

  afterEach(() => localStorage.clear());

  it('gives the teacher the history of their group', async () => {
    db.setSession(TEACHER_ID);

    await expect(service.groupHistory(DAW_GROUP_ID)).resolves.toEqual(
      groupHistoryOf(SEED, DAW_GROUP_ID),
    );
  });

  it('gives the administration the history of any group', async () => {
    db.setSession(ADMIN_ID);

    await expect(service.groupHistory(DAM_GROUP_ID)).resolves.toMatchObject({ students: 7 });
  });

  it('hides the groups of other teachers and those that do not exist', async () => {
    db.setSession(TEACHER_ID);

    await expect(service.groupHistory(DAM_GROUP_ID)).rejects.toMatchObject({ kind: 'not_found' });
    await expect(service.groupHistory('missing')).rejects.toMatchObject({ kind: 'not_found' });
  });

  describe('latestGroupId', () => {
    /** An attempt of `groupId` changes after all the others. */
    function touchAttemptOf(groupId: string): void {
      const assignmentIds = new Set(
        db
          .tables()
          .assignments.filter((assignment) => assignment.groupId === groupId)
          .map(({ id }) => id),
      );
      const target = db
        .tables()
        .attempts.find((attempt) => assignmentIds.has(attempt.assignmentId ?? ''));
      db.update('attempts', (attempts) =>
        attempts.map((attempt) =>
          attempt === target ? { ...attempt, updatedAt: '2099-01-01T00:00:00.000Z' } : attempt,
        ),
      );
    }

    it('is the group of the attempt that changed last', async () => {
      db.setSession(TEACHER_ID);
      touchAttemptOf(DAW_WEB_GROUP_ID);

      await expect(service.latestGroupId()).resolves.toBe(DAW_WEB_GROUP_ID);
    });

    it('leaves out the groups of other teachers, not for the administration', async () => {
      touchAttemptOf(DAM_ADVANCED_GROUP_ID);

      db.setSession(TEACHER_ID);
      await expect(service.latestGroupId()).resolves.not.toBe(DAM_ADVANCED_GROUP_ID);
      db.setSession(OTHER_TEACHER_ID);
      await expect(service.latestGroupId()).resolves.toBe(DAM_ADVANCED_GROUP_ID);
      db.setSession(ADMIN_ID);
      await expect(service.latestGroupId()).resolves.toBe(DAM_ADVANCED_GROUP_ID);
    });

    it('is null without attempts', async () => {
      db.setSession(TEACHER_ID);
      db.update('attempts', () => []);

      await expect(service.latestGroupId()).resolves.toBeNull();
    });

    it('is forbidden to a student', async () => {
      db.setSession(DAW_STUDENT_IDS[0]);

      await expect(service.latestGroupId()).rejects.toMatchObject({ kind: 'forbidden' });
    });
  });

  it('is forbidden to a student and needs a session', async () => {
    db.setSession(DAW_STUDENT_IDS[0]);
    await expect(service.groupHistory(DAW_GROUP_ID)).rejects.toMatchObject({ kind: 'forbidden' });

    db.setSession(null);
    await expect(service.groupHistory(DAW_GROUP_ID)).rejects.toMatchObject({
      kind: 'unauthorized',
    });
  });
});
