import { describe, it, expect, beforeAll } from 'vitest';
import { PHRASES, phraseFor, pickVoice, createVoice } from '../src/audio/voice.js';

beforeAll(() => {
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) { this.text = text; }
  };
});

function fakeSynth(voices = []) {
  return {
    spoken: [],
    cancelled: 0,
    getVoices: () => voices,
    addEventListener() {},
    cancel() { this.cancelled++; },
    speak(u) { this.spoken.push(u); },
  };
}

describe('phraseFor', () => {
  it('fala o comando de cada obstáculo', () => {
    expect(phraseFor({ type: 'jump' })).toBe('Pula!');
    expect(phraseFor({ type: 'duck' })).toBe('Agacha!');
    expect(phraseFor({ type: 'punch' })).toBe('Soco!');
    expect(phraseFor({ type: 'lane', hint: -1 })).toBe('Esquerda!');
    expect(phraseFor({ type: 'lane', hint: 1 })).toBe('Direita!');
    expect(phraseFor({ type: 'lane', hint: 0 })).toBe('Fica!');
  });
});

describe('pickVoice', () => {
  it('prefere pt-BR, depois qualquer português', () => {
    const br = { lang: 'pt-BR', name: 'Maria' };
    const pt = { lang: 'pt-PT', name: 'Helia' };
    const en = { lang: 'en-US', name: 'Zira' };
    expect(pickVoice([en, pt, br])).toBe(br);
    expect(pickVoice([en, pt])).toBe(pt);
    expect(pickVoice([en])).toBe(null);
  });
});

describe('createVoice', () => {
  it('fala em pt-BR, interrompendo a fala anterior', () => {
    const br = { lang: 'pt-BR', name: 'Maria' };
    const s = fakeSynth([br]);
    const v = createVoice(s);
    v.say(PHRASES.jump);
    expect(s.cancelled).toBe(1);
    expect(s.spoken).toHaveLength(1);
    expect(s.spoken[0].text).toBe('Pula!');
    expect(s.spoken[0].lang).toBe('pt-BR');
    expect(s.spoken[0].voice).toBe(br);
  });
  it('desligada não fala', () => {
    const s = fakeSynth();
    const v = createVoice(s);
    expect(v.toggle()).toBe(false);
    v.say('Pula!');
    expect(s.spoken).toHaveLength(0);
    expect(v.toggle()).toBe(true);
  });
  it('sem speechSynthesis não quebra', () => {
    const v = createVoice(undefined);
    expect(() => v.say('Pula!')).not.toThrow();
  });
});
