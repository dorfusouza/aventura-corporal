import * as THREE from 'three';
import { GAME, COMMAND_COLORS } from '../config.js';

const W = GAME.laneWidth;
const TRACK = W * 3;
const LANES = [-1, 0, 1];

function mesh(geometry, color, glow = false) {
  const material = new THREE.MeshStandardMaterial({
    color,
    flatShading: true,
    roughness: 0.9,
    ...(glow ? { emissive: color, emissiveIntensity: 0.6 } : {}),
  });
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = true;
  return m;
}

function place(obj, x, y, z = 0) {
  obj.position.set(x, y, z);
  return obj;
}

function post(side, color, w, h) {
  return place(mesh(new THREE.BoxGeometry(w, h, w), color), side * (TRACK / 2 + w), h / 2);
}

// Alturas: câmera em pé 1,6 m; agachada ~0,9 m. Obstáculos altos têm a base em ≥1,3 m.
export const OBSTACLE_SHAPES = {
  log: (c) => {
    const m = mesh(new THREE.CylinderGeometry(0.35, 0.4, TRACK, 9), c);
    m.rotation.z = Math.PI / 2;
    return [place(m, 0, 0.38)];
  },
  lowrock: (c) =>
    LANES.map((l) => {
      const m = mesh(new THREE.DodecahedronGeometry(0.7), c);
      m.scale.set(1.3, 0.55, 1);
      return place(m, l * W, 0.35);
    }),
  beam: (c) => [
    place(mesh(new THREE.BoxGeometry(TRACK + 1.2, 0.45, 0.5), c), 0, 1.55),
    post(-1, c, 0.4, 1.8),
    post(1, c, 0.4, 1.8),
  ],
  arch: (c) => [
    place(mesh(new THREE.BoxGeometry(TRACK + 2, 0.8, 0.9), c), 0, 1.75),
    post(-1, c, 0.8, 2.2),
    post(1, c, 0.8, 2.2),
  ],
  boulder: (c, o) => o.blocked.map((l) => place(mesh(new THREE.IcosahedronGeometry(1.0, 0), c), l * W, 1.0)),
  pillar: (c, o) =>
    o.blocked.map((l) => place(mesh(new THREE.CylinderGeometry(0.75, 0.85, 3.2, 8), c), l * W, 1.6)),
  crate: (c) => LANES.map((l) => place(mesh(new THREE.BoxGeometry(1.5, 1.5, 0.6), c), l * W, 1.2)),
  crystal: (c) =>
    LANES.map((l) => {
      const m = mesh(new THREE.OctahedronGeometry(0.9), c, true);
      m.scale.set(0.8, 1.4, 0.5);
      return place(m, l * W, 1.3);
    }),
};

export const PROP_KINDS = {
  pine: (c, rng) => {
    const g = new THREE.Group();
    const h = 3 + rng() * 3;
    g.add(place(mesh(new THREE.CylinderGeometry(0.2, 0.3, 1.2, 6), '#5b3a1c'), 0, 0.6));
    g.add(place(mesh(new THREE.ConeGeometry(1.2 + rng(), h, 7), c), 0, 1.2 + h / 2));
    return g;
  },
  rock: (c, rng) => {
    const s = 0.6 + rng() * 1.6;
    const m = mesh(new THREE.DodecahedronGeometry(s), c);
    m.scale.y = 0.6 + rng() * 0.5;
    m.rotation.y = rng() * Math.PI * 2;
    return place(m, 0, s * 0.4);
  },
  cactus: (c, rng) => {
    const g = new THREE.Group();
    const h = 2 + rng() * 2;
    g.add(place(mesh(new THREE.CylinderGeometry(0.3, 0.35, h, 7), c), 0, h / 2));
    const arm = mesh(new THREE.CylinderGeometry(0.18, 0.18, 1, 6), c);
    g.add(place(arm, 0.45, h * 0.6));
    return g;
  },
  crystal: (c, rng) => {
    const h = 1 + rng() * 3;
    const m = mesh(new THREE.OctahedronGeometry(0.6), c, true);
    m.scale.set(0.6, h, 0.6);
    m.rotation.z = (rng() - 0.5) * 0.5;
    return place(m, 0, h * 0.5);
  },
  column: (c, rng) => {
    const g = new THREE.Group();
    const h = 4 + rng() * 3;
    g.add(place(mesh(new THREE.CylinderGeometry(0.6, 0.7, h, 10), c), 0, h / 2));
    g.add(place(mesh(new THREE.BoxGeometry(1.8, 0.4, 1.8), c), 0, h + 0.2));
    return g;
  },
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
};

const RING = new THREE.RingGeometry(0.6, 1.05, 40);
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
    toneMapped: false,
  });
  for (const l of lanes) {
    const r = new THREE.Mesh(RING, material);
    r.rotation.x = -Math.PI / 2;
    r.position.set(l * W, 0.05, 1.2);
    r.userData.ring = true;
    g.add(r);
  }
  return g;
}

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
  lowcrystal: (c) =>
    LANES.map((l) => {
      const m = mesh(new THREE.OctahedronGeometry(0.7), c, true);
      m.scale.set(1.6, 0.45, 0.7);
      m.rotation.z = 0.1;
      return place(m, l * W, 0.32);
    }),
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
    a?.has('logStack') ? perLane(LANES, (l) => at(a.make('logStack', { width: 1.8, height: 1.5 }), l * W, 0)) : null,
  vase: (c) => LANES.map((l) => place(vase(c), l * W, 0)),
});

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
  const marker = buildMarker(obstacle);
  group.add(body, marker);
  group.userData.marker = marker;
  group.userData.id = obstacle.id;
  return group;
}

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

export function disposeObject(obj) {
  obj.traverse((n) => {
    if (n.userData.shared) return;
    if (!n.geometry?.userData?.shared) n.geometry?.dispose();
    if (n.material && !n.material.userData?.shared) n.material.dispose();
  });
}
