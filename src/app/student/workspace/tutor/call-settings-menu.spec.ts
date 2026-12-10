import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import { AuthStore } from '../../../auth/auth-store';
import { FakeAuthService } from '../../../auth/auth-testing';
import { FakeSpeechService, provideFakeSpeech } from '../../../core/speech/speech-testing';
import { AuthService } from '../../../data/auth-service';
import { SettingsStore } from '../../settings/settings-store';
import { StudentVoice } from '../../settings/student-voice';
import { VoiceCall } from '../voice-call';
import { CallSettingsMenu } from './call-settings-menu';

describe('CallSettingsMenu', () => {
  let fake: FakeSpeechService;

  async function renderMenu(call?: Partial<VoiceCall>) {
    await render(CallSettingsMenu, {
      providers: [
        provideFakeSpeech(fake),
        { provide: AuthStore, useValue: { userId: signal('u1') } },
        { provide: AuthService, useValue: new FakeAuthService() },
        ...(call ? [{ provide: VoiceCall, useValue: call }] : []),
      ],
    });
    const settings = TestBed.inject(SettingsStore);
    settings.setVoice(true);
    const voice = TestBed.inject(StudentVoice);
    await vi.waitFor(() => {
      TestBed.tick();
      expect(voice.recognition()).toBeDefined();
    });
    const user = userEvent.setup();
    const button = screen.getByRole('button', { name: 'Ajustes de la llamada' });
    await user.click(button);
    return { settings, user, button };
  }

  function item(name: string | RegExp, role = 'menuitemradio'): HTMLElement {
    return screen.getByRole(role, { name });
  }

  beforeEach(() => {
    localStorage.clear();
    fake = new FakeSpeechService();
  });

  it('chooses the speed and the ring, keeping the menu open', async () => {
    const { settings, user } = await renderMenu();
    expect(screen.getByRole('group', { name: 'Velocidad' })).toBeTruthy();
    expect(item('Normal').getAttribute('aria-checked')).toBe('true');
    await user.click(item('Lenta'));
    expect(settings.speechRate()).toBe('slow');
    expect(item('Lenta').getAttribute('aria-checked')).toBe('true');
    const ring = settings.ringStyle();
    const rings = screen.getByRole('group', { name: 'Tono de llamada' });
    const other = [...rings.querySelectorAll<HTMLElement>('[role=menuitemradio]')].find(
      (each) => each.getAttribute('aria-checked') === 'false',
    )!;
    await user.click(other);
    expect(other.getAttribute('aria-checked')).toBe('true');
    expect(settings.ringStyle()).not.toBe(ring);
    expect(screen.getByRole('menu')).toBeTruthy();
  });

  it('switches both ways to interrupt, with their hints', async () => {
    const { settings, user } = await renderMenu();
    const speaking = item('Interrumpir al tutor hablando', 'menuitemcheckbox');
    expect(speaking.getAttribute('aria-checked')).toBe('false');
    expect(
      document.getElementById(speaking.getAttribute('aria-describedby')!)?.textContent,
    ).toContain('también con altavoces');
    await user.click(speaking);
    expect(settings.interruptBySpeaking()).toBe(true);
    const control = item('Interrumpir al tutor con la tecla Control', 'menuitemcheckbox');
    const before = settings.controlInterrupts();
    await user.click(control);
    expect(settings.controlInterrupts()).toBe(!before);
    expect(control.getAttribute('aria-checked')).toBe(String(!before));
  });

  it('lets the call change at once whether it listens over the tutor', async () => {
    const setInterruptBySpeaking = vi.fn();
    const { settings, user } = await renderMenu({ setInterruptBySpeaking });
    await user.click(item('Interrumpir al tutor hablando', 'menuitemcheckbox'));
    expect(setInterruptBySpeaking).toHaveBeenCalledWith(true);
    expect(settings.interruptBySpeaking()).toBe(false);
  });

  it('strikes out and disables what a browser that cannot recognise cannot do (D-163)', async () => {
    fake.place = 'none';
    const { settings, user } = await renderMenu();
    const speaking = item('Interrumpir al tutor hablando', 'menuitemcheckbox');
    expect(speaking.getAttribute('aria-disabled')).toBe('true');
    expect(
      document.getElementById(speaking.getAttribute('aria-describedby')!)?.textContent,
    ).not.toContain('altavoces');
    const ring = screen.getByRole('group', { name: 'Tono de llamada' });
    const style = settings.ringStyle();
    for (const each of ring.querySelectorAll<HTMLElement>('[role=menuitemradio]'))
      await user.click(each);
    await user.click(speaking);
    await user.click(item('Interrumpir al tutor con la tecla Control', 'menuitemcheckbox'));
    expect(settings.ringStyle()).toBe(style);
    expect(settings.interruptBySpeaking()).toBe(false);
    expect(ring.querySelector('.line-through')).toBeTruthy();
    await user.click(item('Lenta'));
    expect(settings.speechRate()).toBe('slow');
  });

  it('takes the Esc that closes it, so the call keeps what was being said', async () => {
    await renderMenu();
    // Material reads the key by its code
    const escape = new KeyboardEvent('keydown', {
      key: 'Escape',
      keyCode: 27,
      bubbles: true,
      cancelable: true,
    });
    item('Normal').dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
  });
});
