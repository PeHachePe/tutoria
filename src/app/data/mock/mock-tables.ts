import type { AiProviderSetting } from '../ai-provider-setting';
import type { Attempt } from '../attempt';
import type { ClassBlock, Exercise, ExerciseAssignment, Test } from '../exercise';
import type { GuideState } from '../guide-state';
import type { ProcessEvent } from '../process-event';
import type { ExerciseSubject, Subject } from '../subject';
import type { GeneralInteraction, TutorInteraction } from '../tutor';
import type { TutorReportDraft } from '../tutor-report';
import type { AppUser, ClassGroup, ClassMember, Enrollment, SchoolClass } from '../user';
import type { UserPreferences } from '../user-preferences';

/** Every table of the data model (2.3), as the mock data keeps them. */
export interface MockTables {
  readonly users: readonly AppUser[];
  readonly subjects: readonly Subject[];
  readonly classes: readonly SchoolClass[];
  readonly classMembers: readonly ClassMember[];
  readonly groups: readonly ClassGroup[];
  readonly enrollments: readonly Enrollment[];
  readonly classBlocks: readonly ClassBlock[];
  readonly exercises: readonly Exercise[];
  readonly exerciseSubjects: readonly ExerciseSubject[];
  readonly tests: readonly Test[];
  readonly assignments: readonly ExerciseAssignment[];
  readonly attempts: readonly Attempt[];
  readonly interactions: readonly TutorInteraction[];
  readonly events: readonly ProcessEvent[];
  /** The general conversation of each student, outside any exercise, by user id (7.4k, D-138). */
  readonly generalInteractions: Readonly<Record<string, readonly GeneralInteraction[]>>;
  /**
   * The passwords of the accounts created or reset in the demo, by user id, as Supabase Auth keeps
   * them; the seed users have `MOCK_PASSWORD`.
   */
  readonly passwords: Readonly<Record<string, string>>;
  /** Table `user_guide_state`: what each user saw and did of the guided help, by user id. */
  readonly guideStates: Readonly<Record<string, GuideState>>;
  /** Table `user_preferences`: how each user likes the app, by user id (7.4h2). */
  readonly preferences: Readonly<Record<string, UserPreferences>>;
  /** Table `data_deletion_request`: when each student asked for it, by user id (7.4e). */
  readonly dataDeletionRequests: Readonly<Record<string, string>>;
  /** Table `tutor_report`: what the students sent with «Informar de un problema» (7.4k5). */
  readonly tutorReports: readonly MockTutorReport[];
  /** Row `ai_provider` of table `app_setting`. */
  readonly aiProvider: AiProviderSetting;
}

/** A row of `tutor_report`, as the server keeps it: its student and its times. */
export type MockTutorReport = TutorReportDraft & {
  readonly id: string;
  readonly userId: string;
  readonly createdAt: string;
  readonly reviewedAt: string | null;
};
