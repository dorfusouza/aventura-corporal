# Aventura Corporal — Reforma visual (design)

Data: 2026-12-20 · Status: aprovado pelo usuário (design em conversa); aguardando revisão desta especificação.

## 1. Objetivo

O jogo funciona, mas o visual (formas geométricas chapadas, céu liso, luz básica) "está muito pouco atrativo". Esta reforma troca o cenário e os obstáculos por modelos 3D prontos (Kenney Nature Kit, CC0) e acrescenta atmosfera, legibilidade para crianças e sensação de velocidade. **Regras, gestos, áudio e HUD de texto não mudam** — só o que é desenhado na tela (mais a cor do anel de comando no HUD).

Fora de escopo: câmera/enquadramento da webcam (adiado pelo usuário), novos biomas, animação de personagem, Quaternius (opcional futuro).

## 2. Modelos 3D

- Fonte: **Kenney Nature Kit 2.1** (CC0, glTF binário `.glb`, 5–30 KB cada). Baixado em scratchpad; só os modelos usados entram no repositório em `public/models/kenney/`, junto com `License.txt` do pacote.
- Orçamento: ≤ 60 arquivos, ≤ 800 KB no total.
- `src/world/assets.js` mantém um **manifesto** `MODELS` (nome lógico → arquivo) e carrega tudo **uma vez** com `GLTFLoader`, antes do menu ficar interativo ("Carregando cenário…").
- Instâncias reutilizam geometria e material do original (clone raso). `disposeObject` **não** descarta recursos marcados como compartilhados (`userData.shared = true`), para que trocar de bioma não destrua o cache.
- **Falha de carregamento não trava o jogo**: se um modelo não carregar, aquele item cai na forma procedural atual (`OBSTACLE_SHAPES`/`PROP_KINDS` existentes continuam como fallback) e um `console.warn` informa o arquivo.
- Recolorir: os modelos Kenney vêm com materiais de cor sólida. Um bioma pode pedir `tint` (cor multiplicada) por item — ex.: rochas cinza viram arenito no cânion e roxas na caverna. Tint clona o material uma vez por (modelo, cor) e reaproveita.

## 3. Biomas

Cada arquivo de bioma ganha dados novos; os campos atuais (`sky`, `fog`, `ground`, `path`, `line`, `light`, `music`) continuam.

### 3.1 Cenário (props)

`props` passa a aceitar `{ model, weight, scale: [min, max], tint? , far? }` além do formato procedural atual `{ kind, color, weight }` (usado pelos cristais). `far: true` coloca o item na faixa distante (25–60 m da pista; ex.: paredões), o resto fica a 2,5–25 m.

| Bioma | Props (modelos Kenney, salvo indicação) |
|---|---|
| Floresta | tree_pineTallA_detailed, tree_pineRoundC, tree_oak, tree_detailed, tree_default, plant_bushLarge, plant_bushDetailed, mushroom_redGroup, flower_yellowB, flower_redA, flower_purpleA, stump_roundDetailed, rock_largeA, grass_large |
| Cânion | cactus_tall, cactus_short, rock_tallA/B/E (tint arenito), stone_largeC (tint), tree_palmShort, cliff_large_rock (far, tint) |
| Caverna | rock_tallA/C/G e stone_tallB (tint roxo, estalagmites), mushroom_tanGroup (tint ciano, emissivo), cristais procedurais (cluster de 3–5 octaedros emissivos), estalactites no teto (rock_tall invertido a 7–9 m) |
| Templo | statue_column, statue_columnDamaged, statue_obelisk, statue_head, statue_block, pot_small, tree_palmTall, tochas procedurais (poste + chama emissiva; no máximo 2 `PointLight` reais por vez, perto da câmera) |

### 3.2 Obstáculos

Mesmas regras de altura do jogo atual: obstáculo de **pular** fica abaixo de 0,8 m; de **agachar** tem a base em ≥ 1,3 m; **faixa** ocupa só `o.blocked`; **soco** ocupa as 3 faixas.

| Bioma | Pular | Agachar | Faixa | Soco |
|---|---|---|---|---|
| Floresta | log_large deitado, esticado na largura da pista | log sobre dois stump_oldTall | rock_largeB por faixa bloqueada | **log_stack por faixa** (escolha do usuário) |
| Cânion | stone_largeC achatada por faixa (tint) | arco: dois rock_tallB + laje (box procedural, tint) | rock_tallA por faixa (tint) | pot_large (tint barro) |
| Caverna | cristal deitado (procedural, emissivo) | fileira de estalactites (rock_tallC invertido) | stone_tallB (tint roxo) | bloco de cristal (procedural, emissivo — atual) |
| Templo | statue_block por faixa | viga (box) sobre dois statue_column | statue_column por faixa | pot_large (tint bronze) |

**Soco quebra de verdade:** ao acertar, as peças do obstáculo voam para fora e para cima, giram e somem em 0,5 s (em vez de sumir na hora). Erro ou escudo continuam escondendo o obstáculo imediatamente (correção da revisão final).

### 3.3 Aro de comando (legibilidade)

Cada obstáculo tem um **aro no chão** (anel achatado, emissivo, pulsando 2×/s), na cor do comando, nas faixas que ele ocupa. Cores em `config.js`:

| Comando | Cor |
|---|---|
| pular | `#ffd34d` (amarelo) |
| agachar | `#4da6ff` (azul) |
| faixa | `#ff4d6d` (vermelho) — aro só nas faixas bloqueadas |
| soco | `#ff9a3c` (laranja) |

O anel de contagem do HUD (`#command`, hoje sempre amarelo) passa a usar a mesma cor do comando ativo.

## 4. Atmosfera

- **Renderização:** `ACESFilmicToneMapping`, saída sRGB, sombras do sol (`PCFSoftShadowMap`, mapa 1024, área seguindo a câmera, só obstáculos e props próximos projetam sombra).
- **Céu:** esfera com degradê (horizonte → topo) e disco de sol, cores por bioma (`skyTop`, `skyHorizon`, `sun`). Floresta/cânion/templo ganham 6–10 nuvens low-poly (cachos de esferas achatadas) que se movem devagar. Caverna: céu escuro + teto com estalactites; sem sol visível.
- **Brilho (bloom):** `UnrealBloomPass` leve (força ~0,6, limiar alto) — só o que é emissivo brilha: cristais, cogumelos da caverna, chamas, aros de comando.
- **Chão:** plano subdividido com relevo que cresce longe da pista (ruído determinístico) e cores por vértice variando o tom do bioma; morros baixos ao fundo. A pista ganha textura gerada em canvas (terra com pedrinhas / areia / pedra / lajotas) que rola com a distância.
- **Partículas por bioma** (um `THREE.Points`, ≤ 300 partículas): floresta = folhas caindo; cânion = poeira/areia lateral; caverna = vaga-lumes flutuando (emissivo); templo = brasas subindo.

## 5. Sensação de velocidade

- FOV da câmera vai de 70° (parado) a 80° na velocidade máxima do modo.
- Linhas de vento: ~40 traços finos nas bordas da visão, opacidade proporcional à velocidade.
- Tremor de câmera de 0,3 s ao errar (evento `miss`), amplitude 0,08 m.

## 6. Desempenho e qualidade

O notebook roda MediaPipe (GPU) junto com o jogo.

- Dois níveis: **Alta** (sombras, bloom, pixel ratio até 1,5, partículas cheias) e **Leve** (sem sombras, sem bloom, pixel ratio 1, metade das partículas, sem nuvens).
- Tecla **Q** alterna; o nível escolhido fica salvo em `localStorage` (com try/catch).
- Rebaixamento automático: se a média de FPS ficar **abaixo de 40 por 3 s seguidos** durante `playing`, passa para Leve e mostra o banner "Qualidade leve". Nunca sobe sozinho.
- A lógica de decisão (`createQualityMonitor`) é pura e testada.

## 7. Créditos e ajuda

Menu: linha "Modelos 3D: Kenney.nl (CC0)". Ajuda do teclado ganha "· Q qualidade".

## 8. Testes

- Puros (Vitest): manifesto (todo arquivo do manifesto existe em `public/models/kenney/`; todo `model` citado nos biomas existe no manifesto), monitor de qualidade, escolha de props por peso com escala, cores de comando, ruído do terreno determinístico.
- Construção de obstáculos/props com um **cache falso** de modelos (grupos simples) para testar alturas/faixas sem carregar arquivos; e com cache vazio para testar o fallback procedural.
- Verificação visual pelo controlador no navegador: screenshot de cada bioma (Alta e Leve), conferindo legibilidade dos aros e ausência de erros no console. O usuário confere no notebook com a webcam.
