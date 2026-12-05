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
}

export type PreferenceName = keyof UserPreferences;
