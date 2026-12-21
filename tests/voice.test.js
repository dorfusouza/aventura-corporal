import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { PHRASES, phraseFor, pickVoice, createVoice, randomPraise, isMaleVoice, randomPunchPraise, milestoneCrossed } from '../src/audio/voice.js';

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

describe('pickVoice (neurais)', () => {
  it('prefere pt-BR Natural e depois Google sobre pt-BR comum', () => {
    const plain = { lang: 'pt-BR', name: 'Maria' };
    const google = { lang: 'pt-BR', name: 'Google português do Brasil' };
    const natural = { lang: 'pt-BR', name: 'Microsoft Francisca Online (Natural)' };
    expect(pickVoice([plain, google, natural])).toBe(natural);
    expect(pickVoice([plain, google])).toBe(google);
  });
  it('aceita pt_BR', () => {
    const v = { lang: 'pt_BR', name: 'Maria' };
    expect(pickVoice([{ lang: 'pt-PT', name: 'Helia' }, v])).toBe(v);
  });
});

describe('randomPraise', () => {
  it('escolhe um elogio pelo sorteio', () => {
    expect(randomPraise(() => 0)).toBe('Boa!');
    expect(randomPraise(() => 0.99)).toBe('Arrasou!');
  });
});

describe('createVoice', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it('fala com energia: rate 1.35, pitch 1.35, volume 1', () => {
    const s = fakeSynth();
    createVoice(s).say('Pula!');
    vi.runAllTimers();
    expect(s.spoken[0].rate).toBe(1.35);
    expect(s.spoken[0].pitch).toBe(1.35);
    expect(s.spoken[0].volume).toBe(1);
  });
  it('fala em pt-BR, interrompendo a fala anterior', () => {
    const br = { lang: 'pt-BR', name: 'Maria' };
    const s = fakeSynth([br]);
    const v = createVoice(s);
    v.say(PHRASES.jump);
    expect(s.cancelled).toBe(1);
    expect(s.spoken).toHaveLength(0);
    vi.runAllTimers();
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
    vi.runAllTimers();
    expect(s.spoken).toHaveLength(0);
    expect(v.toggle()).toBe(true);
  });
  it('sem speechSynthesis não quebra', () => {
    const v = createVoice(undefined);
    expect(() => v.say('Pula!')).not.toThrow();
  });
});

describe('frases do tutorial', () => {
  it('tem a frase exata de cada estação', () => {
    expect(PHRASES.tutorial).toEqual({
      intro: 'Vamos aprender a jogar!',
      jump: 'Pule por cima do tronco!',
      duck: 'Agache para passar por baixo!',
      left: 'Vá para a esquerda!',
      right: 'Vá para a direita!',
      punch: 'Dê um soco nas toras!',
      run: 'Corra no lugar!',
      center: 'Volte para o meio!',
      stationDone: 'Muito bem!',
      done: 'Muito bem! Você está pronto!',
    });
  });
});

describe('voz masculina', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it('reconhece vozes masculinas pt-BR pelo nome', () => {
    expect(isMaleVoice({ name: 'Microsoft Antonio Online (Natural) - Portuguese (Brazil)' })).toBe(true);
    expect(isMaleVoice({ name: 'Microsoft Daniel - Portuguese (Brazil)' })).toBe(true);
    expect(isMaleVoice({ name: 'Microsoft Donato Online (Natural)' })).toBe(true);
    expect(isMaleVoice({ name: 'Microsoft Maria - Portuguese (Brazil)' })).toBe(false);
    expect(isMaleVoice({ name: 'Google português do Brasil' })).toBe(false);
    expect(isMaleVoice(null)).toBe(false);
  });
  it('usa limites de palavra no nome', () => {
    expect(isMaleVoice({ name: 'Daniela' })).toBe(false);
    expect(isMaleVoice({ name: 'Felipe' })).toBe(true);
  });
  it('prefere masculina neural, depois masculina comum, sobre feminina neural', () => {
    const maria = { lang: 'pt-BR', name: 'Microsoft Maria - Portuguese (Brazil)' };
    const francisca = { lang: 'pt-BR', name: 'Microsoft Francisca Online (Natural)' };
    const daniel = { lang: 'pt-BR', name: 'Microsoft Daniel - Portuguese (Brazil)' };
    const antonio = { lang: 'pt-BR', name: 'Microsoft Antonio Online (Natural) - Portuguese (Brazil)' };
    expect(pickVoice([maria, francisca, daniel, antonio])).toBe(antonio);
    expect(pickVoice([maria, francisca, daniel])).toBe(daniel);
    expect(pickVoice([maria, francisca])).toBe(francisca);
  });
  it('voz masculina fala mais rápido sem afinar', () => {
    const daniel = { lang: 'pt-BR', name: 'Microsoft Daniel - Portuguese (Brazil)' };
    const s = fakeSynth([daniel]);
    createVoice(s).say('Pula!');
    vi.runAllTimers();
    expect(s.spoken[0].voice).toBe(daniel);
    expect(s.spoken[0].rate).toBe(1.25);
    expect(s.spoken[0].pitch).toBe(1);
  });
});

describe('frases motivacionais', () => {
  it('textos novos', () => {
    expect(PHRASES.praise).toEqual(['Boa!', 'Isso aí, campeão!', 'Mandou muito!', 'Você é fera!', 'Show de bola!', 'Arrasou!']);
    expect(PHRASES.oops).toBe('Bora! Você consegue!');
    expect(PHRASES.start).toBe('Preparado? Vamos com tudo!');
    expect(PHRASES.milestone(200)).toBe('200 metros! Continua assim!');
    expect(PHRASES.biome('Cânion')).toBe('Bem-vindo: Cânion! Vamos com tudo!');
  });
  it('elogio do soco', () => {
    expect(randomPunchPraise(() => 0)).toBe('Que golpe!');
    expect(randomPunchPraise(() => 0.99)).toBe('Na mosca!');
  });
  it('marco a cada 100 m', () => {
    expect(milestoneCrossed(99.5, 100.2)).toBe(100);
    expect(milestoneCrossed(150, 160)).toBeNull();
    expect(milestoneCrossed(199, 201)).toBe(200);
    expect(milestoneCrossed(0, 5)).toBeNull();
    expect(milestoneCrossed(40, 60, 50)).toBe(50);
  });
});

describe('unlock', () => {
  it('fala um enunciado mudo imediatamente (gesto do usuário) e respeita a voz desligada', () => {
    const s = fakeSynth();
    const v = createVoice(s);
    v.unlock();
    expect(s.spoken).toHaveLength(1);
    expect(s.spoken[0].volume).toBe(0);
    v.toggle();
    v.unlock();
    expect(s.spoken).toHaveLength(1);
  });
  it('sem speechSynthesis não quebra', () => {
    expect(() => createVoice(undefined).unlock()).not.toThrow();
  });
});
