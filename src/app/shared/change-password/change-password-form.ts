import {
  maxLength,
  minLength,
  required,
  type SchemaPathTree,
  validate,
} from '@angular/forms/signals';

import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '../../data/admin/user-rules';
import { DataError } from '../../data/data-error';

/**
 * What changing one's own password asks (7.4h2, D-128): the current one, the new one and the new one
 * again. The dialog of the user menu and the page of the first sign-in (7.4i3, D-151) share it.
 */
export interface ChangePasswordModel {
  readonly current: string;
  readonly next: string;
  readonly repeated: string;
}

export const EMPTY_CHANGE_PASSWORD: ChangePasswordModel = { current: '', next: '', repeated: '' };

export function changePasswordSchema(path: SchemaPathTree<ChangePasswordModel>): void {
  required(path.current, {
    message: $localize`:@@changePassword.error.current:Escribe tu contraseña actual`,
  });
  required(path.next, {
    message: $localize`:@@changePassword.error.next:Escribe la contraseña nueva`,
  });
  minLength(path.next, MIN_PASSWORD_LENGTH, {
    message: $localize`:@@userForm.error.passwordShort:Al menos ${MIN_PASSWORD_LENGTH}:min: caracteres`,
  });
  maxLength(path.next, MAX_PASSWORD_LENGTH, {
    message: $localize`:@@userForm.error.passwordLong:Como mucho ${MAX_PASSWORD_LENGTH}:max: caracteres`,
  });
  validate(path.next, ({ value, valueOf }) =>
    value() !== '' && value() === valueOf(path.current)
      ? {
          kind: 'same',
          message: $localize`:@@changePassword.error.same:La nueva tiene que ser distinta de la actual`,
        }
      : null,
  );
  required(path.repeated, {
    message: $localize`:@@changePassword.error.repeated:Repite la contraseña nueva`,
  });
  validate(path.repeated, ({ value, valueOf }) =>
    value() !== '' && value() !== valueOf(path.next)
      ? {
          kind: 'mismatch',
          message: $localize`:@@changePassword.error.mismatch:No coincide con la nueva`,
        }
      : null,
  );
}

/** Why the server did not change it, for the message under the form. */
export function changePasswordFailure(error: unknown): string {
  switch (error instanceof DataError ? error.kind : 'unknown') {
    case 'unauthorized':
      return $localize`:@@changePassword.failure.current:La contraseña actual no es correcta.`;
    case 'invalid':
      return $localize`:@@changePassword.failure.invalid:Esa contraseña no se admite: prueba con otra con menos tildes o emojis.`;
    case 'rate_limited':
      return $localize`:@@changePassword.failure.rateLimited:Demasiados intentos seguidos. Espera un poco y vuelve a probar.`;
    case 'network':
      return $localize`:@@users.error.network:Sin conexión: comprueba la red e inténtalo de nuevo.`;
    default:
      return $localize`:@@users.error.generic:No se ha podido guardar. Inténtalo de nuevo.`;
  }
}
