export type Role = 'student' | 'teacher' | 'admin';

export type UserStatus = 'active' | 'disabled';

/** Table `app_user`: its id is the Supabase Auth user id. */
export interface AppUser {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: Role;
  readonly status: UserStatus;
  /** When the student accepted the notice on the registered data (RF-07), or null before. */
  readonly privacyNoticeSeenAt: string | null;
  /**
   * The administration gave the password (a new account, a list of students or a reset): until its
   * owner changes it, the server lets them do nothing else (7.4i3, D-151).
   */
  readonly mustChangePassword: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/**
 * Table `school_class` (5.2d, D-081): a class of the school («1.º DAW A · 2026/27»), once, shared
 * by the teachers who teach a subject in it.
 */
export interface SchoolClass {
  readonly id: string;
  readonly name: string;
  /** For example, `2026/27`. */
  readonly schoolYear: string;
  /** Who may rename or delete it, besides the administration; null once their account is gone. */
  readonly createdBy: string | null;
  readonly createdAt: string;
  /** The administration reopened it although its year is over (5.2e, D-082). */
  readonly reopened: boolean;
}

/**
 * The final evaluation of a student in a class (5.2g, D-084): they go on to the next year, repeat
 * it, finish the cycle or leave the school.
 */
export type ClassOutcome = 'promotes' | 'repeats' | 'graduates' | 'leaves';

/** Those of a student who does not come back: they are not chosen again, and their account goes. */
export const FINISHED_OUTCOMES: readonly ClassOutcome[] = ['graduates', 'leaves'];

/** Table `class_member`: the students of a class, whom its groups take when created. */
export interface ClassMember {
  readonly classId: string;
  readonly userId: string;
  /** Null until the teachers of the class evaluate the student. */
  readonly outcome: ClassOutcome | null;
}

/** Table `class_group`: a subject of a class, taught by one teacher. */
export interface ClassGroup {
  readonly id: string;
  readonly classId: string;
  /** What tells a split («desdoble») apart: «Desdoble inglés». Null for the group of the whole class. */
  readonly label: string | null;
  readonly teacherId: string;
  /** What the group studies (2.5c). */
  readonly subjectId: string;
  /**
   * The teacher switched the tutor off for an exam (D-150): no tutor of its students answers.
   * Absent, as in the groups kept before step 7.4i2, it is off.
   */
  readonly examMode?: boolean;
}

/** Table `enrollment`: one row per student and group. */
export interface Enrollment {
  readonly id: string;
  readonly groupId: string;
  readonly userId: string;
}
