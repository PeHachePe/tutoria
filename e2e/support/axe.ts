import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/**
 * Popups that axe's `region` rule accepts outside the landmarks. By default only dialogs; Material
 * also draws menus and the options of a select at the end of <body>, outside every landmark. They
 * only exist while in use and take the focus, so no one can miss them (D-020).
 */
const POPUP_REGIONS = 'dialog, [role=dialog], [role=alertdialog], svg, [role=menu], [role=listbox]';

/**
 * Rules axe leaves off by default that the app must pass: `target-size` is WCAG 2.2 AA (2.5.8,
 * targets of at least 24 × 24 px), and axe 4.14 keeps it off only because 2.2 is newer than its
 * other rules. It is the only rule of level A or AA that axe does not run by default (step 7.1a1).
 */
const EXTRA_RULES = { 'target-size': { enabled: true } } as const;

/**
 * The run options of every pass. `checks` sets the options of one check for the whole run: axe
 * reads it (`getCheckOption()` in axe-core), but its `RunOptions` type leaves it out, so the object
 * is typed by hand and passed as it is (step 7.2e).
 */
const RUN_OPTIONS: Parameters<AxeBuilder['options']>[0] & {
  checks: Record<string, { options: unknown }>;
} = {
  checks: { region: { options: { regionMatcher: POPUP_REGIONS } } },
  rules: EXTRA_RULES,
};

/** Tag of every accessibility test, to run them alone with `npm run e2e:a11y` (step 7.1a1). */
export const A11Y = { tag: '@a11y' } as const;

/**
 * The two passes of every state (D-025): all of axe's rules in light mode and, in dark mode, only
 * the contrast, which is all the theme changes. The rest would repeat the light pass and double the
 * time of every accessibility test.
 */
const PASSES = [
  { colorScheme: 'light', label: 'claro', rules: null },
  { colorScheme: 'dark', label: 'oscuro', rules: ['color-contrast'] },
] as const;

/** The properties a change of scheme fades: colours, and the fill and stroke of the icons. */
const COLOR_PROPERTY = /color|fill|stroke/;

/**
 * Waits for the colour transitions the change of scheme starts: some pieces of Material fade their
 * colour (the label of a tab, 150 ms after 100 ms), and axe would measure their contrast half way.
 * Only the tests with motion have them, as the rest run with reduced motion (7.4g1). The rest go
 * on, as the pieces of a reaction on screen, which axe has to see moving.
 */
async function colorTransitionsDone(page: Page): Promise<void> {
  await page.evaluate(async (colorProperty) => {
    // The new scheme applied: a transition exists once the style is computed again
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const fading = document
      .getAnimations()
      .filter(
        (animation): animation is CSSTransition =>
          animation instanceof CSSTransition &&
          new RegExp(colorProperty).test(animation.transitionProperty),
      );
    // One cancelled by another change of style rejects: it is over all the same
    await Promise.all(fading.map((transition) => transition.finished.catch(() => undefined)));
  }, COLOR_PROPERTY.source);
}

/**
 * Runs axe on the page as it is now, in light and in dark mode, and fails with a readable list of
 * the violations (D-002, 5.4). Only the accessibility test of each screen calls it, once for every
 * state of its ficha; `state` names that state in the report.
 */
export async function expectNoAxeViolations(page: Page, state: string): Promise<void> {
  // axe takes a Material Symbols ligature ("build") for an icon only once its font has loaded;
  // before that it reads it as visible text and reports label-content-name-mismatch (step 1.1c)
  await page.evaluate(() => document.fonts.ready);
  for (const { colorScheme, label, rules } of PASSES) {
    await page.emulateMedia({ colorScheme });
    await colorTransitionsDone(page);
    // Legacy mode runs axe inside the page. By default it opens a blank page on every call to put
    // the results together, which took 3 to 6 s per pass even on a page of 41 elements; this way it
    // takes about 1 s. It only gives up cross-origin iframes, which the app does not have (D-025).
    let axe = new AxeBuilder({ page }).setLegacyMode(true).options(RUN_OPTIONS);
    if (rules) axe = axe.withRules([...rules]);
    const { violations } = await axe.analyze();
    const report = violations.map(
      (violation) =>
        `${violation.id} (${violation.impact}): ${violation.help}\n` +
        violation.nodes.map((node) => `    ${node.target.join(' ')}`).join('\n'),
    );
    expect(report, `axe en «${state}», modo ${label}`).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: null });
}
