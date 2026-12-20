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

describe('soco', () => {
  const punchFrom = (p) => move(move(p, [15], { dz: -0.05 }), [13], { dz: -0.025 });

  it('punho avançando rápido com braço esticado = soco', () => {
    const d = calibrated(createGestureDetector);
    d.update(N, 0);
    expect(d.update(punchFrom(N), 33).punch).toBe(true);
  });
  it('braço dobrado não conta', () => {
    const d = calibrated(createGestureDetector);
    const bent = move(N, [13], { dx: 0.07, dy: -0.05 });
    d.update(bent, 0);
    expect(d.update(move(bent, [15], { dz: -0.05 }), 33).punch).toBe(false);
  });
  it('respeita o intervalo mínimo entre socos', () => {
    const d = calibrated(createGestureDetector);
    d.update(N, 0);
    expect(d.update(punchFrom(N), 33).punch).toBe(true);
    d.update(N, 66);
    expect(d.update(punchFrom(N), 99).punch).toBe(false);
  });
  it('modo "up": punho acima da cabeça, uma vez por gesto', () => {
    const d = calibrated(createGestureDetector, { punchMode: 'up' });
    const up = move(N, [15], { dy: -0.4 });
    d.update(N, 0);
    expect(d.update(up, 33).punch).toBe(true);
    expect(d.update(up, 66).punch).toBe(false);
    d.update(N, 100);
    expect(d.update(up, 600).punch).toBe(true);
  });
});

describe('corrida', () => {
  const L = move(N, [25], { dy: -0.07 });
  const R = move(N, [26], { dy: -0.07 });

  it('joelhos alternados a cada 400 ms = 2,5 passos/s', () => {
    const d = calibrated(createGestureDetector);
    let t = 0;
    let last;
    d.update(N, t);
    for (const p of [L, N, R, N, L, N, R, N, L, N]) {
      t += 200;
      last = d.update(p, t);
    }
    expect(last.cadence).toBeCloseTo(2.5);
  });
  it('repetir o mesmo joelho conta um passo só', () => {
    const d = calibrated(createGestureDetector);
    let t = 0;
    let last;
    d.update(N, t);
    for (const p of [L, N, L, N, L, N]) {
      t += 200;
      last = d.update(p, t);
    }
    expect(last.cadence).toBeCloseTo(0.5);
  });
  it('a cadência cai a zero quando você para', () => {
    const d = calibrated(createGestureDetector);
    d.update(N, 0);
    d.update(L, 200);
    d.update(N, 400);
    d.update(R, 600);
    expect(d.update(N, 5000).cadence).toBe(0);
  });
});

describe('carência após calibrar', () => {
  it('um quadro sem pontos logo após calibrar ainda conta como visível', () => {
    const d = calibrated(createGestureDetector);
    expect(d.update(null, 100).bodyVisible).toBe(true);
  });
});
