import { type CatalogFilters, hasFilters, matchesFilters, STATUS_FILTERS } from './catalog-filter';

const VECTOR = {
  title: 'Máximo de un vector',
  topics: 'Vectores · comparación · casos límite',
  status: 'in_progress',
} as const;

function filter(param: string) {
  return STATUS_FILTERS.find((option) => option.param === param) ?? null;
}

function filters(search: string, status: string | null = null): CatalogFilters {
  return { search, status: status === null ? null : filter(status) };
}

describe('hasFilters', () => {
  it('is on with words to search for or a status', () => {
    expect(hasFilters(filters(''))).toBe(false);
    expect(hasFilters(filters('   '))).toBe(false);
    expect(hasFilters(filters('vector'))).toBe(true);
    expect(hasFilters(filters('', 'en-curso'))).toBe(true);
  });
});

describe('matchesFilters', () => {
  it('keeps everything without filters', () => {
    expect(matchesFilters(VECTOR, filters(''))).toBe(true);
  });

  it('finds every word in the title or the contents, without accents or capitals', () => {
    expect(matchesFilters(VECTOR, filters('MAXIMO'))).toBe(true);
    expect(matchesFilters(VECTOR, filters('  limite   vector '))).toBe(true);
    expect(matchesFilters(VECTOR, filters('vector cadena'))).toBe(false);
  });

  it('keeps only the statuses of the filter, «Sin entregar» being all but submitted', () => {
    expect(matchesFilters(VECTOR, filters('', 'en-curso'))).toBe(true);
    expect(matchesFilters(VECTOR, filters('', 'con-fallos'))).toBe(false);
    expect(matchesFilters(VECTOR, filters('vector', 'sin-entregar'))).toBe(true);
    expect(matchesFilters({ ...VECTOR, status: 'submitted' }, filters('', 'sin-entregar'))).toBe(
      false,
    );
  });

  it('has a filter for each status, with the label of its chip', () => {
    expect(STATUS_FILTERS.map((option) => option.label)).toEqual([
      'Sin entregar',
      'Sin empezar',
      'En curso',
      'Con fallos',
      'Superado',
      'Entregado',
    ]);
  });
});
