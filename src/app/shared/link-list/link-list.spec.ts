import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { screen } from '@testing-library/angular';

import { LinkList, type ListLink } from './link-list';

describe('LinkList', () => {
  afterEach(() => document.body.replaceChildren());

  function setup(links: ListLink[]): HTMLElement {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(LinkList);
    fixture.componentRef.setInput('links', links);
    fixture.detectChanges();
    document.body.append(fixture.nativeElement);
    return fixture.nativeElement as HTMLElement;
  }

  it('joins the links as the language does, each to its page', () => {
    const host = setup([
      { id: 'a', label: 'Ana López', path: '/docente/alumnos/a', queryParams: { grupo: 'g1' } },
      { id: 'b', label: 'Bruno Gil', path: '/docente/alumnos/b' },
      { id: 'c', label: 'Carla Ruiz', path: '/docente/alumnos/c' },
    ]);

    expect(host.textContent?.replace(/\s+/g, ' ').trim()).toBe('Ana López, Bruno Gil y Carla Ruiz');
    expect(screen.getByRole('link', { name: 'Ana López' }).getAttribute('href')).toBe(
      '/docente/alumnos/a?grupo=g1',
    );
    expect(screen.getByRole('link', { name: 'Carla Ruiz' }).getAttribute('href')).toBe(
      '/docente/alumnos/c',
    );
  });

  it('marks the language of a label in another one', () => {
    setup([{ id: 'x', label: 'Sum of a vector', path: '/x', lang: 'en' }]);

    expect(screen.getByRole('link', { name: 'Sum of a vector' }).getAttribute('lang')).toBe('en');
  });
});
