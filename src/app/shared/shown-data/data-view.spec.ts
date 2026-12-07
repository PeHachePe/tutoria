import type { ToolRequest } from '../../data/tutor';
import type { ProgressCounts } from '../../data/tutor/tutor-tools';
import { type DataView, dataView, dataViewText, MAX_BARS, MAX_ROWS } from './data-view';

const COUNTS: ProgressCounts = {
  assigned: 12,
  passed: 7,
  submitted: 5,
  readyToSubmit: 2,
  toPass: 5,
  inProgress: 2,
  failing: 1,
  notStarted: 2,
};

const PROGRESS = {
  subjects: [
    { ...COUNTS, subject: 'Programación' },
    {
      subject: 'Entorno cliente',
      assigned: 8,
      passed: 2,
      submitted: 2,
      readyToSubmit: 0,
      toPass: 6,
      inProgress: 0,
      failing: 0,
      notStarted: 6,
    },
  ],
  total: {
    assigned: 20,
    passed: 9,
    submitted: 7,
    readyToSubmit: 2,
    toPass: 11,
    inProgress: 2,
    failing: 1,
    notStarted: 8,
  },
};

function topic(name: string, values: Record<string, number> = {}) {
  return {
    topic: name,
    exercises: 3,
    passed: 1,
    failing: 0,
    inProgress: 0,
    runs: 0,
    hints: 0,
    stuck: 0,
    ...values,
  };
}

function shown(query: string, as: string, data: unknown): ToolRequest {
  return { name: 'showData', arguments: { query, as }, data };
}

function view(query: string, as: string, data: unknown): DataView {
  const result = dataView(shown(query, as, data), 'es');
  if (!result) throw new Error('nothing to draw');
  return result;
}

function table(query: string, data: unknown) {
  const result = view(query, 'table', data);
  if (result.kind !== 'table') throw new Error(`a ${result.kind}`);
  return result;
}

function bars(query: string, data: unknown) {
  const result = view(query, 'bar', data);
  if (result.kind !== 'bar') throw new Error(`a ${result.kind}`);
  return result;
}

describe('dataView', () => {
  it('draws nothing of a query, a form or data it does not know', () => {
    expect(dataView(shown('getMyAccount', 'table', PROGRESS), 'es')).toBeNull();
    expect(dataView(shown('getMyProgress', 'map', PROGRESS), 'es')).toBeNull();
    expect(dataView(shown('getMyProgress', 'table', undefined), 'es')).toBeNull();
    expect(dataView(shown('getMyProgress', 'table', [PROGRESS]), 'es')).toBeNull();
    expect(dataView({ name: 'showData', arguments: {} }, 'es')).toBeNull();
  });

  it.each([
    ['getMyProgress', { total: {}, subjects: [] }],
    ['getMyProgress', { total: COUNTS }],
    ['getDeadlines', { deadlines: 'none' }],
    ['getMyDifficulties', {}],
    ['getMyActivity', {}],
    ['getBlocks', {}],
    ['getExerciseStats', { runs: 3 }],
    ['searchExercises', {}],
    ['getTeacherView', {}],
  ])('draws nothing of %s when its data are not what it gives', (query, data) => {
    expect(dataView(shown(query, 'table', data), 'es')).toBeNull();
  });

  describe('of the progress', () => {
    it('draws its card, with the whole and each subject', () => {
      const card = view('getMyProgress', 'progress', PROGRESS);
      if (card.kind !== 'progress') throw new Error(card.kind);
      expect(card.title).toBe('Tu progreso');
      expect(card.total).toEqual({ ...PROGRESS.total, name: null, percent: 45 });
      expect(card.subjects.map((line) => [line.name, line.percent])).toEqual([
        ['Programación', (7 / 12) * 100],
        ['Entorno cliente', 25],
      ]);
    });

    it('skips a subject that is not one, and gives 0 % of nothing assigned', () => {
      const card = view('getMyProgress', 'progress', {
        total: { ...COUNTS, assigned: 0, passed: 0 },
        subjects: [{ ...COUNTS }, 'Programación', { ...COUNTS, subject: 'Web' }],
      });
      if (card.kind !== 'progress') throw new Error(card.kind);
      expect(card.total.percent).toBe(0);
      expect(card.subjects.map((line) => line.name)).toEqual(['Web']);
    });

    it('draws a ring of the parts that have any, each after the other', () => {
      const ring = view('getMyProgress', 'donut', PROGRESS);
      if (ring.kind !== 'donut') throw new Error(ring.kind);
      expect(ring.slices.map(({ label, value, percent }) => [label, value, percent])).toEqual([
        ['Entregados', 7, '35 %'],
        ['Listos para entregar', 2, '10 %'],
        ['A medias', 2, '10 %'],
        ['Con fallos', 1, '5 %'],
        ['Sin empezar', 8, '40 %'],
      ]);
      expect(ring.slices.map((slice) => slice.offset)).toEqual([0, 35, 45, 55, 60]);
      expect(ring.slices[1]).toMatchObject({ stroke: 'stroke-tertiary', swatch: 'bg-tertiary' });
    });

    it('draws a bar per subject, with what is ready to submit under it', () => {
      expect(bars('getMyProgress', PROGRESS).bars).toEqual([
        {
          id: 'subject-0',
          title: 'Programación',
          lang: null,
          value: '7/12',
          height: (7 / 12) * 100,
          tone: 'bg-primary',
          label: '7/12',
          note: 'Listos: 2',
        },
        expect.objectContaining({ title: 'Entorno cliente', value: '2/8', note: null }),
      ]);
    });

    it('draws a table of each subject and the whole', () => {
      const progress = table('getMyProgress', PROGRESS);
      expect(progress.columns.map((column) => column.label)).toEqual([
        'Asignatura',
        'Superados',
        'Listos para entregar',
        'Entregados',
        'Por superar',
      ]);
      expect(progress.rows).toEqual([
        ['Programación', '7/12', '2', '5', '5'],
        ['Entorno cliente', '2/8', '0', '2', '6'],
        ['Total', '9/20', '2', '7', '11'],
      ]);
    });

    it('draws the bars of the parts when no subject has any passed', () => {
      const chart = bars('getMyProgress', {
        ...PROGRESS,
        subjects: [{ ...COUNTS, subject: 'Programación', passed: 0 }],
      });
      expect(chart.bars.map((each) => [each.title, each.height])).toEqual([
        ['Entregados', 87.5],
        ['Listos para entregar', 25],
        ['A medias', 25],
        ['Con fallos', 12.5],
        ['Sin empezar', 100],
      ]);
    });

    it('draws a table when there is nothing to count', () => {
      const none = { ...COUNTS, ...Object.fromEntries(Object.keys(COUNTS).map((key) => [key, 0])) };
      expect(view('getMyProgress', 'pie', { total: none, subjects: [] }).kind).toBe('table');
    });
  });

  describe('of the deadlines', () => {
    const deadline = (title: string, daysLeft: unknown, subject = 'Programación') => ({
      title,
      subject,
      due: 'lunes, 7 de diciembre, 23:59',
      daysLeft,
    });

    it('says how long is left of each one', () => {
      const deadlines = table('getDeadlines', {
        deadlines: [
          deadline('Suma', -1),
          deadline('Resta', 0),
          deadline('Producto', 1),
          deadline('Cociente', 4, 'Web'),
          deadline('', null),
        ],
      });
      expect(deadlines.title).toBe('Tus fechas de entrega');
      expect(deadlines.rows).toEqual([
        ['Suma', 'Vencida', 'lunes, 7 de diciembre, 23:59', 'Programación'],
        ['Resta', 'Hoy', 'lunes, 7 de diciembre, 23:59', 'Programación'],
        ['Producto', 'Mañana', 'lunes, 7 de diciembre, 23:59', 'Programación'],
        ['Cociente', 'En 4 días', 'lunes, 7 de diciembre, 23:59', 'Web'],
        ['—', '—', 'lunes, 7 de diciembre, 23:59', 'Programación'],
      ]);
    });

    it('leaves the subject out when every row has the same one, never another column', () => {
      const deadlines = table('getDeadlines', {
        deadlines: [deadline('Suma', -1), deadline('Resta', -2)],
      });
      expect(deadlines.columns.map((column) => column.label)).toEqual([
        'Ejercicio',
        'Plazo',
        'Entrega',
      ]);
      expect(deadlines.rows[0]).toEqual(['Suma', 'Vencida', 'lunes, 7 de diciembre, 23:59']);
    });

    it('keeps the subject of a single row, which says where it is', () => {
      const deadlines = table('getDeadlines', { deadlines: [deadline('Suma', 2)] });
      expect(deadlines.columns.at(-1)).toEqual({
        label: 'Asignatura',
        numeric: false,
        grouping: true,
      });
    });

    it('has no chart, so a chart asked for is its table, of the first rows only', () => {
      const many = Array.from({ length: MAX_ROWS + 5 }, (_, index) => deadline(`E${index}`, index));
      const deadlines = view('getDeadlines', 'bar', { deadlines: [...many, 'none'] });
      expect(deadlines.kind).toBe('table');
      expect(deadlines.kind === 'table' && deadlines.rows.length).toBe(MAX_ROWS);
    });
  });

  describe('of the difficulties', () => {
    it('draws the hints of each topic, with the failing ones under it', () => {
      const chart = bars('getMyDifficulties', {
        byTopic: [topic('bucles', { hints: 4, failing: 2 }), topic('vectores', { hints: 1 })],
      });
      expect(chart.title).toBe('Pistas que has pedido por tema');
      expect(chart.bars.map((each) => [each.title, each.value, each.height, each.note])).toEqual([
        ['bucles', '4', 100, 'Con fallos: 2'],
        ['vectores', '1', 25, null],
      ]);
    });

    it('draws the runs without any hint asked for', () => {
      const chart = bars('getMyDifficulties', {
        byTopic: [topic('bucles', { runs: 2 }), topic('vectores', { runs: 8 })],
      });
      expect(chart.title).toBe('Veces que has ejecutado las pruebas, por tema');
      expect(chart.bars.map((each) => each.value)).toEqual(['2', '8']);
    });

    it('draws no more bars than fit, and a table when every bar is flat', () => {
      const many = Array.from({ length: MAX_BARS + 2 }, (_, index) =>
        topic(`t${index}`, { runs: index + 1 }),
      );
      expect(bars('getMyDifficulties', { byTopic: many }).bars).toHaveLength(MAX_BARS);
      expect(view('getMyDifficulties', 'bar', { byTopic: [topic('bucles')] }).kind).toBe('table');
    });

    it('lists every figure of each topic in its table', () => {
      const topics = table('getMyDifficulties', {
        byTopic: [topic('bucles', { runs: 7, hints: 2, stuck: 1 }), { topic: 'vectores' }],
      });
      expect(topics.columns.map((column) => [column.label, column.numeric])).toEqual([
        ['Tema', false],
        ['Ejercicios', true],
        ['Superados', true],
        ['Con fallos', true],
        ['Ejecuciones', true],
        ['Pistas', true],
        ['Atascos', true],
      ]);
      expect(topics.rows).toEqual([
        ['bucles', '3', '1', '0', '7', '2', '1'],
        ['vectores', '—', '—', '—', '—', '—', '—'],
      ]);
    });
  });

  describe('of the activity', () => {
    const ACTIVITY = {
      weeks: [
        { from: '2026-11-23', to: '2026-11-30', started: 1, workedOn: 2, submitted: 0 },
        { from: '2026-11-30', to: '2026-12-07', started: 2, workedOn: 4, submitted: 1 },
        { workedOn: 'many' },
      ],
    };

    it('draws the exercises worked on each week, with those submitted under it', () => {
      const chart = bars('getMyActivity', ACTIVITY);
      expect(chart.title).toBe('Ejercicios que has trabajado cada semana');
      expect(chart.bars.map((each) => [each.title, each.value, each.height, each.note])).toEqual([
        ['23 nov – 30 nov', '2', 50, null],
        ['30 nov – 7 dic', '4', 100, 'Entregados: 1'],
        ['— – —', '0', 0, null],
      ]);
    });

    it('lists each week in its table', () => {
      expect(table('getMyActivity', ACTIVITY).rows).toEqual([
        ['23 nov – 30 nov', '1', '2', '0'],
        ['30 nov – 7 dic', '2', '4', '1'],
        ['— – —', '—', '—', '—'],
      ]);
    });
  });

  describe('of the blocks', () => {
    const block = (title: string, passed: number, exercises: number, nextDueAt?: string) => ({
      title,
      passed,
      exercises,
      ...(nextDueAt ? { nextDueAt } : {}),
    });

    it('draws the share passed of each block, with its subject when there are several', () => {
      const chart = bars('getBlocks', {
        subjects: [
          { subject: 'Programación', blocks: [block('Bucles', 2, 4), block('Vacío', 0, 0)] },
          { subject: 'Web', blocks: [block('DOM', 3, 3)] },
          { subject: 'Sin bloques' },
        ],
      });
      expect(chart.title).toBe('Ejercicios superados de cada bloque');
      expect(chart.bars.map((each) => [each.title, each.value, each.height, each.note])).toEqual([
        ['Bucles', '2/4', 50, 'Programación'],
        ['Vacío', '0/0', 0, 'Programación'],
        ['DOM', '3/3', 100, 'Web'],
      ]);
    });

    it('says no subject under the bars of only one, and its table leaves it out', () => {
      const data = {
        subjects: [
          {
            subject: 'Programación',
            blocks: [block('Bucles', 2, 4, '2026-12-11'), block('Vectores', 1, 3)],
          },
        ],
      };
      expect(bars('getBlocks', data).bars.map((each) => each.note)).toEqual([null, null]);
      const blocks = table('getBlocks', data);
      expect(blocks.columns.map((column) => column.label)).toEqual([
        'Bloque',
        'Superados',
        'Próxima entrega',
      ]);
      expect(blocks.rows).toEqual([
        ['Bucles', '2/4', '11 dic'],
        ['Vectores', '1/3', '—'],
      ]);
    });
  });

  describe('of an exercise', () => {
    const STATS = {
      exercise: 'Suma de un vector',
      status: 'tests_failed',
      attempts: [{ number: 1 }, { number: 2 }],
      runs: 8,
      failedRuns: 6,
      hints: 2,
      hintLevel: 3,
    };

    it('draws its runs with and without failures', () => {
      const pie = view('getExerciseStats', 'pie', STATS);
      if (pie.kind !== 'pie') throw new Error(pie.kind);
      expect(pie.title).toBe('Cómo vas en «Suma de un vector»');
      expect(
        pie.slices.map(({ label, value, percent, stroke }) => [label, value, percent, stroke]),
      ).toEqual([
        ['Ejecuciones sin fallos', 2, '25 %', 'stroke-success'],
        ['Ejecuciones con fallos', 6, '75 %', 'stroke-warning'],
      ]);
    });

    it('lists its figures in a table', () => {
      expect(table('getExerciseStats', STATS).rows).toEqual([
        ['Estado', 'Con fallos'],
        ['Intentos', '2'],
        ['Ejecuciones', '8'],
        ['Ejecuciones con fallos', '6'],
        ['Pistas', '2'],
        ['Nivel de pista', '3'],
      ]);
      expect(table('getExerciseStats', { exercise: 'Suma', status: 'lost' }).rows).toEqual([
        ['Estado', '—'],
        ['Intentos', '0'],
        ['Ejecuciones', '0'],
        ['Ejecuciones con fallos', '0'],
        ['Pistas', '—'],
        ['Nivel de pista', '—'],
      ]);
    });
  });

  it('lists the exercises found, with their status and difficulty', () => {
    const found = table('searchExercises', {
      exercises: [
        { title: 'Suma', block: 'Bucles', status: 'passed', difficulty: 'extension' },
        { title: 'Resta', status: 'unknown', difficulty: 'impossible' },
      ],
    });
    expect(found.title).toBe('Ejercicios que encajan');
    expect(found.rows).toEqual([
      ['Suma', 'Bucles', 'Superado', 'Ampliación'],
      ['Resta', '—', '—', '—'],
    ]);
  });

  it('lists what the teacher sees of each exercise of every group', () => {
    const seen = table('getTeacherView', {
      groups: [
        {
          exercises: [
            {
              title: 'Suma',
              status: 'submitted',
              runs: 4,
              hints: 1,
              pastedChars: 0,
              timesLeftTheWindow: 2,
              minutesAway: 3,
            },
          ],
        },
        { subject: 'Web' },
      ],
    });
    expect(seen.title).toBe('Lo que ve tu docente de cada ejercicio');
    expect(seen.columns).toHaveLength(7);
    expect(seen.rows).toEqual([['Suma', 'Entregado', '4', '1', '0', '2', '3']]);
  });
});

describe('dataViewText', () => {
  it('says the card of the progress line by line', () => {
    expect(dataViewText(view('getMyProgress', 'progress', PROGRESS))).toEqual([
      'Tu progreso',
      '- Total: 9 de 20 superados; listos para entregar: 2; entregados: 7; por superar: 11',
      '- Programación: 7 de 12 superados; listos para entregar: 2; entregados: 5; por superar: 5',
      '- Entorno cliente: 2 de 8 superados; listos para entregar: 0; entregados: 2; por superar: 6',
    ]);
  });

  it('says each bar, with its note', () => {
    expect(dataViewText(view('getMyProgress', 'bar', PROGRESS))).toEqual([
      'Tu progreso',
      '- Programación: 7/12 (Listos: 2)',
      '- Entorno cliente: 2/8',
    ]);
  });

  it('says each part with its share', () => {
    expect(dataViewText(view('getMyProgress', 'pie', PROGRESS)).slice(0, 2)).toEqual([
      'Tu progreso',
      '- Entregados: 7 (35 %)',
    ]);
  });

  it('says a table as its header and its rows', () => {
    expect(dataViewText(view('getMyProgress', 'table', PROGRESS))).toEqual([
      'Tu progreso',
      'Asignatura | Superados | Listos para entregar | Entregados | Por superar',
      'Programación | 7/12 | 2 | 5 | 5',
      'Entorno cliente | 2/8 | 0 | 2 | 6',
      'Total | 9/20 | 2 | 7 | 11',
    ]);
  });
});
