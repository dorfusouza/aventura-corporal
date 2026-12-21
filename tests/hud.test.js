import { describe, it, expect, vi, afterEach } from 'vitest';
import { commandLabel, createHud, powWord, POW_WORDS } from '../src/ui/hud.js';

describe('commandLabel', () => {
  it('mostra o comando de cada obstáculo', () => {
    expect(commandLabel({ type: 'jump' })).toBe('⬆ PULE');
    expect(commandLabel({ type: 'duck' })).toBe('⬇ AGACHE');
    expect(commandLabel({ type: 'punch' })).toBe('👊 SOCO');
  });
  it('mostra a direção da faixa livre', () => {
    expect(commandLabel({ type: 'lane', hint: -1 })).toBe('⬅ ESQUERDA');
    expect(commandLabel({ type: 'lane', hint: 1 })).toBe('➡ DIREITA');
    expect(commandLabel({ type: 'lane', hint: 0 })).toBe('✔ FIQUE');
  });
});

describe('setCommand', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('define a cor do anel pelo tipo de comando', () => {
    const props = {};
    const command = {
      classList: { add() {}, remove() {} },
      querySelector: () => ({ textContent: '' }),
      style: {
        setProperty: (k, v) => { props[k] = v; },
        getPropertyValue: (k) => props[k] ?? '',
      },
    };
    const canvas = { getContext: () => ({}) };
    vi.stubGlobal('document', { getElementById: (id) => (id === 'command' ? command : canvas) });
    createHud().setCommand({ type: 'duck', hint: 0 }, 0.5);
    expect(document.getElementById('command').style.getPropertyValue('--cmd')).toBe('#4da6ff');
  });
});

describe('setProgress', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('mostra e esconde o progresso da estação', () => {
    const classes = new Set(['hidden']);
    const el = {
      textContent: '',
      classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) },
    };
    const canvas = { getContext: () => ({}) };
    vi.stubGlobal('document', { getElementById: (id) => (id === 'cmd-progress' ? el : canvas) });
    const hud = createHud();
    hud.setProgress('2/3');
    expect(el.textContent).toBe('2/3');
    expect(classes.has('hidden')).toBe(false);
    hud.setProgress(null);
    expect(classes.has('hidden')).toBe(true);
  });
});

describe('powWord', () => {
  it('sorteia uma onomatopeia de quadrinho', () => {
    expect(POW_WORDS).toEqual(['POW!', 'BAM!', 'TUM!', 'CRÁ!']);
    expect(powWord(() => 0)).toBe('POW!');
    expect(powWord(() => 0.99)).toBe('CRÁ!');
  });
});

describe('controles na tela', () => {
  afterEach(() => vi.unstubAllGlobals());
  function stubDom() {
    const els = {};
    const el = (id) => (els[id] ??= {
      id, textContent: '', hidden: new Set(['hidden']),
      classList: { toggle(c, on) { on ? els[id].hidden.add(c) : els[id].hidden.delete(c); }, add(c) { els[id].hidden.add(c); }, remove(c) { els[id].hidden.delete(c); } },
      getContext: () => ({}),
    });
    vi.stubGlobal('document', { getElementById: el });
    return els;
  }
  const isHidden = (e) => e.hidden.has('hidden');
  it('botão de correr, botões da pausa e do tutorial', () => {
    const els = stubDom();
    const hud = createHud();
    hud.setRunPad(true);
    expect(isHidden(els['run-pad'])).toBe(false);
    hud.setRunPad(false);
    expect(isHidden(els['run-pad'])).toBe(true);
    hud.setPauseButtons(true);
    expect(isHidden(els['btn-resume'])).toBe(false);
    hud.setPauseButtons(false);
    expect(isHidden(els['btn-resume'])).toBe(true);
    hud.setTutorialHelp(true);
    expect(isHidden(els['tb-skip'])).toBe(false);
    expect(isHidden(els['tb-exit'])).toBe(false);
    hud.setTutorialHelp(false);
    expect(isHidden(els['tb-skip'])).toBe(true);
  });
  it('ícones de som', () => {
    const els = stubDom();
    const hud = createHud();
    hud.setMuteIcons({ music: false, voice: true });
    expect(els['tb-music'].textContent).toBe('🔇');
    expect(els['tb-voice'].textContent).toBe('🔊');
    hud.setMuteIcons({ music: true, voice: false });
    expect(els['tb-music'].textContent).toBe('🎵');
    expect(els['tb-voice'].textContent).toBe('🔈');
  });
});
