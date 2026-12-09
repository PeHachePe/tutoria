import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { SpeechLoader } from './speech-loader';
import { WebSpeechService } from './web-speech-service';

describe('SpeechLoader', () => {
  it('loads the Web Speech service, the same one each time', async () => {
    const loader = TestBed.inject(SpeechLoader);
    const first = await loader.load();
    expect(first).toBeInstanceOf(WebSpeechService);
    expect(await loader.load()).toBe(first);
  });

  it.each([
    ['standard', { SpeechRecognition: class {} }, true],
    ['prefixed', { webkitSpeechRecognition: class {} }, true],
    ['missing', {}, false],
    ['without a window', null, false],
  ])('knows without loading anything whether the browser recognises (%s)', (_, window, known) => {
    TestBed.configureTestingModule({
      providers: [{ provide: DOCUMENT, useValue: { defaultView: window } }],
    });
    expect(TestBed.inject(SpeechLoader).recognitionSupported).toBe(known);
  });
});
