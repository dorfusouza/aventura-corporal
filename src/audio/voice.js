export const PHRASES = {
  jump: 'Pula!',
  duck: 'Agacha!',
  punch: 'Soco!',
  left: 'Esquerda!',
  right: 'Direita!',
  stay: 'Fica!',
  praise: ['Boa!', 'Isso aí!', 'Mandou bem!', 'Show!', 'Arrasou!'],
  oops: 'Opa!',
  go: 'Vai, vai, vai!',
  tutorial: {
    intro: 'Vamos aprender a jogar!',
    jump: 'Pule por cima do tronco!',
    duck: 'Agache para passar por baixo!',
    left: 'Vá para a esquerda!',
    right: 'Vá para a direita!',
    punch: 'Dê um soco nas toras!',
    run: 'Corra no lugar!',
    center: 'Volte para o meio!',
    stationDone: 'Muito bem!',
    done: 'Muito bem! Você está pronto!',
  },
};

export function randomPraise(rnd = Math.random) {
  return PHRASES.praise[Math.floor(rnd() * PHRASES.praise.length)];
}

export function phraseFor(o) {
  if (o.type === 'lane') {
    if (o.hint < 0) return PHRASES.left;
    if (o.hint > 0) return PHRASES.right;
    return PHRASES.stay;
  }
  return PHRASES[o.type];
}

export function pickVoice(voices) {
  const isBR = (v) => v.lang?.toLowerCase().replace('_', '-') === 'pt-br';
  const br = voices.filter(isBR);
  return (
    br.find((v) => /natural|online/i.test(v.name ?? '')) ??
    br.find((v) => /google/i.test(v.name ?? '')) ??
    br[0] ??
    voices.find((v) => v.lang?.toLowerCase().startsWith('pt')) ??
    null
  );
}

export function createVoice(synth = globalThis.speechSynthesis) {
  let enabled = true;
  let voice = null;
  const load = () => {
    voice = pickVoice(synth?.getVoices?.() ?? []);
  };
  load();
  synth?.addEventListener?.('voiceschanged', load);

  return {
    say(text) {
      if (!synth || !enabled || !text) return;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'pt-BR';
      if (voice) u.voice = voice;
      u.rate = 1.35;
      u.pitch = 1.35;
      u.volume = 1;
      setTimeout(() => synth.speak(u), 0); // cancel() síncrono + speak adiado evita fala engolida
    },
    toggle() {
      enabled = !enabled;
      if (!enabled) synth?.cancel();
      return enabled;
    },
  };
}
