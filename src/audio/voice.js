export const PHRASES = {
  jump: 'Pula!',
  duck: 'Agacha!',
  punch: 'Soco!',
  left: 'Esquerda!',
  right: 'Direita!',
  stay: 'Fica!',
  praise: ['Boa!', 'Isso aí, campeão!', 'Mandou muito!', 'Você é fera!', 'Show de bola!', 'Arrasou!'],
  oops: 'Bora! Você consegue!',
  go: 'Vai, vai, vai!',
  punchPraise: ['Que golpe!', 'Pancada!', 'Na mosca!'],
  start: 'Preparado? Vamos com tudo!',
  milestone: (m) => `${m} metros! Continua assim!`,
  biome: (name) => `Bem-vindo: ${name}! Vamos com tudo!`,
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

export function randomPunchPraise(rnd = Math.random) {
  return PHRASES.punchPraise[Math.floor(rnd() * PHRASES.punchPraise.length)];
}

export function milestoneCrossed(prev, cur, every = 100) {
  const a = Math.floor(prev / every);
  const b = Math.floor(cur / every);
  return b > a && b > 0 ? b * every : null;
}

const MALE = /\b(antonio|donato|fabio|daniel|felipe|humberto|julio|nicolau|valerio|ricardo)\b/i;

export function isMaleVoice(v) {
  return !!v && MALE.test(v.name ?? '');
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
  const neural = (v) => /natural|online/i.test(v.name ?? '');
  return (
    br.find((v) => isMaleVoice(v) && neural(v)) ??
    br.find(isMaleVoice) ??
    br.find(neural) ??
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
      const male = isMaleVoice(voice);
      u.rate = male ? 1.25 : 1.35;
      u.pitch = male ? 1.0 : 1.35;
      u.volume = 1;
      setTimeout(() => synth.speak(u), 0); // cancel() síncrono + speak adiado evita fala engolida
    },
    unlock() {
      if (!synth || !enabled) return;
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      synth.speak(u); // síncrono, dentro do gesto: o iOS libera a fala depois disso
    },
    toggle() {
      enabled = !enabled;
      if (!enabled) synth?.cancel();
      return enabled;
    },
  };
}
