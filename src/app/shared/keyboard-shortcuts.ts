import { editorKeys } from './code-editor/editor-keys';

/** A shortcut as the help lists it: its keys, as on the keyboard, and what it does. */
export interface KeyboardShortcut {
  readonly keys: string;
  readonly action: string;
}

/** The shortcuts that work in one place of the app. */
export interface ShortcutGroup {
  readonly title: string;
  readonly shortcuts: readonly KeyboardShortcut[];
}

/**
 * The keys of a call (2.11): how the tooltips and the help name them, and `aria-keyshortcuts`.
 * Control alone interrupts; Ctrl + . pauses or resumes. Control on a Mac too, not ⌘.
 */
export const CALL_KEYS = {
  interrupt: { label: 'Ctrl', aria: 'Control' },
  hold: { label: 'Ctrl + .', aria: 'Control+.' },
} as const;

/** The key that leaves, closes or drops, as printed on most keyboards. */
export const ESCAPE = 'Esc';

/** Opens the help (7.4h1), anywhere but in a text field. */
export const HELP_KEY = '?';

/** Sends the question to the tutor. */
export const SEND_KEY = $localize`:@@shortcuts.tutor.send.keys:Intro`;

/**
 * Whether a key pressed there writes: a field, a list to choose from or the code editor, where `?`
 * is a character and not a shortcut.
 */
export function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.matches('input, textarea, select'))
  );
}

/**
 * Every shortcut of the app, for «Atajos de teclado» in the help panel (7.1d): only what the app
 * adds, not what a browser or a screen reader already does (Tab, Intro on a button). The editor and
 * the tutor are also those of «Probar como alumno», so every profile sees the same list.
 */
export function keyboardShortcuts(mac: boolean): readonly ShortcutGroup[] {
  const editor = editorKeys(mac);
  return [
    {
      title: $localize`:@@shortcuts.anywhere:En cualquier pantalla`,
      shortcuts: [
        {
          keys: HELP_KEY,
          action: $localize`:@@shortcuts.anywhere.help:Abrir o cerrar la ayuda, fuera de un campo de texto`,
        },
      ],
    },
    {
      title: $localize`:@@shortcuts.editor:En el editor de código`,
      shortcuts: [
        { keys: editor.run, action: $localize`:@@shortcuts.editor.run:Ejecutar las pruebas` },
        {
          keys: editor.format,
          action: $localize`:@@shortcuts.editor.format:Formatear el código`,
        },
        { keys: 'Tab', action: $localize`:@@shortcuts.editor.indent:Sangrar la línea` },
        {
          keys: $localize`:@@shortcuts.editor.leave.keys:Esc y después Tab`,
          action: $localize`:@@shortcuts.editor.leave:Salir del editor`,
        },
      ],
    },
    {
      title: $localize`:@@shortcuts.tutor:Con el tutor`,
      shortcuts: [
        { keys: SEND_KEY, action: $localize`:@@shortcuts.tutor.send:Enviar la pregunta` },
        {
          keys: $localize`:@@shortcuts.tutor.newLine.keys:Mayús + Intro`,
          action: $localize`:@@shortcuts.tutor.newLine:Empezar otra línea`,
        },
        {
          keys: ESCAPE,
          action: $localize`:@@shortcuts.tutor.escape:Parar el dictado o plegar el tutor flotante`,
        },
      ],
    },
    {
      title: $localize`:@@shortcuts.call:En una llamada con el tutor`,
      shortcuts: [
        {
          keys: CALL_KEYS.interrupt.label,
          action: $localize`:@@shortcuts.call.interrupt:Interrumpir al tutor, si no lo has desactivado en Ajustes`,
        },
        {
          keys: CALL_KEYS.hold.label,
          action: $localize`:@@shortcuts.call.hold:Pausar la llamada o seguir`,
        },
        { keys: ESCAPE, action: $localize`:@@shortcuts.call.discard:Descartar lo que dices` },
      ],
    },
    {
      title: $localize`:@@shortcuts.splitter:En los separadores`,
      shortcuts: [
        {
          keys: $localize`:@@shortcuts.splitter.arrows.keys:Flechas`,
          action: $localize`:@@shortcuts.splitter.arrows:Dar más o menos sitio a cada lado`,
        },
        {
          keys: $localize`:@@shortcuts.splitter.ends.keys:Inicio o Fin`,
          action: $localize`:@@shortcuts.splitter.ends:Llevarlo al tope`,
        },
      ],
    },
    {
      title: $localize`:@@shortcuts.beacons:Con la ayuda de la pantalla`,
      shortcuts: [
        {
          keys: ESCAPE,
          action: $localize`:@@shortcuts.beacons.hide:Ocultar los puntos de ayuda`,
        },
      ],
    },
  ];
}
