import { render, screen } from '@testing-library/angular';

import { HintLevelMeter } from './hint-level-meter';

describe('HintLevelMeter', () => {
  it('says the level reached and its name', async () => {
    await render(HintLevelMeter, { inputs: { level: 2 } });

    expect(screen.getByText('Pista nivel 2 de 3 · Concepto')).toBeTruthy();
  });

  it('shows only the name while floating, and keeps the whole level for screen readers', async () => {
    await render(HintLevelMeter, { inputs: { level: 1, compact: true } });

    expect(screen.getByText('Pista nivel 1 de 3 · Pregunta guía').classList).toContain('sr-only');
    expect(screen.getByText('Pregunta guía').getAttribute('aria-hidden')).toBe('true');
  });

  it('says there are no hints yet, briefly while floating', async () => {
    await render(HintLevelMeter, { inputs: { level: 0, compact: true } });

    expect(screen.getByText('Sin pistas pedidas')).toBeTruthy();
    expect(screen.getByText('Sin pistas')).toBeTruthy();
  });
});
