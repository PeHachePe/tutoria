import { render, screen } from '@testing-library/angular';

import { TutorMessage } from './tutor-message';

describe('TutorMessage', () => {
  function setup(text: string, typing = false, spoken: readonly string[] = []) {
    return render(TutorMessage, { inputs: { text, typing, spoken } });
  }

  /** What is highlighted as the sentence the voice says (7.4n7a). */
  function highlighted(container: Element): string {
    return [...container.querySelectorAll('.bg-tertiary')].map((each) => each.textContent).join('');
  }

  it('highlights the sentence the voice says, also over its inline code, in its paragraph', async () => {
    const text =
      'Vas bien.\nFíjate en `sum` cuando está **vacía**. ¿Lo pruebas?\n```js\nx\n```\nBien.';
    const { container, rerender } = await setup(text, false, ['Vas bien.']);
    expect(highlighted(container)).toBe('Vas bien.');

    await rerender({
      inputs: { spoken: ['Vas bien.', 'Fíjate en sum cuando está vacía.'] },
      partialUpdate: true,
    });
    expect(highlighted(container)).toBe('Fíjate en sum cuando está **vacía**.');
    expect(screen.getByText('sum').classList).toContain('bg-tertiary');

    await rerender({
      inputs: {
        spoken: ['Vas bien.', 'Fíjate en sum cuando está vacía.', '¿Lo pruebas?', 'Bien.'],
      },
      partialUpdate: true,
    });
    expect(highlighted(container)).toBe('Bien.');

    await rerender({ inputs: { spoken: [] }, partialUpdate: true });
    expect(highlighted(container)).toBe('');
  });

  it('shows each paragraph with its inline code', async () => {
    const { container } = await setup('Mira la línea 3:\n¿qué vale `i` al empezar?');

    const paragraph = container.querySelector('p');
    expect(paragraph?.textContent?.trim()).toBe('Mira la línea 3:\n¿qué vale i al empezar?');
    expect(screen.getByText('i').tagName).toBe('CODE');
  });

  it('shows a block of code between the text, with «Copiar»', async () => {
    const { container } = await setup(
      'Así:\n```js\nfunction sum(v) {\n}\n```\nY dentro, el bucle.',
    );

    expect([...container.querySelectorAll('p')].map((p) => p.textContent?.trim())).toEqual([
      'Así:',
      'Y dentro, el bucle.',
    ]);
    expect(screen.getByRole('code').textContent).toBe('function sum(v) {\n}');
    expect(screen.getByRole('button', { name: 'Copiar' })).toBeTruthy();
  });

  it('blinks a caret after the last words while it arrives, also after a block', async () => {
    const { container, rerender } = await setup('Así:\n```js\nfunction sum(', true);
    expect(container.lastElementChild?.getAttribute('data-testid')).toBe('tutor-caret');
    expect(screen.getAllByTestId('tutor-caret')).toHaveLength(1);

    await rerender({ inputs: { text: 'Hola, ¿qué tal?', typing: true }, partialUpdate: true });
    expect(container.querySelector('p [data-testid="tutor-caret"]')).toBeTruthy();
    expect(screen.getAllByTestId('tutor-caret')).toHaveLength(1);

    await rerender({ inputs: { typing: false }, partialUpdate: true });
    expect(screen.queryByTestId('tutor-caret')).toBeNull();
  });
});
