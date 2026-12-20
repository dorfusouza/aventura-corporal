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
    const j = i * 3;
    pos[j] = (Math.random() - 0.5) * BOX.x;
    pos[j + 1] = kind === 'embers' ? Math.random() * 2 : anywhere ? Math.random() * BOX.y : BOX.y;
    pos[j + 2] = anywhere ? -Math.random() * BOX.z : -BOX.z + Math.random() * 5;
    if (kind === 'leaves') {
      vel[j] = (Math.random() - 0.5) * 0.6;
      vel[j + 1] = -0.6 - Math.random() * 0.6;
      vel[j + 2] = (Math.random() - 0.5) * 0.3;
    } else if (kind === 'dust') {
      vel[j] = 2 + Math.random() * 2;
      vel[j + 1] = (Math.random() - 0.5) * 0.2;
      vel[j + 2] = (Math.random() - 0.5) * 0.5;
    } else if (kind === 'fireflies') {
      vel[j] = (Math.random() - 0.5) * 0.4;
      vel[j + 1] = (Math.random() - 0.5) * 0.4;
      vel[j + 2] = (Math.random() - 0.5) * 0.4;
    } else {
      vel[j] = (Math.random() - 0.5) * 0.3;
      vel[j + 1] = 0.8 + Math.random() * 0.8;
      vel[j + 2] = (Math.random() - 0.5) * 0.3;
    }
  }

  function apply() {
    const next = Math.min(MAX, Math.round(wanted * density));
    for (let i = count; i < next; i++) respawn(i, true);
    count = next;
    geo.setDrawRange(0, count);
    geo.attributes.position.needsUpdate = true;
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
      const tFire = kind === 'fireflies' ? performance.now() / 500 : 0;
      for (let i = 0; i < count; i++) {
        const j = i * 3;
        pos[j] += vel[j] * dt;
        pos[j + 1] += vel[j + 1] * dt;
        pos[j + 2] += (vel[j + 2] + speed) * dt; // o mundo vem em direção à câmera
        if (kind === 'fireflies') pos[j + 1] += Math.sin(tFire + i) * 0.005;
        if (pos[j + 1] < 0 || pos[j + 1] > BOX.y + 1 || pos[j + 2] > 4 || Math.abs(pos[j]) > BOX.x / 2 + 4) respawn(i, false);
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}
