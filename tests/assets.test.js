import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import * as THREE from 'three';
import { MODELS } from '../src/world/manifest.js';
import { loadModels, createAssetLibrary } from '../src/world/assets.js';
import { disposeObject } from '../src/world/obstacles.js';

function fakeModel(sx, sy, sz, offset = [0, 0, 0]) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), new THREE.MeshStandardMaterial({ color: '#ffffff' }));
  m.position.set(offset[0] + sx / 2, offset[1] + sy / 2, offset[2] + sz / 2);
  g.add(m);
  return g;
}
const size = (o) => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
const box = (o) => new THREE.Box3().setFromObject(o);

describe('manifesto', () => {
  it('todo arquivo do manifesto existe em public/models/kenney e cabe no orçamento', () => {
    let total = 0;
    const files = new Set(Object.values(MODELS));
    expect(files.size).toBeLessThanOrEqual(60);
    for (const f of files) {
      const p = `public/models/kenney/${f}`;
      expect(fs.existsSync(p), p).toBe(true);
      total += fs.statSync(p).size;
    }
    expect(total).toBeLessThanOrEqual(800 * 1024);
    expect(fs.existsSync('public/models/kenney/License.txt')).toBe(true);
  });
});

describe('loadModels', () => {
  it('omite falhas com aviso e mantém o resto', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const loadFn = (url) => (url.endsWith(MODELS.oak) ? Promise.reject(new Error('404')) : Promise.resolve(fakeModel(1, 1, 1)));
    const models = await loadModels(loadFn, '/m/');
    expect(models.has('oak')).toBe(false);
    expect(models.has('pineTall')).toBe(true);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('createAssetLibrary.make', () => {
  const lib = createAssetLibrary(new Map([
    ['tree', fakeModel(0.4, 1.5, 0.4, [-0.3, 0, 0.1])],
    ['log', fakeModel(0.2, 0.2, 0.7)],
  ]));
  it('nome ausente → null; has() reflete o cache', () => {
    expect(lib.make('nada', {})).toBe(null);
    expect(lib.has('tree')).toBe(true);
    expect(lib.has('nada')).toBe(false);
  });
  it('escala pela altura pedida, base em y=0 e centrado em x/z', () => {
    const o = lib.make('tree', { height: 6 });
    const b = box(o);
    expect(b.max.y - b.min.y).toBeCloseTo(6, 5);
    expect(b.min.y).toBeCloseTo(0, 5);
    expect((b.min.x + b.max.x) / 2).toBeCloseTo(0, 5);
    expect((b.min.z + b.max.z) / 2).toBeCloseTo(0, 5);
  });
  it('alignX deita o eixo longo em x antes de escalar pela largura', () => {
    const o = lib.make('log', { alignX: true, width: 7 });
    const s = size(o);
    expect(s.x).toBeCloseTo(7, 5);
    expect(s.x).toBeGreaterThan(s.z);
  });
  it('width + height juntos esticam sem engrossar', () => {
    const o = lib.make('log', { alignX: true, width: 6.6, height: 0.6 });
    const s = size(o);
    expect(s.x).toBeCloseTo(6.6, 5);
    expect(s.y).toBeCloseTo(0.6, 5);
  });
  it('compartilha geometria; tint clona material uma vez por cor; dispose preserva o cache', () => {
    const a = lib.make('tree', { height: 2, tint: '#ff0000' });
    const b = lib.make('tree', { height: 3, tint: '#ff0000' });
    let ma, mb, ga;
    a.traverse((n) => { if (n.isMesh) { ma = n.material; ga = n.geometry; } });
    b.traverse((n) => { if (n.isMesh) mb = n.material; });
    expect(ma).toBe(mb);
    expect(ma.color.getHexString()).toBe('ff0000');
    const spy = vi.spyOn(ga, 'dispose');
    disposeObject(a);
    expect(spy).not.toHaveBeenCalled();
  });
  it('emissive aplica cor emissiva no material clonado', () => {
    const o = lib.make('tree', { emissive: '#00ffff', emissiveIntensity: 1.5 });
    let mat;
    o.traverse((n) => { if (n.isMesh) mat = n.material; });
    expect(mat.emissive.getHexString()).toBe('00ffff');
    expect(mat.emissiveIntensity).toBe(1.5);
  });
});
