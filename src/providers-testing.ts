import { InteractivityChecker } from '@angular/cdk/a11y';
import { EnvironmentProviders, Injectable, Provider } from '@angular/core';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';

/**
 * jsdom lays nothing out, so to the CDK every element has no size and is not visible: a dialog
 * never gave the focus to its `cdkFocusInitial` element, and warned it was not focusable (7.4e).
 * Here everything counts as visible; what is disabled, hidden by `inert` or not tabbable still
 * counts as such.
 */
@Injectable()
class LayoutFreeInteractivityChecker extends InteractivityChecker {
  override isVisible(): boolean {
    return true;
  }
}

/**
 * Providers of every unit test (`providersFile` in angular.json); a test can still override them.
 *
 * Material without animations: jsdom never plays them, so Material waited for each one with a
 * timer, and a dialog took the focus, or a menu said it was closed, only once it ran out. Every
 * dialog and menu of a test waited so, longer under load.
 */
export default [
  { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
  { provide: InteractivityChecker, useClass: LayoutFreeInteractivityChecker },
] satisfies (Provider | EnvironmentProviders)[];
