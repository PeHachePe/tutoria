import type { MatSnackBar } from '@angular/material/snack-bar';

import type { LiveStudent } from '../../data/live-service';
import type { LiveStore } from './live-store';

/**
 * «Atendido» in the queue or in the detail (D-054): the student leaves the queue, which leaves no
 * trace on the screen, so the notice says who and offers to undo it (2.2).
 */
export function attendWithUndo(
  store: LiveStore,
  snackBar: MatSnackBar,
  student: LiveStudent,
): void {
  store.attend(student.id);
  snackBar
    .open(
      $localize`:@@live.attended:${student.name}:name: sale de la cola`,
      $localize`:@@live.attended.undo:Deshacer`,
    )
    .onAction()
    .subscribe(() => store.unattend(student.id));
}
