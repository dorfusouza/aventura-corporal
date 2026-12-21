import { describe, it, expect } from 'vitest';
import { QUALITY, createQualityMonitor, loadQuality, saveQuality } from '../src/world/quality.js';

const run = (m, fps, seconds) => {
  let fired = false;
  for (let t = 0; t < seconds; t += 1 / fps) fired = m.sample(1 / fps) || fired;
  return fired;
};

describe('QUALITY', () => {
  it('presets', () => {
    expect(QUALITY.high).toEqual({ shadows: true, bloom: true, pixelRatio: 1.5, particles: 1, clouds: true });
    expect(QUALITY.low).toEqual({ shadows: false, bloom: false, pixelRatio: 1, particles: 0.5, clouds: false });
  });
});

describe('createQualityMonitor', () => {
  it('não dispara com FPS bom', () => {
    expect(run(createQualityMonitor(), 60, 10)).toBe(false);
  });
  it('não dispara com queda curta', () => {
    const m = createQualityMonitor();
    expect(run(m, 25, 2) || run(m, 60, 2) || run(m, 25, 2)).toBe(false);
  });
  it('dispara após 3 s abaixo de 40 FPS, uma vez só', () => {
    const m = createQualityMonitor();
    expect(run(m, 25, 4)).toBe(true);
    expect(run(m, 25, 4)).toBe(false);
  });
  it('reset permite disparar de novo', () => {
    const m = createQualityMonitor();
    run(m, 25, 4);
    m.reset();
    expect(run(m, 25, 4)).toBe(true);
  });
});

describe('persistência', () => {
  const mem = () => {
    const s = new Map();
    return { getItem: (k) => s.get(k) ?? null, setItem: (k, v) => s.set(k, v) };
  };
  it('padrão high; salva e lê', () => {
    const st = mem();
    expect(loadQuality(st)).toBe('high');
    saveQuality('low', st);
    expect(loadQuality(st)).toBe('low');
  });
  it('storage que lança não quebra', () => {
    const bad = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
    expect(loadQuality(bad)).toBe('high');
    expect(() => saveQuality('low', bad)).not.toThrow();
  });
});

describe('loadQuality com padrão', () => {
  it('sem valor salvo usa o padrão pedido', () => {
    const empty = { getItem: () => null };
    expect(loadQuality(empty, 'low')).toBe('low');
    expect(loadQuality(empty)).toBe('high');
    expect(loadQuality({ getItem: () => 'high' }, 'low')).toBe('high');
    expect(loadQuality({ getItem() { throw new Error('x'); } }, 'low')).toBe('low');
  });
});
