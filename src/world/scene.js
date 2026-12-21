import * as THREE from 'three';
import { GAME } from '../config.js';
import { biomeAt } from '../biomes/index.js';
import { mulberry32 } from '../game/spawner.js';
import { buildObstacle, buildProp, disposeObject } from './obstacles.js';
import { createBurst } from './burst.js';
import { createHands } from './hands.js';
import { createImpact } from './impact.js';
import { createSky } from './sky.js';
import { baseFov } from './framing.js';
import { createTerrain } from './terrain.js';
import { createParticles } from './particles.js';
import { QUALITY } from './quality.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const W = GAME.laneWidth;
const TRACK = W * 3;
const EYE = 1.6;
const DUCK = -0.7;
const JUMP_S = 0.6;
const PROP_SPAN = 220;
const PROP_COUNT = 90;
const DASH_GAP = 6;
const DASH_COUNT = 40;
const WIND_COUNT = 40;
const WIND_RESET_Z = -20;

export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 300);
  camera.rotation.x = -0.08;

  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.8);
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(5, 10, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 80 });
  scene.add(hemi, sun, sun.target);
  const torchLights = [new THREE.PointLight('#ffa040', 0, 12), new THREE.PointLight('#ffa040', 0, 12)];
  scene.add(...torchLights);

  scene.add(camera);
  const particles = createParticles();
  scene.add(particles.object);

  const windPos = new Float32Array(WIND_COUNT * 6);
  const windGeo = new THREE.BufferGeometry();
  windGeo.setAttribute('position', new THREE.BufferAttribute(windPos, 3));
  const windMat = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false });
  const wind = new THREE.LineSegments(windGeo, windMat);
  wind.frustumCulled = false;
  const windZ = new Float32Array(WIND_COUNT);
  const windLen = new Float32Array(WIND_COUNT);
  for (let i = 0; i < WIND_COUNT; i++) {
    const a = ((-60 + Math.random() * 300) * Math.PI) / 180; // laterais e acima
    const r = 2.5 + Math.random() * 1.5;
    windPos[i * 6] = windPos[i * 6 + 3] = Math.cos(a) * r;
    windPos[i * 6 + 1] = windPos[i * 6 + 4] = Math.sin(a) * r;
    windZ[i] = WIND_RESET_Z + Math.random() * (2 - WIND_RESET_Z);
    windLen[i] = 0.6 + Math.random() * 0.8;
  }
  camera.add(wind);
  const hands = createHands();
  camera.add(hands.object);
  const impact = createImpact();
  scene.add(impact.object);
  let shakeMax = 0.3;
  let shakeT = 0;

  const terrain = createTerrain(TRACK);
  const sky = createSky();
  scene.add(terrain.object, sky.object);

  const target = new THREE.WebGLRenderTarget(1, 1, { samples: 2, type: THREE.HalfFloatType });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.6, 0.4, 0.85);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  let pixelRatio = 1;
  let fovBase = 70;
  let composerRatio = 1;
  let speedRatio = 0;
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const aspect = w / h;
    if (!w || !h || !Number.isFinite(aspect) || aspect <= 0) return;
    fovBase = baseFov(aspect);
    renderer.setSize(w, h, false);
    if (quality.bloom) {
      if (composerRatio !== pixelRatio) composer.setPixelRatio((composerRatio = pixelRatio));
      composer.setSize(w, h);
    } else {
      composer.setSize(1, 1); // sem bloom o composer não é usado: não gasta memória
    }
    bloom.resolution.set(w / 2, h / 2);
    camera.aspect = aspect;
    camera.fov = fovBase + 10 * speedRatio;
    camera.updateProjectionMatrix();
  }

  let quality = QUALITY.high;
  function setQuality(level) {
    quality = QUALITY[level];
    pixelRatio = Math.min(window.devicePixelRatio, quality.pixelRatio);
    renderer.setPixelRatio(pixelRatio);
    renderer.shadowMap.enabled = quality.shadows;
    sun.castShadow = quality.shadows;
    if (!quality.shadows) {
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    scene.traverse((n) => {
      if (n.material) n.material.needsUpdate = true;
    });
    particles.setDensity(quality.particles);
    sky.setClouds(quality.clouds);
    resize();
  }

  const dashMat = new THREE.MeshBasicMaterial();
  const dashGeo = new THREE.PlaneGeometry(0.12, 2);
  const dashes = [];
  for (const x of [-W / 2, W / 2]) {
    for (let i = 0; i < DASH_COUNT; i++) {
      const d = new THREE.Mesh(dashGeo, dashMat);
      d.rotation.x = -Math.PI / 2;
      d.position.set(x, 0.04, 0);
      d.userData.i = i;
      dashes.push(d);
      scene.add(d);
    }
  }

  const props = new THREE.Group();
  const obstacleGroup = new THREE.Group();
  scene.add(props, obstacleGroup);
  const meshes = new Map(); // id do obstáculo → Group
  const bursts = new Map(); // id → burst
  const burstDone = new Set(); // ids que já animaram a quebra
  let assets = null;
  let currentBiome = null;

  const torchProps = [];
  const cam = { x: 0, duck: 0, jumpT: Infinity };

  function rebuildProps(biome) {
    for (const p of [...props.children]) {
      props.remove(p);
      disposeObject(p);
    }
    torchProps.length = 0;
    const rng = mulberry32([...biome.id].reduce((s, ch) => s * 31 + ch.charCodeAt(0), 7));
    const total = biome.props.reduce((s, p) => s + p.weight, 0);
    for (let i = 0; i < PROP_COUNT; i++) {
      let r = rng() * total;
      const spec = biome.props.find((p) => (r -= p.weight) <= 0) ?? biome.props[0];
      const obj = buildProp(spec, rng, assets);
      const side = i % 2 === 0 ? 1 : -1;
      const near = TRACK / 2 + 2.5 + rng() * 22;
      obj.position.x = side * (spec.far ? TRACK / 2 + 25 + rng() * 35 : near);
      if (spec.ceiling) {
        obj.rotation.z = Math.PI;
        obj.position.y = 8 + rng() * 2;
        obj.position.x = (rng() - 0.5) * 30;
      }
      obj.userData.baseZ = rng() * PROP_SPAN;
      obj.userData.baseY = spec.ceiling ? null : (obj.position.y ?? 0);
      if (obj.children.some((c) => c.userData.flame)) torchProps.push(obj);
      props.add(obj);
    }
    torchLights.forEach((l) => (l.visible = torchProps.length > 0));
  }

  function setBiome(biome) {
    currentBiome = biome;
    scene.fog = new THREE.Fog(biome.fog.color, biome.fog.near, biome.fog.far);
    terrain.setBiome(biome);
    particles.setBiome(biome);
    sky.setBiome(biome);
    dashMat.color.set(biome.line).multiplyScalar(0.7);
    hemi.color.set(biome.light.ambient);
    sun.color.set(biome.light.sun);
    rebuildProps(biome);
  }

  function clearObstacles() {
    for (const m of meshes.values()) {
      obstacleGroup.remove(m);
      disposeObject(m);
    }
    meshes.clear();
    bursts.clear();
    burstDone.clear();
  }

  function placeTorchLight(light, t) {
    light.intensity = t ? 2 : 0;
    if (t) light.position.set(t.position.x, 2, t.position.z);
  }

  function placeScenery(distance) {
    terrain.scroll(distance);
    const offset = distance % DASH_GAP;
    for (const d of dashes) d.position.z = -d.userData.i * DASH_GAP + offset;
    for (const p of props.children) {
      p.position.z = ((p.userData.baseZ + distance) % PROP_SPAN) - (PROP_SPAN - 20);
      if (p.userData.baseY !== null && p.userData.baseY !== undefined) {
        p.position.y = terrain.heightAt(p.position.x, p.position.z) + p.userData.baseY;
      }
    }
    if (torchProps.length === 0) {
      torchLights[0].intensity = torchLights[1].intensity = 0;
      return;
    }
    let best0 = null, best1 = null, score0 = Infinity, score1 = Infinity;
    for (let i = 0; i < torchProps.length; i++) {
      const t = torchProps[i];
      const z = t.position.z;
      if (z >= 0 || z <= -40) continue;
      const dx = t.position.x - cam.x;
      const sc = dx * dx + z * z;
      if (sc < score0) {
        best1 = best0; score1 = score0;
        best0 = t; score0 = sc;
      } else if (sc < score1) {
        best1 = t; score1 = sc;
      }
    }
    placeTorchLight(torchLights[0], best0);
    placeTorchLight(torchLights[1], best1);
  }

  return {
    reset(biome) {
      clearObstacles();
      cam.x = 0;
      cam.duck = 0;
      cam.jumpT = Infinity;
      shakeT = 0;
      speedRatio = 0;
      hands.reset();
      impact.update(10);
      setBiome(biome);
      placeScenery(0);
      camera.position.set(0, EYE, 0);
    },
    setBiome,
    shake() {
      shakeT = 0.3;
      shakeMax = 0.3;
    },
    setAssets(lib) {
      assets = lib;
      clearObstacles();
      if (currentBiome) rebuildProps(currentBiome);
    },
    sync(game, input, dt) {
      const live = new Set();
      for (const o of game.obstacles) {
        live.add(o.id);
        let m = meshes.get(o.id);
        if (!m) {
          m = buildObstacle(o, biomeAt(Math.floor(o.at / GAME.biomeLength)), assets);
          meshes.set(o.id, m);
          obstacleGroup.add(m);
        }
        m.position.z = -(o.at - game.distance);
        const marker = m.userData.marker;
        if (marker?.children[0]) marker.children[0].material.opacity = 0.85 + 0.15 * Math.sin((performance.now() / 1000) * Math.PI * 4);
        if (o.type === 'punch' && o.result === 'hit') {
          if (!bursts.has(o.id) && !burstDone.has(o.id)) {
            bursts.set(o.id, createBurst(m));
            impact.spawn(cam.x, 1.0, Math.min(m.position.z + 0.6, -1.5));
            if (shakeT < 0.15) { shakeT = 0.15; shakeMax = 0.15; }
          }
        } else {
          m.visible = !(o.result === 'miss' || o.result === 'shielded');
        }
      }
      for (const [id, m] of meshes) {
        if (!live.has(id)) {
          obstacleGroup.remove(m);
          disposeObject(m);
          meshes.delete(id);
          bursts.delete(id);
          burstDone.delete(id);
        }
      }
      for (const [id, b] of bursts) {
        if (!b.update(dt)) {
          bursts.delete(id);
          burstDone.add(id);
          const m = meshes.get(id);
          if (m) m.visible = false;
        }
      }

      placeScenery(game.distance);

      if (input.jump) cam.jumpT = 0;
      if (input.punch) hands.punch();
      cam.jumpT += dt;
      const jumpY = cam.jumpT < JUMP_S ? Math.sin((Math.PI * cam.jumpT) / JUMP_S) * 0.9 : 0;
      cam.duck += ((input.ducking ? DUCK : 0) - cam.duck) * Math.min(1, dt * 12);
      cam.x += (input.lane * W - cam.x) * Math.min(1, dt * 10);
      const bob = Math.sin(game.distance * 2.2) * 0.05 * Math.min(game.speed / 6, 1);
      camera.position.set(cam.x, EYE + jumpY + cam.duck + bob, 0);
      hands.update(dt, {
        distance: game.distance,
        speed: game.speed,
        jumpY,
        duck: cam.duck,
        tilt: Math.max(-0.3, Math.min(0.3, (input.lane * W - cam.x) * 0.15)),
      });
      impact.update(dt);
      if (shakeT > 0) {
        shakeT -= dt;
        const k = (Math.max(shakeT, 0) / shakeMax) * 0.16;
        camera.position.x += (Math.random() - 0.5) * k;
        camera.position.y += (Math.random() - 0.5) * k;
      }
      particles.update(dt, game.speed, cam.x);
      const ratio = Math.min(1, game.speed / 9);
      speedRatio = ratio;
      const fov = fovBase + 10 * ratio;
      if (Math.abs(camera.fov - fov) > 0.05) {
        camera.fov += (fov - camera.fov) * Math.min(1, dt * 3);
        camera.updateProjectionMatrix();
      }
      windMat.opacity = (0.35 * Math.max(0, ratio - 0.4)) / 0.6;
      wind.visible = windMat.opacity > 0;
      for (let i = 0; i < WIND_COUNT; i++) {
        let z = windZ[i] + game.speed * 3 * dt;
        if (z > 2) z = WIND_RESET_Z;
        windZ[i] = z;
        windPos[i * 6 + 2] = z;
        windPos[i * 6 + 5] = z - windLen[i];
      }
      if (wind.visible) windGeo.attributes.position.needsUpdate = true;
      sky.object.position.x = camera.position.x;
      sky.update(dt);
      sun.position.set(camera.position.x + 8, 18, 6);
      sun.target.position.set(camera.position.x, 0, -12);
    },
    render() {
      if (quality.bloom) composer.render();
      else renderer.render(scene, camera);
    },
    setQuality,
    resize,
  };
}
