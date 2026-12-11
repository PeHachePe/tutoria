import { MediaMatcher } from '@angular/cdk/layout';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { TestBed } from '@angular/core/testing';

import { DataError } from '../data-error';
import type { TutorEvent, TutorPreviewRequest, TutorRequest } from '../tutor';
import { TUTOR_TYPING_MS } from '../tutor/typing';
import { SUPABASE_CLIENT } from './supabase-client';
import {
  appUserRow,
  FakeSupabaseServer,
  provideFakeSupabase,
  subjectRow,
} from './supabase-testing';
import { SupabaseTutorService } from './supabase-tutor-service';
import type { TutorReportDraft } from '../tutor-report';
import { reportedTurn } from '../tutor-report-testing';

const TUTOR = '/functions/v1/tutor';

const REQUEST: TutorRequest = {
  requestId: 'request-1',
  attemptId: 'attempt-1',
  kind: 'hint',
  code: 'function sum(v) {}',
  language: 'es',
};

const ANSWER: TutorEvent[] = [
  { type: 'meta', emotion: 'encouragement', intensity: 2, hintLevel: 1, reaction: 'thinking' },
  { type: 'delta', text: 'Uno dos tres cuatro' },
  { type: 'done', interactionId: 'i1', silent: false },
];

async function collect(events: AsyncIterable<TutorEvent>): Promise<TutorEvent[]> {
  const collected: TutorEvent[] = [];
  for await (const event of events) collected.push(event);
  return collected;
}

describe('SupabaseTutorService', () => {
  let server: FakeSupabaseServer;
  let reducedMotion: boolean;

  function service(): SupabaseTutorService {
    return TestBed.inject(SupabaseTutorService);
  }

  beforeEach(() => {
    server = new FakeSupabaseServer();
    reducedMotion = false;
    TestBed.configureTestingModule({
      providers: [
        SupabaseTutorService,
        provideFakeSupabase(server),
        { provide: TUTOR_TYPING_MS, useValue: 0 },
        {
          provide: MediaMatcher,
          useValue: { matchMedia: () => ({ matches: reducedMotion }) },
        },
      ],
    });
  });

  it('sends the request to the Edge Function tutor and types the answer out a little at a time', async () => {
    server.on('POST', TUTOR, { body: { events: ANSWER } });

    const events = await collect(service().ask(REQUEST));

    expect(server.sentTo('POST', TUTOR)[0].body).toEqual(REQUEST);
    expect(events).toEqual([
      ANSWER[0],
      { type: 'delta', text: 'Uno dos tres ' },
      { type: 'delta', text: 'cuatro' },
      ANSWER[2],
    ]);
  });

  it('sends a try of the teacher to the same function, with the exercise (4.3e)', async () => {
    reducedMotion = true;
    server.on('POST', TUTOR, { body: { events: ANSWER } });
    const request: TutorPreviewRequest = {
      requestId: 'request-1',
      kind: 'hint',
      code: 'function sum(v) {}',
      language: 'es',
      preview: {
        exercise: {
          title: 'Suma',
          statement: 'Escribe `sum`.',
          topics: [],
          sourceLocale: 'es',
          translations: {},
          functionName: 'sum',
          parameters: [],
          tests: [{ input: [1], expectedOutput: 1, isHidden: false }],
        },
        status: 'in_progress',
        lastRun: null,
        previous: [],
      },
    };

    expect(await collect(service().tryOut(request))).toEqual(ANSWER);
    expect(server.sentTo('POST', TUTOR)[0].body).toEqual(request);
  });

  it('shows the answer at once with reduced motion', async () => {
    reducedMotion = true;
    server.on('POST', TUTOR, { body: { events: ANSWER } });

    expect(await collect(service().ask(REQUEST))).toEqual(ANSWER);
  });

  it('sends an intervention with its reason, and passes on one the tutor chose not to make', async () => {
    const silent: TutorEvent[] = [{ type: 'done', interactionId: null, silent: true }];
    server.on('POST', TUTOR, { body: { events: silent } });
    const intervention = { ...REQUEST, kind: 'proactive', reason: 'failures' } as const;

    expect(await collect(service().ask(intervention))).toEqual(silent);
    // The server checks the reason against the attempt (6.2c, D-065)
    expect(server.sentTo('POST', TUTOR)[0].body).toEqual(intervention);
  });

  it('says how long to wait when the student asked too many times', async () => {
    vi.useFakeTimers({ now: Date.parse('2026-11-10T10:00:00Z') });
    server.on('POST', TUTOR, {
      status: 429,
      body: { message: 'Too many questions' },
      headers: { 'Retry-After': '40' },
    });

    const failure = await collect(service().ask(REQUEST)).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(DataError);
    expect(failure).toMatchObject({
      kind: 'rate_limited',
      retryAt: Date.parse('2026-11-10T10:00:40Z'),
    });
    vi.useRealTimers();
  });

  it.each([
    [401, 'unauthorized'],
    [404, 'not_found'],
    [409, 'invalid'],
    [503, 'unavailable'],
  ])('turns the status %i of the function into %s', async (status, kind) => {
    server.on('POST', TUTOR, { status, body: { message: 'No' } });

    const failure = await collect(service().ask(REQUEST)).catch((error: unknown) => error);

    expect(failure).toMatchObject({ kind, retryAt: undefined });
  });

  it('fails when the answer comes back empty', async () => {
    server.on('POST', TUTOR, { body: {} });

    await expect(collect(service().ask(REQUEST))).rejects.toMatchObject({ kind: 'unknown' });
  });

  it('reads the turns of the student counted today (7.4k4)', async () => {
    server.on('POST', '/rest/v1/rpc/my_tutor_requests', { body: ['2026-12-06T10:00:00Z'] });

    expect(await service().requestTimes()).toEqual(['2026-12-06T10:00:00Z']);
  });

  describe('the exam mode (7.4i2, D-150)', () => {
    it('reads the groups of the session in exam mode, with their class and subject', async () => {
      server.on('POST', '/rest/v1/rpc/my_exam_groups', {
        body: [
          {
            id: 'web',
            label: 'Tarde',
            school_class: { name: '1.º DAW A', school_year: '2026/27' },
            subject: subjectRow({ name: 'Desarrollo web' }),
          },
        ],
      });

      expect(await service().examGroups()).toEqual([
        {
          id: 'web',
          name: '1.º DAW A',
          label: 'Tarde',
          schoolYear: '2026/27',
          subject: expect.objectContaining({ name: 'Desarrollo web' }),
        },
      ]);
      const [request] = server.sentTo('POST', '/rest/v1/rpc/my_exam_groups');
      expect(request.params.get('select')).toContain('school_class(name,school_year)');
    });

    it('tells every change of the groups Realtime lets through, until it stops', () => {
      let changed: (() => void) | undefined;
      const channel = {
        on: (_type: string, filter: { table: string; event: string }, handler: () => void) => {
          expect(filter).toMatchObject({ table: 'class_group', event: 'UPDATE' });
          changed = handler;
          return channel;
        },
        subscribe: () => channel,
      } as unknown as RealtimeChannel;
      const client = TestBed.inject(SUPABASE_CLIENT);
      vi.spyOn(client, 'channel').mockReturnValue(channel);
      vi.spyOn(client, 'removeChannel').mockResolvedValue('ok');
      const onChange = vi.fn();

      const stop = service().watchExamGroups(onChange);
      changed?.();
      stop();

      expect(onChange).toHaveBeenCalledOnce();
      expect(client.removeChannel).toHaveBeenCalledWith(channel);
    });
  });

  describe('«Informar de un problema» (7.4k5)', () => {
    const RPC = '/rest/v1/rpc/report_tutor_problem';
    const draft: TutorReportDraft = {
      conversation: 'exercise',
      attemptId: 'attempt-1',
      comment: 'Me dio la solución',
      turns: [reportedTurn()],
      language: 'es',
      appVersion: '0.9.0',
      browser: 'Firefox',
    };

    it('sends the report through its function, with what it has', async () => {
      server.on('POST', RPC, { body: 'report-1' });

      await service().report(draft);
      await service().report({
        ...draft,
        conversation: 'general',
        attemptId: undefined,
        comment: undefined,
        page: 'catalog',
      });

      const [exercise, general] = server.sentTo('POST', RPC).map((request) => request.body);
      expect(exercise).toEqual({
        report_conversation: 'exercise',
        report_turns: [reportedTurn()],
        report_language: 'es',
        report_app_version: '0.9.0',
        report_browser: 'Firefox',
        report_attempt_id: 'attempt-1',
        report_comment: 'Me dio la solución',
      });
      expect(general).toMatchObject({ report_conversation: 'general', report_page: 'catalog' });
      expect(general).not.toHaveProperty('report_attempt_id');
      expect(general).not.toHaveProperty('report_comment');
    });

    it('says when there were too many today', async () => {
      server.on('POST', RPC, { status: 400, body: { code: '53400', message: 'Too many' } });

      await expect(service().report(draft)).rejects.toMatchObject({ kind: 'rate_limited' });
    });
  });

  describe('the general conversation (7.4k2)', () => {
    const GENERAL = '/rest/v1/general_interaction';
    const row = {
      id: 'g1',
      student_message: 'Hola',
      channel: null,
      transcript: '¡Hola!',
      emotion: 'joy',
      intensity: 2,
      elusion: false,
      actions: [],
      prompt_version: 'g1',
      model: 'flash',
      created_at: '2026-12-06T10:00:00Z',
    };

    it('reads the latest turns, oldest first', async () => {
      server.on('GET', GENERAL, {
        body: [
          {
            ...row,
            id: 'g2',
            channel: 'voice',
            actions: [{ name: 'navigate', arguments: { to: 'progress' } }],
          },
          row,
        ],
      });

      const turns = await service().conversation();

      const [request] = server.sentTo('GET', GENERAL);
      expect(request.params.get('order')).toBe('created_at.desc');
      expect(request.params.get('limit')).toBe('50');
      expect(turns).toEqual([
        {
          id: 'g1',
          studentMessage: 'Hola',
          transcript: '¡Hola!',
          emotion: 'joy',
          intensity: 2,
          elusion: false,
          promptVersion: 'g1',
          model: 'flash',
          createdAt: '2026-12-06T10:00:00Z',
        },
        expect.objectContaining({
          id: 'g2',
          channel: 'voice',
          actions: [{ name: 'navigate', arguments: { to: 'progress' } }],
        }),
      ]);
    });

    it('sends a question without an attempt to the same function', async () => {
      reducedMotion = true;
      server.on('POST', TUTOR, { body: { events: ANSWER } });
      const request = { requestId: 'r1', message: 'Hola', language: 'es' } as const;

      const events = await collect(service().converse(request));

      expect(server.sentTo('POST', TUTOR)[0].body).toEqual(request);
      expect(events).toEqual(ANSWER);
    });

    it('sends a question of the teacher’s mascot to the same function, which knows the account (7.4o)', async () => {
      reducedMotion = true;
      server.on('POST', TUTOR, { body: { events: ANSWER } });
      const request = {
        requestId: 'r1',
        message: '¿Quién necesita ayuda?',
        language: 'es',
        session: [],
        page: 'live',
      } as const;

      const events = await collect(service().converseAsTeacher(request));

      // Nothing in it says who asks: the server reads the role of the account (7.4o2)
      expect(server.sentTo('POST', TUTOR)[0].body).toEqual(request);
      expect(events).toEqual(ANSWER);
    });

    it('deletes every turn of the student signed in', async () => {
      server
        .acceptSignIn(appUserRow({ id: 'lucia', email: 'lucia@tutoria.test' }))
        .on('DELETE', GENERAL, { status: 204 });
      await TestBed.inject(SUPABASE_CLIENT).auth.signInWithPassword({
        email: 'lucia@tutoria.test',
        password: 'test',
      });

      await service().clearConversation();

      expect(server.sentTo('DELETE', GENERAL)[0].params.get('user_id')).toBe('eq.lucia');
    });

    it('deletes nobody without a session, and says when it fails', async () => {
      server.on('DELETE', GENERAL, { status: 500, body: { message: 'No' } });

      await expect(service().clearConversation()).rejects.toBeInstanceOf(DataError);
      expect(server.sentTo('DELETE', GENERAL)[0].params.get('user_id')).toBe('eq.');
    });
  });
});
