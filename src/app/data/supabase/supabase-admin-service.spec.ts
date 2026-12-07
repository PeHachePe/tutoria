import { TestBed } from '@angular/core/testing';

import { toUserEntry } from '../admin/user-entry';
import { SupabaseAdminService } from './supabase-admin-service';
import { toAppUser, toExercise, toSubject } from './supabase-rows';
import { reportedTurn, tutorReport } from '../tutor-report-testing';
import {
  appUserRow,
  exerciseRow,
  FakeSupabaseServer,
  provideFakeSupabase,
  subjectRow,
} from './supabase-testing';

const USERS = '/rest/v1/app_user';
const ADMIN_USERS = '/functions/v1/admin-users';
const SUBJECTS = '/rest/v1/subject';
const SETTINGS = '/rest/v1/app_setting';
const AI_CHECK = '/functions/v1/ai-check';
const SETTING = { baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-4', fallbacks: ['x'] };

describe('SupabaseAdminService', () => {
  let server: FakeSupabaseServer;
  let service: SupabaseAdminService;

  beforeEach(() => {
    server = new FakeSupabaseServer();
    TestBed.configureTestingModule({
      providers: [SupabaseAdminService, provideFakeSupabase(server)],
    });
    service = TestBed.inject(SupabaseAdminService);
  });

  describe('listUsers', () => {
    it('reads every account of app_user, by name, with the groups it teaches and its enrollments', async () => {
      const marta = appUserRow({ id: 'marta', name: 'Marta Ibáñez', role: 'teacher' });
      const alvaro = appUserRow({ id: 'alvaro', name: 'Álvaro Ruiz' });
      server.on('GET', USERS, {
        body: [
          {
            ...marta,
            taught: [
              { label: null, school_class: { name: '1.º DAW A' } },
              { label: 'Desdoble inglés', school_class: { name: '1.º DAW A' } },
            ],
            enrollment: [],
            class_member: [],
            data_deletion_request: null,
          },
          {
            ...alvaro,
            taught: [],
            enrollment: [{ class_group: { label: null, school_class: { name: '1.º DAW A' } } }],
            class_member: [
              {
                outcome: 'promotes',
                school_class: { name: '1.º DAW A', school_year: '2025/26', reopened: false },
              },
              {
                outcome: null,
                school_class: { name: '1.º DAW B', school_year: '2025/26', reopened: true },
              },
            ],
            // A one-to-one embed: an object, or null without a request (7.4e)
            data_deletion_request: { requested_at: '2026-12-01T10:00:00+00:00' },
          },
        ],
      });

      await expect(service.listUsers()).resolves.toEqual([
        toUserEntry(
          toAppUser(alvaro),
          [],
          ['1.º DAW A'],
          [
            { name: '1.º DAW A', schoolYear: '2025/26', outcome: 'promotes', open: false },
            // Of a past year but reopened: still open (7.4e)
            { name: '1.º DAW B', schoolYear: '2025/26', outcome: null, open: true },
          ],
          '2026-12-01T10:00:00.000Z',
        ),
        toUserEntry(toAppUser(marta), ['1.º DAW A', '1.º DAW A · Desdoble inglés'], []),
      ]);
      // The groups taught by their own key: through enrollment, app_user reaches class_group too;
      // and the classes of a student with their evaluation (5.2g)
      expect(server.sentTo('GET', USERS)[0].params.get('select')).toBe(
        '*,taught:class_group!class_group_teacher_id_fkey(label,school_class(name)),enrollment(class_group(label,school_class(name))),class_member(outcome,school_class(name,school_year,reopened)),data_deletion_request(requested_at)',
      );
    });

    it('turns a failure into a data error', async () => {
      server.on('GET', USERS, { status: 403, body: { message: 'No', code: '42501' } });

      await expect(service.listUsers()).rejects.toMatchObject({ kind: 'forbidden' });
    });
  });

  describe('createStudents (5.2h)', () => {
    it('asks the function for the accounts, and says which it created', async () => {
      const row = appUserRow({ id: 'ana', name: 'Ana Pérez' });
      server.on('POST', ADMIN_USERS, {
        body: { created: [row], existing: ['lucia@x.es'], failed: ['rota@x.es'] },
      });
      const students = [{ name: 'Ana Pérez', email: 'ana@x.es', password: 'contraseña segura' }];

      await expect(service.createStudents(students)).resolves.toEqual({
        created: [toAppUser(row)],
        existing: ['lucia@x.es'],
        failed: ['rota@x.es'],
      });
      expect(server.sentTo('POST', ADMIN_USERS)[0].body).toEqual({
        action: 'create_students',
        students,
      });
    });

    it('turns a failure of the function into its kind, and an empty answer into unknown', async () => {
      server.on('POST', ADMIN_USERS, { status: 400, body: { message: 'No' } });
      await expect(service.createStudents([])).rejects.toMatchObject({ kind: 'invalid' });

      server.on('POST', ADMIN_USERS, { body: null });
      await expect(service.createStudents([])).rejects.toMatchObject({ kind: 'unknown' });
    });
  });

  describe('createUser', () => {
    it('asks the Edge Function admin-users for the account', async () => {
      const row = appUserRow({ id: 'clara', name: 'Clara Fuentes', role: 'teacher' });
      server.on('POST', ADMIN_USERS, { body: row });
      const user = {
        name: 'Clara Fuentes',
        email: 'clara@tutoria.test',
        role: 'teacher' as const,
        password: 'contraseña segura',
      };

      await expect(service.createUser(user)).resolves.toEqual(toAppUser(row));
      expect(server.sentTo('POST', ADMIN_USERS)[0].body).toEqual({ action: 'create', ...user });
    });

    it('takes an email that already has an account as invalid', async () => {
      server.on('POST', ADMIN_USERS, { status: 409, body: { message: 'Taken' } });

      await expect(
        service.createUser({ name: 'L', email: 'l@tutoria.test', role: 'student', password: 'x' }),
      ).rejects.toMatchObject({ kind: 'invalid' });
    });
  });

  describe('updateUser', () => {
    it('sends the changes of the user to the function', async () => {
      const row = appUserRow({ id: 'lucia', status: 'disabled' });
      server.on('POST', ADMIN_USERS, { body: row });

      await expect(service.updateUser('lucia', { status: 'disabled' })).resolves.toEqual(
        toAppUser(row),
      );
      expect(server.sentTo('POST', ADMIN_USERS)[0].body).toEqual({
        action: 'update',
        userId: 'lucia',
        changes: { status: 'disabled' },
      });
    });

    it.each([
      [403, 'forbidden'],
      [404, 'not_found'],
      [409, 'invalid'],
    ])('turns a %i of the function into %s', async (status, kind) => {
      server.on('POST', ADMIN_USERS, { status, body: { message: 'No' } });

      await expect(service.updateUser('lucia', { role: 'teacher' })).rejects.toMatchObject({
        kind,
      });
    });

    it('does not take an empty answer as a user', async () => {
      server.on('POST', ADMIN_USERS, { body: null });

      await expect(service.updateUser('lucia', { name: 'Lucía' })).rejects.toMatchObject({
        kind: 'unknown',
      });
    });
  });

  describe('the accounts left after the final evaluation (5.2g)', () => {
    it('lists the finished students the RPC gives, by name', async () => {
      server.on('POST', '/rest/v1/rpc/finished_students', {
        body: [
          {
            id: 'lucia',
            name: 'Lucía',
            email: 'lucia@x',
            outcome: 'graduates',
            class_name: '2.º DAW A',
            school_year: '2025/26',
          },
          {
            id: 'ana',
            name: 'Ana',
            email: 'ana@x',
            outcome: 'leaves',
            class_name: '1.º DAM B',
            school_year: '2025/26',
          },
        ],
      });

      await expect(service.listFinishedStudents()).resolves.toEqual([
        {
          student: { id: 'ana', name: 'Ana', email: 'ana@x' },
          outcome: 'leaves',
          className: '1.º DAM B',
          schoolYear: '2025/26',
        },
        {
          student: { id: 'lucia', name: 'Lucía', email: 'lucia@x' },
          outcome: 'graduates',
          className: '2.º DAW A',
          schoolYear: '2025/26',
        },
      ]);
    });

    it('disables several accounts with the function, and says which it could not', async () => {
      server.on('POST', ADMIN_USERS, { body: { disabled: ['lucia'], failed: ['ana'] } });

      await expect(service.disableUsers(['lucia', 'ana'])).resolves.toEqual({
        disabled: ['lucia'],
        failed: ['ana'],
      });
      expect(server.sentTo('POST', ADMIN_USERS)[0].body).toEqual({
        action: 'disable',
        userIds: ['lucia', 'ana'],
      });
    });

    it('turns a failure of the function into its kind, and an empty answer into unknown', async () => {
      server.on('POST', ADMIN_USERS, { status: 403, body: { message: 'No' } });
      await expect(service.disableUsers(['lucia'])).rejects.toMatchObject({ kind: 'forbidden' });

      server.on('POST', ADMIN_USERS, { body: null });
      await expect(service.disableUsers(['lucia'])).rejects.toMatchObject({ kind: 'unknown' });
    });
  });

  describe('subjects', () => {
    it('reads them by name, in Spanish', async () => {
      const web = subjectRow({ id: 'web', name: 'Desarrollo web' });
      const basic = subjectRow({ id: 'basic', name: 'Programación básica' });
      const advanced = subjectRow({ id: 'adv', name: 'Álgebra' });
      server.on('GET', SUBJECTS, { body: [basic, web, advanced] });

      await expect(service.listSubjects()).resolves.toEqual([advanced, web, basic].map(toSubject));
    });

    it('creates a new one, trimmed', async () => {
      const row = subjectRow({ id: 'db', name: 'Bases de datos' });
      server.on('POST', SUBJECTS, { body: row });

      const saved = await service.saveSubject({
        name: ' Bases de datos ',
        sourceLocale: 'es',
        translations: { en: { name: 'Databases' } },
      });

      expect(saved).toEqual(toSubject(row));
      expect(server.sentTo('POST', SUBJECTS)[0].body).toEqual({
        name: 'Bases de datos',
        source_locale: 'es',
        translations: { en: { name: 'Databases' } },
      });
    });

    it('edits the one of its id', async () => {
      const row = subjectRow({ id: 'db', name: 'Bases' });
      server.on('PATCH', SUBJECTS, { body: row });

      await service.saveSubject({ ...toSubject(row) });

      expect(server.sentTo('PATCH', SUBJECTS)[0].params.get('id')).toBe('eq.db');
    });

    it('takes a check of the table as invalid', async () => {
      server.on('POST', SUBJECTS, { status: 400, body: { message: 'No', code: '23514' } });

      await expect(
        service.saveSubject({ name: 'X', sourceLocale: 'es', translations: {} }),
      ).rejects.toMatchObject({ kind: 'invalid' });
    });
  });

  describe('AI provider', () => {
    it('reads the row ai_provider of app_setting', async () => {
      server.on('GET', SETTINGS, { body: { value: SETTING } });

      await expect(service.getAiProvider()).resolves.toEqual(SETTING);
      expect(server.sentTo('GET', SETTINGS)[0].params.get('key')).toBe('eq.ai_provider');
    });

    it('reads null while there is no row ai_provider', async () => {
      server.on('GET', SETTINGS, { body: [] });

      await expect(service.getAiProvider()).resolves.toBeNull();
    });

    it('writes it, and takes its check as invalid', async () => {
      server.on('POST', SETTINGS, { status: 201, body: null });
      await service.setAiProvider(SETTING);
      expect(server.sentTo('POST', SETTINGS)[0].body).toEqual({
        key: 'ai_provider',
        value: SETTING,
      });

      server.on('POST', SETTINGS, { status: 400, body: { message: 'No', code: '23514' } });
      await expect(service.setAiProvider(SETTING)).rejects.toMatchObject({ kind: 'invalid' });
    });

    it('asks the Edge Function ai-check for the check of a setting', async () => {
      const checks = [
        { model: 'llama-4', ms: 300 },
        { model: 'x', problem: 'not_found' },
      ];
      server.on('POST', AI_CHECK, { body: checks });

      await expect(service.checkAiProvider(SETTING)).resolves.toEqual(checks);
      expect(server.sentTo('POST', AI_CHECK)[0].body).toEqual(SETTING);
    });

    it('turns a failure of the check into a data error, and an empty answer too', async () => {
      server.on('POST', AI_CHECK, { status: 429, body: { message: 'Wait' } });
      await expect(service.checkAiProvider(SETTING)).rejects.toMatchObject({
        kind: 'rate_limited',
      });

      server.on('POST', AI_CHECK, { body: null });
      await expect(service.checkAiProvider(SETTING)).rejects.toMatchObject({ kind: 'unknown' });
    });
  });

  describe('the reports of the tutor (7.4k5)', () => {
    const REPORTS = '/rest/v1/tutor_report';
    const turns = [reportedTurn()];
    const row = {
      id: 'report-1',
      user_id: 'lucia',
      conversation: 'general',
      attempt_id: null,
      page: 'catalog',
      comment: null,
      turns,
      language: 'es',
      app_version: '0.9.0',
      browser: 'Firefox',
      created_at: '2026-12-07T10:05:00+00:00',
      reviewed_at: null,
      app_user: { id: 'lucia', name: 'Lucía Martín Gómez' },
      attempt: null,
    };

    it('lists them newest first, with the student and the exercise of the attempt', async () => {
      const exercise = exerciseRow();
      server.on('GET', REPORTS, {
        body: [
          row,
          {
            ...row,
            id: 'report-2',
            conversation: 'exercise',
            attempt_id: 'attempt-1',
            page: null,
            comment: 'Me dio la solución',
            reviewed_at: '2026-12-07T11:00:00+00:00',
            attempt: { exercise },
          },
        ],
      });

      const [general, ofExercise] = await service.listTutorReports();

      const [request] = server.sentTo('GET', REPORTS);
      expect(request.params.get('order')).toBe('created_at.desc');
      expect(general).toEqual(
        tutorReport({ id: 'report-1', turns, createdAt: '2026-12-07T10:05:00.000Z' }),
      );
      expect(ofExercise).toEqual({
        ...tutorReport({ id: 'report-2', turns, createdAt: '2026-12-07T10:05:00.000Z' }),
        conversation: 'exercise',
        attemptId: 'attempt-1',
        exercise: toExercise(exercise),
        page: undefined,
        comment: 'Me dio la solución',
        reviewedAt: '2026-12-07T11:00:00.000Z',
      });
    });

    it('marks one as reviewed, answering when it was', async () => {
      server.on('POST', '/rest/v1/rpc/review_tutor_report', { body: '2026-12-07T11:00:00+00:00' });

      await expect(service.reviewTutorReport('report-1')).resolves.toBe('2026-12-07T11:00:00.000Z');
      expect(server.sentTo('POST', '/rest/v1/rpc/review_tutor_report')[0].body).toEqual({
        report_id: 'report-1',
      });
    });
  });
});
