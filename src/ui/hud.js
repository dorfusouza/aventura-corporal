import { COMMAND_COLORS } from '../config.js';

const $ = (id) => document.getElementById(id);

const SCREENS = ['menu', 'loading', 'calib', 'pause', 'over', 'error', 'tutorial-done'];
const COMMANDS = { jump: '⬆ PULE', duck: '⬇ AGACHE', punch: '👊 SOCO' };
const LANE_HINT = { '-1': '⬅ ESQUERDA', 0: '✔ FIQUE', 1: '➡ DIREITA' };
export const POW_WORDS = ['POW!', 'BAM!', 'TUM!', 'CRÁ!'];

export function powWord(rnd = Math.random) {
  return POW_WORDS[Math.floor(rnd() * POW_WORDS.length)];
}

const BONES = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28],
];

export function commandLabel(o) {
  return o.type === 'lane' ? LANE_HINT[o.hint] : COMMANDS[o.type];
}

export function createHud() {
  const ctx = $('skeleton').getContext('2d');
  let bannerTimer = null;
  let powTimer = null;

  return {
    show(name) {
      for (const s of SCREENS) $(`screen-${s}`).classList.toggle('hidden', s !== name);
      $('hud').classList.toggle('hidden', ['menu', 'loading', 'error'].includes(name));
    },
    setLives(n, max = 3) {
      $('lives').textContent = '❤'.repeat(Math.max(0, n)) + '♡'.repeat(Math.max(0, max - n));
    },
    setMeters(m) {
      $('meters').textContent = `${Math.floor(m)} m`;
    },
    setCommand(o, progress = 0) {
      const el = $('command');
      if (!o) {
        el.classList.add('hidden');
        return;
      }
      el.classList.remove('hidden');
      el.style.setProperty('--cmd', COMMAND_COLORS[o.type]);
      el.querySelector('.label').textContent = commandLabel(o);
      el.style.setProperty('--p', String(Math.max(0, Math.min(1, progress))));
    },
    setProgress(text) {
      const el = $('cmd-progress');
      el.textContent = text ?? '';
      el.classList.toggle('hidden', text == null);
    },
    setTutorialHelp(on) {
      $('tutorial-help').classList.toggle('hidden', !on);
      $('tb-skip').classList.toggle('hidden', !on);
      $('tb-exit').classList.toggle('hidden', !on);
    },
    setRunPad(on) {
      $('run-pad').classList.toggle('hidden', !on);
    },
    setPauseButtons(manual) {
      $('btn-resume').classList.toggle('hidden', !manual);
    },
    setMuteIcons({ music, voice }) {
      $('tb-music').textContent = music ? '🎵' : '🔇';
      $('tb-voice').textContent = voice ? '🔊' : '🔈';
    },
    flash() {
      const f = $('flash');
      f.classList.remove('on');
      void f.offsetWidth; // reinicia a animação
      f.classList.add('on');
    },
    pow() {
      const el = $('pow');
      el.textContent = powWord();
      el.style.setProperty('--rot', `${Math.round(Math.random() * 24 - 12)}deg`);
      el.classList.remove('on');
      void el.offsetWidth; // reinicia a animação
      el.classList.add('on');
      clearTimeout(powTimer);
      powTimer = setTimeout(() => el.classList.remove('on'), 600);
    },
    banner(title, sub = '') {
      const b = $('banner');
      b.querySelector('h2').textContent = title;
      b.querySelector('p').textContent = sub;
      b.classList.add('hidden');
      void b.offsetWidth;
      b.classList.remove('hidden');
      clearTimeout(bannerTimer);
      bannerTimer = setTimeout(() => b.classList.add('hidden'), 2000);
    },
    setCalibText(t) {
      $('calib-text').textContent = t;
    },
    setPause(title, sub) {
      $('pause-title').textContent = title;
      $('pause-sub').textContent = sub;
    },
    setOver({ meters, record, isNew }) {
      $('over-meters').textContent = String(meters);
      $('over-record').textContent = isNew ? '🏆 Novo recorde!' : `Recorde: ${record} m`;
    },
    setRecords({ easy, hard }) {
      $('rec-easy').textContent = String(easy);
      $('rec-hard').textContent = String(hard);
    },
    setError(msg) {
      $('error-text').textContent = msg;
    },
    showCam(on) {
      $('cam').classList.toggle('hidden', !on);
    },
    drawSkeleton(lms, ok) {
      const c = ctx.canvas;
      ctx.clearRect(0, 0, c.width, c.height);
      $('cam').classList.toggle('lost', !ok);
      if (!lms) return;
      ctx.strokeStyle = ok ? '#7cff6b' : '#ff5555';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (const [a, b] of BONES) {
        ctx.moveTo(lms[a].x * c.width, lms[a].y * c.height);
        ctx.lineTo(lms[b].x * c.width, lms[b].y * c.height);
      }
      ctx.stroke();
    },
  };
}
