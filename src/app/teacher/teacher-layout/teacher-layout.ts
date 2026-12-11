import { Component, computed, inject, signal } from '@angular/core';

import { AuthStore } from '../../auth/auth-store';
import { StaffLayout } from '../../shared/staff-layout/staff-layout';
import { FloatingTutor } from '../../student/floating-tutor/floating-tutor';

/**
 * The height the folded mascot takes at the foot of the screen, with its margin: what floats there
 * (`above-mascot-*`) rises by it so the mascot never covers it.
 */
const MASCOT_ROOM = '5rem';

/**
 * Shell of the teacher's area: the one of the staff (2.2) and, for a teacher, their mascot with the
 * general conversation (7.4o, D-174). The administration, who also works in these screens, has none:
 * the server would not answer them either.
 */
@Component({
  selector: 'app-teacher-layout',
  imports: [StaffLayout, FloatingTutor],
  host: { '[style.--mascot-room]': 'mascot() ? mascotRoom : null' },
  template: `
    <app-staff-layout [mascotRoom]="mascot()" />
    @if (mascot()) {
      <app-floating-tutor [open]="mascotOpen()" (openChange)="mascotOpen.set($event)" />
    }
  `,
})
export class TeacherLayout {
  private readonly role = inject(AuthStore).role;
  protected readonly mascot = computed(() => this.role() === 'teacher');
  protected readonly mascotRoom = MASCOT_ROOM;
  /** Open or folded while the teacher goes from page to page of the area. */
  protected readonly mascotOpen = signal(false);
}
