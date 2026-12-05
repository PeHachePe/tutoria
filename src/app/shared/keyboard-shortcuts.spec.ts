import { CALL_KEYS, isTypingTarget, keyboardShortcuts } from './keyboard-shortcuts';

describe('keyboardShortcuts', () => {
  it('groups the shortcuts of the app by where they work', () => {
    expect(keyboardShortcuts(false).map(({ title }) => title)).toEqual([
      'En cualquier pantalla',
      'En el editor de código',
      'Con el tutor',
      'En una llamada con el tutor',
      'En los separadores',
      'Con la ayuda de la pantalla',
    ]);
  });

  it('names the keys as on the keyboard: Ctrl and Alt, or ⌘ and ⌥ on a Mac', () => {
    const [pc, mac] = [keyboardShortcuts(false), keyboardShortcuts(true)];

    expect(pc[0].shortcuts).toEqual([
      { keys: '?', action: 'Abrir o cerrar la ayuda, fuera de un campo de texto' },
    ]);
    expect(pc[1].shortcuts.slice(0, 2)).toEqual([
      { keys: 'Ctrl + Intro', action: 'Ejecutar las pruebas' },
      { keys: 'Mayús + Alt + F', action: 'Formatear el código' },
    ]);
    expect(mac[1].shortcuts.slice(0, 2).map(({ keys }) => keys)).toEqual([
      '⌘ + Intro',
      'Mayús + ⌥ + F',
    ]);
  });

  it('gives the keys of a call as its buttons say them', () => {
    const call = keyboardShortcuts(false)[3].shortcuts.map(({ keys }) => keys);

    expect(call).toEqual([CALL_KEYS.interrupt.label, CALL_KEYS.hold.label, 'Esc']);
  });
});

describe('isTypingTarget', () => {
  it('is a field, a list to choose from or editable text, where a key writes', () => {
    const editable = document.createElement('div');
    // jsdom does not work it out from the attribute
    Object.defineProperty(editable, 'isContentEditable', { value: true });

    for (const tag of ['input', 'textarea', 'select']) {
      expect(isTypingTarget(document.createElement(tag))).toBe(true);
    }
    expect(isTypingTarget(editable)).toBe(true);
    expect(isTypingTarget(document.createElement('button'))).toBe(false);
    expect(isTypingTarget(document)).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});
