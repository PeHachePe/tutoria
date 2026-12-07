import { TestBed } from '@angular/core/testing';

import { SEED } from './fixtures/seed';
import {
  ADMIN_ID,
  DAM_ADVANCED_GROUP_ID,
  DAM_GROUP_ID,
  DAW_GROUP_ID,
  DAM_STUDENT_IDS,
  DAW_STUDENT_IDS,
  DAW_WEB_GROUP_ID,
  NEW_STUDENT_IDS,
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

  describe('studentRecord', () => {
    const HUGO = DAW_STUDENT_IDS[1];

    it('gives the teacher a student of theirs in the groups they teach, and only those', async () => {
      db.setSession(TEACHER_ID);

      const record = await service.studentRecord(HUGO);

      expect(record.student).toEqual({ id: HUGO, name: 'Hugo Sánchez Ferrer' });
      const ids = record.groups.map(({ id }) => id);
      expect(ids).toEqual(expect.arrayContaining([DAW_GROUP_ID, DAW_WEB_GROUP_ID]));
      const own = new Set(
        db
          .tables()
          .groups.filter((group) => group.teacherId === TEACHER_ID)
          .map(({ id }) => id),
      );
      expect(ids.every((id) => own.has(id))).toBe(true);
    });

    it('reads their attempts at those groups, with the history of the seed', async () => {
      db.setSession(TEACHER_ID);

      const record = await service.studentRecord(HUGO);

      const basic = record.groups.find(({ id }) => id === DAW_GROUP_ID);
      const started = basic?.blocks
        .flatMap(({ exercises }) => exercises)
        .filter((entry) => entry.attempt !== null);
      expect(started?.length).toBeGreaterThan(0);
      expect(basic?.lastAt).not.toBeNull();
      expect(record.groups.find(({ id }) => id === DAW_WEB_GROUP_ID)?.subject.id).not.toBe(
        basic?.subject.id,
      );
    });

    it('gives a student their own record, in every group of theirs, and no other (7.4k4)', async () => {
      db.setSession(HUGO);

      const record = await service.studentRecord(HUGO);

      expect(record.groups.map(({ id }) => id)).toEqual(
        expect.arrayContaining([DAW_GROUP_ID, DAW_WEB_GROUP_ID]),
      );
      await expect(service.studentRecord(DAW_STUDENT_IDS[0])).rejects.toMatchObject({
        kind: 'not_found',
      });
    });

    it('hides the students of other teachers, those of no group and any other user', async () => {
      db.setSession(TEACHER_ID);
      await expect(service.studentRecord(DAM_STUDENT_IDS[0])).rejects.toMatchObject({
        kind: 'not_found',
      });
      await expect(service.studentRecord(NEW_STUDENT_IDS[0])).rejects.toMatchObject({
        kind: 'not_found',
      });
      await expect(service.studentRecord(TEACHER_ID)).rejects.toMatchObject({
        kind: 'not_found',
      });
      await expect(service.studentRecord('missing')).rejects.toMatchObject({ kind: 'not_found' });

      // Javier gives a split of 1.º DAW A nobody is enrolled in yet
      db.setSession(OTHER_TEACHER_ID);
      await expect(service.studentRecord(HUGO)).rejects.toMatchObject({ kind: 'not_found' });
    });

    it('gives the administration any student, also one of no group', async () => {
      db.setSession(ADMIN_ID);

      await expect(service.studentRecord(DAM_STUDENT_IDS[0])).resolves.toMatchObject({
        groups: expect.arrayContaining([expect.objectContaining({ id: DAM_GROUP_ID })]),
      });
      await expect(service.studentRecord(NEW_STUDENT_IDS[0])).resolves.toMatchObject({
        groups: [],
      });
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
