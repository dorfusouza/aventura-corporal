import './style.css';
import { CALIBRATION_MS, POSE_INTERVAL_MS } from './config.js';
import { createHud } from './ui/hud.js';
import { createSfx } from './audio/sfx.js';
import { createMusic } from './audio/music.js';
import { createVoice, phraseFor, randomPraise, randomPunchPraise, milestoneCrossed, PHRASES } from './audio/voice.js';
import { createWorld } from './world/scene.js';
import { BIOMES, biomeAt } from './biomes/index.js';
import { createKeyboardInput } from './input/keyboard.js';
import { createGame, step, levelParams } from './game/rules.js';
import { loadRecord, saveRecord } from './game/records.js';
import { createGestureDetector } from './pose/gestures.js';
import { startCamera, cameraErrorMessage } from './pose/camera.js';
import { createTracker } from './pose/tracker.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createQualityMonitor, loadQuality, saveQuality } from './world/quality.js';
import { loadModels, createAssetLibrary } from './world/assets.js';
import { createTutorial, startTutorial as beginTutorial, stepTutorial, skipStation, currentStation } from './game/tutorial.js';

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
  phase: 'menu', // menu | loading | error | calibrating | playing | tutorial | tutorial-done | paused | resuming | over
  mode: 'camera', // camera | keyboard
  difficulty: 'easy',
  after: 'game', // destino após a calibração: 'game' | 'tutorial'
  tutorial: null,
  tut: { distance: 0, obstacles: [] },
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
  pausedFrom: null,
  lastMeters: 0,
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

async function start(difficulty, mode, after = 'game') {
  sfx.unlock();
  app.difficulty = difficulty;
  app.mode = mode;
  app.after = after;
  hud.showCam(mode === 'camera');
  if (mode === 'camera') {
    if (!(await ensureCamera())) return;
    startCalibration(performance.now());
  } else {
    afterCalibration();
  }
}

function afterCalibration() {
  if (app.after === 'tutorial') startTutorialPhase();
  else startGame();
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
  hud.setProgress(null);
  hud.setTutorialHelp(false);
  hud.show(null);
  hud.banner(biomeAt(0).name, 'A expedição começou!');
  music.play(biomeAt(0).music);
  voice.say(PHRASES.start);
  app.lastMeters = 0;
  app.phase = 'playing';
}


const TUT_AHEAD = 8;
const TUT_RUN_SPEED = 6;

function tutObstacle() {
  const st = app.tutorial;
  const station = currentStation(st);
  if (!station?.obstacle) return [];
  return [{
    id: 100000 + st.rep,
    ...station.obstacle,
    at: app.tut.distance + TUT_AHEAD,
    warned: true,
    resolved: false,
    result: null,
  }];
}

function startTutorialPhase() {
  app.tutorial = createTutorial();
  app.tut = { distance: 0, obstacles: [] };
  app.poseInput = NEUTRAL_INPUT;
  app.pendingJump = app.pendingPunch = false;
  keyboard.reset();
  world.reset(biomeAt(0));
  hud.setLives(0, 0);
  hud.setMeters(0);
  hud.show(null);
  hud.setTutorialHelp(true);
  hud.banner('Aprender a jogar', 'Siga a voz!');
  music.play(biomeAt(0).music);
  music.setTempo(1);
  voice.say(PHRASES.tutorial.intro);
  app.phase = 'tutorial';
  for (const ev of beginTutorial(app.tutorial)) handleTutorialEvent(ev);
}

function handleTutorialEvent(ev) {
  switch (ev.type) {
    case 'instruct':
      app.tut.obstacles = tutObstacle();
      voice.say(PHRASES.tutorial[ev.station.id]);
      music.duck();
      break;
    case 'hit': {
      if (ev.station.id === 'punch') { sfx.play('punch'); hud.pow(); } else sfx.play('hit');
      if (ev.station.id !== 'left' && ev.station.id !== 'right' && ev.count !== ev.total) voice.say(randomPraise());
      music.duck();
      const o = app.tut.obstacles[0];
      if (o && o.type === 'punch') {
        o.resolved = true;
        o.result = 'hit'; // a cena faz as toras se espalharem
      } else {
        app.tut.obstacles = []; // some
      }
      break;
    }
    case 'center':
      voice.say(`${randomPraise()} ${PHRASES.tutorial.center}`);
      break;
    case 'stationDone':
      if (ev.station.id !== 'run') voice.say(PHRASES.tutorial.stationDone);
      app.tut.obstacles = app.tut.obstacles.filter((o) => o.result === 'hit');
      break;
    case 'done':
      finishTutorial();
      break;
  }
}

function finishTutorial() {
  voice.say(PHRASES.tutorial.done);
  hud.setCommand(null);
  hud.setProgress(null);
  hud.setTutorialHelp(false);
  hud.show('tutorial-done');
  app.phase = 'tutorial-done';
}

function leaveTutorial() {
  hud.setCommand(null);
  hud.setProgress(null);
  hud.setTutorialHelp(false);
  keyboard.reset();
  app.tutorial = null;
  showMenu();
}

function tickTutorial(dt) {
  const input = readInput();
  if (app.mode === 'camera' && !input.bodyVisible) {
    pause('body');
    return;
  }
  const st = app.tutorial;
  const wasPending = st.pending;
  for (const ev of stepTutorial(st, input, dt)) handleTutorialEvent(ev);
  if (app.phase !== 'tutorial') return;

  // depois do intervalo de um acerto, um obstáculo novo aparece
  if (wasPending === 'hit' && st.pending === null) app.tut.obstacles = tutObstacle();

  const station = currentStation(st);
  const trail = station?.id === 'run' ? Math.min(input.cadence / 2.5, 1) * TUT_RUN_SPEED : 0;
  if (station?.id === 'run') {
    app.tut.distance += trail * dt;
    hud.setCommand(null);
    hud.setProgress(`🏃 ${Math.floor(st.runTime)} / ${station.seconds} s`);
  } else if (station) {
    const shown = app.tut.obstacles.find((o) => !o.resolved) ?? { ...station.obstacle };
    hud.setCommand(shown, 1);
    hud.setProgress(`${st.count} / ${station.reps}`);
  }
  hud.setMeters(app.tut.distance);
  world.sync({ obstacles: app.tut.obstacles, distance: app.tut.distance, speed: trail, biomeIndex: 0 }, input, dt);
}

function pause(reason) {
  if (app.phase === 'playing' || app.phase === 'tutorial') app.pausedFrom = app.phase;
  hud.setTutorialHelp(false);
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
      if (ev.obstacle.type === 'punch') {
        sfx.play('punch');
        hud.pow();
        voice.say(randomPunchPraise());
        music.duck();
      } else {
        sfx.play('hit');
        if (Math.random() < 0.5) { voice.say(randomPraise()); music.duck(); }
      }
      break;
    case 'miss': sfx.play('miss'); hud.flash(); world.shake(); voice.say(PHRASES.oops); break;
    case 'biomeChanged': {
      const b = biomeAt(ev.biomeIndex);
      world.setBiome(b);
      music.play(b.music);
      hud.banner(b.name);
      sfx.play('biome');
      voice.say(PHRASES.biome(b.name));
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
    if (app.detector.finishCalibration()) afterCalibration();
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
  const mark = milestoneCrossed(app.lastMeters ?? 0, g.distance);
  app.lastMeters = g.distance;
  if (mark && !active) { voice.say(PHRASES.milestone(mark)); music.duck(); }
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
    hud.setTutorialHelp(app.pausedFrom === 'tutorial');
    if (app.pausedFrom === 'tutorial') {
      music.play(biomeAt(0).music);
      music.setTempo(1);
      app.phase = 'tutorial';
    } else {
      music.play(biomeAt(app.game.biomeIndex).music);
      app.phase = 'playing';
    }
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
    else if (app.phase === 'tutorial') tickTutorial(dt);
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
$('btn-retry').addEventListener('click', () => start(app.difficulty, 'camera', app.after));
$('btn-keyboard').addEventListener('click', () => start(app.difficulty, 'keyboard', app.after));
document.querySelectorAll('[data-tutorial]').forEach((btn) =>
  btn.addEventListener('click', () => start('easy', $('kb-mode').checked ? 'keyboard' : 'camera', 'tutorial')),
);
$('btn-tut-easy').addEventListener('click', () => { app.difficulty = 'easy'; startGame(); });
$('btn-tut-hard').addEventListener('click', () => { app.difficulty = 'hard'; startGame(); });
$('btn-tut-menu').addEventListener('click', leaveTutorial);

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
  if (e.code === 'Enter' && app.phase === 'tutorial') {
    e.preventDefault();
    document.activeElement?.blur?.();
    for (const ev of skipStation(app.tutorial)) handleTutorialEvent(ev);
    return;
  }
  if (e.code === 'Escape' && (app.phase === 'tutorial' || app.phase === 'tutorial-done' ||
      (app.phase === 'paused' && app.pausedFrom === 'tutorial') ||
      (app.phase === 'resuming' && app.pausedFrom === 'tutorial'))) {
    leaveTutorial();
    return;
  }
  if (e.code !== 'KeyP') return;
  if (app.phase === 'playing' || app.phase === 'tutorial') pause('manual');
  else if (app.phase === 'paused' && app.pauseReason === 'manual') resume(performance.now());
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && (app.phase === 'playing' || app.phase === 'tutorial')) pause('manual');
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
    document.querySelectorAll('[data-start], [data-tutorial]').forEach((b) => (b.disabled = false));
    $('assets-status').textContent = '';
  });
music.loadTracks(BIOMES.map((b) => b.music.track).filter(Boolean));
requestAnimationFrame(frame);
