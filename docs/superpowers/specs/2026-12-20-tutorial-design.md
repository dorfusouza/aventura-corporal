# Tutorial / Aquecimento — Design

Data: 2026-12-20 · Projeto: Aventura Corporal · Ramo: `feat/runner`

## Objetivo

Ensinar a jogar, principalmente crianças que não leem bem. São estações guiadas, um movimento por vez. Uma voz explica cada movimento e o cenário 3D mostra o obstáculo real que ele vence. Não há vidas, erro nem pressa. Serve também como aquecimento antes da partida.

## Decisões do usuário

- Formato: **estações guiadas**. São movimentos isolados, e o jogo espera a pessoa acertar.
- Acesso: **botão próprio no menu**, "🎓 Aprender a jogar". Quem já sabe vai direto para a partida.
- Visual: **cenário da floresta parado, com o obstáculo real parado à frente** e o aro colorido do comando.
- Inclui uma estação final de **correr no lugar**, usada no modo Difícil.

## Fluxo

1. Menu → "🎓 Aprender a jogar". Funciona nos modos câmera e teclado, com o mesmo seletor de modo dos outros botões.
2. Modo câmera: a calibração é a mesma de hoje (`startCalibration`). Ao concluir, entra na fase `tutorial`, e não em `playing`. Modo teclado: vai direto para `tutorial`.
3. As estações rodam em ordem fixa (tabela abaixo).
4. No fim, a voz diz "Muito bem! Você está pronto!" e aparece a tela `tutorial-done` com os botões **Jogar Fácil**, **Jogar Difícil** e **Menu**. Jogar Fácil e Jogar Difícil iniciam a partida direto, sem recalibrar, porque o detector já está calibrado. No modo teclado também não há calibração.
5. Teclas durante o tutorial:
   - **Enter** pula a estação atual.
   - **Esc** volta ao menu.
   - **P**, **V**, **M** e **Q** continuam funcionando como hoje.
6. Corpo fora do quadro (modo câmera): o tutorial pausa como a partida (`pause('body')`) e retoma quando o corpo volta. A retomada leva à fase `tutorial`, não a `playing`.

## Estações

| # | id | Pedido | Obstáculo mostrado | Voz da instrução | Conta um acerto quando |
|---|---|---|---|---|---|
| 1 | `jump` | 3× | jump do bioma 0 (tronco baixo), aro amarelo | "Pule por cima do tronco!" | `input.jump === true` |
| 2 | `duck` | 3× | duck do bioma 0 (viga alta), aro azul | "Agache para passar por baixo!" | `ducking` passa de `false` para `true` |
| 3 | `left` | 3× | lane com `blocked: [0, 1]`, `hint: -1` | "Vá para a esquerda!" | `lane` passa a `-1` vindo de outro valor |
| 4 | `right` | 3× | lane com `blocked: [-1, 0]`, `hint: 1` | "Vá para a direita!" | `lane` passa a `1` vindo de outro valor |
| 5 | `punch` | 3× | punch do bioma 0 (pilha de toras), aro laranja | "Dê um soco nas toras!" | `input.punch === true` |
| 6 | `run` | 5 s | nenhum obstáculo, só a trilha | "Corra no lugar!" | acumula `dt` enquanto `cadence ≥ 1.0` até somar 5 s |

- **Entre repetições de esquerda e direita:** é preciso sair da faixa-alvo antes de contar de novo, por causa da regra de transição. Depois de cada acerto em `left`/`right`, a voz diz "Volte para o meio!".
- **Ao acertar:**
  - toca `sfx.play('hit')`;
  - em `punch`, o obstáculo quebra com o burst que já existe; nas outras estações ele some;
  - a voz diz um elogio (`randomPraise()`);
  - o HUD mostra o progresso "1/3";
  - depois de **0,8 s**, o próximo obstáculo aparece. Durante esses 0,8 s, os acertos são ignorados.
- **Ao concluir uma estação:** a voz diz "Muito bem!". A próxima começa depois de **1,2 s** e a instrução nova é falada.
- **Repetição da instrução:** se não houver acerto por **6 s**, a voz repete a instrução e a contagem recomeça.
- **Estação `run`:**
  - a trilha anda com velocidade `min(cadence / 2.5, 1) × 6` m/s;
  - o HUD mostra uma barra de progresso de 0 a 5 s;
  - parar de correr não zera o progresso, só para de somar;
  - no modo teclado, a cadência vem de toques repetidos na tecla **W**, como hoje.

## Arquitetura

### `src/game/tutorial.js` (novo, lógica pura, sem DOM e sem three.js)

```js
export const STATIONS = [ /* id, reps|seconds, phrase, obstacle spec */ ];
export function createTutorial(opts?) // → state
export function stepTutorial(state, input, dt) // → array de eventos
export function skipStation(state) // → eventos
```

- **Estado:** `{ index, count, runTime, cooldown, idle, prevLane, prevDucking, done }`.
- **Eventos:**
  - `{ type: 'instruct', station }`: no início de cada estação e a cada repetição por inatividade;
  - `{ type: 'hit', station, count, total }`;
  - `{ type: 'center' }`: depois de um acerto em left/right;
  - `{ type: 'stationDone', station }`;
  - `{ type: 'done' }`.
- **Durante o `cooldown`** (0,8 s depois de um acerto, ou 1,2 s depois de uma estação), nenhum acerto conta. Mesmo assim, `prevLane` e `prevDucking` continuam sendo atualizados, para evitar acertos fantasmas.
- `stepTutorial` não lê o relógio, só `dt`. Isso a deixa determinística e testável.

### `src/main.js`

- Nova fase `tutorial`. O fluxo de calibração ganha um destino: `app.after = 'tutorial' | 'game'`.
- `startTutorial()` faz o seguinte:
  - `world.reset(biomeAt(0))`;
  - `music.play(biomeAt(0).music)` com volume abaixado;
  - `hud.show(null)`;
  - cria o estado do tutorial.
- `tickTutorial(dt)`:
  - lê o input (`readInput()`) e chama `stepTutorial`;
  - trata os eventos com voz, som e HUD;
  - monta um "game" falso para `world.sync`: `{ obstacles: [obstáculo da estação em at = distance + 8], distance, speed, biomeIndex: 0 }`. A `distance` só aumenta na estação `run`;
  - o obstáculo usa `warned: true`, para o aro aparecer, e `resolved/result: 'hit'` depois do acerto, para disparar o burst ou esconder o obstáculo como na partida;
  - cada repetição usa um `id` novo, para o mundo construir um obstáculo novo.
- O HUD de comando reaproveita `hud.setCommand(obstacle, 1)`, que mostra o rótulo grande e a cor. Ele ganha um campo de progresso.
- Enter e Esc só agem na fase `tutorial` (e na tela `tutorial-done`, para Esc).

### `src/ui/hud.js` + `index.html` + `style.css`

- Botão `[data-tutorial]` no menu.
- `hud.setProgress(text | null)`: um texto pequeno sob o rótulo do comando, como "2/3", ou uma barra na estação run.
- Tela `tutorial-done` com três botões.
- Linha de ajuda do tutorial: "Enter pula a estação · Esc volta ao menu".

### `src/audio/voice.js`

- Novas frases em `PHRASES.tutorial`:
  - `jump`: "Pule por cima do tronco!"
  - `duck`: "Agache para passar por baixo!"
  - `left`: "Vá para a esquerda!"
  - `right`: "Vá para a direita!"
  - `punch`: "Dê um soco nas toras!"
  - `run`: "Corra no lugar!"
  - `center`: "Volte para o meio!"
  - `stationDone`: "Muito bem!"
  - `done`: "Muito bem! Você está pronto!"
  - `intro`: "Vamos aprender a jogar!"

## O que não muda

- Regras, vidas, metros, recordes, gestos e calibração não mudam. O tutorial não grava recorde nem conta como partida.
- `scene.js` não precisa de API nova, porque o tutorial alimenta `world.sync` com o mesmo formato da partida.

## Erros e bordas

- **Modelos não carregados:** os obstáculos usam a forma simples que já existe como fallback.
- **Voz indisponível:** o texto do HUD continua ensinando.
- **Aba escondida:** pausa como na partida.
- **Saída pelo meio:** Esc ou fim do tutorial volta ao estado de menu limpo (`keyboard.reset()`, `music.stop()`).

## Testes (Vitest)

`tests/tutorial.test.js`:

- O início emite `instruct` para `jump`.
- 3 entradas `jump: true`, separadas pelo cooldown, geram `stationDone` e `instruct` para `duck`.
- Um pulo durante o cooldown não conta.
- `duck` conta só na borda `false → true`. Manter agachado não soma.
- `left` conta só na transição para `-1`. Ficar em `-1` não soma, e é preciso sair e voltar. Emite `center`.
- `run` soma tempo só com `cadence ≥ 1.0`, e conclui com 5 s acumulados.
- 6 s sem acerto emitem `instruct` de novo.
- `skipStation` avança, e na última estação emite `done`.
- A sequência completa termina com `done` e `state.done === true`.

O fluxo em `main.js` (fases e telas) é conferido no navegador pelo controlador.
