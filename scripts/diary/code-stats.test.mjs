import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  boxStats,
  commitTypes,
  countDenoTests,
  countPgTapTests,
  countSqlObjects,
  elusionLatency,
  initialAssets,
  isGenerated,
  isTestFile,
  mergeFigures,
  parseFigures,
  languageOf,
  languageShares,
  parseCommitLog,
  quantile,
  readCoverage,
} from './code-stats.mjs';

describe('isGenerated', () => {
  it('leaves out what a tool writes', () => {
    assert.equal(isGenerated('supabase/seed.sql'), true);
    assert.equal(isGenerated('src/app/data/supabase/database.types.ts'), true);
    assert.equal(isGenerated('src/locale/messages.ca.json'), true);
    assert.equal(isGenerated('public/reactions/fire.json'), true);
    assert.equal(isGenerated('package-lock.json'), true);
    assert.equal(isGenerated('docs/bitacora/eventos.jsonl'), true);
  });

  it('keeps what a person writes', () => {
    assert.equal(isGenerated('src/app/app.ts'), false);
    assert.equal(isGenerated('supabase/migrations/20260101_init.sql'), false);
  });
});

describe('languageOf', () => {
  it('names the languages the code is written in', () => {
    assert.equal(languageOf('src/app/app.ts'), 'ts');
    assert.equal(languageOf('src/app/app.html'), 'html');
    assert.equal(languageOf('src/theme.scss'), 'css');
    assert.equal(languageOf('src/styles.css'), 'css');
    assert.equal(languageOf('supabase/migrations/1.sql'), 'sql');
    assert.equal(languageOf('scripts/diary.mjs'), 'js');
    assert.equal(languageOf('scripts/diary/site/common.js'), 'js');
    assert.equal(languageOf('vitest-base.config.mts'), 'js');
  });

  it('ignores everything else', () => {
    assert.equal(languageOf('docs/PLAN.md'), null);
    assert.equal(languageOf('docs/capturas/a.png'), null);
    assert.equal(languageOf('package.json'), null);
  });
});

describe('isTestFile', () => {
  it('recognises the tests of every kind', () => {
    assert.equal(isTestFile('src/app/app.spec.ts'), true);
    assert.equal(isTestFile('src/jsdom-testing.ts'), true);
    assert.equal(isTestFile('e2e/student/catalog.spec.ts'), true);
    assert.equal(isTestFile('e2e/support/axe.ts'), true);
    assert.equal(isTestFile('scripts/diary/extract.test.mjs'), true);
    assert.equal(isTestFile('supabase/tests/database/a.test.sql'), true);
    assert.equal(isTestFile('supabase/functions/execute/execute.test.ts'), true);
  });

  it('does not take the code for a test', () => {
    assert.equal(isTestFile('src/app/app.ts'), false);
    assert.equal(isTestFile('scripts/diary.mjs'), false);
  });
});

describe('languageShares', () => {
  const files = [
    { path: 'a.ts', lines: 600 },
    { path: 'a.spec.ts', lines: 300 },
    { path: 'a.html', lines: 100 },
    { path: 'notes.md', lines: 5000 },
  ];

  it('gives the lines and the share of each language, most lines first', () => {
    const { languages } = languageShares(files);
    assert.deepEqual(
      languages.map((l) => [l.key, l.lines, l.share]),
      [
        ['ts', 900, 0.9],
        ['html', 100, 0.1],
      ],
    );
  });

  it('splits the code from the tests', () => {
    const { code, tests, total } = languageShares(files);
    assert.deepEqual([code, tests, total], [700, 300, 1000]);
  });

  it('is empty without files', () => {
    assert.deepEqual(languageShares([]), { languages: [], code: 0, tests: 0, total: 0 });
  });
});

describe('countPgTapTests', () => {
  it('reads the plan of a file', () => {
    assert.equal(countPgTapTests('begin;\nselect plan(30);\n...'), 30);
    assert.equal(countPgTapTests('select * from plan( 4 );'), 4);
  });

  it('is 0 without a plan', () => {
    assert.equal(countPgTapTests('select 1;'), 0);
  });
});

describe('countDenoTests', () => {
  it('counts Deno.test and it() calls', () => {
    const source = "Deno.test('a', () => {});\nDeno.test({ name: 'b' });\nit('c', () => {});";
    assert.equal(countDenoTests(source), 3);
  });

  it('ignores the examples written in strings and comments', () => {
    assert.equal(countDenoTests("// Deno.test('x')\nconst s = \"Deno.test('y')\";"), 0);
  });
});

describe('countSqlObjects', () => {
  const migrations = [
    'create table public.a (id int);\ncreate table if not exists b (id int);',
    'create policy "own rows" on public.a for select using (true);\ncreate policy "all" on b for select using (true);',
    'drop policy if exists "all" on b;\ncreate policy "all rows" on b for select using (true);',
    'drop table if exists public.a;\ncreate table c (id int);\ncreate policy "mine" on c for select using (true);',
    // A renamed table keeps its policies, dropped later by its new name
    'create policy "theirs" on c for select using (true);\nalter table public.c rename to d;\ndrop policy "theirs" on public.d;',
  ];

  it('counts the tables that exist after the migrations, in order', () => {
    assert.equal(countSqlObjects(migrations, 'table'), 2);
  });

  it('counts the policies that exist, none of a dropped policy or table', () => {
    assert.equal(countSqlObjects(migrations, 'policy'), 2);
  });

  it('is case insensitive', () => {
    assert.equal(countSqlObjects(['CREATE TABLE Foo (id int);'], 'table'), 1);
  });
});

describe('parseCommitLog', () => {
  const log = [
    '@@2026-12-04 23|feat(auth): role guards (step 0.6)',
    '10\t2\tsrc/app/a.ts',
    '-\t-\tdocs/a.png',
    '500\t0\tsupabase/seed.sql',
    '',
    '@@2026-12-05 03|docs: notes',
    '4\t1\tdocs/PLAN.md',
    '',
    '@@2026-12-05 09|Merge branch main',
  ].join('\n');

  it('reads the stamp, the subject and the lines changed without what is generated', () => {
    assert.deepEqual(parseCommitLog(log), [
      { stamp: '2026-12-04 23', subject: 'feat(auth): role guards (step 0.6)', lines: 12 },
      { stamp: '2026-12-05 03', subject: 'docs: notes', lines: 5 },
      { stamp: '2026-12-05 09', subject: 'Merge branch main', lines: 0 },
    ]);
  });

  it('keeps a pipe of the subject', () => {
    assert.equal(parseCommitLog('@@2026-12-04 23|fix: a | b')[0].subject, 'fix: a | b');
  });

  it('is empty without commits', () => {
    assert.deepEqual(parseCommitLog(''), []);
  });
});

describe('quantile', () => {
  it('interpolates between the values of a sorted list', () => {
    assert.equal(quantile([1, 2, 3, 4], 0.5), 2.5);
    assert.equal(quantile([1, 2, 3, 4, 5], 0.25), 2);
    assert.equal(quantile([10], 0.75), 10);
  });
});

describe('boxStats', () => {
  it('gives the quartiles and the whiskers inside 1.5 times the interquartile range', () => {
    const box = boxStats([100, 1, 2, 3, 4, 5, 6, 7, 8]);
    assert.deepEqual(
      [box.n, box.q1, box.median, box.q3, box.whiskerLow, box.whiskerHigh, box.outliers],
      [9, 3, 5, 7, 1, 8, 1],
    );
    assert.equal(box.max, 100);
  });

  it('is null without values', () => {
    assert.equal(boxStats([]), null);
  });
});

describe('commitTypes', () => {
  it('groups the sizes by conventional type, the most frequent first', () => {
    const commits = [
      { subject: 'feat(a): x (step 1)', lines: 800 },
      { subject: 'feat: y', lines: 900 },
      { subject: 'fix(b): z', lines: 90 },
      { subject: 'docs: w', lines: 20 },
      { subject: 'docs!: v', lines: 30 },
      { subject: 'Merge branch', lines: 5 },
    ];
    assert.deepEqual(
      commitTypes(commits).map(({ type, n, median }) => ({ type, n, median })),
      [
        { type: 'docs', n: 2, median: 25 },
        { type: 'feat', n: 2, median: 850 },
        { type: 'fix', n: 1, median: 90 },
        { type: 'otros', n: 1, median: 5 },
      ],
    );
  });

  it('gives each type the quartiles of its box', () => {
    const [feat] = commitTypes([
      { subject: 'feat: a', lines: 100 },
      { subject: 'feat: b', lines: 200 },
      { subject: 'feat: c', lines: 300 },
    ]);
    assert.deepEqual([feat.q1, feat.median, feat.q3], [150, 200, 250]);
  });
});

describe('readCoverage', () => {
  it('reads the percentages of the total', () => {
    const json = JSON.stringify({
      total: {
        lines: { pct: 100 },
        statements: { pct: 99.5 },
        branches: { pct: 100 },
        functions: { pct: 100 },
      },
    });
    assert.deepEqual(readCoverage(json), {
      lines: 100,
      statements: 99.5,
      branches: 100,
      functions: 100,
    });
  });

  it('is null when there is no report or it is broken', () => {
    assert.equal(readCoverage(null), null);
    assert.equal(readCoverage('{'), null);
    assert.equal(readCoverage('{}'), null);
  });
});

describe('elusionLatency', () => {
  const report = [
    '| Caso | A | B |',
    '| Latencia mediana | 3,1 s | 1,2 s |',
    '| Respuestas rechazadas | 0 | 1 |',
  ].join('\n');

  it('reads the median latency of a column', () => {
    assert.equal(elusionLatency(report, 1), '1,2 s');
  });

  it('is null without the row or the column', () => {
    assert.equal(elusionLatency(report, 5), null);
    assert.equal(elusionLatency('| Caso | A |', 0), null);
  });
});

describe('initialAssets', () => {
  it('lists what the page loads before it can start', () => {
    const html =
      '<link rel="icon" href="favicon.svg"><link rel="stylesheet" href="styles.css">' +
      '<link rel="modulepreload" href="chunk-A.js"><script src="main.js" type="module"></script>';
    assert.deepEqual(initialAssets(html), ['styles.css', 'chunk-A.js', 'main.js']);
  });
});

describe('parseFigures', () => {
  it('reads the saved figures', () => {
    const saved = {
      coverage: { lines: 100 },
      bundle: { files: 3, raw: 10, gzip: 5 },
      unitTests: 7,
      pgtapTests: 8,
      scriptTests: 9,
    };
    assert.deepEqual(parseFigures(JSON.stringify(saved)), saved);
  });

  it('is empty without a file or with a broken one', () => {
    const empty = {
      coverage: null,
      bundle: null,
      unitTests: null,
      pgtapTests: null,
      scriptTests: null,
    };
    assert.deepEqual(parseFigures(null), empty);
    assert.deepEqual(parseFigures('{'), empty);
    assert.deepEqual(parseFigures('[1]'), empty);
    assert.deepEqual(parseFigures('{"unitTests":"7"}'), empty);
  });
});

describe('mergeFigures', () => {
  const saved = {
    coverage: { lines: 90 },
    bundle: { gzip: 1 },
    unitTests: 5,
    pgtapTests: 6,
    scriptTests: 7,
  };

  it('prefers what this machine has and fills the rest from the saved figures', () => {
    const local = { coverage: { lines: 100 }, bundle: null, unitTests: 0 };
    assert.deepEqual(mergeFigures(local, saved), {
      coverage: { lines: 100 },
      bundle: { gzip: 1 },
      unitTests: 5,
      pgtapTests: 6,
      scriptTests: 7,
    });
  });

  it('keeps the saved figures when there is nothing local', () => {
    const none = {
      coverage: null,
      bundle: null,
      unitTests: null,
      pgtapTests: null,
      scriptTests: null,
    };
    assert.deepEqual(mergeFigures(none, saved), saved);
    assert.deepEqual(mergeFigures(none, none), none);
  });
});
