// Todos os parâmetros ajustáveis do jogo. Distâncias de gesto em
// "tamanhos de tronco" (torso) ou "larguras de ombro" (shoulderW).
export const GESTURE = {
  smoothingAlpha: 0.5,      // 1 = sem suavização
  visibilityMin: 0.5,
  lostMs: 300,
  jumpRise: 0.15,           // torso
  jumpCooldownMs: 600,
  duckDrop: 0.3,            // torso
  laneOffset: 0.6,          // shoulderW
  laneHysteresis: 0.15,     // shoulderW
  punchMode: 'forward',     // 'forward' | 'up' (plano B)
  punchZSpeed: 3,           // torso por segundo em direção à câmera
  punchElbowDeg: 150,
  punchUpMargin: 0.2,       // torso acima do nariz (modo 'up')
  punchCooldownMs: 400,
  kneeLift: 0.25,           // torso
  cadenceWindowMs: 2000,
  mirror: true,
};

export const GAME = {
  laneWidth: 2.2,           // metros
  biomeLength: 500,
  biomeSafeStart: 40,       // sem obstáculos nos primeiros 40 m de um bioma
  biomeSafeEnd: 15,         // nem nos últimos 15 m
  spawnAhead: 150,
  maxLives: 3,
  invulnerableS: 2,
  jumpWindowS: 0.4,
  stepUp: 0.1,              // +10% velocidade / −10% aviso por bioma
  hardAccel: 2,             // resposta da velocidade à cadência (1/s)
  modes: {
    easy: { speed: 6, warn: 2.0, minWarn: 1.4, gap: 45, minGap: 30 },
    hard: { speed: 9, warn: 1.2, minWarn: 0.8, gap: 30, minGap: 18, maxCadence: 2.5 },
  },
};

export const CALIBRATION_MS = 3000;
export const POSE_INTERVAL_MS = 33;

export const COMMAND_COLORS = { jump: '#ffd34d', duck: '#4da6ff', lane: '#ff4d6d', punch: '#ff9a3c' };
