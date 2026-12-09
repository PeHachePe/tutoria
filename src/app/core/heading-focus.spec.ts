import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { HeadingFocus } from './heading-focus';

// Each page has its own selector: with the same template and none, two get the same id (NG0912)
@Component({ selector: 'app-first-page', template: '<main><h1>Primera</h1></main>' })
class FirstPage {}

@Component({ selector: 'app-second-page', template: '<main><h1 tabindex="0">Segunda</h1></main>' })
class SecondPage {}

@Component({ selector: 'app-no-heading-page', template: '<main><p>Sin encabezado</p></main>' })
class NoHeadingPage {}

@Component({ selector: 'app-no-main-page', template: '<h1>Sin zona principal</h1>' })
class NoMainPage {}

@Component({
  selector: 'app-own-focus-page',
  template: '<main><h1>Propia</h1><button type="button">Donde estaba</button></main>',
})
class OwnFocusPage {}

/** A page reused from one item to the next, as the workspace with «Siguiente ejercicio». */
@Component({
  selector: 'app-item-page',
  template: '<main><h1>Elemento</h1><button type="button">Siguiente</button></main>',
})
class ItemPage {}

describe('HeadingFocus', () => {
  async function start(): Promise<RouterTestingHarness> {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'primera', component: FirstPage },
          { path: 'segunda', component: SecondPage },
          { path: 'vacia', component: NoHeadingPage },
          { path: 'sin-main', component: NoMainPage },
          { path: 'propia', component: OwnFocusPage },
          { path: 'elemento/:id', component: ItemPage },
        ]),
      ],
    });
    TestBed.inject(HeadingFocus);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/primera');
    return harness;
  }

  function heading(name: string): HTMLElement | undefined {
    return [...document.querySelectorAll<HTMLElement>('main h1')].find(
      (element) => element.textContent === name,
    );
  }

  it('leaves the focus alone on the first page load', async () => {
    await start();

    expect(document.activeElement).not.toBe(heading('Primera'));
  });

  it('moves the focus to the main heading after a navigation, making it focusable only from code', async () => {
    const harness = await start();

    await harness.navigateByUrl('/segunda');
    await harness.navigateByUrl('/primera');
    await harness.fixture.whenStable();

    expect(document.activeElement).toBe(heading('Primera'));
    expect(heading('Primera')?.tabIndex).toBe(-1);
  });

  it('leaves the focus where the new page already put it in its content (7.4n4)', async () => {
    const harness = await start();
    // The page focuses its own button as soon as the navigation ends, before the heading would be
    const subscription = TestBed.inject(Router).events.subscribe((event) => {
      if (event instanceof NavigationEnd && event.url === '/propia') {
        document.querySelector<HTMLElement>('main button')?.focus();
      }
    });

    await harness.navigateByUrl('/propia');
    await harness.fixture.whenStable();
    subscription.unsubscribe();

    expect(document.activeElement?.textContent).toBe('Donde estaba');
  });

  it('still moves the focus when the page is reused and keeps the control that navigated', async () => {
    const harness = await start();
    await harness.navigateByUrl('/elemento/1');
    await harness.fixture.whenStable();
    document.querySelector<HTMLElement>('main button')?.focus();

    await harness.navigateByUrl('/elemento/2');
    await harness.fixture.whenStable();

    expect(document.activeElement).toBe(heading('Elemento'));
  });

  it('keeps the tabindex of a heading that already has one', async () => {
    const harness = await start();

    await harness.navigateByUrl('/segunda');
    await harness.fixture.whenStable();

    expect(document.activeElement).toBe(heading('Segunda'));
    expect(heading('Segunda')?.tabIndex).toBe(0);
  });

  it('leaves the focus where it is when only the query or the fragment change', async () => {
    const harness = await start();
    await harness.navigateByUrl('/segunda');
    await harness.fixture.whenStable();
    const button = document.body.appendChild(document.createElement('button'));
    button.focus();

    await harness.navigateByUrl('/segunda?grupo=g1&bloque=b1');
    await harness.navigateByUrl('/segunda?grupo=g1#notas');
    await harness.fixture.whenStable();

    expect(document.activeElement).toBe(button);
    button.remove();
  });

  it('leaves the focus alone when the first page load only fixes its query', async () => {
    const harness = await start();

    await harness.navigateByUrl('/primera?grupo=g1');
    await harness.fixture.whenStable();

    expect(document.activeElement).not.toBe(heading('Primera'));
  });

  it('does nothing when the page has no main heading', async () => {
    const harness = await start();
    const focused = document.activeElement;

    await harness.navigateByUrl('/vacia');
    await harness.fixture.whenStable();

    expect(document.activeElement).toBe(focused);
  });

  it('does nothing when the page has no main area', async () => {
    const harness = await start();
    const focused = document.activeElement;

    await harness.navigateByUrl('/sin-main');
    await harness.fixture.whenStable();

    expect(document.activeElement).toBe(focused);
  });
});
