# Aventura Corporal — Runner por movimento (design)

**Data:** 2026-12-20
**Status:** aprovado em brainstorming, aguardando revisão da especificação

## 1. Visão geral

Jogo web de aventura em 3D, em primeira pessoa, controlado pelo corpo via webcam
(MediaPipe Pose), inspirado no *Reflex Ridge* do Kinect Adventures. O jogador
percorre uma expedição por biomas desviando de obstáculos com movimentos reais:
pular, agachar, passo para os lados e soco. Não há pontuação: o resultado é a
**distância percorrida em metros**, e cada erro custa **uma vida** (3 no total).

Público: crianças e adultos, jogando em casa por hobby.

### Fora do escopo desta versão (expansões futuras)

- Modo dança (pontuação por comparação com vídeo de referência).
- Movimentos de pose/MIRROR e silhueta.
- Mapas e biomas adicionais além dos 4 iniciais.
- Modo de dificuldade intermediário (Normal/híbrido).
- Multijogador, ranking online, contas.

## 2. Stack e projeto

- **Vite + JavaScript puro** (ES modules, sem TypeScript, sem framework de UI).
- `three` para o 3D; `@mediapipe/tasks-vision` (`PoseLandmarker`) para a pose.
- **Vitest** para testes.
- Local: `C:\Codigos\aventura-corporal`. Roda com `npm run dev` em `localhost`.
- Navegadores-alvo: Chrome e Edge recentes, desktop/notebook com webcam.

## 3. Arquitetura

```
aventura-corporal/
├─ index.html
├─ src/
│  ├─ main.js            inicialização e loop principal (requestAnimationFrame)
│  ├─ input/keyboard.js  controle de teclado que emite os mesmos eventos do corpo
│  ├─ pose/
│  │  ├─ camera.js       acesso à webcam (getUserMedia)
│  │  ├─ tracker.js      PoseLandmarker: frame → 33 landmarks + visibilidade
│  │  └─ gestures.js     landmarks → eventos/estados de movimento (puro)
│  ├─ game/
│  │  ├─ rules.js        estado da partida: vidas, metros, velocidade, acertos/erros (puro)
│  │  └─ spawner.js      geração de obstáculos por bioma e dificuldade (puro, semente opcional)
│  ├─ world/
│  │  ├─ scene.js        renderer, câmera 1ª pessoa, pista, luz, neblina
│  │  └─ obstacles.js    construção dos modelos low-poly dos obstáculos
│  ├─ biomes/            floresta.js, canion.js, caverna.js, templo.js, index.js
│  ├─ audio/sfx.js       efeitos sonoros sintetizados (Web Audio)
│  └─ ui/hud.js          HUD e telas em HTML/CSS sobre o canvas
└─ tests/                testes Vitest de gestures, rules e spawner
```

**Fluxo de dados (unidirecional):**
`webcam → tracker → gestures → rules → world + hud + sfx`

O teclado entra no mesmo ponto que `gestures`, produzindo o mesmo formato de
entrada para `rules`.

**Princípios:**
- `gestures.js`, `rules.js` e `spawner.js` não importam Three.js, DOM nem câmera.
  Recebem dados e tempo (`dt`/timestamp) e devolvem dados. São testáveis isoladamente.
- `world` e `hud` apenas desenham o estado produzido por `rules`; não decidem regras.
- Um bioma é um módulo de dados. Adicionar um bioma = adicionar um arquivo e
  registrá-lo em `biomes/index.js`.

### Interface entre módulos

Entrada do jogador por frame (produzida por `gestures` ou `keyboard`):

```js
{
  lane: -1 | 0 | 1,        // faixa atual (estado)
  ducking: boolean,        // agachado (estado)
  jump: boolean,           // pulo detectado neste frame (evento)
  punch: boolean,          // soco detectado neste frame (evento)
  cadence: number,         // passos por segundo (0 se parado)
  bodyVisible: boolean     // corpo detectado com confiança suficiente
}
```

`rules.update(state, input, dt)` devolve o novo estado e uma lista de eventos
(`hit`, `miss`, `biomeChanged`, `lifeGained`, `gameOver`) consumidos por world,
hud e sfx.

## 4. Detecção de movimentos

**Modelo:** `PoseLandmarker` *lite*, delegate GPU, modo vídeo, ~30 fps. Troca
para *full* se o desempenho permitir. Landmarks suavizados (filtro One Euro ou
média exponencial) antes da detecção. A imagem é espelhada.

**Calibração (3 s, a cada partida):** jogador parado, de frente, corpo inteiro
visível, a 2–3 m da câmera. Registra:
- `hipY0`, `hipX0`: centro do quadril neutro;
- `headY0`, `ankleY0`: altura neutra da cabeça e dos tornozelos;
- `torso`: distância média ombros→quadril (unidade de medida);
- `shoulderW`: largura dos ombros.

Todos os limites são expressos nessas unidades, valendo para qualquer altura
de jogador e distância de câmera. Os valores abaixo são **iniciais** e serão
ajustados em teste real (crianças e adultos); ficam num objeto de configuração
único.

| Movimento | Regra | Tipo |
|---|---|---|
| Pular | quadril **e** média dos tornozelos acima do neutro por ≥ 0,15 `torso` | evento; intervalo mínimo 600 ms |
| Agachar | cabeça **e** quadril abaixo do neutro por ≥ 0,30 `torso` | estado |
| Faixa | `hipX − hipX0` > 0,6 `shoulderW` → direita; < −0,6 → esquerda; histerese de 0,15 `shoulderW` | estado |
| Soco | velocidade do punho em direção à câmera (z) acima do limite **e** cotovelo > 150° | evento; intervalo mínimo 400 ms |
| Correr | subidas alternadas dos joelhos acima do limite; passos/s suavizados | contínuo |

**Risco do soco:** a profundidade (z) do MediaPipe é ruidosa. Se o soco frontal
se mostrar pouco confiável em teste, o plano B é aceitar soco para o alto
(punho acima da cabeça) ou para o lado. A troca fica isolada em `gestures.js`.

**Perda do corpo:** se não houver pessoa ou a visibilidade dos pontos-chave
(ombros, quadris, tornozelos) cair abaixo de 0,5 por mais de 300 ms,
`bodyVisible = false`; o jogo pausa com "Volte para a frente da câmera". Não
há perda de vida por isso.

## 5. Regras do jogo

### Obstáculos

| Obstáculo | Comando | Passa se |
|---|---|---|
| Baixo no chão (tronco, rocha) | PULE | houve pulo dentro de ±0,4 s da chegada |
| Alto (galho, arco) | AGACHE | `ducking` verdadeiro na chegada |
| Bloqueio de faixa (1 ou 2 faixas) | ⬅ / ➡ | jogador numa faixa livre na chegada |
| Quebrável (cristal, caixa) | SOCO | houve soco enquanto o aviso estava ativo |

O ícone do comando aparece no alto da tela com um anel de contagem regressiva
durante o tempo de aviso antes da chegada. Um único comando ativo por vez.

### Vidas e fim de partida

- 3 vidas iniciais, máximo 3.
- Erro: −1 vida, flash de tela, obstáculo removido, **2 s de invulnerabilidade**.
- Concluir um bioma: **+1 vida** (sem passar de 3).
- Fim de jogo ao chegar a 0 vidas: tela com metros percorridos e recorde.
- Recorde salvo em `localStorage`, separado por dificuldade.

### Dificuldade

| Parâmetro | Easy | Hard |
|---|---|---|
| Avanço | automático, velocidade inicial baixa | proporcional à cadência de corrida |
| Aviso inicial | 2,0 s | 1,2 s |
| Aviso mínimo | 1,4 s | 0,8 s |
| Espaçamento | grande | menor |

- **Hard:** cadência 0 → o personagem desacelera até parar; ~2,5 passos/s →
  velocidade máxima do nível. Parado, nenhum obstáculo chega e nenhum metro é somado.
- **Progressão:** cada bioma tem 500 m. A cada bioma concluído, a velocidade
  (Easy) ou o teto de velocidade (Hard) sobe ~10% e o aviso diminui ~10%, até o
  mínimo. Depois do templo, a sequência recomeça na floresta, mantendo a
  dificuldade acumulada.
- Ordem dos biomas: floresta → cânion → caverna de cristais → templo.

### Pausa

Tecla `P` ou perda do corpo pausam. A retomada tem contagem de 3 s.

## 6. Mundo 3D

- Pista de 3 faixas; câmera em 1ª pessoa na altura dos olhos. O mundo se move
  em direção à câmera (esteira), com segmentos de pista e cenário reciclados.
- A câmera reage ao corpo: sobe no pulo, desce no agacho, desliza na troca de
  faixa e balança no ritmo da corrida (Hard).
- Todos os modelos são low-poly gerados por código (cones, icosaedros
  deformados, octaedros, cilindros, caixas). Sem arquivos de modelo externos.
- Cada bioma define: cor do céu, neblina, cor e textura simples do chão,
  objetos laterais e o visual dos 4 tipos de obstáculo.
- Transição entre biomas (~2 s): fade, nome do bioma em destaque e "+1 ❤"
  quando houver ganho de vida.
- Meta: 60 fps no render; uso de geometrias compartilhadas/instanciadas.

## 7. Interface e áudio

**HUD (HTML sobre o canvas):** vidas no canto superior esquerdo, metros no canto
superior direito, ícone do comando com anel no topo central, miniatura da webcam
com esqueleto desenhado no canto inferior (borda vermelha quando o corpo some).

**Telas:** início (escolha Easy/Hard, prévia da câmera), calibração ("fique
parado… 3, 2, 1"), pausa, transição de bioma, fim de jogo (metros, recorde,
jogar de novo).

**Áudio:** efeitos sintetizados via Web Audio, sem arquivos: aviso de comando,
acerto, erro, troca de bioma, fim de jogo.

## 8. Tratamento de erros

- Câmera negada ou ausente: mensagem explicativa e opção de jogar pelo teclado.
- Falha ao carregar o modelo de pose: mensagem e botão "tentar novamente".
- Aba em segundo plano: o jogo pausa (`visibilitychange`).

**Teclado (desenvolvimento e alternativa):** setas ⬅ ➡ para a faixa, Espaço para
pular, ⬇ (segurado) para agachar, `F` para soco, `W` repetido simula a corrida
no Hard, `P` pausa.

## 9. Testes

- **Vitest — `gestures.js`:** sequências sintéticas de landmarks para pulo,
  agacho, passo lateral (incluindo histerese), soco, corrida (cadência) e
  perda de visibilidade; inclinar o tronco não deve gerar pulo/agacho.
- **Vitest — `rules.js`:** simulação passo a passo: acerto e erro de cada
  comando, perda de vida, invulnerabilidade, vida por bioma com teto de 3,
  progressão de dificuldade, fim de jogo, comportamento parado no Hard.
- **Vitest — `spawner.js`:** com semente fixa, respeito ao espaçamento e um
  comando por vez; bloqueios sempre deixam ao menos uma faixa livre.
- **Manual:** partida completa pelo teclado; partida com webcam para calibrar
  limites com um adulto e, se possível, uma criança.

## 10. Critérios de pronto

- Partida completa jogável com webcam em Easy e Hard, nos 4 biomas, até o fim de jogo.
- Os 4 movimentos reconhecidos de forma confiável por um adulto a 2–3 m da câmera
  (soco possivelmente no formato do plano B).
- 60 fps no 3D numa máquina de desenvolvimento comum; pose a ~30 fps.
- Testes Vitest passando.
- Recorde salvo e exibido por dificuldade.
