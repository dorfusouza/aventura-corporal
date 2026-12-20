import { describe, it, expect } from 'vitest';
import { midiToFreq, scaleNote, barNotes, createMusic } from '../src/audio/music.js';
import { BIOMES } from '../src/biomes/index.js';

const theme = {
  bpm: 120, root: 60, scale: [0, 2, 4, 7, 9], progression: [0, 3],
  bassWave: 'sine', leadWave: 'triangle',
  kick: 'x...x...x...x...', hat: '..x...x...x...x.', bass: 'x.......x.......',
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
      { step: 8, voice: 'bass', midi: 48, len: 2 },
    ]);
    expect(n.filter((x) => x.voice === 'lead')).toEqual([
      { step: 0, voice: 'lead', midi: 72, len: 1 },
      { step: 4, voice: 'lead', midi: 76, len: 1 },
    ]);
  });
  it('o segundo compasso usa a segunda metade da melodia e o próximo grau da progressão', () => {
    const n = barNotes(theme, 1);
    expect(n.filter((x) => x.voice === 'bass')[0].midi).toBe(scaleNote(theme, 3, -1));
    expect(n.filter((x) => x.voice === 'lead')).toEqual([{ step: 0, voice: 'lead', midi: scaleNote(theme, 7, 1), len: 1 }]);
  });
});

describe('temas dos biomas', () => {
  it.each(BIOMES.map((b) => [b.id, b.music]))('%s tem um tema válido', (_, m) => {
    expect(m.bpm).toBeGreaterThan(60);
    expect(m.scale[0]).toBe(0);
    expect(m.progression.length).toBeGreaterThan(0);
    for (const k of ['kick', 'hat', 'bass']) expect(m[k]).toMatch(/^[x.]{16}$/);
    expect(m.melody).toMatch(/^[0-7.]{32}$/);
    expect(['sine', 'square', 'triangle', 'sawtooth']).toContain(m.bassWave);
    expect(['sine', 'square', 'triangle', 'sawtooth']).toContain(m.leadWave);
  });
  it('cada bioma tem um tema diferente', () => {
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
});
