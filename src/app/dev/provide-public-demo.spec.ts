import { TestBed } from '@angular/core/testing';
import { render, screen } from '@testing-library/angular';

import { DEMO_RIBBON, DEMO_SITE_LINK, PUBLIC_DEMO, PUBLIC_DEMO_URL } from '../core/public-demo';
import { DemoRibbon } from './demo-ribbon';
import { providePublicDemo } from './provide-public-demo';

describe('providePublicDemo', () => {
  it('is not the public demo by default, and links to it', () => {
    expect(TestBed.inject(PUBLIC_DEMO)).toBe(false);
    expect(TestBed.inject(DEMO_SITE_LINK)).toBe(PUBLIC_DEMO_URL);
    expect(TestBed.inject(DEMO_RIBBON, null)).toBeNull();
  });

  it('makes the build the public demo: its ribbon, and no link to itself', () => {
    TestBed.configureTestingModule({ providers: [providePublicDemo()] });

    expect(TestBed.inject(PUBLIC_DEMO)).toBe(true);
    expect(TestBed.inject(DEMO_SITE_LINK)).toBeNull();
    expect(TestBed.inject(DEMO_RIBBON)).toBe(DemoRibbon);
  });
});

describe('DemoRibbon', () => {
  it('is a note that says what the demo is, and lets clicks through', async () => {
    const { container } = await render(DemoRibbon);
    const ribbon = container as HTMLElement;

    expect(ribbon.getAttribute('role')).toBe('note');
    expect(ribbon.classList).toContain('pointer-events-none');
    expect(
      screen.getByText(
        'Versión de demostración: datos de ejemplo y un tutor sin inteligencia artificial',
      ),
    ).toBeTruthy();
  });
});
