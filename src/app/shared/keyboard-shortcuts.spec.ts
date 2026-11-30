import { CALL_KEYS, keyboardShortcuts } from './keyboard-shortcuts';

describe('keyboardShortcuts', () => {
  it('groups the shortcuts of the app by where they work', () => {
    expect(keyboardShortcuts(false).map(({ title }) => title)).toEqual([
      'En el editor de código',
      'Con el tutor',
      'En una llamada con el tutor',
      'En los separadores',
      'Con la ayuda de la pantalla',
    ]);
  });

  it('names the keys as on the keyboard: Ctrl and Alt, or ⌘ and ⌥ on a Mac', () => {
    const [pc, mac] = [keyboardShortcuts(false), keyboardShortcuts(true)];

    expect(pc[0].shortcuts.slice(0, 2)).toEqual([
      { keys: 'Ctrl + Intro', action: 'Ejecutar las pruebas' },
      { keys: 'Mayús + Alt + F', action: 'Formatear el código' },
    ]);
    expect(mac[0].shortcuts.slice(0, 2).map(({ keys }) => keys)).toEqual([
      '⌘ + Intro',
      'Mayús + ⌥ + F',
    ]);
  });

  it('gives the keys of a call as its buttons say them', () => {
    const call = keyboardShortcuts(false)[2].shortcuts.map(({ keys }) => keys);

    expect(call).toEqual([CALL_KEYS.interrupt.label, CALL_KEYS.hold.label, 'Esc']);
  });
});
