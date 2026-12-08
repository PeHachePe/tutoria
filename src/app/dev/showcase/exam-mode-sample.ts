import type { AssignedGroup } from '../../data/exercise';

/** Groups in exam mode (7.4i2): one subject, and two at once. Only for the showcase. */
const PROGRAMMING: AssignedGroup = {
  id: 'showcase-exam-programming',
  name: '1.º DAW A',
  label: null,
  subject: { id: 'programming', name: 'Programación', sourceLocale: 'es', translations: {} },
  schoolYear: '2026/27',
};

const CLIENT: AssignedGroup = {
  id: 'showcase-exam-client',
  name: '2.º DAW A',
  label: null,
  subject: {
    id: 'client',
    name: 'Desarrollo web en entorno cliente',
    sourceLocale: 'es',
    translations: {},
  },
  schoolYear: '2026/27',
};

export const EXAM_MODE_SAMPLES: readonly (readonly AssignedGroup[])[] = [
  [PROGRAMMING],
  [PROGRAMMING, CLIENT],
];
