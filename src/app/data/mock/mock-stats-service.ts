import { inject, Service } from '@angular/core';

import { DataError } from '../data-error';
import { type GroupHistory, StatsService, type StudentRecord } from '../stats-service';
import { studentRecordOf } from '../student-record';
import { groupHistoryOf } from './group-history';
import { canManageGroup, classOfGroup, enrolledGroupIds, findRow, now } from './mock-access';
import { MockDb } from './mock-db';
import { MockNetwork } from './mock-network';

/**
 * The history of a group over MockDb (ficha 09) and the page of a student (ficha 14): its teacher or
 * the administration read them.
 */
@Service({ autoProvided: false })
export class MockStatsService extends StatsService {
  private readonly db = inject(MockDb);
  private readonly network = inject(MockNetwork);

  groupHistory(groupId: string): Promise<GroupHistory> {
    return this.network.request(() => {
      const user = this.db.requireUser('teacher', 'admin');
      const tables = this.db.tables();
      const group = tables.groups.find((candidate) => candidate.id === groupId);
      if (!group || !canManageGroup(user, group)) {
        throw new DataError('not_found');
      }
      return groupHistoryOf(tables, groupId);
    });
  }

  /**
   * As the row level security: a teacher reads a student enrolled in a group they teach, and of
   * them only those groups (D-062); the administration, any student and all their groups; and a
   * student, their own record, for the queries of the tutor (7.4k4).
   */
  studentRecord(studentId: string): Promise<StudentRecord> {
    return this.network.request(() => {
      const user = this.db.requireUser('teacher', 'admin', 'student');
      if (user.role === 'student' && user.id !== studentId) throw new DataError('not_found');
      const tables = this.db.tables();
      const student = tables.users.find(
        (candidate) => candidate.id === studentId && candidate.role === 'student',
      );
      const enrolled = enrolledGroupIds(tables, studentId);
      const groups = tables.groups.filter(
        (group) =>
          enrolled.has(group.id) && (user.role === 'student' || canManageGroup(user, group)),
      );
      if (!student || (user.role !== 'admin' && groups.length === 0)) {
        throw new DataError('not_found');
      }
      const assignments = tables.assignments.filter((assignment) =>
        groups.some((group) => group.id === assignment.groupId),
      );
      const assignmentIds = new Set(assignments.map(({ id }) => id));
      const attempts = tables.attempts.filter(
        (attempt) =>
          attempt.userId === studentId && assignmentIds.has(attempt.assignmentId as string),
      );
      const attemptIds = new Set(attempts.map(({ id }) => id));
      return studentRecordOf({
        student: { id: student.id, name: student.name },
        groups: groups.map((group) => {
          const schoolClass = classOfGroup(tables, group);
          return {
            id: group.id,
            name: schoolClass.name,
            label: group.label,
            schoolYear: schoolClass.schoolYear,
            subject: findRow(tables.subjects, group.subjectId),
            blocks: tables.classBlocks.filter((block) => block.groupId === group.id),
            assignments: assignments
              .filter((assignment) => assignment.groupId === group.id)
              .map((assignment) => ({
                ...assignment,
                exercise: findRow(tables.exercises, assignment.exerciseId),
              })),
          };
        }),
        attempts,
        events: tables.events.filter((event) => attemptIds.has(event.attemptId)),
        interactions: tables.interactions.filter((interaction) =>
          attemptIds.has(interaction.attemptId),
        ),
        now: now(),
      });
    });
  }

  latestGroupId(): Promise<string | null> {
    return this.network.request(() => {
      const user = this.db.requireUser('teacher', 'admin');
      const tables = this.db.tables();
      // By assignment; an attempt without one (a tryout of the bank) finds no group
      const groupOf = new Map<string | null, string>(
        tables.assignments.map((assignment) => [assignment.id, assignment.groupId]),
      );
      const own = new Set(
        tables.groups.filter((group) => canManageGroup(user, group)).map((group) => group.id),
      );
      const latest = tables.attempts
        .filter((attempt) => own.has(groupOf.get(attempt.assignmentId) as string))
        .reduce<(typeof tables.attempts)[number] | null>(
          (best, attempt) => (best === null || attempt.updatedAt > best.updatedAt ? attempt : best),
          null,
        );
      return latest ? (groupOf.get(latest.assignmentId) as string) : null;
    });
  }
}
