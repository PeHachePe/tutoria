import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AuthStore } from '../../auth/auth-store';
import { FakeAuthService } from '../../auth/auth-testing';
import { AuthService } from '../../data/auth-service';
import { SpeechLoader } from '../../core/speech/speech-loader';
import { FakeSpeechService, provideFakeSpeech } from '../../core/speech/speech-testing';
import { SettingsStore } from './settings-store';
import { StudentVoice } from './student-voice';

const jorge = { id: 'jorge', name: 'Jorge', lang: 'es-ES' };
const paulina = { id: 'paulina', name: 'Paulina', lang: 'es-MX' };
const alex = { id: 'alex', name: 'Alex', lang: 'en-US' };

describe('StudentVoice', () => {
  let fake: FakeSpeechService;
  let settings: SettingsStore;
  let voice: StudentVoice;
  const load = vi.fn();

  function setup(loader = provideFakeSpeech(fake)) {
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthStore, useValue: { userId: signal('u1') } },
        { provide: AuthService, useValue: new FakeAuthService() },
        loader,
      ],
    });
    settings = TestBed.inject(SettingsStore);
    voice = TestBed.inject(StudentVoice);
  }

  async function turnOn() {
    settings.setVoice(true);
    await vi.waitFor(() => expect(voice.voicesLoading()).toBe(false));
    TestBed.tick();
    await vi.waitFor(() => expect(voice.speech()).toBe(fake));
    await vi.waitFor(() => expect(voice.voicesLoading()).toBe(false));
  }

  beforeEach(() => {
    localStorage.clear();
    fake = new FakeSpeechService();
    fake.voiceList = [paulina, jorge, alex];
    load.mockClear();
  });

  it('loads nothing with the voice off', async () => {
    setup({ provide: SpeechLoader, useValue: { load } });
    TestBed.tick();
    await Promise.resolve();
    expect(load).not.toHaveBeenCalled();
    expect(voice.speech()).toBeUndefined();
    expect(voice.voices()).toEqual([]);
    expect(voice.canSpeak()).toBe(false);
    expect(await voice.say('Hola.')).toBe('cancelled');
    await voice.sample('jorge');
    voice.stop();
  });

  it('gives the voices of the language once on', async () => {
    setup();
    await turnOn();
    expect(voice.voices()).toEqual([paulina, jorge]);
    expect(voice.canSpeak()).toBe(true);
  });

  it('shows it is looking for the voices', () => {
    setup();
    settings.setVoice(true);
    TestBed.tick();
    expect(voice.voicesLoading()).toBe(true);
  });

  it('speaks with the most natural voice until the student chooses one in the list', async () => {
    setup();
    await turnOn();
    expect(voice.tutorVoice()).toEqual(paulina);
    expect(voice.chosen()).toBe(false);
    settings.setTutorVoice('alex');
    expect(voice.tutorVoice()).toEqual(paulina);
    expect(voice.chosen()).toBe(false);
    settings.setTutorVoice('jorge');
    expect(voice.tutorVoice()).toEqual(jorge);
    expect(voice.chosen()).toBe(true);
  });

  it('cannot speak without voices of the language nor without synthesis', async () => {
    fake.voiceList = [alex];
    setup();
    await turnOn();
    expect(voice.canSpeak()).toBe(false);
  });

  it('stays silent when the speech code or the voices cannot load', async () => {
    setup({
      provide: SpeechLoader,
      useValue: { load: () => Promise.reject(new Error('offline')) },
    });
    settings.setVoice(true);
    TestBed.tick();
    await vi.waitFor(() => expect(voice.voicesLoading()).toBe(false));
    expect(voice.speech()).toBeUndefined();

    TestBed.resetTestingModule();
    vi.spyOn(fake, 'voices').mockRejectedValue(new Error('no'));
    setup();
    await turnOn();
    expect(voice.voices()).toEqual([]);
  });

  it('says a sentence with the voice and speed, and nothing without a voice', async () => {
    fake.voiceList = [alex];
    setup();
    await turnOn();
    expect(await voice.say('Hola.')).toBe('cancelled');

    TestBed.resetTestingModule();
    fake.voiceList = [paulina, jorge];
    setup();
    await turnOn();
    settings.setTutorVoice('jorge');
    settings.setSpeechRate('fast');
    const said = voice.say('Hola.');
    await vi.waitFor(() => expect(fake.spoken).toHaveLength(1));
    expect(fake.spoken[0]).toEqual({
      sentence: 'Hola.',
      options: { voiceId: 'jorge', rate: 'fast' },
    });
    fake.finish();
    expect(await said).toBe('ended');
  });

  it('tells when the sound of the sentence starts', async () => {
    setup();
    await turnOn();
    const started = vi.fn();
    void voice.say('Hola.', started);
    await vi.waitFor(() => expect(fake.spoken).toHaveLength(1));
    fake.startSound();
    expect(started).toHaveBeenCalledOnce();
  });

  it('tries a voice after stopping what sounds, and never fails', async () => {
    setup();
    await turnOn();
    settings.setSpeechRate('slow');
    const tried = voice.sample('paulina');
    expect(fake.stops).toBe(1);
    expect(fake.spoken[0].options).toEqual({ voiceId: 'paulina', rate: 'slow' });
    expect(voice.sampling()).toBe('paulina');
    fake.fail();
    await expect(tried).resolves.toBeUndefined();
    expect(voice.sampling()).toBeNull();
    voice.stop();
    expect(fake.stops).toBe(2);
  });

  it('knows which voice is being tried, until another one or stop', async () => {
    setup();
    await turnOn();
    const first = voice.sample('paulina');
    const second = voice.sample('jorge');
    await first;
    expect(voice.sampling()).toBe('jorge');
    voice.stop();
    await second;
    expect(voice.sampling()).toBeNull();
  });

  it('still offers to stop a voice tried again while it sounds', async () => {
    setup();
    await turnOn();
    const first = voice.sample('paulina');
    const again = voice.sample('paulina');
    await first;
    expect(voice.sampling()).toBe('paulina');
    fake.finish();
    await again;
    expect(voice.sampling()).toBeNull();
  });

  it('follows the voices of the browser when they change, without looking for them again', async () => {
    setup();
    await turnOn();
    const monica = { id: 'monica', name: 'Mónica (mejorada)', lang: 'es-ES' };
    fake.changeVoices([monica, paulina, jorge]);
    TestBed.tick();
    expect(voice.voicesLoading()).toBe(false);
    await vi.waitFor(() => {
      TestBed.tick();
      expect(voice.voices()).toEqual([monica, paulina, jorge]);
    });
    expect(voice.tutorVoice()).toEqual(monica);

    settings.setVoice(false);
    TestBed.tick();
    expect(fake.voicesWatchers).toBe(0);
  });

  it('unloads the speech when the voice is turned off', async () => {
    setup();
    await turnOn();
    settings.setVoice(false);
    TestBed.tick();
    expect(voice.speech()).toBeUndefined();
    expect(voice.canSpeak()).toBe(false);
  });

  describe('recognition', () => {
    async function placed() {
      await turnOn();
      await vi.waitFor(() => expect(voice.recognition()).toBeDefined());
    }

    it('knows nothing of it with the voice off', () => {
      setup();
      TestBed.tick();
      expect(voice.recognition()).toBeUndefined();
      expect(voice.canDictate()).toBe(false);
      expect(voice.needsAudioNotice()).toBe(false);
      expect(voice.listen(vi.fn())).toBeNull();
      expect(voice.watchVoice(vi.fn())).toBeNull();
      expect(voice.voiceByLevel()).toBe(false);
    });

    it.each([
      ['device', true, false],
      ['server', true, true],
      ['downloadable', true, true],
      ['none', false, false],
    ] as const)(
      'in %s, offers dictating (%s) and the notice (%s)',
      async (place, dictate, notice) => {
        fake.place = place;
        setup();
        await placed();
        expect(voice.recognition()).toBe(place);
        expect(voice.canDictate()).toBe(dictate);
        expect(voice.needsAudioNotice()).toBe(notice);
      },
    );

    it('offers dictating with the voice off where the browser recognises, loading nothing (7.4i6)', () => {
      setup();
      TestBed.tick();
      expect(voice.canOffer()).toBe(true);
      expect(voice.speech()).toBeUndefined();

      TestBed.resetTestingModule();
      setup({ provide: SpeechLoader, useValue: { load, recognitionSupported: false } });
      TestBed.tick();
      expect(voice.canOffer()).toBe(false);
      expect(load).not.toHaveBeenCalled();
    });

    it('offers dictating while the browser is asked, and then follows its answer', async () => {
      fake.place = 'none';
      setup();
      settings.setVoice(true);
      TestBed.tick();
      expect(voice.recognition()).toBeUndefined();
      expect(voice.canOffer()).toBe(true);
      await vi.waitFor(() => expect(voice.recognition()).toBe('none'));
      expect(voice.canOffer()).toBe(false);
    });

    it('says how ready it is to dictate: off, preparing, ready or failed', async () => {
      setup();
      TestBed.tick();
      expect(voice.dictationReadiness()).toBe('off');
      settings.setVoice(true);
      TestBed.tick();
      expect(voice.dictationReadiness()).toBe('preparing');
      await placed();
      expect(voice.dictationReadiness()).toBe('ready');

      TestBed.resetTestingModule();
      fake.place = 'none';
      setup();
      await placed();
      expect(voice.dictationReadiness()).toBe('failed');
    });

    it('fails to be ready when the code of the speech cannot be downloaded', async () => {
      setup({
        provide: SpeechLoader,
        useValue: { load: () => Promise.reject(new Error('offline')), recognitionSupported: true },
      });
      settings.setVoice(true);
      TestBed.tick();
      await vi.waitFor(() => expect(voice.dictationReadiness()).toBe('failed'));
      expect(voice.callReadiness()).toBe('failed');
    });

    it('says how ready it is to call: it also needs a voice of the language', async () => {
      setup();
      TestBed.tick();
      expect(voice.callReadiness()).toBe('off');
      settings.setVoice(true);
      TestBed.tick();
      expect(voice.callReadiness()).toBe('preparing');
      await placed();
      expect(voice.callReadiness()).toBe('ready');

      TestBed.resetTestingModule();
      fake.voiceList = [alex];
      setup();
      await placed();
      expect(voice.callReadiness()).toBe('no-voice');
    });

    it('says why the browser cannot call or dictate, without loading anything (7.4n7a)', async () => {
      setup({ provide: SpeechLoader, useValue: { load, recognitionSupported: false } });
      TestBed.tick();
      expect(voice.recognitionUnsupported()).toBe(true);
      expect(voice.callUnsupported()).toBe('no-recognition');
      expect(load).not.toHaveBeenCalled();

      TestBed.resetTestingModule();
      setup();
      TestBed.tick();
      expect(voice.recognitionUnsupported()).toBe(false);
      expect(voice.callUnsupported()).toBeNull();
    });

    it('follows what the browser answers once the voice is on (7.4n7a)', async () => {
      fake.place = 'none';
      setup();
      await placed();
      expect(voice.recognitionUnsupported()).toBe(true);
      expect(voice.callUnsupported()).toBe('no-recognition');

      TestBed.resetTestingModule();
      fake.place = 'device';
      fake.voiceList = [alex];
      setup();
      await placed();
      expect(voice.recognitionUnsupported()).toBe(false);
      expect(voice.callUnsupported()).toBe('no-voice');
    });

    it('is still preparing to call while the voices are looked for', async () => {
      let found!: (voices: (typeof jorge)[]) => void;
      vi.spyOn(fake, 'voices').mockReturnValue(new Promise((resolve) => (found = resolve)));
      setup();
      settings.setVoice(true);
      TestBed.tick();
      await vi.waitFor(() => {
        TestBed.tick();
        expect(voice.recognition()).toBeDefined();
      });
      expect(voice.callReadiness()).toBe('preparing');
      found([jorge]);
      await vi.waitFor(() => expect(voice.callReadiness()).toBe('ready'));
    });

    it('says how ready it is to read aloud, which needs a voice and no recognition (7.4n1)', async () => {
      setup();
      TestBed.tick();
      expect(voice.speakReadiness()).toBe('off');
      settings.setVoice(true);
      TestBed.tick();
      expect(voice.speakReadiness()).toBe('preparing');
      await turnOn();
      expect(voice.speakReadiness()).toBe('ready');

      // A browser that cannot recognise speech still reads
      TestBed.resetTestingModule();
      fake.place = 'none';
      setup();
      await turnOn();
      expect(voice.speakReadiness()).toBe('ready');

      TestBed.resetTestingModule();
      fake.place = 'device';
      fake.voiceList = [alex];
      setup();
      await turnOn();
      expect(voice.speakReadiness()).toBe('no-voice');
    });

    it('fails to be ready to read aloud when the code of the speech cannot be downloaded', async () => {
      setup({
        provide: SpeechLoader,
        useValue: { load: () => Promise.reject(new Error('offline')), recognitionSupported: true },
      });
      settings.setVoice(true);
      TestBed.tick();
      await vi.waitFor(() => expect(voice.speakReadiness()).toBe('failed'));
    });

    it('dictates without voices of the language', async () => {
      fake.voiceList = [alex];
      setup();
      await placed();
      expect(voice.canSpeak()).toBe(false);
      expect(voice.canDictate()).toBe(true);
    });

    it('needs no notice once seen', async () => {
      setup();
      settings.setAudioNoticeSeen();
      await placed();
      expect(voice.needsAudioNotice()).toBe(false);
    });

    it('downloads the language pack and asks again where it transcribes', async () => {
      fake.place = 'downloadable';
      setup();
      await placed();
      const installing = voice.installRecognition();
      expect(voice.installing()).toBe(true);
      expect(await installing).toBe(true);
      expect(voice.installing()).toBe(false);
      expect(fake.installs).toEqual(['es']);
      expect(voice.recognition()).toBe('device');
      expect(voice.needsAudioNotice()).toBe(false);
    });

    it('stays where it was when the download fails', async () => {
      fake.place = 'downloadable';
      fake.installWorks = false;
      setup();
      await placed();
      expect(await voice.installRecognition()).toBe(false);
      expect(voice.recognition()).toBe('downloadable');
    });

    it('downloads nothing with the voice off', async () => {
      setup();
      expect(await voice.installRecognition()).toBe(false);
      expect(fake.installs).toEqual([]);
    });

    it('offers the download to the notice of the audio only where it is possible (7.4m)', async () => {
      fake.place = 'downloadable';
      setup();
      expect(voice.deviceInstall()).toBeUndefined();
      await placed();
      const install = voice.deviceInstall();
      expect(install).toBeDefined();
      expect(await install?.()).toBe(true);
      expect(fake.installs).toEqual(['es']);
      expect(voice.deviceInstall()).toBeUndefined();
    });

    it('listens in the language of the interface', async () => {
      setup();
      await placed();
      const heard = vi.fn();
      const listening = voice.listen(heard);
      fake.hear('hola');
      expect(fake.listens).toEqual(['es']);
      expect(heard).toHaveBeenCalledWith({ text: 'hola', final: true });
      listening?.stop();
      expect(await listening?.ended).toBe('stopped');
    });

    it('listens with the echo cancellation it is asked for (7.4n7b)', async () => {
      setup();
      await placed();
      voice.listen(vi.fn(), { echoCancellation: 'page' });
      expect(fake.listenOptions).toEqual([{ echoCancellation: 'page' }]);
    });

    it('watches the voice by its level where the browser needs it (7.4n7b)', async () => {
      fake.voiceByLevel = true;
      setup();
      await placed();
      expect(voice.voiceByLevel()).toBe(true);
      const heard = vi.fn();
      const stop = voice.watchVoice(heard);
      fake.voiceOver();
      expect(heard).toHaveBeenCalled();
      stop?.();
      expect(fake.watchingVoice).toBe(false);
    });

    it('takes a browser that cannot answer as one that cannot recognise', async () => {
      vi.spyOn(fake, 'recognition').mockRejectedValue(new Error('broken'));
      setup();
      await placed();
      expect(voice.recognition()).toBe('none');
    });
  });
});
