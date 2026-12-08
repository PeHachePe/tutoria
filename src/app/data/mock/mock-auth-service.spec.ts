import { TestBed } from '@angular/core/testing';

import {
  ADMIN_ID,
  DAW_STUDENT_IDS,
  DISABLED_STUDENT_ID,
  FIRST_SIGN_IN_STUDENT_ID,
  MOCK_PASSWORD,
  TEACHER_ID,
} from './fixtures/users';
import { MockAdminService } from './mock-admin-service';
import { MockAuthService } from './mock-auth-service';
import { MOCK_DB_STORAGE_KEY, MOCK_SESSION_STORAGE_KEY, MockDb } from './mock-db';
import { MockNetwork } from './mock-network';

describe('MockAuthService', () => {
  let service: MockAuthService;
  let db: MockDb;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [MockAuthService, MockAdminService] });
    TestBed.inject(MockNetwork).setLatency({ min: 0, max: 0 });
    db = TestBed.inject(MockDb);
    service = TestBed.inject(MockAuthService);
  });

  afterEach(() => localStorage.clear());

  it('signs in a seed user with the shared password, ignoring case and spaces in the email', async () => {
    const user = await service.signIn({
      email: ' Lucia.Martin@tutoria.test ',
      password: MOCK_PASSWORD,
    });

    expect(user.id).toBe(DAW_STUDENT_IDS[0]);
    expect(db.sessionUserId()).toBe(DAW_STUDENT_IDS[0]);
    await expect(service.currentUser()).resolves.toEqual(user);
  });

  it.each([
    ['a wrong password', 'lucia.martin@tutoria.test', 'otra'],
    ['an unknown email', 'nadie@tutoria.test', MOCK_PASSWORD],
  ])('rejects %s as unauthorized', async (_case, email, password) => {
    await expect(service.signIn({ email, password })).rejects.toMatchObject({
      kind: 'unauthorized',
    });
    expect(db.sessionUserId()).toBeNull();
  });

  it.each([MOCK_PASSWORD, 'otra'])(
    'rejects a disabled account as forbidden, whatever the password (%s), as Supabase does',
    async (password) => {
      await expect(
        service.signIn({ email: 'raul.medina@tutoria.test', password }),
      ).rejects.toMatchObject({ kind: 'forbidden' });
      expect(db.sessionUserId()).toBeNull();
    },
  );

  describe('with the accounts of the administration', () => {
    const CLARA = { email: 'clara.fuentes@tutoria.test', password: 'contraseña de Clara' };

    beforeEach(async () => {
      db.setSession(ADMIN_ID);
      await TestBed.inject(MockAdminService).createUser({
        name: 'Clara Fuentes',
        role: 'student',
        ...CLARA,
      });
      db.setSession(null);
    });

    it('signs in a new account with its own password and not the shared one', async () => {
      await expect(service.signIn({ ...CLARA, password: MOCK_PASSWORD })).rejects.toMatchObject({
        kind: 'unauthorized',
      });

      await expect(service.signIn(CLARA)).resolves.toMatchObject({ email: CLARA.email });
    });

    it('takes only the new password after a reset', async () => {
      const id = db.tables().users.find(({ email }) => email === CLARA.email)?.id ?? '';
      db.setSession(ADMIN_ID);
      await TestBed.inject(MockAdminService).updateUser(id, { password: 'la nueva de Clara' });
      db.setSession(null);

      await expect(service.signIn(CLARA)).rejects.toMatchObject({ kind: 'unauthorized' });
      await expect(
        service.signIn({ ...CLARA, password: 'la nueva de Clara' }),
      ).resolves.toMatchObject({ id });
    });

    it('keeps out an account once it is disabled', async () => {
      const id = db.tables().users.find(({ email }) => email === CLARA.email)?.id ?? '';
      db.setSession(ADMIN_ID);
      await TestBed.inject(MockAdminService).updateUser(id, { status: 'disabled' });
      db.setSession(null);

      await expect(service.signIn(CLARA)).rejects.toMatchObject({ kind: 'forbidden' });
    });
  });

  it('signs out', async () => {
    db.setSession(DAW_STUDENT_IDS[0]);

    await service.signOut();

    await expect(service.currentUser()).resolves.toBeNull();
  });

  it('has no current user when the session belongs to a disabled account', async () => {
    db.setSession(DISABLED_STUDENT_ID);

    await expect(service.currentUser()).resolves.toBeNull();
  });

  it('goes through the simulated network', async () => {
    TestBed.inject(MockNetwork).failNextRequest('network');

    await expect(service.currentUser()).rejects.toMatchObject({ kind: 'network' });
  });

  describe('watchSession', () => {
    function storageEvent(key: string, newValue: string | null): StorageEvent {
      return new StorageEvent('storage', { key, newValue });
    }

    it('takes the session another tab saved and tells the listener', () => {
      const listener = vi.fn();
      const stop = service.watchSession(listener);

      window.dispatchEvent(storageEvent(MOCK_SESSION_STORAGE_KEY, DAW_STUDENT_IDS[1]));
      window.dispatchEvent(storageEvent(MOCK_SESSION_STORAGE_KEY, null));

      expect(listener.mock.calls).toEqual([[DAW_STUDENT_IDS[1]], [null]]);
      expect(db.sessionUserId()).toBeNull();
      stop();
    });

    it('ignores the other keys and stops when asked', () => {
      const listener = vi.fn();
      const stop = service.watchSession(listener);

      window.dispatchEvent(storageEvent(MOCK_DB_STORAGE_KEY, '{}'));
      stop();
      window.dispatchEvent(storageEvent(MOCK_SESSION_STORAGE_KEY, null));

      expect(listener).not.toHaveBeenCalled();
    });
  });

  it('records that the signed-in user saw the data notice', async () => {
    db.setSession(DAW_STUDENT_IDS[0]);

    const user = await service.markPrivacyNoticeSeen();

    expect(user.privacyNoticeSeenAt).not.toBeNull();
    expect(user.updatedAt).toBe(user.privacyNoticeSeenAt);
    expect(db.currentUser()).toEqual(user);
    // The other users keep theirs
    expect(db.tables().users.filter((row) => row.privacyNoticeSeenAt !== null)).toHaveLength(1);
  });

  it('needs a session to record the data notice', async () => {
    await expect(service.markPrivacyNoticeSeen()).rejects.toMatchObject({ kind: 'unauthorized' });
  });

  describe('data deletion request (7.4e)', () => {
    it('has none until the student asks for it', async () => {
      db.setSession(DAW_STUDENT_IDS[0]);

      await expect(service.dataDeletionRequest()).resolves.toBeNull();
    });

    it('records it once, for the signed-in student only', async () => {
      db.setSession(DAW_STUDENT_IDS[0]);
      const requestedAt = await service.requestDataDeletion();

      await expect(service.requestDataDeletion()).resolves.toBe(requestedAt);
      await expect(service.dataDeletionRequest()).resolves.toBe(requestedAt);
      expect(db.tables().dataDeletionRequests).toEqual({ [DAW_STUDENT_IDS[0]]: requestedAt });
      db.setSession(DAW_STUDENT_IDS[1]);
      await expect(service.dataDeletionRequest()).resolves.toBeNull();
    });

    it('is only for students, as Supabase', async () => {
      db.setSession(TEACHER_ID);

      await expect(service.requestDataDeletion()).rejects.toMatchObject({ kind: 'forbidden' });
      expect(db.tables().dataDeletionRequests).toEqual({});
    });

    it('needs a session', async () => {
      await expect(service.dataDeletionRequest()).rejects.toMatchObject({ kind: 'unauthorized' });
      await expect(service.requestDataDeletion()).rejects.toMatchObject({ kind: 'unauthorized' });
    });
  });

  describe('guide state', () => {
    const STATE = { welcome: 1, done: { 'run-tests': '2026-11-23T10:00:00.000Z' } };

    it('is empty until the user saves it', async () => {
      db.setSession(DAW_STUDENT_IDS[0]);

      await expect(service.guideState()).resolves.toEqual({});
    });

    it('keeps it whole for the signed-in user only', async () => {
      db.setSession(DAW_STUDENT_IDS[0]);
      await service.saveGuideState(STATE);
      await service.saveGuideState({ ...STATE, firstStepsHidden: true });

      await expect(service.guideState()).resolves.toEqual({ ...STATE, firstStepsHidden: true });
      db.setSession(DAW_STUDENT_IDS[1]);
      await expect(service.guideState()).resolves.toEqual({});
    });

    it('needs a session', async () => {
      await expect(service.guideState()).rejects.toMatchObject({ kind: 'unauthorized' });
      await expect(service.saveGuideState(STATE)).rejects.toMatchObject({ kind: 'unauthorized' });
    });
  });
  describe('preferences and password (7.4h2)', () => {
    beforeEach(() =>
      service.signIn({ email: 'lucia.martin@tutoria.test', password: MOCK_PASSWORD }),
    );

    it('has no preferences until the user saves some, and then reads them back', async () => {
      await expect(service.preferences()).resolves.toBeNull();

      await service.savePreferences({ locale: 'en', voice: true });

      await expect(service.preferences()).resolves.toEqual({ locale: 'en', voice: true });
      expect(db.tables().preferences[DAW_STUDENT_IDS[0]]).toEqual({ locale: 'en', voice: true });
    });

    it('changes the password once the current one is right, and the new one signs in', async () => {
      await service.changePassword(MOCK_PASSWORD, 'nueva-clave');

      await service.signOut();
      await expect(
        service.signIn({ email: 'lucia.martin@tutoria.test', password: 'nueva-clave' }),
      ).resolves.toMatchObject({ id: DAW_STUDENT_IDS[0] });
    });

    it('rejects a wrong current password as unauthorized and the same one as invalid', async () => {
      await expect(service.changePassword('otra', 'nueva-clave')).rejects.toMatchObject({
        kind: 'unauthorized',
      });
      await expect(service.changePassword(MOCK_PASSWORD, MOCK_PASSWORD)).rejects.toMatchObject({
        kind: 'invalid',
      });
      expect(db.tables().passwords[DAW_STUDENT_IDS[0]]).toBeUndefined();
    });
  });

  describe('a password given by the administration (7.4i3)', () => {
    beforeEach(() =>
      service.signIn({ email: 'claudia.ferrer@tutoria.test', password: MOCK_PASSWORD }),
    );

    it('signs in, but nothing else is allowed until it is changed, as the RLS', async () => {
      await expect(service.currentUser()).resolves.toMatchObject({
        id: FIRST_SIGN_IN_STUDENT_ID,
        mustChangePassword: true,
      });
      await expect(service.markPrivacyNoticeSeen()).rejects.toMatchObject({ kind: 'forbidden' });
      await expect(service.preferences()).rejects.toMatchObject({ kind: 'forbidden' });
    });

    it('is no longer asked for once changed, as the trigger password_changed', async () => {
      await service.changePassword(MOCK_PASSWORD, 'mi-clave-nueva');

      await expect(service.currentUser()).resolves.toMatchObject({ mustChangePassword: false });
      await expect(service.preferences()).resolves.toBeNull();
    });
  });
});
