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
