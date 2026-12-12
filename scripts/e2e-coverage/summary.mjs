// The figures of the e2e coverage: pure functions over the Istanbul data of each file.

/**
 * What the e2e tests with simulated data can reach: not the services of Supabase, which have their
 * own tests (`npm run e2e:local`), nor the tests themselves and what only supports them.
 */
const EXCLUDED = [
  /\.spec\.ts$/,
  /-testing\.ts$/,
  /^src\/main\.ts$/,
  /^src\/environments\//,
  /^src\/app\/data\/supabase\//,
];

export function isMeasured(file) {
  return (
    file.startsWith('src/') && file.endsWith('.ts') && !EXCLUDED.some((rule) => rule.test(file))
  );
}

/** Adds the counts of the same file seen in two bundles. */
export function mergeFile(a, b) {
  if (!a) return b;
  const counts = new Map();
  const result = structuredClone(a);
  const key = (location) => JSON.stringify(location);
  for (const [map, hits, locationOf] of [
    ['statementMap', 's', (entry) => entry],
    ['fnMap', 'f', (entry) => entry.loc],
  ]) {
    counts.clear();
    for (const [id, entry] of Object.entries(result[map])) counts.set(key(locationOf(entry)), id);
    for (const [id, entry] of Object.entries(b[map])) {
      const known = counts.get(key(locationOf(entry)));
      if (known === undefined) {
        const next = `${Object.keys(result[map]).length}b`;
        result[map][next] = entry;
        result[hits][next] = b[hits][id];
      } else result[hits][known] += b[hits][id];
    }
  }
  return result;
}

/** Statements and functions of a file, in total and run at least once. */
export function countFile({ s, f }) {
  const count = (hits) => {
    const values = Object.values(hits);
    return { total: values.length, covered: values.filter((times) => times > 0).length };
  };
  return { statements: count(s), functions: count(f) };
}

export function percent({ total, covered }) {
  return total === 0 ? 100 : Math.round((covered / total) * 1000) / 10;
}

const none = () => ({ total: 0, covered: 0 });
const add = (a, b) => ({ total: a.total + b.total, covered: a.covered + b.covered });

/** The area of a file: `student`, `teacher`, `data/mock`… */
export function areaOf(file) {
  const [, , area, next, rest] = file.split('/');
  if (next === undefined) return 'app';
  return area === 'data' && rest !== undefined ? `data/${next}` : area;
}

/** Totals, by area and by file, with the files no test loads at all. */
export function summarize(files) {
  const byArea = new Map();
  const rows = [];
  let total = { statements: none(), functions: none() };
  for (const [file, data] of Object.entries(files).sort(([a], [b]) => a.localeCompare(b))) {
    const counts = countFile(data);
    if (counts.statements.total === 0) continue;
    const sum = (into) => ({
      statements: add(into.statements, counts.statements),
      functions: add(into.functions, counts.functions),
    });
    total = sum(total);
    const area = areaOf(file);
    byArea.set(area, sum(byArea.get(area) ?? { statements: none(), functions: none() }));
    const missed = Object.entries(data.fnMap)
      .filter(([id]) => data.f[id] === 0)
      .map(([, { name, loc }]) => `${name}:${loc.start.line}`);
    rows.push({ file, ...counts, missed });
  }
  return { total, areas: [...byArea].sort(([a], [b]) => a.localeCompare(b)), rows };
}
