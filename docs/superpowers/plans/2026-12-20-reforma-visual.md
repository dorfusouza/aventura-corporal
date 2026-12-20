# Reforma visual — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar o visual geométrico do runner por modelos Kenney (CC0) com atmosfera, aros de comando coloridos, efeitos de velocidade e níveis de qualidade — sem mudar regras, gestos nem áudio.

**Architecture:** Um módulo de assets carrega uma vez os `.glb` do manifesto e entrega instâncias normalizadas (escala por dimensão-alvo, base em y=0, eixo longo alinhável a x, tint, recursos compartilhados que `disposeObject` não descarta). Os biomas descrevem props e obstáculos por dados; `obstacles.js` monta formas a partir da biblioteca, com fallback procedural. `scene.js` ganha céu, terreno, partículas, efeitos e um compositor com bloom; um monitor puro decide o nível de qualidade.

**Tech Stack:** Vite 8 + JS puro, three 0.187 (`three/addons/loaders/GLTFLoader.js`, `three/addons/postprocessing/*`), Vitest 5.

**Spec:** `docs/superpowers/specs/2026-12-20-reforma-visual-design.md`

## Global Constraints

- Regras do jogo (`src/game/*`), gestos (`src/pose/*`), áudio (`src/audio/*`) e teclado não mudam.
- Modelos só do Kenney Nature Kit 2.1 (CC0), em `public/models/kenney/` com `License.txt`; ≤ 60 arquivos, ≤ 800 KB.
- Falha ao carregar qualquer modelo nunca trava o jogo: cai na forma procedural e emite `console.warn`.
- Alturas de obstáculo: pular < 0,8 m de altura; agachar com base ≥ 1,3 m; faixa só em `o.blocked`; soco nas 3 faixas.
- Cores de comando: pular `#ffd34d`, agachar `#4da6ff`, faixa `#ff4d6d`, soco `#ff9a3c`.
- Qualidade: Alta (sombras, bloom, pixelRatio ≤ 1,5, partículas cheias, nuvens) / Leve (sem sombras, sem bloom, pixelRatio 1, metade das partículas, sem nuvens). Auto-rebaixa com FPS médio < 40 por 3 s em `playing`; nunca sobe sozinho. Tecla Q; persistência em `localStorage` com try/catch.
- Textos para o usuário em português do Brasil.
- Commits terminam com o trailer de co-autoria que o ambiente indicar.

## File Structure

| Arquivo | Responsabilidade |
|---|---|
| `scripts/copy-models.mjs` (novo) | Copia do pacote Kenney extraído só os arquivos do manifesto + licença |
| `public/models/kenney/*.glb`, `License.txt` (novos, versionados) | Modelos usados |
| `src/world/manifest.js` (novo) | `MODELS`: nome lógico → arquivo `.glb` |
| `src/world/assets.js` (novo) | `loadModels`, `createAssetLibrary` (make/has), normalização, tint, compartilhamento |
| `src/world/obstacles.js` | Formas: novas baseadas em modelo + procedurais existentes como fallback; aro de comando; `disposeObject` respeita `shared` |
| `src/world/burst.js` (novo) | Animação de quebra do soco |
| `src/world/sky.js` (novo) | Domo de céu em degradê com sol, nuvens |
| `src/world/terrain.js` (novo) | Ruído determinístico, chão com relevo e cores, morros, textura de trilha |
| `src/world/particles.js` (novo) | Partículas por bioma |
| `src/world/quality.js` (novo) | `QUALITY` presets e `createQualityMonitor` (puro) |
| `src/world/scene.js` | Integra tudo: assets, sky, terrain, particles, efeitos, bloom, qualidade |
| `src/biomes/*.js` | Dados novos: `skyTop`, `skyHorizon`, `sun`, `clouds`, `particles`, `trail`, props/obstáculos por modelo |
| `src/config.js` | `COMMAND_COLORS` |
| `src/ui/hud.js`, `src/style.css` | Cor do anel de comando |
| `src/main.js`, `index.html` | Pré-carga, botões habilitados quando pronto, tecla Q, créditos, miss → shake |
| `tests/assets.test.js`, `tests/quality.test.js`, `tests/terrain.test.js` (novos); `tests/biomes.test.js`, `tests/hud.test.js` | Testes |

---

### Task 1: Pipeline de modelos (manifesto, cópia, biblioteca)

**Files:**
- Create: `scripts/copy-models.mjs`, `src/world/manifest.js`, `src/world/assets.js`, `tests/assets.test.js`, `public/models/kenney/*` (gerados pelo script)
- Modify: `src/world/obstacles.js` (só `disposeObject`), `package.json` (script `models`)

**Interfaces:**
- Produces:
  - `MODELS: Record<string, string>` (nome lógico → arquivo)
  - `loadModels(loadFn: (url) => Promise<THREE.Object3D>, base = '/models/kenney/') → Promise<Map<string, THREE.Object3D>>` — falhas omitidas com `console.warn`
  - `createAssetLibrary(models: Map) → { has(name): boolean, make(name, opts): THREE.Group | null }`
    - `opts`: `{ height?, width?, depth?, alignX?: boolean, tint?: string, emissive?: string, emissiveIntensity?: number }`. Uma só de `height|width|depth` → escala uniforme (padrão: original). **`width` e `height` juntos** → escala não uniforme: x vai para `width`, y e z para `height` (para esticar troncos/blocos na largura da pista sem engrossá-los). `alignX`: gira 90° em y se a dimensão z for maior que x (antes de medir). Resultado: grupo com a base em y=0, centrado em x/z, malhas com `castShadow = receiveShadow = true` e `userData.shared = true` em geometrias/materiais vindos do cache.
  - `disposeObject(obj)` ignora nós com `userData.shared`.

- [ ] **Step 1: Script de cópia e manifesto**

`src/world/manifest.js`:
```js
// Nome lógico → arquivo do Kenney Nature Kit 2.1 (CC0).
export const MODELS = {
  pineTall: 'tree_pineTallA_detailed.glb',
  pineRound: 'tree_pineRoundC.glb',
  oak: 'tree_oak.glb',
  treeDetailed: 'tree_detailed.glb',
  treeDefault: 'tree_default.glb',
  bushLarge: 'plant_bushLarge.glb',
  bushDetailed: 'plant_bushDetailed.glb',
  mushroomRed: 'mushroom_redGroup.glb',
  mushroomTan: 'mushroom_tanGroup.glb',
  flowerYellow: 'flower_yellowB.glb',
  flowerRed: 'flower_redA.glb',
  flowerPurple: 'flower_purpleA.glb',
  stump: 'stump_roundDetailed.glb',
  stumpTall: 'stump_oldTall.glb',
  rockLargeA: 'rock_largeA.glb',
  rockLargeB: 'rock_largeB.glb',
  grassLarge: 'grass_large.glb',
  logLarge: 'log_large.glb',
  log: 'log.glb',
  logStack: 'log_stack.glb',
  cactusTall: 'cactus_tall.glb',
  cactusShort: 'cactus_short.glb',
  stoneTallA: 'stone_tallA.glb',
  stoneTallB: 'stone_tallB.glb',
  stoneTallC: 'stone_tallC.glb',
  stoneTallG: 'stone_tallG.glb',
  stoneLargeC: 'stone_largeC.glb',
  stoneLargeE: 'stone_largeE.glb',
  palmShort: 'tree_palmShort.glb',
  palmTall: 'tree_palmTall.glb',
  cliffLarge: 'cliff_large_stone.glb',
  column: 'statue_column.glb',
  columnDamaged: 'statue_columnDamaged.glb',
  obelisk: 'statue_obelisk.glb',
  statueHead: 'statue_head.glb',
  statueBlock: 'statue_block.glb',
  potSmall: 'pot_small.glb',
};
```

`scripts/copy-models.mjs`:
```js
// Uso: node scripts/copy-models.mjs <pasta "GLTF format" do Kenney Nature Kit> <License.txt>
import fs from 'node:fs';
import path from 'node:path';
import { MODELS } from '../src/world/manifest.js';

const [src, license] = process.argv.slice(2);
if (!src || !license) {
  console.error('Uso: node scripts/copy-models.mjs <pasta GLTF> <License.txt>');
  process.exit(1);
}
const out = path.resolve('public/models/kenney');
fs.mkdirSync(out, { recursive: true });
let total = 0;
for (const file of new Set(Object.values(MODELS))) {
  fs.copyFileSync(path.join(src, file), path.join(out, file));
  total += fs.statSync(path.join(out, file)).size;
}
fs.copyFileSync(license, path.join(out, 'License.txt'));
console.log(`${new Set(Object.values(MODELS)).size} modelos, ${(total / 1024).toFixed(0)} KB`);
```

Run (o controlador informa os caminhos do pacote extraído):
```powershell
node scripts/copy-models.mjs "<GLTF_DIR>" "<LICENSE_TXT>"
```
Expected: `37 modelos, NNN KB` com NNN ≤ 800.

- [ ] **Step 2: Testes da biblioteca (falham)**

`tests/assets.test.js`:
```js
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
```

Run: `npm test -- tests/assets.test.js` → FAIL (módulo inexistente; manifesto falha até o Step 1 rodar).

- [ ] **Step 3: Implementar `src/world/assets.js`**

```js
import * as THREE from 'three';
import { MODELS } from './manifest.js';

export async function loadModels(loadFn, base = '/models/kenney/') {
  const out = new Map();
  await Promise.all(
    Object.entries(MODELS).map(async ([name, file]) => {
      try {
        out.set(name, await loadFn(base + file));
      } catch (err) {
        console.warn(`Modelo não carregou (${file}); usando forma simples.`, err);
      }
    }),
  );
  return out;
}

export function createAssetLibrary(models) {
  const variants = new Map(); // `${name}|${tint}|${emissive}|${intensity}` → Map(material original → material clonado)

  function materialFor(name, mat, opts) {
    if (!opts.tint && !opts.emissive) return mat;
    const key = `${name}|${opts.tint ?? ''}|${opts.emissive ?? ''}|${opts.emissiveIntensity ?? 1}`;
    let byMat = variants.get(key);
    if (!byMat) variants.set(key, (byMat = new Map()));
    let m = byMat.get(mat);
    if (!m) {
      m = mat.clone();
      if (opts.tint) m.color.multiply(new THREE.Color(opts.tint));
      if (opts.emissive) {
        m.emissive = new THREE.Color(opts.emissive);
        m.emissiveIntensity = opts.emissiveIntensity ?? 1;
      }
      m.userData.shared = true;
      byMat.set(mat, m);
    }
    return m;
  }

  return {
    has: (name) => models.has(name),
    make(name, opts = {}) {
      const src = models.get(name);
      if (!src) return null;
      const inner = src.clone(true);
      inner.traverse((n) => {
        n.userData.shared = true;
        if (n.isMesh) {
          n.castShadow = true;
          n.receiveShadow = true;
          n.material = materialFor(name, n.material, opts);
        }
      });
      const pivot = new THREE.Group();
      pivot.add(inner);
      let b = new THREE.Box3().setFromObject(inner);
      let s = b.getSize(new THREE.Vector3());
      if (opts.alignX && s.z > s.x) {
        inner.rotation.y = Math.PI / 2;
        inner.updateMatrixWorld(true);
        b = new THREE.Box3().setFromObject(pivot);
        s = b.getSize(new THREE.Vector3());
      }
      if (opts.width && opts.height) {
        const ky = opts.height / s.y;
        pivot.scale.set(opts.width / s.x, ky, ky);
      } else {
        const k = opts.height ? opts.height / s.y : opts.width ? opts.width / s.x : opts.depth ? opts.depth / s.z : 1;
        pivot.scale.setScalar(k);
      }
      const c = b.getCenter(new THREE.Vector3());
      inner.position.set(-c.x, -b.min.y, -c.z).add(inner.position);
      const group = new THREE.Group();
      group.add(pivot);
      group.userData.model = name;
      return group;
    },
  };
}
```

Nota de implementação: `inner.position` parte de zero (clone do `scene` do glTF); o deslocamento é aplicado no espaço do `pivot` antes da escala, então base e centro ficam corretos após escalar.

- [ ] **Step 4: `disposeObject` respeita recursos compartilhados**

Em `src/world/obstacles.js`, trocar `disposeObject` por:
```js
export function disposeObject(obj) {
  obj.traverse((n) => {
    if (n.userData.shared) return;
    n.geometry?.dispose();
    if (n.material && !n.material.userData?.shared) n.material.dispose();
  });
}
```

- [ ] **Step 5: Script npm e testes**

`package.json` → `"scripts"`: acrescentar `"models": "node scripts/copy-models.mjs"`.

Run: `npm test` → tudo passa (testes antigos + `assets.test.js`). `npm run build` → OK.

- [ ] **Step 6: Commit**

```powershell
git add scripts/copy-models.mjs src/world/manifest.js src/world/assets.js src/world/obstacles.js tests/assets.test.js public/models/kenney package.json
git commit -m "feat: pipeline de modelos Kenney (manifesto, cópia e biblioteca)"
```

---

### Task 2: Cores de comando, aro no chão e anel do HUD

**Files:**
- Modify: `src/config.js`, `src/world/obstacles.js`, `src/ui/hud.js`, `src/style.css`, `tests/biomes.test.js`, `tests/hud.test.js`

**Interfaces:**
- Produces: `COMMAND_COLORS = { jump, duck, lane, punch }` em `config.js`; `buildMarker(obstacle) → THREE.Group` exportado de `obstacles.js`; `buildObstacle` passa a anexar o marcador como filho nomeado `'marker'`; `hud.setCommand(o, progress)` define `--cmd` no elemento.

- [ ] **Step 1: Testes (falham)**

Em `tests/biomes.test.js`, acrescentar:
```js
import { COMMAND_COLORS } from '../src/config.js';
import { buildMarker } from '../src/world/obstacles.js';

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
```

Em `tests/hud.test.js`, acrescentar um caso (seguindo o padrão de DOM já usado nesse arquivo): após `hud.setCommand({ type: 'duck', hint: 0 }, 0.5)`, `document.getElementById('command').style.getPropertyValue('--cmd')` é `'#4da6ff'`.

Run: `npm test -- tests/biomes.test.js tests/hud.test.js` → FAIL.

- [ ] **Step 2: Implementar**

`src/config.js` (fim do arquivo):
```js
export const COMMAND_COLORS = { jump: '#ffd34d', duck: '#4da6ff', lane: '#ff4d6d', punch: '#ff9a3c' };
```

`src/world/obstacles.js` — importar `COMMAND_COLORS` de `../config.js` e acrescentar:
```js
const RING = new THREE.RingGeometry(0.75, 1.0, 32);
RING.userData.shared = true;

export function buildMarker(obstacle) {
  const g = new THREE.Group();
  g.name = 'marker';
  const lanes = obstacle.type === 'lane' ? obstacle.blocked : LANES;
  const material = new THREE.MeshBasicMaterial({
    color: COMMAND_COLORS[obstacle.type],
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  for (const l of lanes) {
    const r = new THREE.Mesh(RING, material);
    r.rotation.x = -Math.PI / 2;
    r.position.set(l * W, 0.04, 1.2);
    r.userData.ring = true;
    g.add(r);
  }
  return g;
}
```
Em `disposeObject`, a geometria `RING` é protegida porque `RING.userData.shared` — ajustar a linha para `if (!n.geometry?.userData?.shared) n.geometry?.dispose();`.
Em `buildObstacle`, as peças passam a ficar num subgrupo `body` e o marcador ao lado:
```js
const body = new THREE.Group();
body.name = 'body';
body.add(...builder(spec.color, obstacle));
group.add(body, buildMarker(obstacle));
```
Em `scene.js` → `sync`, o esconder/mostrar continua no grupo inteiro (`m.visible`). Ajustar o teste antigo `'obstáculo de faixa só ocupa as faixas bloqueadas'` para contar `g.getObjectByName('body').children.length` (= 1).

`src/ui/hud.js` → `setCommand`: importar `COMMAND_COLORS` e, ao mostrar, `el.style.setProperty('--cmd', COMMAND_COLORS[o.type]);`.

`src/style.css`: no gradiente do `#command`, trocar `#ffd34d` por `var(--cmd, #ffd34d)`.

- [ ] **Step 3: Pulsar o aro**

Em `src/world/scene.js` → `sync`, depois de posicionar `m`:
```js
const marker = m.getObjectByName('marker');
if (marker) {
  const pulse = 0.55 + 0.45 * Math.sin(performance.now() / 1000 * Math.PI * 4);
  for (const r of marker.children) r.material.opacity = pulse;
}
```
(Todos os aros do mesmo obstáculo compartilham um material, então basta `marker.children[0].material.opacity = pulse;` — usar essa forma.)

- [ ] **Step 4: Rodar e commitar**

`npm test` e `npm run build` passam.
```powershell
git add src/config.js src/world/obstacles.js src/world/scene.js src/ui/hud.js src/style.css tests/biomes.test.js tests/hud.test.js
git commit -m "feat: aro de comando colorido no chão e no HUD"
```

---

### Task 3: Obstáculos com modelos + quebra do soco

**Files:**
- Modify: `src/world/obstacles.js`, `src/world/scene.js`, `src/biomes/*.js` (só `obstacles`), `tests/biomes.test.js`
- Create: `src/world/burst.js`

**Interfaces:**
- Consumes: `createAssetLibrary` (Task 1), `buildMarker` (Task 2).
- Produces:
  - Biomas: `obstacles[type] = { shape, color, fallback }` — `shape` pode ser de modelo; `fallback` é uma forma procedural existente.
  - `buildObstacle(obstacle, biome, assets = null)`: tenta `shape` (as formas de modelo recebem `(color, obstacle, assets)` e retornam `null` se faltar modelo); se `null`/inexistente, usa `fallback`.
  - `createBurst(group) → { update(dt) → boolean /* true enquanto anima */ }`.
  - `world.setAssets(lib)`.

- [ ] **Step 1: Formas de modelo**

Em `src/world/obstacles.js`, acrescentar (antes de `buildObstacle`) e registrar em `OBSTACLE_SHAPES`:
```js
const at = (obj, x, y = 0, z = 0) => (obj && obj.position.set(x, y, z), obj);
const perLane = (lanes, fn) => {
  const parts = lanes.map(fn);
  return parts.every(Boolean) ? parts : null;
};

function vase(c) {
  const pts = [[0, 0], [0.45, 0.05], [0.6, 0.45], [0.5, 0.9], [0.28, 1.1], [0.35, 1.25], [0.3, 1.3]].map(
    ([x, y]) => new THREE.Vector2(x, y),
  );
  const m = mesh(new THREE.LatheGeometry(pts, 10), c);
  m.scale.setScalar(1.15);
  return m;
}

Object.assign(OBSTACLE_SHAPES, {
  // Pular (altura < 0,8 m)
  kLog: (c, o, a) =>
    a?.has('logLarge') ? [at(a.make('logLarge', { alignX: true, width: TRACK, height: 0.65 }), 0, 0)] : null,
  kStoneLow: (c, o, a) =>
    a?.has('stoneLargeC')
      ? perLane(LANES, (l) => at(a.make('stoneLargeC', { width: 1.9, height: 0.7, tint: c }), l * W))
      : null,
  kBlock: (c, o, a) =>
    a?.has('statueBlock') ? perLane(LANES, (l) => at(a.make('statueBlock', { width: 1.9, height: 0.75 }), l * W)) : null,
  // Agachar (base ≥ 1,3 m). Postes ficam FORA da pista (|x| > TRACK/2 em toda a largura do modelo).
  kLogBeam: (c, o, a) =>
    a?.has('log') && a.has('stumpTall')
      ? [
          at(a.make('log', { alignX: true, width: TRACK + 2.4, height: 0.5 }), 0, 1.45),
          at(a.make('stumpTall', { height: 1.5 }), -(TRACK / 2 + 0.8)),
          at(a.make('stumpTall', { height: 1.5 }), TRACK / 2 + 0.8),
        ]
      : null,
  kStoneArch: (c, o, a) =>
    a?.has('stoneTallA')
      ? [
          place(mesh(new THREE.BoxGeometry(TRACK + 3, 0.7, 1.0), c), 0, 1.75),
          at(a.make('stoneTallA', { width: 1.2, height: 2.2, tint: c }), -(TRACK / 2 + 0.9)),
          at(a.make('stoneTallA', { width: 1.2, height: 2.2, tint: c }), TRACK / 2 + 0.9),
        ]
      : null,
  kStalactites: (c, o, a) =>
    a?.has('stoneTallC')
      ? [-1, -0.5, 0, 0.5, 1].map((l) => {
          const s = a.make('stoneTallC', { height: 1.6, tint: c });
          s.rotation.z = Math.PI; // ponta para baixo; a base fica em y=0 → sobe para 1,4 + 1,6
          return at(s, l * W, 3.0);
        })
      : null,
  kColumnBeam: (c, o, a) =>
    a?.has('column')
      ? [
          place(mesh(new THREE.BoxGeometry(TRACK + 2, 0.6, 0.9), c), 0, 1.75),
          at(a.make('column', { height: 2.1 }), -(TRACK / 2 + 0.7)),
          at(a.make('column', { height: 2.1 }), TRACK / 2 + 0.7),
        ]
      : null,
  // Faixa (só nas bloqueadas)
  // Faixa: largura ≤ 1,8 m para não invadir a faixa vizinha (W = 2,2 m)
  kBoulder: (c, o, a) =>
    a?.has('rockLargeB') ? perLane(o.blocked, (l) => at(a.make('rockLargeB', { width: 1.8, height: 1.6 }), l * W)) : null,
  kStonePillar: (c, o, a) =>
    a?.has('stoneTallB')
      ? perLane(o.blocked, (l) => at(a.make('stoneTallB', { width: 1.6, height: 3.2, tint: c }), l * W))
      : null,
  kColumn: (c, o, a) =>
    a?.has('column') ? perLane(o.blocked, (l) => at(a.make('column', { height: 3.4 }), l * W)) : null,
  // Soco (3 faixas)
  kLogStack: (c, o, a) =>
    a?.has('logStack') ? perLane(LANES, (l) => at(a.make('logStack', { width: 1.8, height: 1.5 }), l * W, 0.2)) : null,
  vase: (c) => LANES.map((l) => place(vase(c), l * W, 0.35)),
});
```
Ajustar a assinatura: `OBSTACLE_SHAPES` procedurais existentes continuam `(c, o)`; o terceiro argumento é ignorado por elas.

Trocar `buildObstacle` por:
```js
export function buildObstacle(obstacle, biome, assets = null) {
  const spec = biome.obstacles[obstacle.type];
  let parts = OBSTACLE_SHAPES[spec.shape]?.(spec.color, obstacle, assets) ?? null;
  if (!parts) {
    const fb = OBSTACLE_SHAPES[spec.fallback ?? spec.shape];
    if (!fb) throw new Error(`Forma de obstáculo desconhecida: ${spec.shape}`);
    parts = fb(spec.color, obstacle, assets);
  }
  const group = new THREE.Group();
  const body = new THREE.Group();
  body.name = 'body';
  body.add(...parts);
  group.add(body, buildMarker(obstacle));
  group.userData.id = obstacle.id;
  return group;
}
```

- [ ] **Step 2: Dados dos biomas (`obstacles`)**

| Bioma | jump | duck | lane | punch |
|---|---|---|---|---|
| floresta | `{ shape: 'kLog', color: '#7a4a24', fallback: 'log' }` | `{ shape: 'kLogBeam', color: '#5b3a1c', fallback: 'beam' }` | `{ shape: 'kBoulder', color: '#8a8a80', fallback: 'boulder' }` | `{ shape: 'kLogStack', color: '#c58a3e', fallback: 'crate' }` |
| canion | `{ shape: 'kStoneLow', color: '#d08a5a', fallback: 'lowrock' }` | `{ shape: 'kStoneArch', color: '#c9774a', fallback: 'arch' }` | `{ shape: 'kStonePillar', color: '#b8643c', fallback: 'pillar' }` | `{ shape: 'vase', color: '#c0643a', fallback: 'crate' }` |
| caverna | `{ shape: 'lowcrystal', color: '#7ef0ff' }` (forma procedural nova, abaixo) | `{ shape: 'kStalactites', color: '#7a68a8', fallback: 'beam' }` | `{ shape: 'kStonePillar', color: '#8a78c0', fallback: 'pillar' }` | `{ shape: 'crystal', color: '#ff6ad5' }` |
| templo | `{ shape: 'kBlock', color: '#b8a888', fallback: 'lowrock' }` | `{ shape: 'kColumnBeam', color: '#cbb994', fallback: 'beam' }` | `{ shape: 'kColumn', color: '#d8c8a0', fallback: 'pillar' }` | `{ shape: 'vase', color: '#b0884a', fallback: 'crate' }` |

Forma nova procedural para a caverna (pular), em `OBSTACLE_SHAPES`:
```js
lowcrystal: (c) =>
  LANES.map((l) => {
    const m = mesh(new THREE.OctahedronGeometry(0.7), c, true);
    m.scale.set(1.6, 0.5, 0.7);
    m.rotation.z = 0.15;
    return place(m, l * W, 0.35);
  }),
```
e caverna jump = `{ shape: 'lowcrystal', color: '#7ef0ff' }`.

Se algum teste de altura/faixa do Step 3 falhar por causa da forma real de um modelo, ajuste o afastamento lateral dos postes ou as dimensões pedidas na forma — nunca o teste — e registre o ajuste no relatório.

- [ ] **Step 3: Testes (alturas e fallback)**

Em `tests/biomes.test.js`:
```js
import { createAssetLibrary } from '../src/world/assets.js';
import { MODELS } from '../src/world/manifest.js';
import * as THREE from 'three';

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
const bodyBox = (g) => new THREE.Box3().setFromObject(g.getObjectByName('body'));

describe.each([['com modelos', fakeLib()], ['sem modelos (fallback)', createAssetLibrary(new Map())]])('obstáculos %s', (_, lib) => {
  it.each(BIOMES.map((b) => [b.id, b]))('%s respeita as alturas', (_, b) => {
    const jump = bodyBox(buildObstacle({ id: 1, type: 'jump', at: 0, blocked: [] }, b, lib));
    expect(jump.max.y).toBeLessThan(0.8);
    const duck = buildObstacle({ id: 2, type: 'duck', at: 0, blocked: [] }, b, lib);
    // o que cruza a pista (|x| < TRACK/2) começa em ≥ 1,3 m
    const track = (2.2 * 3) / 2;
    duck.getObjectByName('body').updateMatrixWorld(true);
    duck.getObjectByName('body').traverse((n) => {
      if (!n.isMesh) return;
      const bb = new THREE.Box3().setFromObject(n);
      if (bb.min.x < track - 0.01 && bb.max.x > -track + 0.01) expect(bb.min.y).toBeGreaterThanOrEqual(1.3 - 1e-6);
    });
    const lane = buildObstacle({ id: 3, type: 'lane', at: 0, blocked: [1] }, b, lib).getObjectByName('body');
    expect(new THREE.Box3().setFromObject(lane).min.x).toBeGreaterThan(0);
  });
});
```
Run: `npm test -- tests/biomes.test.js` → deve passar depois dos Steps 1–2. Se a altura de pular de algum modelo estourar 0,8 m, reduzir a `height` pedida na forma (não mexer no teste).

- [ ] **Step 4: Quebra do soco (`src/world/burst.js`)**

```js
const DURATION = 0.5;

export function createBurst(group) {
  const body = group.getObjectByName('body') ?? group;
  const marker = group.getObjectByName('marker');
  if (marker) marker.visible = false;
  const pieces = body.children.map((p, i) => ({
    p,
    v: { x: (p.position.x || (i - 1)) * 1.5 + (Math.random() - 0.5), y: 4 + Math.random() * 2, z: 2 + Math.random() * 2 },
    spin: (Math.random() - 0.5) * 10,
    s0: p.scale.clone(),
  }));
  let t = 0;
  return {
    update(dt) {
      t += dt;
      const k = Math.min(1, t / DURATION);
      for (const q of pieces) {
        q.v.y -= 12 * dt;
        q.p.position.x += q.v.x * dt;
        q.p.position.y += q.v.y * dt;
        q.p.position.z += q.v.z * dt;
        q.p.rotation.x += q.spin * dt;
        q.p.scale.copy(q.s0).multiplyScalar(1 - k * 0.9);
      }
      return t < DURATION;
    },
  };
}
```

- [ ] **Step 5: Integrar em `scene.js`**

- `let assets = null;` e método público `setAssets(lib) { assets = lib; }`.
- `buildObstacle(o, biomeAt(...), assets)`.
- `const bursts = new Map(); // id → burst`.
- Em `sync`, no lugar da linha de visibilidade:
```js
if (o.type === 'punch' && o.result === 'hit') {
  if (!bursts.has(o.id)) bursts.set(o.id, createBurst(m));
} else {
  m.visible = !(o.result === 'miss' || o.result === 'shielded');
}
```
e, depois do laço de obstáculos:
```js
for (const [id, b] of bursts) {
  if (!b.update(dt)) {
    bursts.delete(id);
    const m = meshes.get(id);
    if (m) m.visible = false;
  }
}
```
- No laço que remove meshes mortos, também `bursts.delete(id)`. Em `clearObstacles`, `bursts.clear()`.

- [ ] **Step 6: Rodar e commitar**

`npm test`, `npm run build` passam.
```powershell
git add src/world/obstacles.js src/world/burst.js src/world/scene.js src/biomes tests/biomes.test.js
git commit -m "feat: obstáculos com modelos Kenney e quebra do soco"
```

---

### Task 4: Props por modelo (cenário de cada bioma) + pré-carga

**Files:**
- Modify: `src/biomes/*.js` (só `props`), `src/world/obstacles.js` (`buildProp`), `src/world/scene.js` (`rebuildProps`), `src/main.js`, `index.html`, `tests/biomes.test.js`

**Interfaces:**
- Produces:
  - Prop de modelo: `{ model, weight, scale: [min, max] /* altura em m */, tint?, emissive?, far?: boolean, ceiling?: boolean }`; prop procedural continua `{ kind, color, weight }`.
  - `buildProp(spec, rng, assets) → Object3D` (nova assinatura): modelo via `assets.make(spec.model, { height: lerp(scale), tint, emissive })` com rotação y aleatória; se faltar o modelo, `PROP_KINDS.rock(spec.tint ?? '#7d7d74', rng)`.
  - Novos `PROP_KINDS`: `crystalCluster(c, rng)` (3–5 octaedros emissivos, alturas 0,8–3 m, inclinações aleatórias) e `torch(c, rng)` (poste 1,8 m + chama `IcosahedronGeometry(0.18)` emissiva `#ffb347`, `userData.flame = true`).

- [ ] **Step 1: Dados dos props**

floresta:
```js
props: [
  { model: 'pineTall', weight: 0.22, scale: [6, 10] },
  { model: 'pineRound', weight: 0.12, scale: [4, 7] },
  { model: 'oak', weight: 0.1, scale: [4, 6] },
  { model: 'treeDetailed', weight: 0.08, scale: [4, 6] },
  { model: 'treeDefault', weight: 0.06, scale: [3.5, 5] },
  { model: 'bushLarge', weight: 0.08, scale: [1.2, 2] },
  { model: 'bushDetailed', weight: 0.06, scale: [1, 1.6] },
  { model: 'mushroomRed', weight: 0.05, scale: [0.6, 1.2] },
  { model: 'flowerYellow', weight: 0.05, scale: [0.4, 0.7] },
  { model: 'flowerRed', weight: 0.05, scale: [0.4, 0.7] },
  { model: 'flowerPurple', weight: 0.04, scale: [0.4, 0.7] },
  { model: 'stump', weight: 0.03, scale: [0.6, 1] },
  { model: 'rockLargeA', weight: 0.03, scale: [0.8, 1.8] },
  { model: 'grassLarge', weight: 0.03, scale: [0.5, 0.9] },
],
```
canion:
```js
props: [
  { model: 'cactusTall', weight: 0.22, scale: [2.5, 4.5] },
  { model: 'cactusShort', weight: 0.14, scale: [1.2, 2.2] },
  { model: 'stoneTallA', weight: 0.14, scale: [4, 9], tint: '#e09a6a' },
  { model: 'stoneTallG', weight: 0.12, scale: [3, 7], tint: '#d0845a' },
  { model: 'stoneLargeE', weight: 0.1, scale: [1, 2.5], tint: '#e0a070' },
  { model: 'palmShort', weight: 0.06, scale: [3, 5] },
  { model: 'cliffLarge', weight: 0.22, scale: [12, 20], tint: '#c9774a', far: true },
],
```
caverna:
```js
props: [
  { kind: 'crystalCluster', color: '#5ee0ff', weight: 0.3 },
  { kind: 'crystalCluster', color: '#ff6ad5', weight: 0.12 },
  { model: 'stoneTallA', weight: 0.16, scale: [3, 7], tint: '#7a68a8' },
  { model: 'stoneTallG', weight: 0.12, scale: [2, 5], tint: '#6a5a98' },
  { model: 'mushroomTan', weight: 0.1, scale: [0.6, 1.4], tint: '#9ff', emissive: '#2ad4ff', emissiveIntensity: 0.8 },
  { model: 'stoneTallC', weight: 0.2, scale: [2, 4], tint: '#5a4a80', ceiling: true },
],
```
templo:
```js
props: [
  { model: 'column', weight: 0.2, scale: [5, 7] },
  { model: 'columnDamaged', weight: 0.14, scale: [3, 5] },
  { model: 'obelisk', weight: 0.1, scale: [6, 9] },
  { model: 'statueHead', weight: 0.06, scale: [2.5, 4] },
  { model: 'statueBlock', weight: 0.08, scale: [0.8, 1.6] },
  { model: 'potSmall', weight: 0.06, scale: [0.5, 0.9] },
  { model: 'palmTall', weight: 0.14, scale: [5, 8] },
  { kind: 'torch', color: '#6b4a2a', weight: 0.12 },
  { model: 'cliffLarge', weight: 0.1, scale: [10, 16], tint: '#b8a888', far: true },
],
```

- [ ] **Step 2: `buildProp` e `rebuildProps`**

`buildProp(spec, rng, assets)`:
```js
export function buildProp(spec, rng, assets = null) {
  if (spec.kind) {
    const builder = PROP_KINDS[spec.kind];
    if (!builder) throw new Error(`Objeto de cenário desconhecido: ${spec.kind}`);
    return builder(spec.color, rng);
  }
  const [lo, hi] = spec.scale;
  const obj = assets?.make(spec.model, {
    height: lo + rng() * (hi - lo),
    tint: spec.tint,
    emissive: spec.emissive,
    emissiveIntensity: spec.emissiveIntensity,
  });
  if (!obj) return PROP_KINDS.rock(spec.tint ?? '#7d7d74', rng);
  obj.rotation.y = rng() * Math.PI * 2;
  return obj;
}
```
`crystalCluster` e `torch` em `PROP_KINDS`:
```js
crystalCluster: (c, rng) => {
  const g = new THREE.Group();
  const n = 3 + Math.floor(rng() * 3);
  for (let i = 0; i < n; i++) {
    const h = 0.8 + rng() * 2.2;
    const m = mesh(new THREE.OctahedronGeometry(0.4), c, true);
    m.material.emissiveIntensity = 1.2;
    m.scale.set(0.6, h, 0.6);
    m.rotation.set((rng() - 0.5) * 0.7, rng() * Math.PI, (rng() - 0.5) * 0.7);
    g.add(place(m, (rng() - 0.5) * 1.2, h * 0.35, (rng() - 0.5) * 1.2));
  }
  return g;
},
torch: (c) => {
  const g = new THREE.Group();
  g.add(place(mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.8, 6), c), 0, 0.9));
  const flame = mesh(new THREE.IcosahedronGeometry(0.18, 0), '#ffb347', true);
  flame.material.emissiveIntensity = 2;
  flame.userData.flame = true;
  g.add(place(flame, 0, 1.95));
  return g;
},
```
Em `scene.js` → `rebuildProps(biome)`:
```js
const obj = buildProp(spec, rng, assets);
const side = i % 2 === 0 ? 1 : -1;
const near = TRACK / 2 + 2.5 + rng() * 22;
obj.position.x = side * (spec.far ? TRACK / 2 + 25 + rng() * 35 : near);
if (spec.ceiling) {
  obj.rotation.z = Math.PI;
  obj.position.y = 8 + rng() * 2;
  obj.position.x = (rng() - 0.5) * 30;
}
```
(Teto: a base do modelo fica em y=0 → invertido, a ponta aponta para baixo a partir de y=8–10.)
`PROP_COUNT` passa de 70 para 90. `setAssets(lib)` também chama `rebuildProps(currentBiome)` se houver bioma atual (guardar `currentBiome` em `setBiome`).

Tochas reais: em `scene.js`, criar 2 `PointLight('#ffa040', 2, 12)` uma vez; em `placeScenery`, posicioná-las nas 2 tochas visíveis mais próximas à frente (`p.userData.flame` em algum filho; z entre −40 e 0) ou desligá-las (`intensity = 0`) se não houver.

- [ ] **Step 3: Testes**

Em `tests/biomes.test.js`, substituir o laço de props por:
```js
for (const p of b.props) {
  if (p.kind) expect(PROP_KINDS[p.kind]).toBeTypeOf('function');
  else {
    expect(MODELS[p.model], p.model).toBeTruthy();
    expect(p.scale[1]).toBeGreaterThanOrEqual(p.scale[0]);
  }
}
```
e `buildProp(p, rng, fakeLib())` e `buildProp(p, rng, null)` retornam objetos para todo prop. A chamada antiga `buildProp(p.kind, p.color, rng)` no teste `'%s constrói os 4 obstáculos e os objetos de cenário'` vira `buildProp(p, rng, null)`.

- [ ] **Step 4: Pré-carga em `main.js` / `index.html`**

`index.html`: os botões de iniciar (`[data-start]`) recebem `disabled`; abaixo deles `<p id="assets-status" class="help">Carregando cenário…</p>`; na linha de ajuda, acrescentar `· Q qualidade`; acrescentar `<p class="help">Modelos 3D: Kenney.nl (CC0)</p>` no menu.

`src/main.js` (no fim da inicialização, antes de `requestAnimationFrame(frame)`):
```js
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadModels, createAssetLibrary } from './world/assets.js';

const gltf = new GLTFLoader();
loadModels((url) => gltf.loadAsync(url).then((g) => g.scene)).then((models) => {
  world.setAssets(createAssetLibrary(models));
  document.querySelectorAll('[data-start]').forEach((b) => (b.disabled = false));
  $('assets-status').textContent = '';
});
```
(`loadModels` nunca rejeita — falhas viram fallback.)

- [ ] **Step 5: Rodar e commitar**

`npm test`, `npm run build` passam.
```powershell
git add src/biomes src/world/obstacles.js src/world/scene.js src/main.js index.html tests/biomes.test.js
git commit -m "feat: cenário com modelos Kenney por bioma e pré-carga"
```

---

### Task 5: Atmosfera — renderização, céu, terreno, trilha, bloom

**Files:**
- Create: `src/world/sky.js`, `src/world/terrain.js`, `tests/terrain.test.js`
- Modify: `src/world/scene.js`, `src/biomes/*.js` (cores novas), `tests/biomes.test.js`

**Interfaces:**
- Biomas ganham: `skyTop`, `skyHorizon`, `sunColor` (null na caverna), `clouds: boolean`, `trail: 'dirt' | 'sand' | 'stone' | 'tiles'`.
- `createSky() → { object, setBiome(biome), update(dt), setClouds(on) }`
- `noise2(x, z) → number em [-1, 1]` (determinístico), `createTerrain() → { object, setBiome(biome), scroll(distance) }`, `makeTrailTexture(kind, colorHex) → THREE.CanvasTexture`.

Cores por bioma:

| bioma | skyTop | skyHorizon | sunColor | clouds | trail |
|---|---|---|---|---|---|
| floresta | `#3f8fe0` | `#cfeaff` | `#fff2c4` | true | `dirt` |
| canion | `#e2793e` | `#ffd9a0` | `#fff0c0` | true | `sand` |
| caverna | `#0b0718` | `#2a1a45` | `null` | false | `stone` |
| templo | `#5a7fd0` | `#ffe2b0` | `#ffe6a8` | true | `tiles` |

- [ ] **Step 1: Testes do terreno (falham)**

`tests/terrain.test.js`:
```js
import { describe, it, expect } from 'vitest';
import { noise2, makeTrailTexture } from '../src/world/terrain.js';

describe('noise2', () => {
  it('é determinístico e limitado', () => {
    expect(noise2(1.3, 4.2)).toBe(noise2(1.3, 4.2));
    for (let i = 0; i < 200; i++) {
      const v = noise2(i * 0.37, i * 1.91);
      expect(v).toBeGreaterThanOrEqual(-1);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
  it('varia suavemente', () => {
    expect(Math.abs(noise2(5, 5) - noise2(5.01, 5))).toBeLessThan(0.05);
  });
});
```
(`makeTrailTexture` depende de canvas; não testar em Node.)

- [ ] **Step 2: `src/world/terrain.js`**

```js
import * as THREE from 'three';

function hash(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function smooth(t) {
  return t * t * (3 - 2 * t);
}
export function noise2(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = smooth(x - xi), zf = smooth(z - zi);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return (a + (b - a) * xf + (c - a) * zf + (a - b - c + d) * xf * zf) * 2 - 1;
}

const LEN = 400;
const TILE = 40; // o relevo se repete a cada 40 m para rolar sem costura

export function makeTrailTexture(kind, color) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = color;
  g.fillRect(0, 0, 256, 256);
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  if (kind === 'tiles') {
    g.strokeStyle = 'rgba(0,0,0,0.25)';
    g.lineWidth = 3;
    for (let y = 0; y <= 256; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
    for (let y = 0; y < 256; y += 64) for (let x = (y / 64) % 2 ? 32 : 0; x <= 256; x += 64) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 64); g.stroke(); }
  }
  const dots = kind === 'sand' ? 900 : 350;
  for (let i = 0; i < dots; i++) {
    const r = kind === 'sand' ? 1 : 1 + rnd() * 3;
    g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.15)';
    g.beginPath();
    g.arc(rnd() * 256, rnd() * 256, r, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(1, LEN / 6);
  return tex;
}

export function createTerrain(trackWidth) {
  const object = new THREE.Group();
  const geo = new THREE.PlaneGeometry(240, LEN + TILE, 120, (LEN + TILE) / 2);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const groundMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 });
  const ground = new THREE.Mesh(geo, groundMat);
  ground.receiveShadow = true;
  ground.position.z = -LEN / 2 + 20;

  const pathMat = new THREE.MeshStandardMaterial({ roughness: 1 });
  const path = new THREE.Mesh(new THREE.PlaneGeometry(trackWidth + 0.6, LEN), pathMat);
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, 0.02, -LEN / 2 + 20);
  path.receiveShadow = true;

  const hillsMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 1 });
  const hills = new THREE.Group();
  for (let i = 0; i < 14; i++) {
    const h = new THREE.Mesh(new THREE.ConeGeometry(25 + (i % 4) * 8, 18 + (i % 5) * 7, 6), hillsMat);
    h.position.set((i - 6.5) * 34, 6, -230 - (i % 3) * 20);
    hills.add(h);
  }
  object.add(ground, path, hills);

  function shape(biome) {
    const base = new THREE.Color(biome.ground);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const away = Math.max(0, Math.abs(x) - trackWidth / 2 - 1.5);
      const zz = ((z % TILE) + TILE) % TILE;
      const n = noise2(x * 0.08, zz * 0.08);
      pos.setY(i, away > 0 ? Math.min(away * 0.08, 1) * (n * 1.2 + 0.6) * Math.min(away / 6, 3) : 0);
      c.copy(base).offsetHSL(0, 0, n * 0.06);
      colors.set([c.r, c.g, c.b], i * 3);
    }
    pos.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
    geo.computeVertexNormals();
  }

  return {
    object,
    setBiome(biome) {
      shape(biome);
      pathMat.map?.dispose();
      pathMat.map = makeTrailTexture(biome.trail ?? 'dirt', biome.path);
      pathMat.color.set('#ffffff');
      pathMat.needsUpdate = true;
      hillsMat.color.set(biome.ground).offsetHSL(0, -0.1, -0.08);
    },
    scroll(distance) {
      ground.position.z = -LEN / 2 + 20 + (distance % TILE);
      if (pathMat.map) pathMat.map.offset.y = (distance / 6) % 1;
    },
  };
}
```
Observação: o relevo usa `z` módulo `TILE` (40 m) e o chão desloca `distance % TILE`, então rola sem costura. Se a direção da rolagem da trilha ficar invertida no navegador, trocar o sinal de `offset.y` (ajuste visual; registrar no relatório).

- [ ] **Step 3: `src/world/sky.js`**

```js
import * as THREE from 'three';

export function createSky() {
  const uniforms = {
    top: { value: new THREE.Color() },
    horizon: { value: new THREE.Color() },
    sunColor: { value: new THREE.Color() },
    sunDir: { value: new THREE.Vector3(0.3, 0.35, -1).normalize() },
    sunOn: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 sunColor; uniform vec3 sunDir; uniform float sunOn; varying vec3 vDir;
      void main(){ float h = clamp(vDir.y * 1.6 + 0.1, 0.0, 1.0); vec3 col = mix(horizon, top, h);
      float d = max(dot(normalize(vDir), sunDir), 0.0); col += sunOn * sunColor * (pow(d, 900.0) * 1.5 + pow(d, 12.0) * 0.25);
      gl_FragColor = vec4(col, 1.0); }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(280, 32, 16), mat);
  dome.renderOrder = -1;

  const clouds = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({ color: '#ffffff', flatShading: true, roughness: 1, fog: false });
  for (let i = 0; i < 9; i++) {
    const c = new THREE.Group();
    for (let j = 0; j < 4; j++) {
      const s = new THREE.Mesh(new THREE.IcosahedronGeometry(4 + (j % 2) * 2, 0), cloudMat);
      s.position.set(j * 4.5 - 7, (j % 2) * 1.5, (j % 3) - 1);
      s.scale.y = 0.55;
      c.add(s);
    }
    c.position.set((i - 4) * 40 + (i % 2) * 15, 45 + (i % 3) * 8, -160 - (i % 4) * 25);
    clouds.add(c);
  }
  const object = new THREE.Group();
  object.add(dome, clouds);
  let cloudsWanted = true;
  let cloudsBiome = true;

  return {
    object,
    setBiome(b) {
      uniforms.top.value.set(b.skyTop);
      uniforms.horizon.value.set(b.skyHorizon);
      uniforms.sunOn.value = b.sunColor ? 1 : 0;
      if (b.sunColor) uniforms.sunColor.value.set(b.sunColor);
      cloudsBiome = !!b.clouds;
      clouds.visible = cloudsBiome && cloudsWanted;
    },
    setClouds(on) {
      cloudsWanted = on;
      clouds.visible = cloudsBiome && cloudsWanted;
    },
    update(dt) {
      for (const c of clouds.children) {
        c.position.x += dt * 1.5;
        if (c.position.x > 200) c.position.x = -200;
      }
    },
  };
}
```
O domo segue a câmera em x (em `sync`: `sky.object.position.x = camera.position.x`).

- [ ] **Step 4: Integrar em `scene.js`**

- Renderer: `renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;`
- Sol: `sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);` câmera de sombra ortográfica `left/right ±20, top/bottom ±20, near 1, far 80`; posição do sol `(camera.x + 8, 18, 6)`, alvo `(camera.x, 0, -12)` atualizados em `sync` (adicionar `sun.target` à cena).
- Remover `ground`, `path` e o `scene.background` atuais; usar `terrain = createTerrain(TRACK)` e `sky = createSky()`; `setBiome` chama `terrain.setBiome(biome)` e `sky.setBiome(biome)`; `placeScenery(distance)` chama `terrain.scroll(distance)`. As faixas tracejadas continuam.
- `scene.fog = new THREE.Fog(biome.fog.color, biome.fog.near, biome.fog.far)` continua; o domo tem `fog: false`.
- Bloom: 
```js
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.6, 0.4, 0.85);
composer.addPass(bloom);
composer.addPass(new OutputPass());
```
`render()` usa `composer.render()` quando o bloom estiver ligado; `resize()` chama `composer.setSize(w, h)` e `bloom.resolution.set(w / 2, h / 2)`.
- Props e obstáculos de modelo já projetam sombra (Task 1). Props procedurais: `castShadow = true` nos meshes criados por `mesh()`.

- [ ] **Step 5: Dados e teste dos biomas**

Acrescentar `skyTop`, `skyHorizon`, `sunColor`, `clouds`, `trail` (tabela acima) em cada bioma; remover a chave `sky` (a caverna usa `skyTop` no lugar). Em `tests/biomes.test.js`, trocar `'sky'` por `'skyTop', 'skyHorizon'` na lista de campos obrigatórios e exigir `['dirt','sand','stone','tiles']` conter `b.trail`.

- [ ] **Step 6: Rodar e commitar**

`npm test`, `npm run build` passam.
```powershell
git add src/world/sky.js src/world/terrain.js src/world/scene.js src/biomes tests/terrain.test.js tests/biomes.test.js
git commit -m "feat: céu, terreno com relevo, trilha texturizada, sombras e bloom"
```

---

### Task 6: Partículas e sensação de velocidade

**Files:**
- Create: `src/world/particles.js`
- Modify: `src/world/scene.js`, `src/main.js` (evento `miss`), `src/biomes/*.js` (`particles`)

**Interfaces:**
- Biomas: `particles: { kind: 'leaves' | 'dust' | 'fireflies' | 'embers', color, count }` — floresta `{ kind: 'leaves', color: '#7fb34a', count: 220 }`, canion `{ kind: 'dust', color: '#f0c896', count: 260 }`, caverna `{ kind: 'fireflies', color: '#9ff7ff', count: 160 }`, templo `{ kind: 'embers', color: '#ffb347', count: 140 }`.
- `createParticles() → { object, setBiome(biome), setDensity(f /* 0..1 */), update(dt, speed, camX) }`
- `world.shake()`.

- [ ] **Step 1: `src/world/particles.js`**

```js
import * as THREE from 'three';

const MAX = 300;
const BOX = { x: 30, y: 12, z: 60 };

export function createParticles() {
  const pos = new Float32Array(MAX * 3);
  const vel = new Float32Array(MAX * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ size: 0.12, transparent: true, opacity: 0.9, depthWrite: false });
  const object = new THREE.Points(geo, mat);
  object.frustumCulled = false;
  let kind = 'leaves';
  let count = 0;
  let wanted = 0;
  let density = 1;

  function respawn(i, anywhere) {
    pos[i * 3] = (Math.random() - 0.5) * BOX.x;
    pos[i * 3 + 1] = kind === 'embers' ? Math.random() * 2 : anywhere ? Math.random() * BOX.y : BOX.y;
    pos[i * 3 + 2] = -Math.random() * BOX.z;
    const r = () => Math.random() - 0.5;
    if (kind === 'leaves') vel.set([r() * 0.6, -0.6 - Math.random() * 0.6, r() * 0.3], i * 3);
    else if (kind === 'dust') vel.set([2 + Math.random() * 2, r() * 0.2, r() * 0.5], i * 3);
    else if (kind === 'fireflies') vel.set([r() * 0.4, r() * 0.4, r() * 0.4], i * 3);
    else vel.set([r() * 0.3, 0.8 + Math.random() * 0.8, r() * 0.3], i * 3);
  }

  function apply() {
    count = Math.min(MAX, Math.round(wanted * density));
    geo.setDrawRange(0, count);
  }

  return {
    object,
    setBiome(b) {
      const p = b.particles;
      kind = p.kind;
      wanted = p.count;
      mat.color.set(p.color);
      mat.size = kind === 'dust' ? 0.08 : kind === 'leaves' ? 0.16 : 0.12;
      mat.blending = kind === 'fireflies' || kind === 'embers' ? THREE.AdditiveBlending : THREE.NormalBlending;
      for (let i = 0; i < MAX; i++) respawn(i, true);
      apply();
      geo.attributes.position.needsUpdate = true;
    },
    setDensity(f) {
      density = f;
      apply();
    },
    update(dt, speed, camX) {
      object.position.x = camX;
      for (let i = 0; i < count; i++) {
        const j = i * 3;
        pos[j] += vel[j] * dt;
        pos[j + 1] += vel[j + 1] * dt;
        pos[j + 2] += (vel[j + 2] + speed) * dt; // o mundo vem em direção à câmera
        if (kind === 'fireflies') pos[j + 1] += Math.sin(performance.now() / 500 + i) * 0.005;
        if (pos[j + 1] < 0 || pos[j + 1] > BOX.y + 1 || pos[j + 2] > 4 || Math.abs(pos[j]) > BOX.x / 2 + 4) respawn(i, false);
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}
```

- [ ] **Step 2: Velocidade e tremor em `scene.js`**

- `particles = createParticles()`; `scene.add(particles.object)`; `setBiome` → `particles.setBiome(biome)`; em `sync` → `particles.update(dt, game.speed, cam.x)`.
- FOV: em `sync`, `const ratio = Math.min(1, game.speed / 9);` → `const fov = 70 + 10 * ratio; if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix(); }` (9 = velocidade base do Hard; o Easy acelera por bioma).
- Linhas de vento: um `THREE.LineSegments` com 40 segmentos curtos (0,6–1,4 m em z) espalhados num anel em volta da câmera (raio 2,5–4 m, só nas laterais e acima: ângulo entre −60° e 240°, excluindo a faixa central inferior), material `LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0 })`, filho da câmera (`scene.add(camera)` e `camera.add(wind)`); em `sync`, cada segmento anda em +z a `game.speed * 3` e volta a z=−20 ao passar de 2; `opacity = 0.35 * Math.max(0, ratio - 0.4) / 0.6`.
- Tremor: `let shakeT = 0;` `shake() { shakeT = 0.3; }`; em `sync`, se `shakeT > 0`: `shakeT -= dt;` somar `(Math.random() - 0.5) * 0.16 * (shakeT / 0.3)` em x e y da câmera.
- `main.js` → `handleEvent`, caso `'miss'`: acrescentar `world.shake();`.

- [ ] **Step 3: Rodar e commitar**

`npm test`, `npm run build` passam.
```powershell
git add src/world/particles.js src/world/scene.js src/main.js src/biomes
git commit -m "feat: partículas por bioma, FOV dinâmico, vento e tremor ao errar"
```

---

### Task 7: Níveis de qualidade (Alta/Leve, automático, tecla Q)

**Files:**
- Create: `src/world/quality.js`, `tests/quality.test.js`
- Modify: `src/world/scene.js`, `src/main.js`

**Interfaces:**
- Produces:
  - `QUALITY = { high: { shadows: true, bloom: true, pixelRatio: 1.5, particles: 1, clouds: true }, low: { shadows: false, bloom: false, pixelRatio: 1, particles: 0.5, clouds: false } }`
  - `createQualityMonitor({ minFps = 40, holdS = 3 } = {}) → { sample(dt) → boolean /* true quando deve rebaixar */, reset() }` — FPS médio numa janela deslizante de 0,5 s; dispara uma vez quando fica abaixo de `minFps` por `holdS` seguidos; `reset()` zera.
  - `loadQuality(storage?) → 'high' | 'low'` (padrão `'high'`), `saveQuality(level, storage?)` — try/catch, igual a `records.js`.
  - `world.setQuality(level)`.

- [ ] **Step 1: Testes (falham)**

`tests/quality.test.js`:
```js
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
```

- [ ] **Step 2: `src/world/quality.js`**

```js
export const QUALITY = {
  high: { shadows: true, bloom: true, pixelRatio: 1.5, particles: 1, clouds: true },
  low: { shadows: false, bloom: false, pixelRatio: 1, particles: 0.5, clouds: false },
};

const KEY = 'aventura-corporal:quality';

export function loadQuality(storage) {
  try {
    const v = (storage ?? globalThis.localStorage).getItem(KEY);
    return v === 'low' ? 'low' : 'high';
  } catch {
    return 'high';
  }
}

export function saveQuality(level, storage) {
  try {
    (storage ?? globalThis.localStorage).setItem(KEY, level);
  } catch {
    /* sem armazenamento: fica só nesta sessão */
  }
}

export function createQualityMonitor({ minFps = 40, holdS = 3 } = {}) {
  let winT = 0, winFrames = 0, lowFor = 0, fired = false;
  return {
    sample(dt) {
      if (fired) return false;
      winT += dt;
      winFrames += 1;
      if (winT < 0.5) return false;
      const fps = winFrames / winT;
      lowFor = fps < minFps ? lowFor + winT : 0;
      winT = 0;
      winFrames = 0;
      if (lowFor >= holdS) {
        fired = true;
        return true;
      }
      return false;
    },
    reset() {
      winT = winFrames = lowFor = 0;
      fired = false;
    },
  };
}
```

- [ ] **Step 3: `world.setQuality(level)` em `scene.js`**

```js
let quality = QUALITY.high;
function setQuality(level) {
  quality = QUALITY[level];
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality.pixelRatio));
  renderer.shadowMap.enabled = quality.shadows;
  sun.castShadow = quality.shadows;
  scene.traverse((n) => { if (n.material) n.material.needsUpdate = true; });
  particles.setDensity(quality.particles);
  sky.setClouds(quality.clouds);
  resize();
}
```
`render()`: `quality.bloom ? composer.render() : renderer.render(scene, camera)`. Exportar `setQuality` no objeto do mundo. Remover o `setPixelRatio` fixo do início (o `main.js` chama `setQuality` na inicialização).

- [ ] **Step 4: `main.js`**

```js
import { createQualityMonitor, loadQuality, saveQuality } from './world/quality.js';

let qualityLevel = loadQuality();
world.setQuality(qualityLevel);
const qualityMonitor = createQualityMonitor();

function setQualityLevel(level, announce) {
  qualityLevel = level;
  world.setQuality(level);
  saveQuality(level);
  if (announce) hud.banner(level === 'high' ? 'Qualidade alta' : 'Qualidade leve');
}
```
- Keydown (depois do filtro `e.repeat`): `if (e.code === 'KeyQ') { setQualityLevel(qualityLevel === 'high' ? 'low' : 'high', true); qualityMonitor.reset(); return; }`
- Em `tickGame(dt)`, no começo: `if (qualityLevel === 'high' && qualityMonitor.sample(dt)) setQualityLevel('low', true);`
- Em `startGame`: `qualityMonitor.reset();`

- [ ] **Step 5: Rodar e commitar**

`npm test`, `npm run build` passam.
```powershell
git add src/world/quality.js src/world/scene.js src/main.js tests/quality.test.js
git commit -m "feat: qualidade alta/leve com rebaixamento automático e tecla Q"
```

---

### Task 8: Verificação visual (controlador)

Sem subagente implementador. O controlador:
1. Sobe o dev server, abre o jogo no navegador embutido com o patch de rAF de depuração, joga pelo teclado no Easy.
2. Para cada bioma (pular direto via `world.setBiome(biomeAt(i))` no console de depuração), tira screenshot em Alta e em Leve; confere: modelos aparecem (não só fallbacks), aros visíveis e coloridos, obstáculos legíveis, sem erros no console, trilha rola na direção certa.
3. Ajustes de escala/cor identificados viram uma tarefa de correção única (subagente) com a lista.
4. Pede ao usuário para jogar no notebook com a webcam e dizer se o visual e o desempenho estão bons.
