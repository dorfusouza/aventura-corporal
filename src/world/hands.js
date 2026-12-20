import * as THREE from 'three';

export const HANDS = { punchS: 0.25, punchPeak: 0.08 };

const BASE = { x: 0.3, y: -0.34, z: -0.6 };
const PUNCH_TO = { x: 0.04, y: -0.16, z: -0.95 };
const SWING_Z = 0.1;
const SWING_Y = 0.03;

export function punchCurve(t) {
  if (!(t > 0) || t >= HANDS.punchS) return 0;
  if (t <= HANDS.punchPeak) return t / HANDS.punchPeak;
  return 1 - (t - HANDS.punchPeak) / (HANDS.punchS - HANDS.punchPeak);
}

export function handPose(side, s) {
  const k = Math.min((s.speed ?? 0) / 6, 1);
  const wave = Math.sin((s.distance ?? 0) * 1.1) * side;
  const duckK = Math.max(-1, Math.min(0, (s.duck ?? 0) / 0.7)); // -1..0
  let x = side * BASE.x * (1 + duckK * 0.25);
  let y = BASE.y + Math.abs(wave) * SWING_Y * k + (s.jumpY ?? 0) * 0.15 + duckK * 0.08 + Math.sin((s.idleT ?? 0) * 2) * 0.008;
  let z = BASE.z + wave * SWING_Z * k;
  let rx = -0.35 + wave * 0.25 * k;
  const rz = -(s.tilt ?? 0) * 0.5;
  if (s.punchSide === side) {
    const p = punchCurve(s.punchT);
    x += (side * PUNCH_TO.x - x) * p;
    y += (PUNCH_TO.y - y) * p;
    z += (PUNCH_TO.z - z) * p;
    rx += (0 - rx) * p;
  }
  return { x, y, z, rx, rz };
}

function buildHand(name) {
  const g = new THREE.Group();
  g.name = name;
  const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, fog: false });
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.42, 7), mat('#3f6b8a'));
  sleeve.rotation.x = Math.PI / 2;
  sleeve.position.z = 0.24;
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.06, 7), mat('#e8892b'));
  cuff.rotation.x = Math.PI / 2;
  cuff.position.z = 0.04;
  const glove = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.13), mat('#7a4a24'));
  glove.position.z = -0.05;
  const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.07), mat('#7a4a24'));
  thumb.position.set(0, 0.06, -0.03);
  g.add(sleeve, cuff, glove, thumb);
  return g;
}

export function createHands() {
  const object = new THREE.Group();
  const right = buildHand('hand-right');
  const left = buildHand('hand-left');
  thumbInward(right, 1);
  thumbInward(left, -1);
  object.add(right, left);
  let punchT = Infinity;
  let punchSide = -1;
  let idleT = 0;

  function thumbInward(hand, side) {
    hand.children[3].position.x = -side * 0.05;
  }

  function apply(hand, side, s) {
    const p = handPose(side, { ...s, idleT, punchT, punchSide });
    hand.position.set(p.x, p.y, p.z);
    hand.rotation.set(p.rx, 0, p.rz);
  }

  return {
    object,
    punch() {
      punchSide = -punchSide;
      punchT = 0;
    },
    update(dt, s) {
      punchT += dt;
      idleT += dt;
      apply(right, 1, s);
      apply(left, -1, s);
    },
  };
}
