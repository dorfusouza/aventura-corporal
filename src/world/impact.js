import * as THREE from 'three';

export const IMPACT = { ringS: 0.35, sparkS: 0.5, flashS: 0.15 };
const SPARKS = 24;
const LIFE = Math.max(IMPACT.ringS, IMPACT.sparkS);
const FLASH_PEAK = 30;

export function createImpact() {
  const object = new THREE.Group();
  const ringGeo = new THREE.RingGeometry(0.35, 0.5, 32);
  const live = [];
  // Uma única luz fixa: adicionar/remover luzes muda o nº de luzes cena e força recompilar shaders.
  const flash = new THREE.PointLight('#ffffff', 0, 10);
  flash.name = 'impact-flash';
  object.add(flash);

  function spawn(x, y, z) {
    const ring = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: '#ffa53a', transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    );
    ring.name = 'impact-ring';
    ring.position.set(x, y, z);

    const pos = new Float32Array(SPARKS * 3);
    const vel = new Float32Array(SPARKS * 3);
    for (let i = 0; i < SPARKS; i++) {
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      const a = Math.random() * Math.PI * 2;
      const sp = 3 + Math.random() * 4;
      vel[i * 3] = Math.cos(a) * sp;
      vel[i * 3 + 1] = Math.sin(a) * sp + 2;
      vel[i * 3 + 2] = 1 + Math.random() * 3;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const sparks = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: '#ffe066', size: 0.12, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    );
    sparks.name = 'impact-sparks';
    sparks.frustumCulled = false;

    object.add(ring, sparks);
    live.push({ t: 0, ring, sparks, vel });
    flash.position.set(x, y + 0.3, z + 1);
    flash.intensity = FLASH_PEAK;
  }

  function update(dt) {
    for (let i = live.length - 1; i >= 0; i--) {
      const e = live[i];
      e.t += dt;
      const r = Math.min(1, e.t / IMPACT.ringS);
      e.ring.scale.setScalar(1 + r * 5);
      e.ring.material.opacity = 1 - r;
      const s = Math.min(1, e.t / IMPACT.sparkS);
      const p = e.sparks.geometry.attributes.position.array;
      for (let j = 0; j < SPARKS; j++) {
        e.vel[j * 3 + 1] -= 14 * dt;
        p[j * 3] += e.vel[j * 3] * dt;
        p[j * 3 + 1] += e.vel[j * 3 + 1] * dt;
        p[j * 3 + 2] += e.vel[j * 3 + 2] * dt;
      }
      e.sparks.geometry.attributes.position.needsUpdate = true;
      e.sparks.material.opacity = 1 - s;
      if (e.t >= LIFE) {
        object.remove(e.ring, e.sparks);
        e.ring.material.dispose();
        e.sparks.geometry.dispose();
        e.sparks.material.dispose();
        live.splice(i, 1);
      }
    }
    // Clarão segue o efeito mais novo ainda dentro da janela do flash.
    flash.intensity = 0;
    for (let i = live.length - 1; i >= 0; i--) {
      if (live[i].t < IMPACT.flashS) {
        flash.intensity = FLASH_PEAK * (1 - live[i].t / IMPACT.flashS);
        break;
      }
    }
  }

  return { object, spawn, update, active: () => live.length };
}
