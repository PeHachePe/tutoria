import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import { AudioNotice } from './audio-notice';

const AUDIO_GOES =
  'Tu navegador envía el audio a su servicio de reconocimiento para transcribirlo. TutorIA no lo graba.';

/** A download that ends when the test says. */
function pendingInstall(): { install: () => Promise<boolean>; end: (onDevice: boolean) => void } {
  let end: (onDevice: boolean) => void = () => undefined;
  const install = () => new Promise<boolean>((resolve) => (end = resolve));
  return { install, end: (onDevice) => end(onDevice) };
}

describe('AudioNotice', () => {
  it('says where the audio goes, and «Entendido» accepts it', async () => {
    const accepted = vi.fn();
    await render(AudioNotice, { on: { accepted } });

    expect(screen.getByRole('status').textContent).toContain(AUDIO_GOES);
    // Where the browser cannot download the language, nothing else to offer
    expect(screen.queryByRole('button', { name: /Reconocer en este equipo/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Entendido' }));
    expect(accepted).toHaveBeenCalledOnce();
  });

  describe('where the browser can download the language (7.4m)', () => {
    it('says the size before the click, and goes on once it recognises on the device', async () => {
      const { install, end } = pendingInstall();
      const installed = vi.fn();
      const accepted = vi.fn();
      await render(AudioNotice, { inputs: { install }, on: { installed, accepted } });

      expect(screen.getByRole('status').textContent).toContain(
        'También puede reconocerla este equipo, sin que el audio salga de él: descarga una sola vez un paquete de idioma de varios MB.',
      );
      await userEvent.click(screen.getByRole('button', { name: /Reconocer en este equipo/ }));
      const downloading = screen.getByRole('button', { name: /Descargando…/ });
      expect(downloading.getAttribute('aria-disabled')).toBe('true');
      expect(downloading.getAttribute('aria-busy')).toBe('true');
      // Disabled but reachable: another click downloads nothing more
      await userEvent.click(downloading);

      end(true);
      await vi.waitFor(() => expect(installed).toHaveBeenCalledOnce());
      expect(accepted).not.toHaveBeenCalled();
    });

    it('says so when the download fails, and the service is still there', async () => {
      const { install, end } = pendingInstall();
      const installed = vi.fn();
      const accepted = vi.fn();
      await render(AudioNotice, { inputs: { install }, on: { installed, accepted } });

      await userEvent.click(screen.getByRole('button', { name: /Reconocer en este equipo/ }));
      end(false);
      expect(
        await screen.findByText(
          'No se ha podido descargar. Puedes seguir con el servicio de tu navegador.',
        ),
      ).toBeTruthy();
      expect(screen.queryByRole('button', { name: /Reconocer en este equipo/ })).toBeNull();
      expect(installed).not.toHaveBeenCalled();
      await userEvent.click(screen.getByRole('button', { name: 'Entendido' }));
      expect(accepted).toHaveBeenCalledOnce();
    });

    it('lets «Entendido» go on with the service while it downloads', async () => {
      const { install, end } = pendingInstall();
      const installed = vi.fn();
      const accepted = vi.fn();
      const { fixture } = await render(AudioNotice, {
        inputs: { install },
        on: { installed, accepted },
      });

      await userEvent.click(screen.getByRole('button', { name: /Reconocer en este equipo/ }));
      await userEvent.click(screen.getByRole('button', { name: 'Entendido' }));
      expect(accepted).toHaveBeenCalledOnce();
      // The page closes the notice: what the download ends in is no longer its business
      fixture.destroy();
      end(true);
      await Promise.resolve();
      expect(installed).not.toHaveBeenCalled();
    });
  });
});
