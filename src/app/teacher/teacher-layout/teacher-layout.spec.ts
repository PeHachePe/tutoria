import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import { provideSessionOf, restoreSession } from '../../auth/auth-testing';
import { GuideStore } from '../../core/guide/guide-store';
import { AdminService } from '../../data/admin-service';
import { AttemptService } from '../../data/attempt-service';
import { GroupService } from '../../data/group-service';
import { TutorService } from '../../data/tutor-service';
import type { Role } from '../../data/user';
import { TutorStore } from '../../student/workspace/tutor-store';
import { provideTeacherMascotArea } from '../mascot/teacher-mascot-area';
import { TeacherLayout } from './teacher-layout';

@Component({ template: '<h1>En vivo</h1>' })
class Page {}

describe('TeacherLayout', () => {
  const converseAsTeacher = vi.fn<TutorService['converseAsTeacher']>();

  async function renderAs(role: Role) {
    TestBed.configureTestingModule({
      providers: [
        provideSessionOf(role),
        { provide: AdminService, useValue: { listTutorReports: () => Promise.resolve([]) } },
        {
          provide: GuideStore,
          useValue: { loaded: signal(true), welcomeDue: signal(false), running: signal(false) },
        },
        { provide: AttemptService, useValue: {} },
        { provide: TutorService, useValue: { converseAsTeacher } },
        { provide: GroupService, useValue: {} },
        provideRouter([
          {
            path: 'docente',
            component: TeacherLayout,
            // As the route of the area provides them
            providers: [TutorStore, provideTeacherMascotArea()],
            children: [{ path: 'en-vivo', component: Page }],
          },
        ]),
      ],
    });
    await restoreSession();
    const harness = await RouterTestingHarness.create('/docente/en-vivo');
    return { harness, layout: document.querySelector('app-teacher-layout') as HTMLElement };
  }

  it('gives a teacher their mascot, with room for it at the end of the page', async () => {
    const { layout } = await renderAs('teacher');

    expect(screen.getByRole('heading', { name: 'En vivo' })).toBeTruthy();
    expect(screen.getByRole('main').classList).toContain('pb-24');
    // What floats at the foot of a page rises over it (`above-mascot-*`)
    expect(layout.style.getPropertyValue('--mascot-room')).toBe('5rem');

    await userEvent.click(screen.getByRole('button', { name: 'Abrir el tutor' }));

    expect(screen.getByRole('region', { name: 'Tutor' })).toBeTruthy();
    expect(screen.getByText(/Pregúntame por tus grupos/)).toBeTruthy();
  });

  it('gives none to the administration, who also works here (D-174)', async () => {
    const { layout } = await renderAs('admin');

    expect(screen.getByRole('heading', { name: 'En vivo' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Abrir el tutor/ })).toBeNull();
    expect(screen.getByRole('main').classList).not.toContain('pb-24');
    expect(layout.style.getPropertyValue('--mascot-room')).toBe('');
  });
});
