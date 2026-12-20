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
      inner.position.sub(new THREE.Vector3(c.x, b.min.y, c.z));
      const group = new THREE.Group();
      group.add(pivot);
      group.userData.model = name;
      return group;
    },
  };
}
