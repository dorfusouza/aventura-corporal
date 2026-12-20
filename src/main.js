import './style.css';
import { CALIBRATION_MS, POSE_INTERVAL_MS } from './config.js';
import { createHud } from './ui/hud.js';
import { createSfx } from './audio/sfx.js';
import { createMusic } from './audio/music.js';
import { createVoice, phraseFor, randomPraise, PHRASES } from './audio/voice.js';
import { createWorld } from './world/scene.js';
import { biomeAt } from './biomes/index.js';
import { createKeyboardInput } from './input/keyboard.js';
import { createGame, step, levelParams } from './game/rules.js';
import { loadRecord, saveRecord } from './game/records.js';
import { createGestureDetector } from './pose/gestures.js';
import { startCamera, cameraErrorMessage } from './pose/camera.js';
import { createTracker } from './pose/tracker.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createQualityMonitor, loadQuality, saveQuality } from './world/quality.js';
import { loadModels, createAssetLibrary } from './world/assets.js';

const $ = (id) => document.getElementById(id);
const hud = createHud();
const sfx = createSfx();
const music = createMusic(() => sfx.context());
const voice = createVoice();
const world = createWorld($('world'));
let qualityLevel = loadQuality();
world.setQuality(qualityLevel);
const qualityMonitor = createQualityMonitor();

const QUALITY_GRACE_MS = 2000;
let gameStartedAt = 0;

function setQualityLevel(level, announce, persist) {
  qualityLevel = level;
  world.setQuality(level);
  if (persist) saveQuality(level);
  if (announce) hud.banner(level === 'high' ? 'Qualidade alta' : 'Qualidade leve');
}

const keyboard = createKeyboardInput(window);
const video = $('video');

const NEUTRAL_INPUT = { lane: 0, ducking: false, jump: false, punch: false, cadence: 0, bodyVisible: true };

const app = {
  phase: 'menu', // menu | loading | error | calibrating | playing | paused | resuming | over
  mode: 'camera', // camera | keyboard
  difficulty: 'easy',
  game: null,
  detector: null,
  tracker: null,
  cameraReady: false,
  landmarks: null,
  lastPoseAt: -Infinity,
  poseInput: NEUTRAL_INPUT,
  pendingJump: false,
  pendingPunch: false,
  calibEnd: 0,
  resumeAt: 0,
  pauseReason: null,
};

function showMenu() {
  music.stop();
  app.phase = 'menu';
  hud.showCam(false);
  hud.setRecords({ easy: loadRecord('easy'), hard: loadRecord('hard') });
  hud.show('menu');
}

async function ensureCamera() {
  if (app.cameraReady) return true;
  app.phase = 'loading';
  hud.show('loading');
  try {
    await startCamera(video);
    app.tracker ??= await createTracker();
    app.cameraReady = true;
    return true;
  } catch (err) {
    console.error(err);
    app.phase = 'error';
    hud.showCam(false);
    hud.setError(cameraErrorMessage(err));
    hud.show('error');
    return false;
  }
}

async function start(difficulty, mode) {
  sfx.unlock();
  app.difficulty = difficulty;
  app.mode = mode;
  hud.showCam(mode === 'camera');
  if (mode === 'camera') {
    if (!(await ensureCamera())) return;
    startCalibration(performance.now());
  } else {
    startGame();
  }
}

function startCalibration(now) {
  app.detector = createGestureDetector();
  app.calibEnd = now + CALIBRATION_MS;
  app.phase = 'calibrating';
  hud.setCalibText('Procurando você…');
  hud.show('calib');
}

function startGame() {
  app.game = createGame({ difficulty: app.difficulty });
  app.poseInput = NEUTRAL_INPUT;
  app.pendingJump = app.pendingPunch = false;
  keyboard.reset();
  qualityMonitor.reset();
  gameStartedAt = performance.now();
  world.reset(biomeAt(0));
  hud.setLives(app.game.lives);
  hud.setMeters(0);
  hud.setCommand(null);
  hud.show(null);
  hud.banner(biomeAt(0).name, 'A expedição começou!');
  music.play(biomeAt(0).music);
  app.phase = 'playing';
}

function pause(reason) {
  music.stop();
  app.phase = 'paused';
  app.pauseReason = reason;
  if (reason === 'body') {
    hud.setPause('Volte para a frente da câmera', 'O jogo continua quando você aparecer inteiro na tela.');
  } else {
    hud.setPause('Pausado', 'Aperte P para continuar.');
  }
  hud.show('pause');
}

function resume(now) {
  app.phase = 'resuming';
  app.resumeAt = now + 3000;
  hud.show('pause');
}

function endGame() {
  music.stop();
  const meters = Math.floor(app.game.distance);
  const isNew = saveRecord(app.difficulty, meters);
  hud.setOver({ meters, record: loadRecord(app.difficulty), isNew });
  hud.setCommand(null);
  hud.show('over');
  sfx.play('over');
  app.phase = 'over';
}

function samplePose(now) {
  if (app.mode !== 'camera' || !app.cameraReady || now - app.lastPoseAt < POSE_INTERVAL_MS) return;
  app.lastPoseAt = now;
  try {
    app.landmarks = app.tracker.detect(video, now);
  } catch (err) {
    console.error(err);
    app.landmarks = null;
  }
  if (app.detector?.calibrated) {
    app.poseInput = app.detector.update(app.landmarks, now);
    app.pendingJump ||= app.poseInput.jump;
    app.pendingPunch ||= app.poseInput.punch;
  }
  const ok = app.detector?.calibrated ? app.poseInput.bodyVisible : !!app.landmarks;
  hud.drawSkeleton(app.landmarks, ok);
}

function readInput() {
  if (app.mode === 'keyboard') return keyboard.read();
  const input = { ...app.poseInput, jump: app.pendingJump, punch: app.pendingPunch };
  app.pendingJump = app.pendingPunch = false;
  return input;
}

function handleEvent(ev) {
  switch (ev.type) {
    case 'warn': sfx.play('warn'); voice.say(phraseFor(ev.obstacle)); music.duck(); break;
    case 'hit':
      sfx.play('hit');
      if (Math.random() < 0.5) { voice.say(randomPraise()); music.duck(); }
      break;
    case 'miss': sfx.play('miss'); hud.flash(); world.shake(); voice.say(PHRASES.oops); break;
    case 'biomeChanged': {
      const b = biomeAt(ev.biomeIndex);
      world.setBiome(b);
      music.play(b.music);
      hud.banner(b.name);
      sfx.play('biome');
      voice.say(`Bem-vindo: ${b.name}!`);
      music.duck();
      break;
    }
    case 'lifeGained': hud.banner(biomeAt(app.game.biomeIndex).name, '+1 ❤'); break;
    case 'gameOver': endGame(); break;
  }
}

function tickCalibration(now) {
  const lms = app.landmarks;
  if (!app.detector.isVisible(lms)) {
    app.detector = createGestureDetector();
    app.calibEnd = now + CALIBRATION_MS;
    hud.setCalibText('Procurando você…');
    return;
  }
  app.detector.addCalibrationFrame(lms);
  const left = Math.ceil((app.calibEnd - now) / 1000);
  hud.setCalibText(left > 0 ? `Fique parado… ${left}` : 'Pronto!');
  if (now >= app.calibEnd) {
    if (app.detector.finishCalibration()) startGame();
    else startCalibration(now);
  }
}

function tickGame(dt) {
  if (qualityLevel === 'high' && performance.now() - gameStartedAt > QUALITY_GRACE_MS && qualityMonitor.sample(dt)) {
    setQualityLevel('low', true, false);
  }
  const input = readInput();
  if (app.mode === 'camera' && !input.bodyVisible) {
    pause('body');
    return;
  }
  const g = app.game;
  for (const ev of step(g, input, dt)) handleEvent(ev);
  if (app.phase !== 'playing') return;

  const p = levelParams(g.difficulty, g.biomeIndex, g.cfg);
  const active = g.obstacles.find((o) => o.warned && !o.resolved);
  hud.setCommand(active ?? null, active ? (active.at - g.distance) / (p.warn * p.speed) : 0);
  hud.setLives(g.lives);
  hud.setMeters(g.distance);
  world.sync(g, input, dt);
  const effort = g.difficulty === 'hard' ? 0.85 + 0.15 * Math.min(1, g.speed / p.speed) : 1;
  music.setTempo((1 + 0.05 * g.biomeIndex) * effort);
}

function tickPaused(now) {
  if (app.pauseReason === 'body' && app.poseInput.bodyVisible) resume(now);
}

function tickResuming(now) {
  if (app.mode === 'camera' && !app.poseInput.bodyVisible) {
    pause('body');
    return;
  }
  hud.setPause(`Continuando em ${Math.max(1, Math.ceil((app.resumeAt - now) / 1000))}…`, '');
  if (now >= app.resumeAt) {
    app.pendingJump = app.pendingPunch = false;
    keyboard.read();
    qualityMonitor.reset();
    hud.show(null);
    music.play(biomeAt(app.game.biomeIndex).music);
    app.phase = 'playing';
  }
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  try {
    samplePose(now);
    if (app.phase === 'calibrating') tickCalibration(now);
    else if (app.phase === 'playing') tickGame(dt);
    else if (app.phase === 'paused') tickPaused(now);
    else if (app.phase === 'resuming') tickResuming(now);
    world.render();
  } catch (err) {
    console.error(err);
  }
}

document.querySelectorAll('[data-start]').forEach((btn) =>
  btn.addEventListener('click', () => start(btn.dataset.start, $('kb-mode').checked ? 'keyboard' : 'camera')),
);
$('btn-again').addEventListener('click', () => start(app.difficulty, app.mode));
$('btn-menu').addEventListener('click', showMenu);
$('btn-retry').addEventListener('click', () => start(app.difficulty, 'camera'));
$('btn-keyboard').addEventListener('click', () => start(app.difficulty, 'keyboard'));

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'KeyQ') {
    setQualityLevel(qualityLevel === 'high' ? 'low' : 'high', true, true);
    qualityMonitor.reset();
    return;
  }
  if (e.code === 'KeyV') {
    hud.banner(voice.toggle() ? 'Voz ligada' : 'Voz desligada');
    return;
  }
  if (e.code === 'KeyM') {
    hud.banner(music.toggleMute() ? 'Música desligada' : 'Música ligada');
    return;
  }
  if (e.code !== 'KeyP') return;
  if (app.phase === 'playing') pause('manual');
  else if (app.phase === 'paused' && app.pauseReason === 'manual') resume(performance.now());
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && app.phase === 'playing') pause('manual');
});
window.addEventListener('resize', () => world.resize());

world.reset(biomeAt(0));
world.resize();
showMenu();

const gltf = new GLTFLoader();
const MODEL_TIMEOUT_MS = 10000;
loadModels((url) =>
  Promise.race([
    gltf.loadAsync(url).then((g) => g.scene),
    new Promise((_, reject) => setTimeout(() => reject(new Error(`Tempo esgotado ao carregar ${url}`)), MODEL_TIMEOUT_MS)),
  ]),
)
  .then((models) => world.setAssets(createAssetLibrary(models)))
  .catch((err) => console.warn('Falha ao preparar os modelos; seguindo com formas simples.', err))
  .finally(() => {
    document.querySelectorAll('[data-start]').forEach((b) => (b.disabled = false));
    $('assets-status').textContent = '';
  });
requestAnimationFrame(frame);
