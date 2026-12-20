import * as THREE from 'three';

function hash(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function smooth(t) {
  return t * t * (3 - 2 * t);
}
// periodZ (opcional, inteiro): o ruído se repete a cada periodZ unidades em z.
export function noise2(x, z, periodZ) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = smooth(x - xi), zf = smooth(z - zi);
  const z0 = periodZ ? ((zi % periodZ) + periodZ) % periodZ : zi;
  const z1 = periodZ ? (z0 + 1) % periodZ : zi + 1;
  const a = hash(xi, z0), b = hash(xi + 1, z0), c = hash(xi, z1), d = hash(xi + 1, z1);
  return (a + (b - a) * xf + (c - a) * zf + (a - b - c + d) * xf * zf) * 2 - 1;
}

const LEN = 400;
const TILE = 40; // o relevo se repete a cada 40 m para rolar sem costura
const PERIOD = 3; // TILE * Z_FREQ = PERIOD
const Z_FREQ = PERIOD / TILE;

const DEFAULT_TRACK = 6.6; // 3 faixas de 2,2 m

// Altura do relevo (local ao mesh do chão); mesma fórmula que monta a malha.
export function reliefHeight(x, zLocal, trackWidth = DEFAULT_TRACK) {
  const away = Math.max(0, Math.abs(x) - trackWidth / 2 - 1.5);
  if (away <= 0) return 0;
  const n = noise2(x * 0.08, zLocal * Z_FREQ, PERIOD);
  return Math.min(away * 0.08, 1) * (n * 1.2 + 0.6) * Math.min(away / 6, 3);
}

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
    const r = kind === 'sand' ? 1 : 0.6 + rnd() * 1.2;
    const a = kind === 'sand' ? 0.18 : 0.11;
    g.fillStyle = rnd() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`;
    g.beginPath();
    g.arc(rnd() * 256, rnd() * 256, r, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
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

  // relevo idêntico em todos os biomas: calculado uma vez
  const shade = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, reliefHeight(x, z, trackWidth));
    shade[i] = noise2(x * 0.08, z * Z_FREQ, PERIOD) * 0.06;
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();

  function shape(biome) {
    const base = new THREE.Color(biome.ground);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      c.copy(base).offsetHSL(0, 0, shade[i]);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.attributes.color.needsUpdate = true;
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
    heightAt(x, zWorld) {
      return reliefHeight(x, zWorld - ground.position.z, trackWidth);
    },
    scroll(distance) {
      ground.position.z = -LEN / 2 + 20 + (distance % TILE);
      if (pathMat.map) pathMat.map.offset.y = (distance / 6) % 1;
    },
  };
}
