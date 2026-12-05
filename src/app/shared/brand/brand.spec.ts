import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';

import { provideSessionOf, restoreSession } from '../../auth/auth-testing';
import { PUBLIC_DEMO } from '../../core/public-demo';
import type { Role } from '../../data/user';
import { Brand } from './brand';

describe('Brand', () => {
  async function renderAs(role: Role | null, publicDemo = false) {
    const { fixture } = await render(Brand, {
      providers: [
        provideSessionOf(role),
        provideRouter([]),
        { provide: PUBLIC_DEMO, useValue: publicDemo },
      ],
    });
    await restoreSession();
    await fixture.whenStable();
  }

  it.each<[Role, string]>([
    ['student', '/alumno'],
    ['teacher', '/docente/en-vivo'],
    ['admin', '/admin/usuarios'],
  ])('takes a %s to their home', async (role, path) => {
    await renderAs(role);

    expect(screen.getByRole('link', { name: 'TutorIA' }).getAttribute('href')).toBe(path);
  });

  it('takes to the login without a session', async () => {
    await renderAs(null);

    expect(screen.getByRole('link', { name: 'TutorIA' }).getAttribute('href')).toBe('/login');
  });

  it('shows the mascot, hidden from assistive technology', async () => {
    await renderAs('student');

    const mascot = screen.getByRole('link', { name: 'TutorIA' }).querySelector('app-mascot');
    expect(mascot?.getAttribute('aria-hidden')).toBe('true');
  });

  it('says DEMO next to the name in the public demo, only to the eye', async () => {
    await renderAs('student', true);

    const badge = screen.getByText('DEMO');
    expect(badge.getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByRole('link', { name: 'TutorIA' })).toBeTruthy();
  });

  it('has no badge in the real app', async () => {
    await renderAs('student');

    expect(screen.queryByText('DEMO')).toBeNull();
  });
});
