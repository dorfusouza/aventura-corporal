import { describe, it, expect } from 'vitest';
import { GESTURE, GAME, CALIBRATION_MS, POSE_INTERVAL_MS } from '../src/config.js';

describe('config', () => {
  it('define os dois modos com aviso mínimo menor que o inicial', () => {
    for (const mode of ['easy', 'hard']) {
      const m = GAME.modes[mode];
      expect(m.minWarn).toBeLessThanOrEqual(m.warn);
      expect(m.minGap).toBeLessThanOrEqual(m.gap);
    }
  });
  it('usa os valores de regra da especificação', () => {
    expect(GAME.maxLives).toBe(3);
    expect(GAME.biomeLength).toBe(500);
    expect(GAME.invulnerableS).toBe(2);
    expect(GAME.jumpWindowS).toBe(0.4);
    expect(GAME.modes.easy.warn).toBe(2.0);
    expect(GAME.modes.hard.warn).toBe(1.2);
    expect(GAME.modes.easy.minWarn).toBe(1.4);
    expect(GAME.modes.hard.minWarn).toBe(0.8);
    expect(CALIBRATION_MS).toBe(3000);
    expect(POSE_INTERVAL_MS).toBe(33);
  });
  it('usa os limites iniciais de detecção', () => {
    expect(GESTURE.jumpRise).toBe(0.15);
    expect(GESTURE.duckDrop).toBe(0.3);
    expect(GESTURE.laneOffset).toBe(0.6);
    expect(GESTURE.punchElbowDeg).toBe(150);
  });
});
