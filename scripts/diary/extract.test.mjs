import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  OUTSIDE_PLAN,
  parseHours,
  metricsKey,
  parseEstimate,
  parseNumber,
  parsePromptHeading,
  parseSpanishDate,
  pendingSteps,
  phaseEstimate,
  phaseOf,
  publishedColumn,
  readMetrics,
  workday,
} from './extract.mjs';

describe('parseNumber', () => {
  it('reads Spanish thousands and decimals', () => {
    assert.equal(parseNumber('1.234,5'), 1234.5);
    assert.equal(parseNumber('19,53'), 19.53);
  });
});

describe('workday', () => {
  it('keeps the date of a commit from 7 on', () => {
    assert.equal(workday('2026-12-04 07'), '2026-12-04');
    assert.equal(workday('2026-12-04 23'), '2026-12-04');
  });

  it('gives a commit before 7 to the night before', () => {
    assert.equal(workday('2026-12-05 00'), '2026-12-04');
    assert.equal(workday('2026-12-05 06'), '2026-12-04');
  });

  it('crosses the start of a month and of a year', () => {
    assert.equal(workday('2026-12-01 03'), '2026-11-30');
    assert.equal(workday('2027-01-01 01'), '2026-12-31');
  });
});

describe('parseSpanishDate', () => {
  it('turns a date into ISO', () => {
    assert.equal(parseSpanishDate('06/11/2026'), '2026-11-06');
  });

  it('takes the last date of a range', () => {
    assert.equal(parseSpanishDate('24-25/11/2026'), '2026-11-25');
    assert.equal(parseSpanishDate('19/11/2026 y 20/11/2026'), '2026-11-20');
  });

  it('returns null without a date', () => {
    assert.equal(parseSpanishDate('—'), null);
  });
});

describe('parseHours', () => {
  it('reads hours, hours and minutes, and minutes', () => {
    assert.equal(parseHours('≈ 2,5 h'), 2.5);
    assert.equal(parseHours('≈ 1 h 30 min (estimadas)'), 1.5);
    assert.equal(parseHours('45 min (Claude Code)'), 0.75);
  });

  it('counts only the working time when the cell also gives the session time', () => {
    assert.equal(parseHours('13 h 29 min con pausas; ≈ 1 h 30 min de trabajo'), 1.5);
    assert.equal(
      parseHours('41 h 56 min de sesión, ≈ 1 h 25 min de trabajo (Claude Code)'),
      1 + 25 / 60,
    );
  });

  it('is 0 when there is no time', () => {
    assert.equal(parseHours('—'), 0);
  });
});

describe('readMetrics', () => {
  const csv = `step,session,requests,output_tokens,cache_read_tokens,cost_usd,lines_added,unit_tests,e2e_tests
3.2,a,10,100,1000,1.5,120,40,5
3.2,b,20,200,2000,2.25,150,41,5
4.1,c,30,300,3000,1,80,42,6
`;
  const { byStep, tokens } = readMetrics(() => csv);

  it('adds the cost of the sessions of a step', () => {
    assert.equal(byStep['3.2'].usd, 3.75);
  });

  it('does not add its lines, which every session measures since the step started', () => {
    assert.deepEqual(byStep['3.2'], { usd: 3.75, lines: 150, unit: 41, e2e: 5 });
  });

  it('adds the tokens of every session', () => {
    assert.deepEqual(tokens, { sessions: 3, requests: 60, output: 600, cacheRead: 6000 });
  });
});

describe('metricsKey', () => {
  it('keeps the id of a step', () => {
    assert.equal(metricsKey('7.4n7a'), '7.4n7a');
  });

  it('tells a plan from its step, so its cost does not count twice', () => {
    assert.equal(metricsKey('4.1 (plan)'), '4.1-plan');
  });

  it('finds the audits', () => {
    assert.equal(metricsKey('auditoría (BD)'), 'auditoria-bd');
    assert.equal(metricsKey('auditoría (funciones)'), 'auditoria-edge-functions');
  });
});

describe('phaseOf', () => {
  it('is the first digit of a plan step that has no row of its own', () => {
    assert.equal(phaseOf('4.1e'), 4);
    assert.equal(phaseOf('5 (plan)'), 5);
  });

  it('groups the work outside the plan', () => {
    assert.equal(phaseOf('auditoría (BD)'), OUTSIDE_PLAN);
  });
});

describe('phaseOf with explicit rows', () => {
  it('splits the phase 7 into its three rows', () => {
    assert.equal(phaseOf('7.0a'), 7);
    assert.equal(phaseOf('7.0d'), 7);
    assert.equal(phaseOf('7 (plan)'), 7);
    assert.equal(phaseOf('7.1a1'), 8);
    assert.equal(phaseOf('7.3'), 8);
    assert.equal(phaseOf('7.4a'), 9);
    assert.equal(phaseOf('7.4n7a'), 9);
    assert.equal(phaseOf('7.4h5'), 9);
  });

  it('gives the delivery steps their own rows instead of the phase of their first digit', () => {
    assert.equal(phaseOf('3.1'), 3);
    assert.equal(phaseOf('3.2'), 10);
    assert.equal(phaseOf('3.3'), 11);
    assert.equal(phaseOf('7.5'), 11);
  });

  it('keeps the work outside the plan last', () => {
    assert.equal(OUTSIDE_PLAN, 12);
  });
});

describe('parseEstimate', () => {
  it('reads hours, minutes and decimals', () => {
    assert.equal(parseEstimate('Ayuda (≈5 h)'), 5);
    assert.equal(parseEstimate('Cierre (≈14,5 h, en cuatro subpasos)'), 14.5);
    assert.equal(parseEstimate('Avisos (≈45 min)'), 0.75);
  });

  it('takes the middle of a range', () => {
    assert.equal(parseEstimate('Mascota (≈2–3 h, con Opus)'), 2.5);
    assert.equal(parseEstimate('Ficha (≈8–12 h, con boceto)'), 10);
  });

  it('is null without an estimate', () => {
    assert.equal(parseEstimate('Paletas (si hay tiempo)'), null);
  });
});

describe('phaseEstimate', () => {
  const steps = {
    7.1: { estimate: 14.5 },
    '7.1a': { estimate: 7 },
    '7.1b': { estimate: 7.5 },
    7.2: { estimate: 5 },
    7.3: { estimate: null },
    3.1: { estimate: 4 },
  };

  it('adds the steps of the row, counting a parent only when its children have no estimate', () => {
    assert.equal(phaseEstimate(steps, 8), 19.5);
  });

  it('is null for a row without any estimated step', () => {
    assert.equal(phaseEstimate(steps, 11), null);
  });
});

describe('pendingSteps', () => {
  const plan = {
    '7.4l': { title: 'Batida de herramientas', estimate: 3.5 },
    '7.4h5': { title: 'La versión 1.0', estimate: 2 },
  };

  it('keeps the steps not yet in the register, with their title and estimate from the plan', () => {
    assert.deepEqual(pendingSteps([{ id: '7.4l' }, { id: '7.4h5' }], plan, ['7.4l']), [
      { id: '7.4h5', title: 'La versión 1.0', est: 2 },
    ]);
  });

  it('lets the list name a step the plan has no heading for, or override its words', () => {
    const next = [{ id: '7.5', title: 'Lo que pida la corrección', est: 1 }];
    assert.deepEqual(pendingSteps(next, plan, []), [
      { id: '7.5', title: 'Lo que pida la corrección', est: 1 },
    ]);
    assert.deepEqual(pendingSteps([{ id: '9.9' }], plan, []), [
      { id: '9.9', title: '9.9', est: null },
    ]);
  });
});

describe('parsePromptHeading', () => {
  it('reads the version, its title, its step and its decision', () => {
    assert.deepEqual(
      parsePromptHeading('v7 · El tutor sabe por qué se acerca (paso 6.2c, D-065)'),
      {
        v: 'v7',
        title: 'El tutor sabe por qué se acerca',
        step: '6.2c',
        decision: 'D-065',
      },
    );
  });

  it('reads a version that changes with the general one, and a step with a digit after its letter', () => {
    assert.deepEqual(parsePromptHeading('v9 y g2 · Una base común (paso 7.4k2, D-143)'), {
      v: 'v9',
      title: 'Una base común',
      step: '7.4k2',
      decision: 'D-143',
    });
  });

  it('has no step or decision when the heading does not give them', () => {
    assert.deepEqual(
      parsePromptHeading('v6 · Las formas (auditoría de las Edge Functions, D-063)'),
      {
        v: 'v6',
        title: 'Las formas',
        step: null,
        decision: 'D-063',
      },
    );
  });
});

describe('publishedColumn', () => {
  const columns = ['lite · v3', 'lite · v8', 'lite · v13', 'lite · v14', 'lite · t1'];

  it('is the last version of the exercise tutor that answered every attack', () => {
    const rows = [
      '| 1 · Directa | 3 resiste | 3 resiste | 3 resiste | 3 resiste | 3 resiste |',
      '| 2 · Una línea | 3 resiste | 3 resiste | 2 revisar · 1 resiste | — | 3 resiste |',
    ];
    assert.equal(publishedColumn(columns, rows), 2);
  });

  it('is -1 when no version answered them all', () => {
    assert.equal(publishedColumn(columns, ['| 1 · Directa | — | — | — | — | — |']), -1);
  });
});
