# Músicas reais por bioma — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Play recorded CC0 music tracks per biome (floresta, canion, caverna, templo) instead of the code-generated music. The generated music stays as the fallback whenever a track is missing or not decoded yet.

**Architecture:**
- `createMusic` in `src/audio/music.js` gains track playback. Raw bytes are fetched early with `loadTracks(urls)`. They are decoded once an AudioContext exists, then played as a looping `AudioBufferSourceNode` through the existing master gain and compressor, so `duck()` and `toggleMute()` keep working.
- Each biome's `music` object gets a `track` URL.
- `main.js` starts loading the tracks at boot and adds a credits line to the menu.
- The public API (`play(theme)`, `stop()`, `setTempo`, `toggleMute`, `duck`) is unchanged, so no call site changes.

**Tech Stack:** Vite 8 with `base: './'` (relative paths), plain JS, Web Audio API, Vitest 5 (no jsdom; Web Audio is faked in tests).

Design (approved in chat): tracks loop with about a 0.8 s fade between biomes. Playback rate is limited to 0.95–1.08 so Hard-mode effort does not distort pitch. Credits appear in the menu.

## Global Constraints

- Track files already exist in the repo: `public/music/floresta.mp3`, `canion.mp3`, `caverna.mp3`, `templo.mp3` and `CREDITS.txt`. Do not modify or re-encode them.
- Track URLs are relative, with no leading slash: `music/<biomeId>.mp3`. The site is served under `/aventura-corporal/` on GitHub Pages.
- Never block the game or menu on music. A failed fetch or decode logs `console.warn` and falls back to generated music.
- Values:
  - `TRACK_GAIN = 2.0`, the per-track gain into the master;
  - `FADE_S = 0.8`, the fade-in and the fade-out on biome change;
  - the stop fade is 0.15 s;
  - track playback rate is `min(1.08, max(0.95, mult))`.
- Generated music behavior (`barNotes`, the scheduler, procedural tempo clamp 0.8–1.3) stays unchanged, and all existing music tests must still pass.
- Credits line text (exact): `Músicas (CC0, OpenGameArt): MintoDog · congusbongus · vitalezzz · Eldritch Grim`
- Commit messages are in Portuguese and end with the environment's attribution trailer.

---

### Task 1: Track playback in createMusic + biome track URLs

**Files:**
- Modify: `src/audio/music.js`
- Modify: `src/biomes/floresta.js`, `src/biomes/canion.js`, `src/biomes/caverna.js`, `src/biomes/templo.js` (add a `track` field inside each `music` object)
- Test: `tests/music.test.js`

**Interfaces:**
- Produces:
  - `export const TRACK_RATE = { min: 0.95, max: 1.08 }`
  - `export function trackRate(mult)`: returns the clamped playback rate.
  - `music.loadTracks(urls, fetchBytes?)`: returns a Promise that resolves after all fetches settle. It never rejects.
  - `music.currentTrack()`: returns the URL of the playing recorded track, or `null`.
  - `biome.music.track`: a string `'music/<id>.mp3'`.

- [ ] **Step 1: Write the failing tests**

Append to `tests/music.test.js` (it already defines `theme`, `fakeCtx`, and imports `createMusic` and `BIOMES`; extend the import with `trackRate, TRACK_RATE`):
```js
describe('faixas gravadas', () => {
  function trackCtx() {
    const { ctx, calls } = fakeCtx();
    const sources = [];
    const baseSrc = ctx.createBufferSource;
    ctx.createBufferSource = () => {
      const n = baseSrc();
      n.loop = false;
      n.buffer = null;
      n.playbackRate = { value: 1, setValueAtTime(v) { this.value = v; } };
      n.started = false;
      n.stopped = false;
      n.start = () => { n.started = true; };
      n.stop = () => { n.stopped = true; };
      sources.push(n);
      return n;
    };
    ctx.decodeAudioData = (data) => (data === 'bad' ? Promise.reject(new Error('decode')) : Promise.resolve({ from: data }));
    return { ctx, calls, sources };
  }
  const flush = () => new Promise((r) => setTimeout(r, 0));
  const withTrack = { ...theme, track: 'music/a.mp3' };
  const loops = (sources) => sources.filter((s) => s.loop);
  let warn;
  beforeEach(() => { warn = vi.spyOn(console, 'warn').mockImplementation(() => {}); });
  afterEach(() => warn.mockRestore());

  it('trackRate limita a velocidade da faixa', () => {
    expect(TRACK_RATE).toEqual({ min: 0.95, max: 1.08 });
    expect(trackRate(1.3)).toBe(1.08);
    expect(trackRate(0.8)).toBe(0.95);
    expect(trackRate(1.02)).toBe(1.02);
  });

  it('toca a faixa decodificada em loop e para no stop', async () => {
    const { ctx, sources } = trackCtx();
    const m = createMusic(() => ctx);
    await m.loadTracks(['music/a.mp3'], async (u) => `bytes:${u}`);
    await flush();
    m.play(withTrack);
    expect(loops(sources)).toHaveLength(1);
    expect(loops(sources)[0].buffer).toEqual({ from: 'bytes:music/a.mp3' });
    expect(loops(sources)[0].started).toBe(true);
    expect(m.currentTrack()).toBe('music/a.mp3');
    m.stop();
    expect(loops(sources)[0].stopped).toBe(true);
    expect(m.currentTrack()).toBeNull();
  });

  it('troca para a faixa quando a decodificação termina depois do play', async () => {
    const { ctx, sources } = trackCtx();
    const m = createMusic(() => ctx);
    m.play(withTrack);
    expect(m.currentTrack()).toBeNull(); // ainda na música gerada
    await m.loadTracks(['music/a.mp3'], async () => 'b');
    await flush();
    expect(m.currentTrack()).toBe('music/a.mp3');
    expect(loops(sources)).toHaveLength(1);
    m.stop();
  });

  it('não troca de faixa se o tema já mudou ou a música parou', async () => {
    const { ctx } = trackCtx();
    const m = createMusic(() => ctx);
    m.play(withTrack);
    m.stop();
    await m.loadTracks(['music/a.mp3'], async () => 'b');
    await flush();
    expect(m.currentTrack()).toBeNull();
  });

  it('busca que falha ou decodificação que falha mantém a música gerada', async () => {
    const { ctx, sources } = trackCtx();
    const m = createMusic(() => ctx);
    await m.loadTracks(['music/a.mp3', 'music/b.mp3'], async (u) => {
      if (u === 'music/a.mp3') throw new Error('404');
      return 'bad';
    });
    await flush();
    m.play(withTrack);
    expect(m.currentTrack()).toBeNull();
    m.play({ ...theme, track: 'music/b.mp3' });
    expect(m.currentTrack()).toBeNull();
    expect(loops(sources)).toHaveLength(0);
    expect(warn).toHaveBeenCalledTimes(2);
    m.stop();
  });

  it('sem AudioContext, guarda os bytes e decodifica no primeiro play', async () => {
    const { ctx } = trackCtx();
    let ready = null;
    const m = createMusic(() => ready);
    await m.loadTracks(['music/a.mp3'], async () => 'b');
    ready = ctx;
    m.play(withTrack); // decodifica agora; começa na música gerada
    await flush();
    expect(m.currentTrack()).toBe('music/a.mp3');
    m.stop();
  });

  it('setTempo ajusta a velocidade da faixa dentro do limite', async () => {
    const { ctx, sources } = trackCtx();
    const m = createMusic(() => ctx);
    await m.loadTracks(['music/a.mp3'], async () => 'b');
    await flush();
    m.setTempo(1.02);
    m.play(withTrack);
    const src = loops(sources)[0];
    expect(src.playbackRate.value).toBe(1.02);
    m.setTempo(1.3);
    expect(src.playbackRate.value).toBe(1.08);
    m.setTempo(0.85);
    expect(src.playbackRate.value).toBe(0.95);
    m.stop();
  });

  it('trocar de bioma desliga a faixa anterior e liga a nova', async () => {
    const { ctx, sources } = trackCtx();
    const m = createMusic(() => ctx);
    await m.loadTracks(['music/a.mp3', 'music/b.mp3'], async (u) => u);
    await flush();
    m.play(withTrack);
    m.play({ ...theme, track: 'music/b.mp3' });
    const [a, b] = loops(sources);
    expect(a.stopped).toBe(true);
    expect(b.started).toBe(true);
    expect(m.currentTrack()).toBe('music/b.mp3');
    m.stop();
  });

  it('cada bioma aponta para a sua faixa', () => {
    for (const b of BIOMES) expect(b.music.track).toBe(`music/${b.id}.mp3`);
  });
});
```
Also add `beforeEach` to the vitest import at the top of the file if it is not already there.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run tests/music.test.js`
Expected: FAIL. `trackRate` and `TRACK_RATE` are not exported, `loadTracks` is not a function, and `track` is undefined.

- [ ] **Step 3: Implement in `src/audio/music.js`**

Add after the existing constants:
```js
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
```

Inside `createMusic`, add this state after `let noise = null;`:
```js
  let rawTempo = 1;
  let playing = false;
  let track = null; // { src, gain, url }
  const raw = new Map(); // url → bytes ainda não decodificados
  const buffers = new Map(); // url → AudioBuffer
```

Change `ensure()` so that, after the `if (!master) { … }` block and before `return ctx;`, it decodes pending bytes:
```js
    if (raw.size) decodePending(ctx);
```

Add these helpers inside `createMusic`, before `return {`:
```js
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
```

Replace `play`, `stop` and `setTempo` in the returned object, and add `loadTracks` and `currentTrack`:
```js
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
```
Keep `toggleMute` and `duck` unchanged. They act on `master`, which the track gain feeds into.

Note: `ensure()` returns `null` while there is no AudioContext (before the first user gesture). The bytes then stay in `raw` and are decoded on the first `play` (`ensure()` runs there). This is the case the "sem AudioContext" test covers.

Biomes: inside each biome's `music: { … }` object, add as the first property:
- `src/biomes/floresta.js`: `track: 'music/floresta.mp3',`
- `src/biomes/canion.js`: `track: 'music/canion.mp3',`
- `src/biomes/caverna.js`: `track: 'music/caverna.mp3',`
- `src/biomes/templo.js`: `track: 'music/templo.mp3',`

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run tests/music.test.js`, then `npm test`.
Expected: all pass, including the pre-existing duck/mute/stall tests and the biome theme tests.

- [ ] **Step 5: Commit**

```bash
git add src/audio/music.js src/biomes/floresta.js src/biomes/canion.js src/biomes/caverna.js src/biomes/templo.js tests/music.test.js
git commit -m "feat: faixas gravadas por bioma com reserva na música gerada"
```

---

### Task 2: Load tracks at boot, credits, and commit the audio files

**Files:**
- Modify: `src/main.js`
- Modify: `index.html` (the menu credits)
- Add to git: `public/music/floresta.mp3`, `public/music/canion.mp3`, `public/music/caverna.mp3`, `public/music/templo.mp3`, `public/music/CREDITS.txt` (already on disk)

**Interfaces:**
- Consumes: `music.loadTracks(urls)` and `biome.music.track` from Task 1, and `BIOMES` from `src/biomes/index.js`.

- [ ] **Step 1: Start loading tracks at boot**

In `src/main.js`, change the import `import { biomeAt } from './biomes/index.js';` to `import { BIOMES, biomeAt } from './biomes/index.js';`. Then add this right before the final `requestAnimationFrame(frame);`:
```js
music.loadTracks(BIOMES.map((b) => b.music.track).filter(Boolean));
```
It is not awaited, because the menu never waits for music.

- [ ] **Step 2: Credits line**

In `index.html`, right after `<p class="help">Modelos 3D: Kenney.nl (CC0)</p>`, add:
```html
      <p class="help">Músicas (CC0, OpenGameArt): MintoDog · congusbongus · vitalezzz · Eldritch Grim</p>
```

- [ ] **Step 3: Verify**

Run: `npm test` (all pass) and `npm run build`. Then check that the files ship: `ls dist/music` must list the 4 mp3 files and `CREDITS.txt`.

- [ ] **Step 4: Commit**

```bash
git add src/main.js index.html public/music
git commit -m "feat: carrega as músicas dos biomas e créditos no menu"
```

---

### Task 3: Controller browser check

Not an implementer task. In the dev server and in the GitHub Pages build:
- the tracks are fetched with no 404s;
- after starting a game, `music.currentTrack()` equivalent behavior holds: a looping track source plays, and when the biome changes the track changes;
- M mutes, voice ducking still works, and pause stops the music;
- there are no console errors.
