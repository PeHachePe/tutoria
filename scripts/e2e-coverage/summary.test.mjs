import assert from 'node:assert/strict';
import { test } from 'node:test';

import { areaOf, countFile, isMeasured, mergeFile, percent, summarize } from './summary.mjs';

const at = (line) => ({ start: { line, column: 0 }, end: { line, column: 9 } });
const file = (statements, functions) => ({
  statementMap: Object.fromEntries(statements.map(([line], id) => [id, at(line)])),
  s: Object.fromEntries(statements.map(([, hits], id) => [id, hits])),
  fnMap: Object.fromEntries(
    functions.map(([line], id) => [id, { name: `f${line}`, loc: at(line) }]),
  ),
  f: Object.fromEntries(functions.map(([, hits], id) => [id, hits])),
});

test('measures the code of the app, not its tests nor the services of Supabase', () => {
  assert.ok(isMeasured('src/app/student/catalog/catalog.ts'));
  assert.ok(!isMeasured('src/app/student/catalog/catalog.spec.ts'));
  assert.ok(!isMeasured('src/app/data/supabase/supabase-auth.ts'));
  assert.ok(!isMeasured('src/app/student/catalog/catalog.html'));
});

test('a file split in two bundles is one file: the counts of the same code add up', () => {
  const merged = mergeFile(
    file([[1, 0]], [[1, 0]]),
    file(
      [
        [1, 2],
        [5, 0],
      ],
      [[1, 1]],
    ),
  );
  assert.deepEqual(countFile(merged), {
    statements: { total: 2, covered: 1 },
    functions: { total: 1, covered: 1 },
  });
});

test('the area is the folder under src/app, and data is split by its services', () => {
  assert.equal(areaOf('src/app/student/catalog/catalog.ts'), 'student');
  assert.equal(areaOf('src/app/data/mock/mock-auth.ts'), 'data/mock');
  assert.equal(areaOf('src/app/data/models.ts'), 'data');
  assert.equal(areaOf('src/app/app.ts'), 'app');
});

test('the summary gives the totals, the areas and the functions no test runs', () => {
  const { total, areas, rows } = summarize({
    'src/app/student/a.ts': file(
      [
        [1, 1],
        [2, 0],
      ],
      [
        [1, 1],
        [2, 0],
      ],
    ),
    'src/app/teacher/b.ts': file(
      [
        [1, 3],
        [2, 1],
      ],
      [[1, 3]],
    ),
    'src/app/teacher/types.ts': file([], []),
  });
  assert.equal(percent(total.statements), 75);
  assert.deepEqual(
    areas.map(([area]) => area),
    ['student', 'teacher'],
  );
  assert.deepEqual(rows[0].missed, ['f2:2']);
  assert.equal(rows.length, 2);
});
