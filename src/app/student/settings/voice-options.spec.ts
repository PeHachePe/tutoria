import type { SpeechVoice } from '../../core/speech/speech-service';
import { QUICK_VOICES, quickVoices, voiceRegion } from './voice-options';

const voice = (name: string, lang = 'es-ES'): SpeechVoice => ({ id: name, name, lang });

describe('voiceRegion', () => {
  it('names the region of a voice only when it has one its name does not say', () => {
    expect(voiceRegion(voice('Mónica', 'es-ES'), 'es')).toBe('España');
    expect(voiceRegion(voice('Mónica', 'es-ES'), 'en')).toBe('Spain');
    expect(voiceRegion(voice('Eddy (español (España))', 'es-ES'), 'es')).toBeUndefined();
    expect(voiceRegion(voice('Mónica', 'es'), 'es')).toBeUndefined();
    expect(voiceRegion(voice('Mónica', 'es-419'), 'es')).toBeUndefined();
  });
});

describe('quickVoices', () => {
  const natural = Array.from({ length: QUICK_VOICES + 2 }, (_, index) => voice(`Voz ${index}`));

  it('offers the first ones of the list, the most natural, as many as fit', () => {
    expect(quickVoices(natural, natural[0].id)).toEqual(natural.slice(0, QUICK_VOICES));
  });

  it('leaves out the robotic and joke voices', () => {
    const eddy = voice('Eddy (español (España))');
    expect(quickVoices([natural[0], eddy, natural[1]], natural[0].id)).toEqual([
      natural[0],
      natural[1],
    ]);
  });

  it('always shows the voice that sounds, last if it is not among them', () => {
    const eddy = voice('Eddy (español (España))');
    const voices = [...natural, eddy];
    expect(quickVoices(voices, eddy.id)).toEqual([...natural.slice(0, QUICK_VOICES), eddy]);
    const last = natural[natural.length - 1];
    expect(quickVoices(natural, last.id).at(-1)).toBe(last);
  });

  it('offers nothing without voices, and a voice no longer there is not the tutor’s', () => {
    expect(quickVoices([], 'gone')).toEqual([]);
    expect(quickVoices(natural.slice(0, 2), undefined)).toEqual(natural.slice(0, 2));
  });
});
