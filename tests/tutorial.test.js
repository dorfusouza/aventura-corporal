import { describe, it, expect } from 'vitest';
import { TUTORIAL, STATIONS, createTutorial, startTutorial, stepTutorial, skipStation, currentStation } from '../src/game/tutorial.js';

const IDLE = { lane: 0, ducking: false, jump: false, punch: false, cadence: 0, bodyVisible: true };
const inp = (o) => ({ ...IDLE, ...o });
const types = (evs) => evs.map((e) => e.type);

function wait(st, seconds, input = IDLE) {
  const out = [];
  for (let t = 0; t < seconds - 1e-9; t += 0.1) out.push(...stepTutorial(st, input, 0.1));
  return out;
}

function skipTo(st, id) {
  while (currentStation(st).id !== id) skipStation(st);
}

describe('tutorial', () => {
  it('tem as seis estações na ordem certa', () => {
    expect(STATIONS.map((s) => s.id)).toEqual(['jump', 'duck', 'left', 'right', 'punch', 'run']);
    expect(STATIONS[2].obstacle).toEqual({ type: 'lane', blocked: [0, 1], hint: -1 });
    expect(STATIONS[3].obstacle).toEqual({ type: 'lane', blocked: [-1, 0], hint: 1 });
    expect(STATIONS[5].obstacle).toBeNull();
  });

  it('começa instruindo o pulo', () => {
    const st = createTutorial();
    const evs = startTutorial(st);
    expect(evs).toEqual([{ type: 'instruct', station: STATIONS[0] }]);
    expect(currentStation(st).id).toBe('jump');
  });

  it('conta pulos e respeita o intervalo depois de cada acerto', () => {
    const st = createTutorial();
    startTutorial(st);
    let evs = stepTutorial(st, inp({ jump: true }), 0.016);
    expect(evs).toEqual([{ type: 'hit', station: STATIONS[0], count: 1, total: 3 }]);
    expect(st.pending).toBe('hit');
    evs = stepTutorial(st, inp({ jump: true }), 0.016); // durante o intervalo: não conta
    expect(evs).toEqual([]);
    expect(st.count).toBe(1);
    wait(st, TUTORIAL.hitCooldown);
    expect(st.pending).toBeNull();
    expect(types(stepTutorial(st, inp({ jump: true }), 0.016))).toEqual(['hit']);
  });

  it('três acertos concluem a estação e instruem a próxima depois do intervalo', () => {
    const st = createTutorial();
    startTutorial(st);
    const all = [];
    for (let i = 0; i < 3; i++) {
      all.push(...stepTutorial(st, inp({ jump: true }), 0.016));
      all.push(...wait(st, TUTORIAL.hitCooldown));
    }
    expect(types(all)).toEqual(['hit', 'hit', 'hit', 'stationDone']);
    expect(st.pending).toBe('station');
    const next = wait(st, TUTORIAL.stationCooldown);
    expect(next).toEqual([{ type: 'instruct', station: STATIONS[1] }]);
    expect(currentStation(st).id).toBe('duck');
  });

  it('agachar conta só na borda de subida', () => {
    const st = createTutorial();
    startTutorial(st);
    skipTo(st, 'duck');
    expect(types(stepTutorial(st, inp({ ducking: true }), 0.016))).toEqual(['hit']);
    wait(st, TUTORIAL.hitCooldown, inp({ ducking: true }));
    expect(stepTutorial(st, inp({ ducking: true }), 0.016)).toEqual([]); // continua agachado
    stepTutorial(st, inp({ ducking: false }), 0.016);
    expect(types(stepTutorial(st, inp({ ducking: true }), 0.016))).toEqual(['hit']);
  });

  it('esquerda conta na transição para -1, pede para voltar ao meio e não conta parado', () => {
    const st = createTutorial();
    startTutorial(st);
    skipTo(st, 'left');
    expect(currentStation(st).id).toBe('left');
    expect(types(stepTutorial(st, inp({ lane: -1 }), 0.016))).toEqual(['hit', 'center']);
    wait(st, TUTORIAL.hitCooldown, inp({ lane: -1 }));
    expect(stepTutorial(st, inp({ lane: -1 }), 0.016)).toEqual([]);
    stepTutorial(st, inp({ lane: 0 }), 0.016);
    expect(types(stepTutorial(st, inp({ lane: -1 }), 0.016))).toEqual(['hit', 'center']);
  });

  it('mudança de faixa durante o intervalo atualiza a faixa anterior (sem acerto fantasma)', () => {
    const st = createTutorial();
    startTutorial(st);
    skipTo(st, 'duck');
    skipStation(st); // termina duck: pausa antes de left
    stepTutorial(st, inp({ lane: -1 }), 0.016); // durante o intervalo da estação
    wait(st, TUTORIAL.stationCooldown, inp({ lane: -1 }));
    expect(stepTutorial(st, inp({ lane: -1 }), 0.016)).toEqual([]);
  });

  it('o último acerto de esquerda conclui sem pedir para voltar ao meio', () => {
    const st = createTutorial();
    startTutorial(st);
    skipTo(st, 'left');
    const all = [];
    for (let i = 0; i < 3; i++) {
      all.push(...stepTutorial(st, inp({ lane: -1 }), 0.016));
      all.push(...wait(st, TUTORIAL.hitCooldown, inp({ lane: 0 })));
    }
    expect(types(all)).toEqual(['hit', 'center', 'hit', 'center', 'hit', 'stationDone']);
  });

  it('corrida soma tempo só com cadência suficiente e conclui em 5 s', () => {
    const st = createTutorial();
    startTutorial(st);
    skipTo(st, 'run');
    expect(currentStation(st).id).toBe('run');
    wait(st, 2, inp({ cadence: 0.5 }));
    expect(st.runTime).toBe(0);
    wait(st, 3, inp({ cadence: 1.5 }));
    expect(st.runTime).toBeCloseTo(3, 5);
    wait(st, 1); // parou: não perde progresso
    expect(st.runTime).toBeCloseTo(3, 5);
    const evs = wait(st, 2.2, inp({ cadence: 2 }));
    expect(types(evs)).toEqual(['stationDone', 'done']);
    expect(st.done).toBe(true);
    expect(currentStation(st)).toBeNull();
  });

  it('repete a instrução depois de 6 s sem acerto', () => {
    const st = createTutorial();
    startTutorial(st);
    expect(wait(st, 5.9)).toEqual([]);
    expect(wait(st, 0.2)).toEqual([{ type: 'instruct', station: STATIONS[0] }]);
    expect(wait(st, 5.7)).toEqual([]); // o contador recomeçou depois da repetição
  });

  it('pular estações avança e a última termina o tutorial', () => {
    const st = createTutorial();
    startTutorial(st);
    expect(types(skipStation(st))).toEqual(['stationDone']);
    // Enter durante a pausa só adianta a próxima estação, sem concluí-la
    expect(skipStation(st)).toEqual([{ type: 'instruct', station: STATIONS[1] }]);
    expect(currentStation(st).id).toBe('duck');
    skipTo(st, 'run');
    expect(types(skipStation(st))).toEqual(['stationDone', 'done']);
    expect(st.done).toBe(true);
    expect(skipStation(st)).toEqual([]);
    expect(stepTutorial(st, inp({ jump: true }), 0.1)).toEqual([]);
  });

  it('pular durante o intervalo de acerto conclui só a estação atual', () => {
    const st = createTutorial();
    startTutorial(st);
    stepTutorial(st, inp({ jump: true }), 0.016);
    expect(types(skipStation(st))).toEqual(['stationDone']);
    expect(currentStation(st).id).toBe('jump');
    expect(st.pending).toBe('station');
    expect(wait(st, TUTORIAL.stationCooldown)).toEqual([{ type: 'instruct', station: STATIONS[1] }]);
  });

  it('rep muda a cada acerto e a cada estação (ids de obstáculo novos)', () => {
    const st = createTutorial();
    startTutorial(st);
    const r0 = st.rep;
    stepTutorial(st, inp({ jump: true }), 0.016);
    expect(st.rep).toBe(r0 + 1);
    skipStation(st);
    expect(st.rep).toBe(r0 + 2);
  });
});
