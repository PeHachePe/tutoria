import { inject, Service } from '@angular/core';

import { AuthStore } from '../../auth/auth-store';
import { GENERAL_CONVERSATION_SHOWN, type GeneralInteraction } from '../../data/tutor';

/** Where each user's conversation of this session is kept, before their id. */
export const SESSION_CONVERSATION_KEY = 'tutoria.mascot-session';

/**
 * The general conversation of the mascot when the student chose not to keep it in their account
 * (7.4k2, D-140): in the sessionStorage of this tab, so it outlives a reload and going into an
 * exercise and back, and is gone when the tab or the browser closes. Signing out forgets it too, so
 * the next user of a shared computer never sees it. Nothing of it reaches the server but the latest
 * turns the tutor reads with each question.
 */
@Service()
export class SessionConversation {
  private readonly userId = inject(AuthStore).userId;

  constructor() {
    // A root service, alive as long as the page: registered once
    inject(AuthStore).afterSignOut(() => forgetAll());
  }

  /** The turns of this session of the user signed in, oldest first; none if it cannot read them. */
  read(): GeneralInteraction[] {
    try {
      const saved: unknown = JSON.parse(sessionStorage.getItem(this.key()) ?? '[]');
      return Array.isArray(saved) ? (saved as GeneralInteraction[]) : [];
    } catch {
      return [];
    }
  }

  /** Keeps the latest turns the mascot shows; a full or blocked storage keeps nothing. */
  save(turns: readonly GeneralInteraction[]): void {
    try {
      sessionStorage.setItem(this.key(), JSON.stringify(turns.slice(-GENERAL_CONVERSATION_SHOWN)));
    } catch {
      // Without storage the conversation still lasts as long as the page
    }
  }

  clear(): void {
    sessionStorage.removeItem(this.key());
  }

  private key(): string {
    return `${SESSION_CONVERSATION_KEY}.${this.userId() ?? ''}`;
  }
}

/** Every conversation of this tab, whoever it was of: nobody is signed in now. */
function forgetAll(): void {
  for (const key of Object.keys(sessionStorage)) {
    if (key.startsWith(`${SESSION_CONVERSATION_KEY}.`)) sessionStorage.removeItem(key);
  }
}
