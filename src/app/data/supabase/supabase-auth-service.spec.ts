import { TestBed } from '@angular/core/testing';
import { AuthError } from '@supabase/supabase-js';

import { SUPABASE_CLIENT } from './supabase-client';
import { SupabaseAuthService } from './supabase-auth-service';
import { appUserRow, FakeSupabaseServer, provideFakeSupabase, sessionOf } from './supabase-testing';

const LUCIA = appUserRow({ id: 'lucia', email: 'lucia@tutoria.test' });

describe('SupabaseAuthService', () => {
  let server: FakeSupabaseServer;
  let service: SupabaseAuthService;

  beforeEach(() => {
    server = new FakeSupabaseServer()
      .acceptSignIn(LUCIA)
      .on('GET', '/rest/v1/app_user', { body: LUCIA })
      .on('POST', '/auth/v1/logout', { status: 204 });
    TestBed.configureTestingModule({
      providers: [SupabaseAuthService, provideFakeSupabase(server)],
    });
    service = TestBed.inject(SupabaseAuthService);
  });

  const signIn = () => service.signIn({ email: ' lucia@tutoria.test ', password: 'secret' });

  it('signs in with the email without spaces and returns the profile of app_user', async () => {
    const user = await signIn();

    const [request] = server.sentTo('POST', '/auth/v1/token');
    expect(request.params.get('grant_type')).toBe('password');
    expect(request.body).toMatchObject({ email: 'lucia@tutoria.test', password: 'secret' });
    const [profile] = server.sentTo('GET', '/rest/v1/app_user');
    expect(profile.params.get('id')).toBe('eq.lucia');
    expect(user).toEqual({
      id: 'lucia',
      name: 'Lucía Pérez',
      email: 'lucia@tutoria.test',
      role: 'student',
      status: 'active',
      privacyNoticeSeenAt: null,
      mustChangePassword: false,
      createdAt: '2026-09-01T08:00:00.000Z',
      updatedAt: '2026-09-01T08:00:00.000Z',
    });
  });

  it('rejects wrong credentials as unauthorized', async () => {
    server.on('POST', '/auth/v1/token', {
      status: 400,
      // What Supabase Auth answers: `code` is the status and `error_code` the reason
      body: { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' },
    });

    await expect(signIn()).rejects.toMatchObject({ kind: 'unauthorized' });
  });

  it('rejects a disabled account, which Auth blocks whatever the password', async () => {
    server.on('POST', '/auth/v1/token', {
      status: 400,
      body: { code: 400, error_code: 'user_banned', msg: 'User is banned' },
    });

    await expect(signIn()).rejects.toMatchObject({ kind: 'forbidden' });
  });

  it('signs out again and rejects an account disabled after Auth let it in', async () => {
    server.on('GET', '/rest/v1/app_user', { body: { ...LUCIA, status: 'disabled' } });

    await expect(signIn()).rejects.toMatchObject({ kind: 'forbidden' });
    expect(server.sentTo('POST', '/auth/v1/logout')).toHaveLength(1);
    await expect(service.currentUser()).resolves.toBeNull();
  });

  it('restores the user of the saved session, or none without one', async () => {
    await expect(service.currentUser()).resolves.toBeNull();

    await signIn();

    await expect(service.currentUser()).resolves.toMatchObject({ id: 'lucia' });
  });

  it('has no current user when the account was disabled', async () => {
    await signIn();
    server.on('GET', '/rest/v1/app_user', { body: { ...LUCIA, status: 'disabled' } });

    await expect(service.currentUser()).resolves.toBeNull();
  });

  it('throws when the saved session cannot be read or renewed', async () => {
    const client = TestBed.inject(SUPABASE_CLIENT);
    vi.spyOn(client.auth, 'getSession').mockResolvedValue({
      data: { session: null },
      error: new AuthError('Invalid Refresh Token', 400, 'refresh_token_not_found'),
    });

    await expect(service.currentUser()).rejects.toMatchObject({ kind: 'unauthorized' });
  });

  it('signs out only this device', async () => {
    await signIn();

    await service.signOut();

    const [request] = server.sentTo('POST', '/auth/v1/logout');
    expect(request.params.get('scope')).toBe('local');
    await expect(service.currentUser()).resolves.toBeNull();
  });

  it('throws when signing out fails on the server', async () => {
    await signIn();
    server.on('POST', '/auth/v1/logout', { status: 500, body: { msg: 'boom' } });

    await expect(service.signOut()).rejects.toMatchObject({ kind: 'unknown' });
  });

  it('tells the listener about each change of session, until it stops', async () => {
    vi.useFakeTimers();
    try {
      const listener = vi.fn();
      const stop = service.watchSession(listener);

      await signIn();
      await vi.runAllTimersAsync();
      await service.signOut();
      await vi.runAllTimersAsync();
      stop();
      await signIn();
      await vi.runAllTimersAsync();

      // The first call is the session the client starts with: none
      expect(listener.mock.calls).toEqual([[null], ['lucia'], [null]]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('records the data notice in app_user and returns the updated profile', async () => {
    await signIn();
    server.on('PATCH', '/rest/v1/app_user', ({ body }) => ({
      body: { ...LUCIA, ...(body as object) },
    }));

    const user = await service.markPrivacyNoticeSeen();

    const [request] = server.sentTo('PATCH', '/rest/v1/app_user');
    expect(request.params.get('id')).toBe('eq.lucia');
    expect(Object.keys(request.body as object)).toEqual(['privacy_notice_seen_at']);
    expect(user.privacyNoticeSeenAt).toBe(
      new Date(
        (request.body as { privacy_notice_seen_at: string }).privacy_notice_seen_at,
      ).toISOString(),
    );
  });

  it('needs a session to record the data notice', async () => {
    await expect(service.markPrivacyNoticeSeen()).rejects.toMatchObject({ kind: 'unauthorized' });
  });

  describe('data deletion request (7.4e)', () => {
    const REQUESTS = '/rest/v1/data_deletion_request';
    const REQUEST = '/rest/v1/rpc/request_data_deletion';
    const AT = '2026-12-03T10:00:00+00:00';

    it('reads the request of the signed-in user, as an ISO date', async () => {
      await signIn();
      server.on('GET', REQUESTS, { body: { requested_at: AT } });

      await expect(service.dataDeletionRequest()).resolves.toBe('2026-12-03T10:00:00.000Z');
      const [request] = server.sentTo('GET', REQUESTS);
      expect(request.params.get('user_id')).toBe('eq.lucia');
    });

    it('has none without the row', async () => {
      await signIn();
      server.on('GET', REQUESTS, { body: [] });

      await expect(service.dataDeletionRequest()).resolves.toBeNull();
    });

    it('asks for it with the function, which answers its date', async () => {
      await signIn();
      server.on('POST', REQUEST, { body: AT });

      await expect(service.requestDataDeletion()).resolves.toBe('2026-12-03T10:00:00.000Z');
    });

    it('is refused when the function answers nothing: the account is not an active student', async () => {
      await signIn();
      server.on('POST', REQUEST, { body: null });

      await expect(service.requestDataDeletion()).rejects.toMatchObject({ kind: 'forbidden' });
    });

    it('needs a session', async () => {
      await expect(service.dataDeletionRequest()).rejects.toMatchObject({ kind: 'unauthorized' });
      await expect(service.requestDataDeletion()).rejects.toMatchObject({ kind: 'unauthorized' });
    });
  });

  describe('guide state', () => {
    const GUIDE_STATES = '/rest/v1/user_guide_state';
    const STATE = { welcome: 1, done: { 'run-tests': '2026-11-23T10:00:00.000Z' } };

    it('reads the row of the signed-in user', async () => {
      await signIn();
      server.on('GET', GUIDE_STATES, { body: { state: STATE } });

      await expect(service.guideState()).resolves.toEqual(STATE);
      const [request] = server.sentTo('GET', GUIDE_STATES);
      expect(request.params.get('user_id')).toBe('eq.lucia');
      expect(request.params.get('select')).toBe('state');
    });

    it('is empty while the user has no row', async () => {
      await signIn();
      server.on('GET', GUIDE_STATES, { body: [] });

      await expect(service.guideState()).resolves.toEqual({});
    });

    it('saves it whole, creating the row the first time', async () => {
      await signIn();
      server.on('POST', GUIDE_STATES, { status: 201, body: null });

      await service.saveGuideState(STATE);

      const [request] = server.sentTo('POST', GUIDE_STATES);
      expect(request.body).toEqual({ user_id: 'lucia', state: STATE });
      expect(request.params.get('on_conflict')).toBe('user_id');
      expect(request.headers.get('Prefer')).toContain('resolution=merge-duplicates');
    });

    it('reports a state the table refuses', async () => {
      await signIn();
      server.on('POST', GUIDE_STATES, { status: 400, body: { message: 'No', code: '23514' } });

      await expect(service.saveGuideState(STATE)).rejects.toMatchObject({ kind: 'invalid' });
    });

    it('needs a session', async () => {
      await expect(service.guideState()).rejects.toMatchObject({ kind: 'unauthorized' });
      await expect(service.saveGuideState(STATE)).rejects.toMatchObject({ kind: 'unauthorized' });
    });
  });

  describe('preferences (7.4h2)', () => {
    const PREFERENCES = '/rest/v1/user_preferences';
    const SAVED = { locale: 'ca', themeMode: 'dark', voice: true };

    it('reads the row of the signed-in user', async () => {
      await signIn();
      server.on('GET', PREFERENCES, { body: { preferences: SAVED } });

      await expect(service.preferences()).resolves.toEqual(SAVED);
      const [request] = server.sentTo('GET', PREFERENCES);
      expect(request.params.get('user_id')).toBe('eq.lucia');
      expect(request.params.get('select')).toBe('preferences');
    });

    it('has none while the user has no row', async () => {
      await signIn();
      server.on('GET', PREFERENCES, { body: [] });

      await expect(service.preferences()).resolves.toBeNull();
    });

    it('saves them whole, creating the row the first time', async () => {
      await signIn();
      server.on('POST', PREFERENCES, { status: 201, body: null });

      await service.savePreferences(SAVED);

      const [request] = server.sentTo('POST', PREFERENCES);
      expect(request.body).toEqual({ user_id: 'lucia', preferences: SAVED });
      expect(request.params.get('on_conflict')).toBe('user_id');
      expect(request.headers.get('Prefer')).toContain('resolution=merge-duplicates');
    });

    it('reports preferences the table refuses', async () => {
      await signIn();
      server.on('POST', PREFERENCES, { status: 400, body: { message: 'No', code: '23514' } });

      await expect(service.savePreferences(SAVED)).rejects.toMatchObject({ kind: 'invalid' });
    });

    it('needs a session', async () => {
      await expect(service.preferences()).rejects.toMatchObject({ kind: 'unauthorized' });
      await expect(service.savePreferences(SAVED)).rejects.toMatchObject({
        kind: 'unauthorized',
      });
    });
  });

  describe('changing the password (7.4h2)', () => {
    const USER = '/auth/v1/user';

    it('checks the current one by signing in again with it, and then sets the new one', async () => {
      await signIn();
      server.on('PUT', USER, { body: sessionOf('lucia', 'lucia@tutoria.test').user });

      await service.changePassword('actual', 'nueva-clave');

      const [, check] = server.sentTo('POST', '/auth/v1/token');
      expect(check.body).toMatchObject({ email: 'lucia@tutoria.test', password: 'actual' });
      const [update] = server.sentTo('PUT', USER);
      expect(update.body).toMatchObject({ password: 'nueva-clave' });
    });

    it('rejects a wrong current password as unauthorized, without changing anything', async () => {
      await signIn();
      server.on('POST', '/auth/v1/token', {
        status: 400,
        body: { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' },
      });

      await expect(service.changePassword('otra', 'nueva-clave')).rejects.toMatchObject({
        kind: 'unauthorized',
      });
      expect(server.sentTo('PUT', USER)).toEqual([]);
    });

    it('rejects a new one Auth does not take as invalid', async () => {
      await signIn();
      server.on('PUT', USER, {
        status: 422,
        body: { code: 422, error_code: 'same_password', msg: 'Same password' },
      });

      await expect(service.changePassword('actual', 'actual')).rejects.toMatchObject({
        kind: 'invalid',
      });
    });

    it('needs a session', async () => {
      await expect(service.changePassword('actual', 'nueva-clave')).rejects.toMatchObject({
        kind: 'unauthorized',
      });
    });

    it('throws when the saved session cannot be read', async () => {
      const client = TestBed.inject(SUPABASE_CLIENT);
      vi.spyOn(client.auth, 'getSession').mockResolvedValue({
        data: { session: null },
        error: new AuthError('Invalid Refresh Token', 400, 'refresh_token_not_found'),
      });

      await expect(service.changePassword('actual', 'nueva-clave')).rejects.toMatchObject({
        kind: 'unauthorized',
      });
    });
  });

  it('translates the failures of PostgREST, such as a network down', async () => {
    await signIn();
    server.offline();

    await expect(service.currentUser()).rejects.toMatchObject({ kind: 'network' });
  });
});
