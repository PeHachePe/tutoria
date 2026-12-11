import { inject, Service } from '@angular/core';

import { AuthStore } from '../auth/auth-store';
import { GENERAL_CONVERSATION_SHOWN, type GeneralInteraction } from '../data/tutor';

/** Where each conversation of this session is kept, before its area and the user's id. */
export const SESSION_CONVERSATION_KEY = 'tutoria.mascot-session';

/**
 * The general conversation of the mascot when it is not kept in the account (7.4k2, D-140): the
 * student's, if they chose so, and always the teacher's (7.4o, D-174). In the sessionStorage of
 * this tab, so it outlives a reload and is gone when the tab or the browser closes; each area and
 * user with its own key, so a shared computer never mixes them. Signing out forgets every one of
 * them, whoever it was of. Nothing of it reaches the server but the latest turns the tutor reads
 * with each question.
 */
@Service()
export class SessionConversation {
  private readonly userId = inject(AuthStore).userId;

  constructor() {
    // A root service, alive as long as the page: registered once
    inject(AuthStore).afterSignOut(() => forgetAll());
  }

  /** The turns of this session of the user in the area, oldest first; none if it cannot read them. */
  read(area: string): GeneralInteraction[] {
    try {
      const saved: unknown = JSON.parse(sessionStorage.getItem(this.key(area)) ?? '[]');
      return Array.isArray(saved) ? (saved as GeneralInteraction[]) : [];
    } catch {
      return [];
    }
  }

  /** Keeps the latest turns the mascot shows; a full or blocked storage keeps nothing. */
  save(area: string, turns: readonly GeneralInteraction[]): void {
    try {
      sessionStorage.setItem(
        this.key(area),
        JSON.stringify(turns.slice(-GENERAL_CONVERSATION_SHOWN)),
      );
    } catch {
      // Without storage the conversation still lasts as long as the page
    }
  }

  clear(area: string): void {
    sessionStorage.removeItem(this.key(area));
  }

  private key(area: string): string {
    return `${SESSION_CONVERSATION_KEY}.${area}.${this.userId() ?? ''}`;
  }
}

/** Every conversation of this tab, of any area and user: nobody is signed in now. */
function forgetAll(): void {
  for (const key of Object.keys(sessionStorage)) {
    if (key.startsWith(`${SESSION_CONVERSATION_KEY}.`)) sessionStorage.removeItem(key);
  }
}
