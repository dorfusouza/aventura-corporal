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
