import { describe, it, expect } from 'vitest';
import { createGestureDetector, angleDeg } from '../src/pose/gestures.js';
import { neutralPose, move, hidden, calibrated, ALL, UPPER } from './helpers/pose.js';

const N = neutralPose();

describe('calibração', () => {
  it('falha com menos de 5 quadros visíveis', () => {
    const d = createGestureDetector();
    d.addCalibrationFrame(N);
    d.addCalibrationFrame(hidden());
    expect(d.finishCalibration()).toBe(false);
    expect(d.calibrated).toBe(false);
  });
  it('fica calibrado com quadros suficientes', () => {
    expect(calibrated(createGestureDetector).calibrated).toBe(true);
  });
  it('update sem calibração lança erro', () => {
    expect(() => createGestureDetector().update(N, 0)).toThrow();
  });
});

describe('angleDeg', () => {
  it('mede 90° e 180°', () => {
    expect(angleDeg({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 })).toBeCloseTo(90);
    expect(angleDeg({ x: -1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(180);
  });
});

describe('pulo', () => {
  it('dispara uma vez por pulo e respeita o intervalo mínimo', () => {
    const d = calibrated(createGestureDetector);
    const up = move(N, ALL, { dy: -0.05 });
    expect(d.update(N, 0).jump).toBe(false);
    expect(d.update(up, 33).jump).toBe(true);
    expect(d.update(up, 66).jump).toBe(false);
    d.update(N, 100);
    expect(d.update(up, 200).jump).toBe(false); // 167 ms < 600 ms
    d.update(N, 400);
    expect(d.update(up, 700).jump).toBe(true);
  });
  it('erguer só o tronco não é pulo', () => {
    const d = calibrated(createGestureDetector);
    d.update(N, 0);
    expect(d.update(move(N, [...UPPER, 23, 24], { dy: -0.05 }), 33).jump).toBe(false);
  });
});

describe('agacho', () => {
  it('cabeça e quadril abaixados = agachado', () => {
    const d = calibrated(createGestureDetector);
    d.update(N, 0);
    expect(d.update(move(N, [...UPPER, 23, 24], { dy: 0.08 }), 33).ducking).toBe(true);
    expect(d.update(N, 66).ducking).toBe(false);
  });
  it('inclinar o tronco não é agacho', () => {
    const d = calibrated(createGestureDetector);
    d.update(N, 0);
    const lean = d.update(move(N, UPPER, { dy: 0.1 }), 33);
    expect(lean.ducking).toBe(false);
    expect(lean.jump).toBe(false);
  });
});

describe('faixa (imagem espelhada)', () => {
  it('troca de faixa com histerese', () => {
    const d = calibrated(createGestureDetector);
    expect(d.update(N, 0).lane).toBe(0);
    // x da imagem diminui = jogador foi para a própria direita
    expect(d.update(move(N, ALL, { dx: -0.07 }), 33).lane).toBe(1);
    expect(d.update(move(N, ALL, { dx: -0.05 }), 66).lane).toBe(1); // 0,5 > 0,45: mantém
    expect(d.update(move(N, ALL, { dx: -0.04 }), 99).lane).toBe(0);
    expect(d.update(move(N, ALL, { dx: 0.07 }), 132).lane).toBe(-1);
  });
});

describe('visibilidade', () => {
  it('só considera o corpo perdido depois de 300 ms', () => {
    const d = calibrated(createGestureDetector);
    expect(d.update(N, 0).bodyVisible).toBe(true);
    expect(d.update(hidden(), 100).bodyVisible).toBe(true);
    expect(d.update(hidden(), 300).bodyVisible).toBe(true);
    expect(d.update(hidden(), 450).bodyVisible).toBe(false);
    expect(d.update(null, 500).bodyVisible).toBe(false);
    expect(d.update(N, 533).bodyVisible).toBe(true);
  });
  it('mantém a faixa enquanto o corpo some', () => {
    const d = calibrated(createGestureDetector);
    d.update(move(N, ALL, { dx: -0.07 }), 0);
    expect(d.update(hidden(), 500).lane).toBe(1);
  });
});
