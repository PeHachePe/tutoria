import { render, screen } from '@testing-library/angular';

import type { AssignedGroup } from '../../data/exercise';
import { ExamModeNotice } from './exam-mode-notice';

function group(
  id: string,
  name: string,
  translations: AssignedGroup['subject']['translations'] = {},
) {
  return {
    id,
    name: '1.º DAW A',
    label: null,
    subject: { id: `s-${id}`, name, sourceLocale: 'es', translations },
    schoolYear: '2026/27',
  } satisfies AssignedGroup;
}

/** The text as it reads, with the spaces of the template collapsed. */
function text(element: HTMLElement): string {
  return element.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

describe('ExamModeNotice', () => {
  it('says the tutor is off, who switched it off and what still works, as a status', async () => {
    await render(ExamModeNotice, { inputs: { groups: [group('web', 'Desarrollo web')] } });

    expect(text(screen.getByRole('status'))).toContain(
      'Modo examen: tutor apagado. Lo ha activado tu docente de Desarrollo web. Hasta que lo desactive, ni la mascota ni el tutor de los ejercicios responden; puedes seguir trabajando y entregar.',
    );
  });

  it('names each subject once, joined as the language does, for several teachers', async () => {
    await render(ExamModeNotice, {
      inputs: {
        groups: [
          group('web', 'Desarrollo web'),
          group('web-2', 'Desarrollo web'),
          group('prog', 'Programación básica'),
        ],
      },
    });

    expect(text(screen.getByRole('status'))).toContain(
      'Lo han activado tus docentes de Desarrollo web y Programación básica.',
    );
  });
});
