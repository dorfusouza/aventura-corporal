import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { midiToFreq, scaleNote, barNotes, createMusic, trackRate, TRACK_RATE } from '../src/audio/music.js';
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

describe('faixas gravadas', () => {
  function trackCtx() {
    const { ctx, calls } = fakeCtx();
    const sources = [];
    const baseSrc = ctx.createBufferSource;
    ctx.createBufferSource = () => {
      const n = baseSrc();
      n.loop = false;
      n.buffer = null;
      n.playbackRate = { value: 1, setValueAtTime(v) { this.value = v; } };
      n.started = false;
      n.stopped = false;
      n.start = () => { n.started = true; };
      n.stop = () => { n.stopped = true; };
      sources.push(n);
      return n;
    };
    ctx.decodeAudioData = (data) => (data === 'bad' ? Promise.reject(new Error('decode')) : Promise.resolve({ from: data }));
    return { ctx, calls, sources };
  }
  const flush = () => new Promise((r) => setTimeout(r, 0));
  const withTrack = { ...theme, track: 'music/a.mp3' };
  const loops = (sources) => sources.filter((s) => s.loop);
  let warn;
  beforeEach(() => { warn = vi.spyOn(console, 'warn').mockImplementation(() => {}); });
  afterEach(() => warn.mockRestore());

  it('trackRate limita a velocidade da faixa', () => {
    expect(TRACK_RATE).toEqual({ min: 0.95, max: 1.08 });
    expect(trackRate(1.3)).toBe(1.08);
    expect(trackRate(0.8)).toBe(0.95);
    expect(trackRate(1.02)).toBe(1.02);
  });

  it('toca a faixa decodificada em loop e para no stop', async () => {
    const { ctx, sources } = trackCtx();
    const m = createMusic(() => ctx);
    await m.loadTracks(['music/a.mp3'], async (u) => `bytes:${u}`);
    await flush();
    m.play(withTrack);
    expect(loops(sources)).toHaveLength(1);
    expect(loops(sources)[0].buffer).toEqual({ from: 'bytes:music/a.mp3' });
    expect(loops(sources)[0].started).toBe(true);
    expect(m.currentTrack()).toBe('music/a.mp3');
    m.stop();
    expect(loops(sources)[0].stopped).toBe(true);
    expect(m.currentTrack()).toBeNull();
  });

  it('troca para a faixa quando a decodificação termina depois do play', async () => {
    const { ctx, sources } = trackCtx();
    const m = createMusic(() => ctx);
    m.play(withTrack);
    expect(m.currentTrack()).toBeNull(); // ainda na música gerada
    await m.loadTracks(['music/a.mp3'], async () => 'b');
    await flush();
    expect(m.currentTrack()).toBe('music/a.mp3');
    expect(loops(sources)).toHaveLength(1);
    m.stop();
  });

  it('não troca de faixa se o tema já mudou ou a música parou', async () => {
    const { ctx } = trackCtx();
    const m = createMusic(() => ctx);
    m.play(withTrack);
    m.stop();
    await m.loadTracks(['music/a.mp3'], async () => 'b');
    await flush();
    expect(m.currentTrack()).toBeNull();
  });

  it('busca que falha ou decodificação que falha mantém a música gerada', async () => {
    const { ctx, sources } = trackCtx();
    const m = createMusic(() => ctx);
    await m.loadTracks(['music/a.mp3', 'music/b.mp3'], async (u) => {
      if (u === 'music/a.mp3') throw new Error('404');
      return 'bad';
    });
    await flush();
    m.play(withTrack);
    expect(m.currentTrack()).toBeNull();
    m.play({ ...theme, track: 'music/b.mp3' });
    expect(m.currentTrack()).toBeNull();
    expect(loops(sources)).toHaveLength(0);
    expect(warn).toHaveBeenCalledTimes(2);
    m.stop();
  });

  it('sem AudioContext, guarda os bytes e decodifica no primeiro play', async () => {
    const { ctx } = trackCtx();
    let ready = null;
    const m = createMusic(() => ready);
    await m.loadTracks(['music/a.mp3'], async () => 'b');
    ready = ctx;
    m.play(withTrack); // decodifica agora; começa na música gerada
    await flush();
    expect(m.currentTrack()).toBe('music/a.mp3');
    m.stop();
  });

  it('setTempo ajusta a velocidade da faixa dentro do limite', async () => {
    const { ctx, sources } = trackCtx();
    const m = createMusic(() => ctx);
    await m.loadTracks(['music/a.mp3'], async () => 'b');
    await flush();
    m.setTempo(1.02);
    m.play(withTrack);
    const src = loops(sources)[0];
    expect(src.playbackRate.value).toBe(1.02);
    m.setTempo(1.3);
    expect(src.playbackRate.value).toBe(1.08);
    m.setTempo(0.85);
    expect(src.playbackRate.value).toBe(0.95);
    m.stop();
  });

  it('trocar de bioma desliga a faixa anterior e liga a nova', async () => {
    const { ctx, sources } = trackCtx();
    const m = createMusic(() => ctx);
    await m.loadTracks(['music/a.mp3', 'music/b.mp3'], async (u) => u);
    await flush();
    m.play(withTrack);
    m.play({ ...theme, track: 'music/b.mp3' });
    const [a, b] = loops(sources);
    expect(a.stopped).toBe(true);
    expect(b.started).toBe(true);
    expect(m.currentTrack()).toBe('music/b.mp3');
    m.stop();
  });

  it('cada bioma aponta para a sua faixa', () => {
    for (const b of BIOMES) expect(b.music.track).toBe(`music/${b.id}.mp3`);
  });
});
