import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { App } from './app';
import { DEV_TOOLBAR } from './core/dev-toolbar-token';
import { DEMO_RIBBON } from './core/public-demo';

@Component({ template: '<h1>Página de prueba</h1>' })
class TestPage {}

@Component({ selector: 'app-test-toolbar', template: '<p>Barra de prueba</p>' })
class TestToolbar {}

@Component({ selector: 'app-test-ribbon', template: '<p>Cinta de prueba</p>' })
class TestRibbon {}

describe('App', () => {
  it('renders the page of the current route', async () => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([{ path: 'prueba', component: TestPage }])],
    });
    const fixture = TestBed.createComponent(App);
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/prueba');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('router-outlet')).not.toBeNull();
    expect(harness.routeNativeElement?.textContent).toContain('Página de prueba');
  });

  it('draws the dev toolbar only when the environment provides it', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const withoutToolbar = TestBed.createComponent(App);
    await withoutToolbar.whenStable();
    expect(withoutToolbar.nativeElement.textContent).not.toContain('Barra de prueba');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: DEV_TOOLBAR, useValue: TestToolbar }],
    });
    const withToolbar = TestBed.createComponent(App);
    await withToolbar.whenStable();
    expect(withToolbar.nativeElement.textContent).toContain('Barra de prueba');
  });

  it('draws the ribbon of the public demo only when the environment provides it (7.4h3)', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const withoutRibbon = TestBed.createComponent(App);
    await withoutRibbon.whenStable();
    expect(withoutRibbon.nativeElement.textContent).not.toContain('Cinta de prueba');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: DEMO_RIBBON, useValue: TestRibbon }],
    });
    const withRibbon = TestBed.createComponent(App);
    await withRibbon.whenStable();
    // In a landmark of its own, outside <main> (axe's `region`, 7.4g5b)
    const landmark = (withRibbon.nativeElement as HTMLElement).querySelector('aside');
    expect(landmark?.getAttribute('aria-label')).toBe('Demostración');
    expect(landmark?.textContent).toContain('Cinta de prueba');
  });
});
