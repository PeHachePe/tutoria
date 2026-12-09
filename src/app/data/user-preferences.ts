/**
 * Table `user_preferences` (7.4h2, D-127): how each user likes the app, kept in their account so
 * that it follows them to another device and does not stay on a shared computer. Only its owner
 * reads it. Every key is optional, and the app ignores a value it does not know.
 */
export interface UserPreferences {
  readonly locale?: string;
  readonly themeMode?: string;
  readonly palette?: string;
  readonly reactions?: string;
  readonly reactionEmojis?: boolean;
  readonly proactive?: boolean;
  readonly mascotHeadset?: boolean;
  readonly mascotBowTie?: boolean;
  readonly mascotBoneCursor?: boolean;
  readonly voice?: boolean;
  readonly tutorVoice?: string;
  readonly speechRate?: string;
  readonly readAloud?: boolean;
  readonly audioNoticeSeen?: boolean;
  readonly interruptBySpeaking?: boolean;
  /** Whether Control alone silences the tutor in a call (7.4m, D-087, D-155). */
  readonly controlInterrupts?: boolean;
  /** The ring while a call gets ready (7.4n7a): `trill`, `bells`, `drops` or `melody`. */
  readonly ringStyle?: string;
  /** The mascot with the general conversation outside the exercises (7.4k, D-138). */
  readonly mascotEverywhere?: boolean;
  /** Whether its welcome was seen: it shows once (7.4k). */
  readonly mascotWelcomeSeen?: boolean;
  /** Whether its conversation is kept in the account, or only in this session (7.4k2, D-140). */
  readonly mascotHistory?: boolean;
}

export type PreferenceName = keyof UserPreferences;
