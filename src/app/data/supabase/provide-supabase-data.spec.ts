import { TestBed } from '@angular/core/testing';
import { SupabaseClient } from '@supabase/supabase-js';

import { AdminService } from '../admin-service';
import { AttemptService } from '../attempt-service';
import { AuthService } from '../auth-service';
import { BlockService } from '../block-service';
import { GroupService } from '../group-service';
import { StatsService } from '../stats-service';
import { CodeRunnerService } from '../code-runner-service';
import { EventService } from '../event-service';
import { ExerciseService } from '../exercise-service';
import { LiveService } from '../live-service';
import { TutorService } from '../tutor-service';
import { provideSupabaseData } from './provide-supabase-data';
import { SUPABASE_CLIENT } from './supabase-client';
import { SupabaseAdminService } from './supabase-admin-service';
import { SupabaseAttemptService } from './supabase-attempt-service';
import { SupabaseAuthService } from './supabase-auth-service';
import { SupabaseCodeRunnerService } from './supabase-code-runner-service';
import { SupabaseEventService } from './supabase-event-service';
import { SupabaseExerciseService } from './supabase-exercise-service';
import { SupabaseLiveService } from './supabase-live-service';
import { SupabaseBlockService } from './supabase-block-service';
import { SupabaseGroupService } from './supabase-group-service';
import { SupabaseStatsService } from './supabase-stats-service';
import { SupabaseTutorService } from './supabase-tutor-service';

describe('provideSupabaseData', () => {
  const fetchSpy = vi.fn<typeof fetch>(() => Promise.resolve(Response.json([])));

  beforeEach(() => vi.stubGlobal('fetch', fetchSpy));

  afterEach(() => vi.unstubAllGlobals());

  /**
   * Each test creates a client, and Auth warns of a second one under the same storage key, which
   * comes from the project's host: each test has a project of its own.
   */
  function provideProject(url: string): void {
    TestBed.configureTestingModule({
      providers: [provideSupabaseData({ url, publishableKey: 'sb_publishable_test' })],
    });
  }

  it('provides the Supabase version of each data service', () => {
    provideProject('https://services.supabase.test');

    expect(TestBed.inject(AuthService)).toBeInstanceOf(SupabaseAuthService);
    expect(TestBed.inject(ExerciseService)).toBeInstanceOf(SupabaseExerciseService);
    expect(TestBed.inject(AttemptService)).toBeInstanceOf(SupabaseAttemptService);
    expect(TestBed.inject(EventService)).toBeInstanceOf(SupabaseEventService);
    expect(TestBed.inject(CodeRunnerService)).toBeInstanceOf(SupabaseCodeRunnerService);
    expect(TestBed.inject(TutorService)).toBeInstanceOf(SupabaseTutorService);
    expect(TestBed.inject(LiveService)).toBeInstanceOf(SupabaseLiveService);
    expect(TestBed.inject(BlockService)).toBeInstanceOf(SupabaseBlockService);
    expect(TestBed.inject(GroupService)).toBeInstanceOf(SupabaseGroupService);
    expect(TestBed.inject(StatsService)).toBeInstanceOf(SupabaseStatsService);
    expect(TestBed.inject(AdminService)).toBeInstanceOf(SupabaseAdminService);
  });

  it('creates one client for the project, with the publishable key', async () => {
    provideProject('https://data.supabase.test');
    const client = TestBed.inject(SUPABASE_CLIENT);

    expect(client).toBeInstanceOf(SupabaseClient);
    expect(TestBed.inject(SUPABASE_CLIENT)).toBe(client);
    await client.from('exercise').select();
    const [url, init] = fetchSpy.mock.calls[0];
    expect(String(url)).toBe('https://data.supabase.test/rest/v1/exercise?select=*');
    expect(new Headers(init?.headers).get('apikey')).toBe('sb_publishable_test');
  });
});
