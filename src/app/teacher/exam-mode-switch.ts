import type { MatSnackBar } from '@angular/material/snack-bar';
import { firstValueFrom } from 'rxjs';

import { groupActionMessage } from './groups/group-action-message';

/**
 * Switches the exam mode of a group (7.4i2, D-150), from the live panel or from its column in
 * «Grupos y matrícula», and says what it means for its students, with «Deshacer». A failure is said
 * instead; `change` already puts the screen as it was.
 */
export async function switchExamMode(
  snackBar: MatSnackBar,
  change: (on: boolean) => Promise<void>,
  on: boolean,
  group: string,
): Promise<void> {
  if (!(await tryChange(snackBar, change, on))) return;
  const notice = snackBar.open(
    on
      ? $localize`:@@examMode.switched.on:Modo examen en ${group}:group:: sus alumnos no tienen tutor ni mascota.`
      : $localize`:@@examMode.switched.off:Modo examen desactivado en ${group}:group:: el tutor vuelve a responder.`,
    $localize`:@@examMode.undo:Deshacer`,
  );
  const { dismissedByAction } = await firstValueFrom(notice.afterDismissed());
  if (dismissedByAction) await tryChange(snackBar, change, !on);
}

async function tryChange(
  snackBar: MatSnackBar,
  change: (on: boolean) => Promise<void>,
  on: boolean,
): Promise<boolean> {
  try {
    await change(on);
    return true;
  } catch (error) {
    snackBar.open(groupActionMessage('save', error));
    return false;
  }
}
