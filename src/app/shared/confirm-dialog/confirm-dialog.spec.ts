import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatDialogHarness } from '@angular/material/dialog/testing';
import { screen } from '@testing-library/dom';
import { confirmAction } from './confirm-dialog';

const DATA = { title: '¿Borrar el ejercicio?', text: 'No se puede deshacer.', confirm: 'Borrar' };

describe('ConfirmDialog', () => {
  async function open(): Promise<{ answer: Promise<boolean>; dialog: MatDialogHarness }> {
    const answer = confirmAction(TestBed.inject(MatDialog), DATA);
    const loader = TestbedHarnessEnvironment.documentRootLoader(TestBed.createComponent(Empty));
    return { answer, dialog: await loader.getHarness(MatDialogHarness) };
  }

  it('gives the focus to «Cancelar», so Enter never goes ahead by accident', async () => {
    await open();

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancelar' }));
  });

  it('answers yes only with the button that goes ahead', async () => {
    const { answer } = await open();

    screen.getByRole('button', { name: 'Borrar' }).click();

    expect(await answer).toBe(true);
  });

  it('answers no when it closes any other way', async () => {
    const { answer, dialog } = await open();

    await dialog.close();

    expect(await answer).toBe(false);
  });
});

/** A host for the harness loader: the dialog lives in the overlay, outside any component. */
@Component({ template: '' })
class Empty {}
