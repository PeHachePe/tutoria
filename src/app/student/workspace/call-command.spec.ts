import { callCommand } from './call-command';

describe('callCommand', () => {
  it('hears the four orders in Spanish', () => {
    expect(callCommand('Cuelga', 'es')).toBe('hang-up');
    expect(callCommand('repite', 'es')).toBe('repeat');
    expect(callCommand('Más despacio', 'es')).toBe('slower');
    expect(callCommand('más deprisa', 'es')).toBe('faster');
  });

  it('hears them in English and Catalan', () => {
    expect(callCommand('Hang up', 'en')).toBe('hang-up');
    expect(callCommand('repeat', 'en')).toBe('repeat');
    expect(callCommand('slower', 'en')).toBe('slower');
    expect(callCommand('Faster', 'en')).toBe('faster');
    expect(callCommand('Penja', 'ca')).toBe('hang-up');
    expect(callCommand('repeteix', 'ca')).toBe('repeat');
    expect(callCommand('més a poc a poc', 'ca')).toBe('slower');
    expect(callCommand('més de pressa', 'ca')).toBe('faster');
  });

  it('hears other common ways of saying them', () => {
    expect(callCommand('adiós', 'es')).toBe('hang-up');
    expect(callCommand('otra vez', 'es')).toBe('repeat');
    expect(callCommand('más lento', 'es')).toBe('slower');
    expect(callCommand('más rápido', 'es')).toBe('faster');
    expect(callCommand('say that again', 'en')).toBe('repeat');
    expect(callCommand('slow down', 'en')).toBe('slower');
    expect(callCommand('speed up', 'en')).toBe('faster');
    expect(callCommand('Repeteix-ho', 'ca')).toBe('repeat');
    expect(callCommand('més ràpid', 'ca')).toBe('faster');
  });

  it('ignores the punctuation, the case and the accents the recognition gives', () => {
    expect(callCommand('¡CUELGA!', 'es')).toBe('hang-up');
    expect(callCommand('mas despacio.', 'es')).toBe('slower');
  });

  it('lets a word of courtesy around the order', () => {
    expect(callCommand('cuelga, gracias', 'es')).toBe('hang-up');
    expect(callCommand('Oye tutor, repite por favor', 'es')).toBe('repeat');
    expect(callCommand('slower please', 'en')).toBe('slower');
    expect(callCommand("d'acord, penja", 'ca')).toBe('hang-up');
  });

  it('is no order inside a question: then it goes to the tutor', () => {
    expect(callCommand('repite la última pista', 'es')).toBeNull();
    expect(callCommand('¿por qué el bucle va más despacio?', 'es')).toBeNull();
    expect(callCommand('how do I repeat a loop', 'en')).toBeNull();
  });

  it('only hears the orders of the language of the call', () => {
    expect(callCommand('hang up', 'es')).toBeNull();
    expect(callCommand('cuelga', 'ca')).toBeNull();
  });

  it('is no order with nothing said, or only courtesy', () => {
    expect(callCommand('', 'es')).toBeNull();
    expect(callCommand('gracias', 'es')).toBeNull();
  });
});
