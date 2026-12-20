const VOLUME = 0.22;
const LOOKAHEAD_S = 0.12;
const TICK_MS = 25;
const TRACK_GAIN = 2.0;
const FADE_S = 0.8;
const STOP_FADE_S = 0.15;
export const TRACK_RATE = { min: 0.95, max: 1.08 };

export function trackRate(mult) {
  return Math.min(TRACK_RATE.max, Math.max(TRACK_RATE.min, mult));
}

function fetchBytes(url) {
  return fetch(url).then((r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.arrayBuffer();
  });
}

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function scaleNote(theme, degree, octave = 0) {
  const n = theme.scale.length;
  const o = Math.floor(degree / n);
  const i = ((degree % n) + n) % n;
  return theme.root + theme.scale[i] + 12 * (o + octave);
}

export function barNotes(theme, bar) {
  const chord = theme.progression[bar % theme.progression.length];
  const half = (bar % 2) * 16;
  const notes = [];
  for (let s = 0; s < 16; s++) {
    if (theme.kick[s] === 'x') notes.push({ step: s, voice: 'kick' });
    if (theme.snare?.[s] === 'x') notes.push({ step: s, voice: 'snare' });
    if (theme.hat[s] === 'x') notes.push({ step: s, voice: 'hat' });
    if (theme.bass[s] === 'x') {
      const bounce = s % 4 === 2 ? 0 : -1;
      notes.push({ step: s, voice: 'bass', midi: scaleNote(theme, chord, bounce), len: 2 });
    }
    if (theme.arp?.[s] === 'x') {
      notes.push({ step: s, voice: 'arp', midi: scaleNote(theme, chord + [0, 2, 4, 2][s % 4], 2), len: 1 });
    }
    const m = theme.melody[half + s];
    if (m !== '.') notes.push({ step: s, voice: 'lead', midi: scaleNote(theme, chord + Number(m), 1), len: 1 });
  }
  return notes;
}

function makeNoise(ctx) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.1, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

export function createMusic(getContext) {
  let theme = null;
  let timer = null;
  let step = 0;
  let bar = 0;
  let nextTime = 0;
  let current = [];
  let tempo = 1;
  let muted = false;
  let master = null;
  let noise = null;
  let rawTempo = 1;
  let playing = false;
  let track = null; // { src, gain, url }
  const raw = new Map(); // url → bytes ainda não decodificados
  const buffers = new Map(); // url → AudioBuffer

  const stepDur = () => 60 / (theme.bpm * tempo) / 4;

  function ensure() {
    const ctx = getContext();
    if (!ctx) return null;
    if (!master) {
      master = ctx.createGain();
      master.gain.value = muted ? 0 : VOLUME;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 6;
      comp.ratio.value = 4;
      comp.attack.value = 0.003;
      comp.release.value = 0.15;
      master.connect(comp).connect(ctx.destination);
      noise = makeNoise(ctx);
    }
    if (raw.size) decodePending(ctx);
    return ctx;
  }

  function decodePending(ctx) {
    for (const [url, data] of raw) {
      raw.delete(url);
      Promise.resolve()
        .then(() => ctx.decodeAudioData(data))
        .then((buf) => {
          buffers.set(url, buf);
          if (playing && !track && theme?.track === url) startTrack(ctx, url);
        })
        .catch((err) => console.warn(`Música não decodificou (${url}); usando a música gerada.`, err));
    }
  }

  function startTrack(ctx, url) {
    clearInterval(timer);
    timer = null;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buffers.get(url);
    src.loop = true;
    src.playbackRate.value = trackRate(rawTempo);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(TRACK_GAIN, t + FADE_S);
    src.connect(gain).connect(master);
    src.start(t);
    track = { src, gain, url };
  }

  function stopTrack(ctx, fade) {
    if (!track) return;
    const { src, gain } = track;
    track = null;
    const t = ctx ? ctx.currentTime : 0;
    try {
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(gain.gain.value, t);
      gain.gain.linearRampToValueAtTime(0, t + fade);
      src.stop(t + fade + 0.05);
    } catch {
      // a fonte já tinha parado
    }
  }

  function envelope(ctx, t, peak, dur) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    g.connect(master);
    return g;
  }

  function playNote(ctx, note, t) {
    const sd = stepDur();
    if (note.voice === 'kick') {
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(160, t);
      osc.frequency.exponentialRampToValueAtTime(40, t + 0.12);
      osc.connect(envelope(ctx, t, 1.0, 0.15));
      osc.start(t);
      osc.stop(t + 0.16);
    } else if (note.voice === 'hat') {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 7000;
      src.connect(hp).connect(envelope(ctx, t, 0.25, 0.04));
      src.start(t);
      src.stop(t + 0.05);
    } else if (note.voice === 'snare') {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800;
      bp.Q.value = 0.8;
      src.connect(bp).connect(envelope(ctx, t, 0.5, 0.12));
      src.start(t);
      src.stop(t + 0.1);
      const body = ctx.createOscillator();
      body.type = 'triangle';
      body.frequency.setValueAtTime(190, t);
      body.frequency.exponentialRampToValueAtTime(140, t + 0.08);
      body.connect(envelope(ctx, t, 0.3, 0.08));
      body.start(t);
      body.stop(t + 0.09);
    } else {
      const osc = ctx.createOscillator();
      const bass = note.voice === 'bass';
      const arp = note.voice === 'arp';
      osc.type = bass ? theme.bassWave : arp ? 'square' : theme.leadWave;
      osc.frequency.setValueAtTime(midiToFreq(note.midi), t);
      const dur = note.len * sd * 0.95;
      const out = envelope(ctx, t, bass ? 0.45 : arp ? 0.07 : 0.22, dur);
      if (bass || arp) {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = bass ? 900 : 3000;
        if (bass) lp.Q.value = 4;
        osc.connect(lp).connect(out);
      } else {
        osc.connect(out);
      }
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }
  }

  function schedule() {
    const ctx = getContext();
    if (!ctx || !theme) return;
    nextTime = Math.max(nextTime, ctx.currentTime);
    while (nextTime < ctx.currentTime + LOOKAHEAD_S) {
      if (step === 0) current = barNotes(theme, bar);
      for (const n of current) if (n.step === step) playNote(ctx, n, nextTime);
      nextTime += stepDur();
      step = (step + 1) % 16;
      if (step === 0) bar += 1;
    }
  }

  return {
    play(newTheme) {
      const ctx = ensure();
      if (!ctx) return;
      stopTrack(ctx, FADE_S);
      clearInterval(timer);
      timer = null;
      theme = newTheme;
      playing = true;
      if (theme.track && buffers.has(theme.track)) {
        startTrack(ctx, theme.track);
        return;
      }
      step = 0;
      bar = 0;
      nextTime = ctx.currentTime + 0.05;
      timer = setInterval(schedule, TICK_MS);
    },
    stop() {
      playing = false;
      clearInterval(timer);
      timer = null;
      stopTrack(getContext(), STOP_FADE_S);
    },
    setTempo(mult) {
      tempo = Math.min(1.3, Math.max(0.8, mult));
      rawTempo = mult;
      if (track) {
        const ctx = getContext();
        if (ctx) track.src.playbackRate.setValueAtTime(trackRate(mult), ctx.currentTime);
      }
    },
    async loadTracks(urls, fetchFn = fetchBytes) {
      await Promise.all(
        urls.map(async (url) => {
          try {
            raw.set(url, await fetchFn(url));
            ensure();
          } catch (err) {
            console.warn(`Música não carregou (${url}); usando a música gerada.`, err);
          }
        }),
      );
      ensure();
    },
    currentTrack() {
      return track ? track.url : null;
    },
    toggleMute() {
      muted = !muted;
      if (master) {
        const ctx = getContext();
        if (ctx) {
          master.gain.cancelScheduledValues(ctx.currentTime);
          master.gain.setValueAtTime(muted ? 0 : VOLUME, ctx.currentTime);
        } else {
          master.gain.value = muted ? 0 : VOLUME;
        }
      }
      return muted;
    },
    duck() {
      const ctx = getContext();
      if (!ctx || !master || muted) return;
      const g = master.gain;
      const t = ctx.currentTime;
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(VOLUME * 0.45, t + 0.05);
      g.setValueAtTime(VOLUME * 0.45, t + 0.7);
      g.linearRampToValueAtTime(VOLUME, t + 1.0);
    },
  };
}
