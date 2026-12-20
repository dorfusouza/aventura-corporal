import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createAssetLibrary } from '../src/world/assets.js';
import { MODELS } from '../src/world/manifest.js';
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
    for (const k of ['name', 'skyTop', 'skyHorizon', 'ground', 'path', 'line']) expect(b[k]).toBeTruthy();
    expect(['dirt', 'sand', 'stone', 'tiles']).toContain(b.trail);
    expect(b.fog.far).toBeGreaterThan(b.fog.near);
    expect(b.props.length).toBeGreaterThan(0);
    for (const p of b.props) {
      if (p.kind) expect(PROP_KINDS[p.kind]).toBeTypeOf('function');
      else {
        expect(MODELS[p.model], p.model).toBeTruthy();
        expect(p.scale[1]).toBeGreaterThanOrEqual(p.scale[0]);
      }
    }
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
    const lib = fakeLib();
    for (const p of b.props) {
      expect(buildProp(p, rng, lib)).toBeTruthy();
      expect(buildProp(p, rng, null)).toBeTruthy();
    }
  });
  it('obstáculo de faixa só ocupa as faixas bloqueadas', () => {
    const g = buildObstacle({ id: 1, type: 'lane', at: 10, blocked: [-1] }, BIOMES[0]);
    expect(g.getObjectByName('body').children.length).toBe(1);
  });
});

describe('tocha', () => {
  it('tem uma chama marcada para a luz', () => {
    const g = PROP_KINDS.torch('#6b4a2a');
    expect(g.children.some((c) => c.userData.flame === true)).toBe(true);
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


function fakeLib() {
  const models = new Map();
  for (const name of Object.keys(MODELS)) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 1, 0.8), new THREE.MeshStandardMaterial()));
    g.children[0].position.y = 0.5;
    models.set(name, g);
  }
  return createAssetLibrary(models);
}

async function realLib() {
  const loader = new GLTFLoader();
  const models = new Map();
  for (const [name, file] of Object.entries(MODELS)) {
    const buf = readFileSync(new URL(`../public/models/kenney/${file}`, import.meta.url));
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    const gltf = await new Promise((res, rej) => loader.parse(ab, '', res, rej));
    models.set(name, gltf.scene);
  }
  return createAssetLibrary(models);
}

const bodyBox = (g) => new THREE.Box3().setFromObject(g.getObjectByName('body'));

function heightSuite(lib) {
  it.each(BIOMES.map((b) => [b.id, b]))('%s respeita as alturas', (_, b) => {
    const jump = bodyBox(buildObstacle({ id: 1, type: 'jump', at: 0, blocked: [] }, b, lib));
    expect(jump.max.y).toBeLessThan(0.8);
    const duck = buildObstacle({ id: 2, type: 'duck', at: 0, blocked: [] }, b, lib);
    // o que cruza a pista (|x| < TRACK/2) começa em ≥ 1,3 m
    const track = (2.2 * 3) / 2;
    duck.updateMatrixWorld(true);
    duck.getObjectByName('body').traverse((n) => {
      if (!n.isMesh) return;
      const bb = new THREE.Box3().setFromObject(n);
      if (bb.min.x < track - 0.01 && bb.max.x > -track + 0.01) expect(bb.min.y).toBeGreaterThanOrEqual(1.3 - 1e-6);
    });
    const lane = buildObstacle({ id: 3, type: 'lane', at: 0, blocked: [1] }, b, lib).getObjectByName('body');
    expect(new THREE.Box3().setFromObject(lane).min.x).toBeGreaterThan(0);
  });
}

describe.each([['com modelos', fakeLib()], ['sem modelos (fallback)', createAssetLibrary(new Map())]])('obstáculos %s', (_, lib) => {
  heightSuite(lib);
});

describe('obstáculos com modelos Kenney reais', () => {
  let lib;
  beforeAll(async () => {
    lib = await realLib();
  });
  heightSuite({
    has: (n) => lib.has(n),
    make: (n, o) => lib.make(n, o),
  });
});
