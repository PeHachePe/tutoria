import { undo } from '@codemirror/commands';
import { EditorView, runScopeHandlers } from '@codemirror/view';
import { TestBed } from '@angular/core/testing';
import { render, screen, waitFor } from '@testing-library/angular';

import { CodeEditor } from './code-editor';
import { IS_MAC } from '../../core/is-mac';
import { CodeFormatter } from './code-formatter';
import type { PasteDetail } from '../../data/process-event';

interface Options {
  readonly initialCode?: string;
  readonly placeholder?: string;
  readonly readonly?: boolean;
}

async function renderEditor({
  initialCode = '',
  placeholder = '',
  readonly = false,
}: Options = {}) {
  const codeChange = vi.fn<(code: string) => void>();
  const pasted = vi.fn<(detail: PasteDetail) => void>();
  const runShortcut = vi.fn<() => void>();
  const result = await render(CodeEditor, {
    inputs: { initialCode, label: 'Código', placeholder, readonly },
    on: { codeChange, pasted, runShortcut },
  });
  const textbox = screen.getByRole('textbox', { name: 'Código' });
  // Typing into a contenteditable does not reach CodeMirror in jsdom: edits go through its view,
  // marked as CodeMirror marks what the student types or pastes.
  const view = EditorView.findFromDOM(textbox);
  if (!view) throw new Error('CodeMirror view not found');
  return { ...result, textbox, view, codeChange, pasted, runShortcut };
}

describe('CodeEditor', () => {
  it('shows the initial code in a text area named by its label', async () => {
    const { textbox, view } = await renderEditor({ initialCode: 'function sum(v) {}' });

    expect(textbox.textContent).toContain('function sum(v) {}');
    expect(view.state.doc.toString()).toBe('function sum(v) {}');
  });

  it('shows the help while the code is empty', async () => {
    await renderEditor({ placeholder: 'Escribe aquí la función sum' });

    expect(screen.getByText('Escribe aquí la función sum')).toBeTruthy();
  });

  it('reports the code after each change, and nothing as pasted when typed', async () => {
    const { view, codeChange, pasted } = await renderEditor({ initialCode: 'ab' });

    view.dispatch({ changes: { from: 2, insert: 'c' }, userEvent: 'input.type' });

    expect(codeChange).toHaveBeenCalledExactlyOnceWith('abc');
    expect(pasted).not.toHaveBeenCalled();
  });

  it('reports the length of the pasted text', async () => {
    const { view, codeChange, pasted } = await renderEditor({ initialCode: 'x' });

    view.dispatch({
      changes: { from: 0, to: 1, insert: 'return 1;\nreturn 2;' },
      userEvent: 'input.paste',
    });

    expect(pasted).toHaveBeenCalledExactlyOnceWith({ length: 19 });
    expect(codeChange).toHaveBeenCalledExactlyOnceWith('return 1;\nreturn 2;');
  });

  it('reports text dropped from outside the editor as a paste by dragging', async () => {
    const { view, pasted } = await renderEditor({ initialCode: 'x' });

    view.dispatch({ changes: { from: 1, insert: ' + y' }, userEvent: 'input.drop' });

    expect(pasted).toHaveBeenCalledExactlyOnceWith({ length: 4, via: 'drop' });
  });

  it('reports nothing when text is dragged from one place of the code to another', async () => {
    const { view, codeChange, pasted } = await renderEditor({ initialCode: 'ab' });

    view.dispatch({
      changes: [
        { from: 0, to: 1 },
        { from: 2, insert: 'a' },
      ],
      userEvent: 'move.drop',
    });

    expect(codeChange).toHaveBeenCalledExactlyOnceWith('ba');
    expect(pasted).not.toHaveBeenCalled();
  });

  it('reports nothing as pasted when the text was already in the code, such as a copied line', async () => {
    const { view, codeChange, pasted } = await renderEditor({ initialCode: 'total += x;\n' });

    view.dispatch({ changes: { from: 12, insert: 'total += x;' }, userEvent: 'input.paste' });

    expect(codeChange).toHaveBeenCalledExactlyOnceWith('total += x;\ntotal += x;');
    expect(pasted).not.toHaveBeenCalled();
  });

  it('reports nothing when only the selection moves', async () => {
    const { view, codeChange } = await renderEditor({ initialCode: 'abc' });

    view.dispatch({ selection: { anchor: 1 } });

    expect(codeChange).not.toHaveBeenCalled();
  });

  it('explains how to leave the editor with the keyboard, and its shortcuts', async () => {
    TestBed.overrideProvider(IS_MAC, { useValue: false });
    const { textbox } = await renderEditor();

    const hint = screen.getByText(/Esc y después Tab/);
    expect(textbox.getAttribute('aria-describedby')).toBe(hint.id);
    expect(hint.textContent).toContain('Mayús + Alt + F formatea el código');
    expect(hint.textContent).toContain('Ctrl + Intro ejecuta las pruebas');
  });

  it('names the shortcuts with the symbols of a Mac there', async () => {
    TestBed.overrideProvider(IS_MAC, { useValue: true });
    await renderEditor();

    const hint = screen.getByText(/Esc y después Tab/);
    expect(hint.textContent).toContain('Mayús + ⌥ + F formatea el código');
    expect(hint.textContent).toContain('⌘ + Intro ejecuta las pruebas');
  });

  it('asks to run the tests with Ctrl + Enter, instead of adding a line', async () => {
    // jsdom is not a Mac: there Mod is Ctrl, and ⌘ + Enter is the same binding on a Mac
    const { view, runShortcut, codeChange } = await renderEditor({ initialCode: 'abc' });

    const handled = runScopeHandlers(
      view,
      new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true }),
      'editor',
    );

    expect(handled).toBe(true);
    expect(runShortcut).toHaveBeenCalledOnce();
    expect(codeChange).not.toHaveBeenCalled();
  });

  it('does not ask to run a read-only code', async () => {
    const { view, runShortcut } = await renderEditor({ readonly: true });

    runScopeHandlers(view, new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true }), 'editor');

    expect(runShortcut).not.toHaveBeenCalled();
  });

  it('only shows the code when it is read only', async () => {
    const { textbox, view } = await renderEditor({ initialCode: 'abc', readonly: true });

    expect(view.state.readOnly).toBe(true);
    expect(textbox.getAttribute('aria-readonly')).toBe('true');
    expect(screen.queryByText(/Esc y después Tab/)).toBeNull();
  });

  it('does not open the keyboard of a phone when it is read only, and stays in the tab order', async () => {
    const { textbox } = await renderEditor({ initialCode: 'abc', readonly: true });

    expect(textbox.getAttribute('contenteditable')).toBe('false');
    expect(textbox.getAttribute('tabindex')).toBe('0');
  });

  describe('formatting', () => {
    const MESSY = 'function f(a){\nreturn a+1}';
    const TIDY = 'function f(a) {\n  return a + 1;\n}\n';
    const BROKEN = 'f(\nx';

    it('puts the code in order, reports it and lets Ctrl + Z undo it', async () => {
      const { view, fixture, codeChange } = await renderEditor({ initialCode: MESSY });

      expect(await fixture.componentInstance.format()).toBe('formatted');

      expect(view.state.doc.toString()).toBe(TIDY);
      expect(codeChange).toHaveBeenLastCalledWith(TIDY);
      undo(view);
      expect(view.state.doc.toString()).toBe(MESSY);
    });

    /** Mayús + Alt + F as a Mac sends it: the key F, and the character Option types with it. */
    const formatKey = () =>
      new KeyboardEvent('keydown', {
        key: 'ﬁ',
        code: 'KeyF',
        keyCode: 70,
        shiftKey: true,
        altKey: true,
        bubbles: true,
        cancelable: true,
      });

    it('formats with Mayús + Alt + F, as VS Code does, also on a Mac where it types «ﬁ»', async () => {
      const { view } = await renderEditor({ initialCode: MESSY });
      const event = formatKey();

      view.contentDOM.dispatchEvent(event);

      // Nothing typed: the character does not reach the code
      expect(event.defaultPrevented).toBe(true);
      await waitFor(() => expect(view.state.doc.toString()).toBe(TIDY));
    });

    it('leaves the other keys alone, and a read-only code with that one', async () => {
      const { view } = await renderEditor({ initialCode: MESSY, readonly: true });
      const event = formatKey();
      const other = new KeyboardEvent('keydown', { key: 'a', code: 'KeyA', cancelable: true });

      view.contentDOM.dispatchEvent(event);
      view.contentDOM.dispatchEvent(other);

      expect(event.defaultPrevented).toBe(false);
      expect(other.defaultPrevented).toBe(false);
      expect(view.state.doc.toString()).toBe(MESSY);
    });

    it('says the line of the error of a code it cannot read, until the code changes', async () => {
      const { view, fixture, codeChange } = await renderEditor({ initialCode: BROKEN });

      expect(await fixture.componentInstance.format()).toBe('failed');
      fixture.detectChanges();

      expect(view.state.doc.toString()).toBe(BROKEN);
      expect(codeChange).not.toHaveBeenCalled();
      expect(screen.getByRole('status').textContent).toContain('error en la línea 2');

      view.dispatch({ changes: { from: 4, insert: ')' }, userEvent: 'input.type' });
      fixture.detectChanges();
      expect(screen.queryByRole('status')).toBeNull();
    });

    it('changes nothing in a code already in order', async () => {
      const { fixture, codeChange } = await renderEditor({ initialCode: TIDY });

      expect(await fixture.componentInstance.format()).toBe('unchanged');

      expect(codeChange).not.toHaveBeenCalled();
    });

    it('does not format a read-only code', async () => {
      const { view, fixture } = await renderEditor({ initialCode: MESSY, readonly: true });

      expect(await fixture.componentInstance.format()).toBe('unchanged');

      expect(view.state.doc.toString()).toBe(MESSY);
    });

    it('keeps what the student typed while it was formatting', async () => {
      const { view, fixture } = await renderEditor({ initialCode: MESSY });

      const formatting = fixture.componentInstance.format();
      view.dispatch({ changes: { from: 0, insert: '// ' }, userEvent: 'input.type' });
      await formatting;

      expect(view.state.doc.toString()).toBe(`// ${MESSY}`);
    });
  });

  it('says so when it could not format at all, as when Prettier does not download', async () => {
    const formatter: Pick<CodeFormatter, 'format'> = {
      format: () => Promise.resolve({ ok: false }),
    };
    TestBed.overrideProvider(CodeFormatter, { useValue: formatter });
    const { fixture } = await renderEditor({ initialCode: 'x' });

    await fixture.componentInstance.format();
    fixture.detectChanges();

    expect(screen.getByRole('status').textContent).toContain('No se ha podido formatear el código');
  });

  describe('the code the tutor brings (2.5f)', () => {
    const BEFORE = 'function f(a) {\n  retrun a;\n}';
    const AFTER = 'function f(a) {\n  return a;\n}';

    it('gives the code as it is now', async () => {
      const { view, fixture } = await renderEditor({ initialCode: 'a' });
      view.dispatch({ changes: { from: 1, insert: 'b' }, userEvent: 'input.type' });

      expect(fixture.componentInstance.code()).toBe('ab');
    });

    it('gives the initial code before CodeMirror is there', () => {
      const fixture = TestBed.createComponent(CodeEditor);
      fixture.componentRef.setInput('initialCode', 'x');
      fixture.componentRef.setInput('label', 'Código');

      expect(fixture.componentInstance.code()).toBe('x');
    });

    it('writes only what changes, with the cursor at the end of the line, and Ctrl + Z undoes it', async () => {
      const { view, fixture, codeChange, pasted } = await renderEditor({ initialCode: BEFORE });

      fixture.componentInstance.replaceCode(AFTER, 2);

      expect(view.state.doc.toString()).toBe(AFTER);
      expect(codeChange).toHaveBeenCalledExactlyOnceWith(AFTER);
      expect(view.state.selection.main.head).toBe(view.state.doc.line(2).to);
      // The tutor's code is not a paste of the student (2.8)
      expect(pasted).not.toHaveBeenCalled();
      undo(view);
      expect(view.state.doc.toString()).toBe(BEFORE);
    });

    it('adds code at the end, and writes nothing when nothing is new', async () => {
      const { view, fixture, codeChange } = await renderEditor({ initialCode: 'a' });
      fixture.componentInstance.replaceCode('a\n\nb', 9);
      expect(view.state.doc.toString()).toBe('a\n\nb');
      expect(view.state.selection.main.head).toBe(4);
      fixture.componentInstance.replaceCode('a\n\nb', 1);
      expect(codeChange).toHaveBeenCalledTimes(1);
    });

    it('writes nothing in a read-only code', async () => {
      const { view, fixture } = await renderEditor({ initialCode: 'a', readonly: true });

      fixture.componentInstance.replaceCode('b', 1);

      expect(view.state.doc.toString()).toBe('a');
    });

    it('puts the focus in the code', async () => {
      const { fixture, textbox } = await renderEditor({ initialCode: 'a' });

      fixture.componentInstance.focus();

      expect(document.activeElement).toBe(textbox);
    });
  });

  it('closes CodeMirror when it is removed', async () => {
    const { view, fixture } = await renderEditor();
    const destroy = vi.spyOn(view, 'destroy');

    fixture.destroy();

    expect(destroy).toHaveBeenCalledOnce();
  });

  it('shows the marks of the tutor and changes them with it (2.5e)', async () => {
    const result = await render(CodeEditor, {
      inputs: {
        initialCode: ['a', 'b', 'c'].join('\n'),
        label: 'Código',
        marks: [{ line: 2, note: 'Aquí' }],
      },
    });
    const view = EditorView.findFromDOM(screen.getByRole('textbox', { name: 'Código' }))!;
    const marked = () => view.dom.querySelectorAll('[class*="bg-tertiary-container/60"]');
    expect(marked()).toHaveLength(1);
    expect(screen.getByText('Aquí')).toBeTruthy();

    await result.rerender({ inputs: { marks: [{ line: 1 }, { line: 3 }] }, partialUpdate: true });
    TestBed.tick();
    expect(marked()).toHaveLength(2);
    expect(screen.queryByText('Aquí')).toBeNull();

    await result.rerender({ inputs: { marks: [] }, partialUpdate: true });
    TestBed.tick();
    expect(marked()).toHaveLength(0);
  });
});
