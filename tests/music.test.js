import { describe, it, expect, vi, afterEach } from 'vitest';
import { midiToFreq, scaleNote, barNotes, createMusic } from '../src/audio/music.js';
import { BIOMES } from '../src/biomes/index.js';

const theme = {
  bpm: 120, root: 60, scale: [0, 2, 4, 7, 9], progression: [0, 3],
  bassWave: 'sine', leadWave: 'triangle',
  kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', bass: 'x.x.....x.......',
  arp: 'x.x.x.x.x.x.x.x.',
  melody: '0...2...........4...............',
};

describe('midiToFreq', () => {
  it('lá 440 e oitavas', () => {
    expect(midiToFreq(69)).toBeCloseTo(440);
    expect(midiToFreq(81)).toBeCloseTo(880);
  });
});

describe('scaleNote', () => {
  it('sobe pela escala e passa de oitava', () => {
    expect(scaleNote(theme, 0)).toBe(60);
    expect(scaleNote(theme, 2)).toBe(64);
    expect(scaleNote(theme, 5)).toBe(72);
    expect(scaleNote(theme, 0, -1)).toBe(48);
  });
});

describe('barNotes', () => {
  it('gera bateria, baixo e melodia nos passos marcados', () => {
    const n = barNotes(theme, 0);
    expect(n.filter((x) => x.voice === 'kick').map((x) => x.step)).toEqual([0, 4, 8, 12]);
    expect(n.filter((x) => x.voice === 'hat').map((x) => x.step)).toEqual([2, 6, 10, 14]);
    expect(n.filter((x) => x.voice === 'bass')).toEqual([
      { step: 0, voice: 'bass', midi: 48, len: 2 },
      { step: 2, voice: 'bass', midi: 60, len: 2 },
      { step: 8, voice: 'bass', midi: 48, len: 2 },
    ]);
    expect(n.filter((x) => x.voice === 'lead')).toEqual([
      { step: 0, voice: 'lead', midi: 72, len: 1 },
      { step: 4, voice: 'lead', midi: 76, len: 1 },
    ]);
  });
  it('emite caixa nos passos 4 e 12 no floresta', () => {
    const flo = BIOMES.find((b) => b.id === 'floresta').music;
    const n = barNotes(flo, 0);
    expect(n.filter((x) => x.voice === 'snare').map((x) => x.step)).toEqual([4, 12]);
  });
  it('baixo no 8º ímpar toca uma oitava acima', () => {
    const n = barNotes(theme, 0).filter((x) => x.voice === 'bass');
    expect(n.find((x) => x.step === 2).midi - n.find((x) => x.step === 0).midi).toBe(12);
  });
  it('arpejo cicla acordes +[0,2,4,2] na oitava 2', () => {
    const n = barNotes(theme, 1).filter((x) => x.voice === 'arp');
    const chord = theme.progression[1];
    expect(n.map((x) => x.step)).toEqual([0, 2, 4, 6, 8, 10, 12, 14]);
    n.forEach((x) => {
      expect(x.len).toBe(1);
      expect(x.midi).toBe(scaleNote(theme, chord + [0, 2, 4, 2][x.step % 4], 2));
    });
  });
  it('o segundo compasso usa a segunda metade da melodia e o próximo grau da progressão', () => {
    const n = barNotes(theme, 1);
    expect(n.filter((x) => x.voice === 'bass')[0].midi).toBe(scaleNote(theme, 3, -1));
    expect(n.filter((x) => x.voice === 'lead')).toEqual([{ step: 0, voice: 'lead', midi: scaleNote(theme, 7, 1), len: 1 }]);
  });
});

describe('temas dos biomas', () => {
  it.each(BIOMES.map((b) => [b.id, b.music]))('%s tem um tema válido', (_, m) => {
    expect(m.bpm).toBeGreaterThanOrEqual(120);
    expect(m.scale[0]).toBe(0);
    expect(m.progression.length).toBeGreaterThan(0);
    for (const k of ['kick', 'snare', 'hat', 'bass', 'arp']) expect(m[k]).toMatch(/^[x.]{16}$/);
    expect(m.melody).toMatch(/^[0-7.]{32}$/);
    expect(['sine', 'square', 'triangle', 'sawtooth']).toContain(m.bassWave);
    expect(['sine', 'square', 'triangle', 'sawtooth']).toContain(m.leadWave);
  });
  it('cada bioma tem um tema diferente', () => {
    expect(Object.fromEntries(BIOMES.map((b) => [b.id, b.music.bpm]))).toEqual({ floresta: 128, canion: 136, caverna: 120, templo: 126 });
    expect(new Set(BIOMES.map((b) => b.music.bpm)).size).toBe(BIOMES.length);
  });
});

describe('createMusic sem áudio liberado', () => {
  it('não quebra quando ainda não há AudioContext', () => {
    const m = createMusic(() => null);
    expect(() => { m.play(theme); m.setTempo(1.2); m.stop(); }).not.toThrow();
    expect(m.toggleMute()).toBe(true);
    expect(m.toggleMute()).toBe(false);
  });
  it('duck sem contexto não quebra', () => {
    const m = createMusic(() => null);
    expect(() => { m.play(theme); m.duck(); }).not.toThrow();
  });
});

function fakeCtx() {
  const calls = [];
  const param = () => ({
    value: 0,
    cancelScheduledValues: (t) => calls.push(['cancel', t]),
    setValueAtTime: (v, t) => calls.push(['set', v, t]),
    linearRampToValueAtTime: (v, t) => calls.push(['ramp', v, t]),
    exponentialRampToValueAtTime: () => {},
  });
  const node = () => ({ connect: (n) => n ?? {}, start() {}, stop() {}, gain: param(), frequency: param(), Q: param(),
    threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() });
  const ctx = {
    currentTime: 0, sampleRate: 1000, destination: {}, nodes: 0,
    createGain: () => { ctx.nodes++; const n = node(); if (!ctx.master) { ctx.master = n; calls.length = 0; } return n; },
    createDynamicsCompressor: node, createOscillator: () => { ctx.nodes++; return node(); },
    createBufferSource: () => { ctx.nodes++; return node(); }, createBiquadFilter: node,
    createBuffer: () => ({ getChannelData: () => new Float32Array(100) }),
  };
  return { ctx, calls };
}

describe('duck / mute / stall com AudioContext falso', () => {
  afterEach(() => vi.useRealTimers());

  it('duck mudo é no-op', () => {
    const { ctx, calls } = fakeCtx();
    const m = createMusic(() => ctx);
    m.play(theme);
    m.toggleMute();
    calls.length = 0;
    m.duck();
    expect(calls).toEqual([]);
  });
  it('duck cancela, fixa o valor e faz rampas', () => {
    const { ctx, calls } = fakeCtx();
    const m = createMusic(() => ctx);
    m.play(theme);
    calls.length = 0;
    m.duck();
    expect(calls.map((c) => c[0])).toEqual(['cancel', 'set', 'ramp', 'set', 'ramp']);
  });
  it('mute após duck cancela a automação e termina em 0', () => {
    const { ctx, calls } = fakeCtx();
    const m = createMusic(() => ctx);
    m.play(theme);
    m.duck();
    calls.length = 0;
    expect(m.toggleMute()).toBe(true);
    expect(calls).toEqual([['cancel', 0], ['set', 0, 0]]);
  });
  it('depois de travar, o agendador não toca notas de passos passados', () => {
    vi.useFakeTimers();
    const { ctx } = fakeCtx();
    const m = createMusic(() => ctx);
    m.play(theme);
    ctx.currentTime = 100;
    ctx.nodes = 0;
    vi.advanceTimersByTime(30);
    // somente ~1 janela de lookahead (0.12s a 120bpm = ~1 passo), nunca ~200 passos perdidos
    expect(ctx.nodes).toBeLessThan(30);
    expect(ctx.nodes).toBeGreaterThan(0);
  });
});
