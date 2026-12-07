import { inject, Service } from '@angular/core';

import { toUserEntry } from '../admin/user-entry';
import {
  AdminService,
  type CreateStudentsResult,
  type DisableResult,
  type FinishedStudent,
  type NewStudent,
  type NewUser,
  type SubjectDraft,
  type UserChanges,
  type UserEntry,
} from '../admin-service';
import type { AiModelCheck, AiProviderSetting } from '../ai-provider-setting';
import { DataError } from '../data-error';
import { groupName } from '../group-name';
import { isOpenClass } from '../school-year';
import type { Subject } from '../subject';
import type { ReportedTurn, TutorReport } from '../tutor-report';
import type { StudentPage } from '../tutor/tutor-tools';
import type { AppLocale } from '../../core/i18n/locale';
import type { AppUser } from '../user';
import { SUPABASE_CLIENT } from './supabase-client';
import { check, toFunctionDataError, unwrap } from './supabase-error';
import type { Json } from './database.types';
import { type Row, toAppUser, toExercise, toIso, toIsoOrNull, toSubject } from './supabase-rows';

/** The Edge Function of the accounts (`supabase/functions/admin-users`). */
export const ADMIN_USERS_FUNCTION = 'admin-users';

/** The Edge Function that checks a setting of the AI provider (`supabase/functions/ai-check`). */
export const AI_CHECK_FUNCTION = 'ai-check';

/** The row of `app_setting` with the active provider (2.3). */
export const AI_PROVIDER_KEY = 'ai_provider';

/**
 * The administration in Supabase (5.1a, D-072). The list of accounts is read from `app_user`, which
 * the RLS gives whole to the administration; the accounts are created and changed by the Edge
 * Function `admin-users`, the only one with the API of administration of Auth. Its 409 (an email
 * with an account, a change the rules forbid) arrives as `invalid`. The subjects and the setting of
 * the provider are tables the RLS opens to the administration, whose checks give `invalid` (23514);
 * the Edge Function `ai-check` tries a setting (5.3a). The groups are in `SupabaseGroupService`.
 */
@Service({ autoProvided: false })
export class SupabaseAdminService extends AdminService {
  private readonly supabase = inject(SUPABASE_CLIENT);

  /**
   * One query, with the groups embedded. Those taught go by their own key: through `enrollment`,
   * `app_user` also reaches `class_group`, and PostgREST would not know which way to go.
   */
  async listUsers(): Promise<UserEntry[]> {
    const rows = unwrap(
      await this.supabase
        .from('app_user')
        .select(
          '*, taught:class_group!class_group_teacher_id_fkey(label, school_class(name)), enrollment(class_group(label, school_class(name))), class_member(outcome, school_class(name, school_year, reopened)), data_deletion_request(requested_at)',
        ),
    );
    return rows
      .map(({ taught, enrollment, class_member, data_deletion_request, ...user }) =>
        toUserEntry(
          toAppUser(user),
          taught.map((group) => groupName(group.school_class.name, group.label)),
          enrollment.map((row) =>
            groupName(row.class_group.school_class.name, row.class_group.label),
          ),
          class_member.map(({ outcome, school_class }) => ({
            name: school_class.name,
            schoolYear: school_class.school_year,
            outcome,
            open: isOpenClass(
              { schoolYear: school_class.school_year, reopened: school_class.reopened },
              new Date(),
            ),
          })),
          data_deletion_request ? toIso(data_deletion_request.requested_at) : null,
        ),
      )
      .sort((a, b) => a.user.name.localeCompare(b.user.name, 'es'));
  }

  createUser(user: NewUser): Promise<AppUser> {
    return this.callFunction({ action: 'create', ...user });
  }

  async createStudents(students: readonly NewStudent[]): Promise<CreateStudentsResult> {
    const { data, error } = await this.supabase.functions.invoke<
      Omit<CreateStudentsResult, 'created'> & { created: Row<'app_user'>[] }
    >(ADMIN_USERS_FUNCTION, { body: { action: 'create_students', students } });
    if (error) throw toFunctionDataError(error);
    if (!data) throw new DataError('unknown', 'The result came back empty');
    return { ...data, created: data.created.map(toAppUser) };
  }

  updateUser(userId: string, changes: UserChanges): Promise<AppUser> {
    return this.callFunction({ action: 'update', userId, changes });
  }

  /** Sorted here as the mock data does: the collation of the database may not be Spanish. */
  async listFinishedStudents(): Promise<FinishedStudent[]> {
    return unwrap(await this.supabase.rpc('finished_students'))
      .map(({ id, name, email, outcome, class_name, school_year }) => ({
        student: { id, name, email },
        outcome,
        className: class_name,
        schoolYear: school_year,
      }))
      .sort((a, b) => a.student.name.localeCompare(b.student.name, 'es'));
  }

  async disableUsers(userIds: readonly string[]): Promise<DisableResult> {
    const { data, error } = await this.supabase.functions.invoke<DisableResult>(
      ADMIN_USERS_FUNCTION,
      { body: { action: 'disable', userIds } },
    );
    if (error) throw toFunctionDataError(error);
    if (!data) throw new DataError('unknown', 'The result came back empty');
    return data;
  }

  /** Sorted here as the mock data does: the collation of the database may not be Spanish. */
  async listSubjects(): Promise<Subject[]> {
    return unwrap(await this.supabase.from('subject').select())
      .map(toSubject)
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }

  async saveSubject({ id, name, sourceLocale, translations }: SubjectDraft): Promise<Subject> {
    const row = {
      name: name.trim(),
      source_locale: sourceLocale,
      translations: translations as Record<string, Json>,
    };
    const query =
      id === undefined
        ? this.supabase.from('subject').insert(row)
        : this.supabase.from('subject').update(row).eq('id', id);
    return toSubject(unwrap(await query.select().single()));
  }

  async getAiProvider(): Promise<AiProviderSetting | null> {
    const row = unwrap(
      await this.supabase
        .from('app_setting')
        .select('value')
        .eq('key', AI_PROVIDER_KEY)
        .maybeSingle(),
    );
    // The check of the table gives it this shape (is_valid_ai_provider); without the row, none yet
    return row === null ? null : (row.value as unknown as AiProviderSetting);
  }

  async setAiProvider(setting: AiProviderSetting): Promise<void> {
    check(
      await this.supabase
        .from('app_setting')
        .upsert({ key: AI_PROVIDER_KEY, value: setting as unknown as NonNullable<Json> }),
    );
  }

  async checkAiProvider(setting: AiProviderSetting): Promise<AiModelCheck[]> {
    const { data, error } = await this.supabase.functions.invoke<AiModelCheck[]>(
      AI_CHECK_FUNCTION,
      { body: setting },
    );
    if (error) throw toFunctionDataError(error);
    if (!data) throw new DataError('unknown', 'The check came back empty');
    return data;
  }

  private async callFunction(body: object): Promise<AppUser> {
    const { data, error } = await this.supabase.functions.invoke<Row<'app_user'>>(
      ADMIN_USERS_FUNCTION,
      { body },
    );
    if (error) throw toFunctionDataError(error);
    if (!data) throw new DataError('unknown', 'The user came back empty');
    return toAppUser(data);
  }

  async listTutorReports(): Promise<TutorReport[]> {
    const rows = unwrap(
      await this.supabase
        .from('tutor_report')
        .select('*, app_user!tutor_report_user_id_fkey(id, name), attempt(exercise(*))')
        .order('created_at', { ascending: false }),
    );
    return rows.map((row) => toTutorReport(row, row.app_user, row.attempt?.exercise ?? null));
  }

  async reviewTutorReport(reportId: string): Promise<string> {
    return toIso(unwrap(await this.supabase.rpc('review_tutor_report', { report_id: reportId })));
  }
}

/** A row of `tutor_report` with its student and the exercise of its attempt. */
function toTutorReport(
  row: Row<'tutor_report'>,
  student: { readonly id: string; readonly name: string },
  exercise: Row<'exercise'> | null,
): TutorReport {
  return {
    id: row.id,
    student,
    // The checks of the table keep these values
    conversation: row.conversation as TutorReport['conversation'],
    ...(row.attempt_id ? { attemptId: row.attempt_id } : {}),
    ...(exercise ? { exercise: toExercise(exercise) } : {}),
    ...(row.page ? { page: row.page as StudentPage } : {}),
    ...(row.comment ? { comment: row.comment } : {}),
    // Written by the app of the student as `ReportedTurn`: shown as text, never run
    turns: row.turns as unknown as ReportedTurn[],
    language: row.language as AppLocale,
    appVersion: row.app_version,
    browser: row.browser,
    createdAt: toIso(row.created_at),
    reviewedAt: toIsoOrNull(row.reviewed_at),
  };
}
