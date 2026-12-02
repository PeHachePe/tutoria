import { byQuality, isNoveltyVoice, preferredRegions } from './voice-quality';

const voice = (name: string, local = true, lang = 'es-ES') => ({ id: name, name, lang, local });

describe('voice quality', () => {
  it('puts the natural and network voices first, then the system ones, then the novelty ones', () => {
    const voices = [
      voice('Grandma (español (España))'),
      voice('Mónica'),
      voice('Google español', false),
      voice('Eddy (español (España))'),
      voice('Microsoft Elvira Online (Natural) - Spanish (Spain)', false),
      voice('Paulina (mejorada)'),
      voice('Jorge'),
    ];
    expect([...voices].sort(byQuality('es')).map((each) => each.name)).toEqual([
      'Google español',
      'Microsoft Elvira Online (Natural) - Spanish (Spain)',
      'Paulina (mejorada)',
      'Jorge',
      'Mónica',
      'Eddy (español (España))',
      'Grandma (español (España))',
    ]);
  });

  it('puts first, among the natural ones, those of the region of the browser (6.1a)', () => {
    const voices = [
      voice('Microsoft Alex Online (Natural) - Spanish (Peru)', false, 'es-PE'),
      voice('Microsoft Dalia Online (Natural) - Spanish (Mexico)', false, 'es-MX'),
      voice('Microsoft Elvira Online (Natural) - Spanish (Spain)', false, 'es-ES'),
      voice('Jorge', true, 'es-MX'),
      voice('Mónica', true, 'es-ES'),
    ];
    const sorted = (regions: readonly string[]) =>
      [...voices].sort(byQuality('es', regions)).map((each) => each.lang);

    // The region of the browser first, then the main one of the language; the kind still rules
    expect(sorted(['es-mx', 'es-es'])).toEqual(['es-MX', 'es-ES', 'es-PE', 'es-MX', 'es-ES']);
    expect(sorted(['es-es'])).toEqual(['es-ES', 'es-PE', 'es-MX', 'es-ES', 'es-MX']);
  });

  it('prefers the regions of the browser in the language, and then its main one (6.1a)', () => {
    expect(preferredRegions('es', ['es-MX', 'en-US', 'es', 'ES-ar'])).toEqual([
      'es-mx',
      'es-ar',
      'es-es',
    ]);
    expect(preferredRegions('ca', ['es-ES'])).toEqual(['ca-es']);
    expect(preferredRegions('en', ['en-US'])).toEqual(['en-us']);
  });

  it('tells the joke voices of macOS also with their names translated, as Chrome gives them', () => {
    for (const name of [
      'Campanas',
      'Burbujas',
      'Bufón',
      'Buenas noticias',
      'Órgano',
      'Susurro',
      'Violonchelos',
      'Superestrella',
      'Campanes',
      'Bad News',
    ]) {
      expect(isNoveltyVoice(voice(name))).toBe(true);
    }
    expect(isNoveltyVoice(voice('Samantha'))).toBe(false);
    expect(isNoveltyVoice(voice('Daniel'))).toBe(false);
  });

  it('tells the novelty voices of macOS', () => {
    for (const name of [
      'Eddy',
      'Flo (español (México))',
      'Grandpa',
      'Reed',
      'Rocko',
      'Sandy',
      'Shelley',
      'Bells',
      'Zarvox',
      // Grandma and Grandpa, translated by macOS as the joke voices are
      'Abuela (español (España))',
      'Abuelo',
      'Àvia',
      'Avi (català (Espanya))',
    ]) {
      expect(isNoveltyVoice(voice(name))).toBe(true);
    }
    expect(isNoveltyVoice(voice('Mónica'))).toBe(false);
    expect(isNoveltyVoice(voice('Floriana'))).toBe(false);
  });
});
