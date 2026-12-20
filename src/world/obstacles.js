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
  return new THREE.Mesh(geometry, material);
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
};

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

export function buildObstacle(obstacle, biome) {
  const spec = biome.obstacles[obstacle.type];
  const builder = OBSTACLE_SHAPES[spec.shape];
  if (!builder) throw new Error(`Forma de obstáculo desconhecida: ${spec.shape}`);
  const group = new THREE.Group();
  const body = new THREE.Group();
  body.name = 'body';
  body.add(...builder(spec.color, obstacle));
  group.add(body, buildMarker(obstacle));
  group.userData.id = obstacle.id;
  return group;
}

export function buildProp(kind, color, rng) {
  const builder = PROP_KINDS[kind];
  if (!builder) throw new Error(`Objeto de cenário desconhecido: ${kind}`);
  return builder(color, rng);
}

export function disposeObject(obj) {
  obj.traverse((n) => {
    if (n.userData.shared) return;
    if (!n.geometry?.userData?.shared) n.geometry?.dispose();
    if (n.material && !n.material.userData?.shared) n.material.dispose();
  });
}
