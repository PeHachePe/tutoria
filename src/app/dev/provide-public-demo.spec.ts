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

  it('draws no band on a touch screen, where the badge of the brand is enough', async () => {
    const { container } = await render(DemoRibbon);

    const band = (container as HTMLElement).querySelector('p');
    expect(band?.classList).toContain('pointer-coarse:hidden');
    expect(band?.getAttribute('aria-hidden')).toBe('true');
  });

  it('fades while the mouse is in its corner, to show what is under it', async () => {
    const { container, fixture } = await render(DemoRibbon);
    const ribbon = container as HTMLElement;
    vi.spyOn(ribbon, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 560, 240, 240));
    const moveTo = async (clientX: number, clientY: number) => {
      document.dispatchEvent(new MouseEvent('mousemove', { clientX, clientY }));
      await fixture.whenStable();
    };

    await moveTo(100, 700);
    expect(ribbon.classList).toContain('opacity-15');

    await moveTo(600, 300);
    expect(ribbon.classList).not.toContain('opacity-15');
  });

  it('stops following the mouse when it goes away', async () => {
    const remove = vi.spyOn(document, 'removeEventListener');
    const { fixture } = await render(DemoRibbon);

    fixture.destroy();

    expect(remove).toHaveBeenCalledWith('mousemove', expect.any(Function));
  });
});
