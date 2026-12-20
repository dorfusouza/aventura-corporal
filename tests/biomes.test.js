import { describe, it, expect } from 'vitest';
import { BIOMES, biomeAt } from '../src/biomes/index.js';
import { OBSTACLE_SHAPES, PROP_KINDS, buildObstacle, buildProp, buildMarker } from '../src/world/obstacles.js';
import { COMMAND_COLORS } from '../src/config.js';
import { mulberry32 } from '../src/game/spawner.js';

describe('biomas', () => {
  it('há 4 biomas na ordem da expedição e biomeAt é cíclico', () => {
    expect(BIOMES.map((b) => b.id)).toEqual(['floresta', 'canion', 'caverna', 'templo']);
    expect(biomeAt(4).id).toBe('floresta');
    expect(biomeAt(6).id).toBe('caverna');
  });
  it.each(BIOMES.map((b) => [b.id, b]))('%s tem dados completos e formas conhecidas', (_, b) => {
    for (const k of ['name', 'sky', 'ground', 'path', 'line']) expect(b[k]).toBeTruthy();
    expect(b.fog.far).toBeGreaterThan(b.fog.near);
    expect(b.props.length).toBeGreaterThan(0);
    for (const p of b.props) expect(PROP_KINDS[p.kind]).toBeTypeOf('function');
    for (const type of ['jump', 'duck', 'lane', 'punch']) {
      expect(OBSTACLE_SHAPES[b.obstacles[type].shape]).toBeTypeOf('function');
    }
  });
  it.each(BIOMES.map((b) => [b.id, b]))('%s constrói os 4 obstáculos e os objetos de cenário', (_, b) => {
    for (const type of ['jump', 'duck', 'lane', 'punch']) {
      const g = buildObstacle({ id: 7, type, at: 50, blocked: [0, 1] }, b);
      expect(g.userData.id).toBe(7);
      expect(g.children.length).toBeGreaterThan(0);
    }
    const rng = mulberry32(1);
    for (const p of b.props) expect(buildProp(p.kind, p.color, rng)).toBeTruthy();
  });
  it('obstáculo de faixa só ocupa as faixas bloqueadas', () => {
    const g = buildObstacle({ id: 1, type: 'lane', at: 10, blocked: [-1] }, BIOMES[0]);
    expect(g.getObjectByName('body').children.length).toBe(1);
  });
});

describe('aro de comando', () => {
  it('cores fixas por comando', () => {
    expect(COMMAND_COLORS).toEqual({ jump: '#ffd34d', duck: '#4da6ff', lane: '#ff4d6d', punch: '#ff9a3c' });
  });
  it('faixa: um aro por faixa bloqueada, na cor vermelha', () => {
    const m = buildMarker({ type: 'lane', blocked: [-1, 1] });
    expect(m.children).toHaveLength(2);
    expect(m.children[0].material.color.getHexString()).toBe('ff4d6d');
  });
  it('outros comandos: aro nas 3 faixas', () => {
    expect(buildMarker({ type: 'jump', blocked: [] }).children).toHaveLength(3);
  });
  it('buildObstacle inclui o marcador', () => {
    const g = buildObstacle({ id: 3, type: 'duck', at: 10, blocked: [] }, BIOMES[0]);
    expect(g.getObjectByName('marker')).toBeTruthy();
  });
});

