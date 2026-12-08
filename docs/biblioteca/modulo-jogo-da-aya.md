---
tipo: modulo
area: modulo
atualizado: 2026-12-07
---

# Módulo: Jogo da Aya (Arquivo Sem Fim)

O jogo escondido do Yeendé: a Aya desce andar por andar num arquivo sem fim, cada andar mais
difícil, com um chefe a cada cinco. Não tem rota nem botão: abre por **três cliques rápidos na Aya
do painel** (a arara ilustrada no topo do painel dela) ou pela sequência **↑ ↑ ↓ ↓ ← → ← → B A**
com o app aberto, fora de campo de texto. Pasta `src/modulos/jogo-da-aya/`; só baixa quando abre
(`React.lazy` em `src/app/casca/pecas.tsx`, `JogoDaAyaDoApp`). O estado aberto/fechado fica em
`src/app/jogo-da-aya.ts`.

## Arquivos

```
jogo-da-aya.tsx  <JogoDaAya>: o <Modal> escuro com o canvas, as telas por cima (menu, título do andar,
                 escolha da bênção, pausa, derrota), pausa, som, tela cheia e ×, teclado, controle e
                 toque (pointer: coarse)
motor.ts         criarMotor(canvas): o laço de 60 passos/s, física, inimigos, chefe, tiros, a cena
                 (sala de 320×180 em escala inteira, luz por camada de escuridão, brilho aditivo),
                 pausa, leitura do controle, tamanho real do canvas e a qualidade que cai sozinha
sala.ts          a sala como maquete: piso com relevo, estantes, plaquinha do andar, pilares-arquivo
diorama.ts       o acabamento: a cena inclinada sobre a mesa, foco de miniatura, brilho e luz
controle.ts      tela cheia (Fullscreen API, deita o celular), vibração e o controle ligado
desenhos.ts      só dados: paletas dos ambientes, sprites da Aya, cores do canvas
som.ts           efeitos sintetizados com WebAudio; o jogo começa sem som
estado.ts        o progresso (perfil por RPC; sem ela, localStorage `agsus_monitora_jogo_da_aya`)
jogo-da-aya.css  o palco escuro fixo (igual nos dois temas) e as telas por cima
```

Regras puras em `src/lib/jogo-da-aya/`: `regras.ts` (sala, curva, inimigos, chefe, bênçãos,
colisão), `gatilho.ts` (três cliques e a sequência), `progresso.ts` (leitura da RPC e soma da
partida, os mesmos limites do banco), `maquete.ts` (a perspectiva do diorama em faixas) e
`controle.ts` (eixos e botões do controle → ações, família dos botões).

## Visual e jeito do Corta!

O jogo segue o Corta!, do Take: canvas na resolução real do aparelho, **tela cheia** (F ou o
botão; sem Fullscreen API, ocupa a janela), **pausa** (P, o botão, Esc com a partida rodando,
sair da aba), **controle** (direcional ou alavanca, embaixo bica, esquerda pena, direita dash,
Start pausa; na escolha da bênção, esquerda/embaixo/direita escolhem 1/2/3) com vibração, e
**qualidade** alta ou leve: a alta faz o diorama inteiro (desfoque de miniatura, brilho, luz
quente); a leve só inclina a cena, em escala 2×. Abaixo de 50 quadros por segundo por 4 s, cai
sozinha para leve e avisa; a escolha fica em `agsus_monitora_jogo_da_aya_qualidade`.

## Regras e contratos

- **A curva:** inimigos 6,5% mais rápidos a cada andar; orçamento de inimigos
  `min(36, 1 + 2n + ⌊n²/8⌋)`; tipos novos nos andares 1 a 4 (traça, clipe, carimbo, grampeador);
  2 levas a partir do andar 3 e 3 a partir do 7; elite (vermelha, +70% de vida, +15% de velocidade)
  do andar 6 em diante, até 45%; chefe (O Arquivo-Vivo) a cada 5 andares, 70 de vida +45 a cada
  volta, em três fases pelos terços da vida.
- **Bênçãos:** depois de cada andar, 1 de 3 sorteadas entre as que ainda fazem diferença (dez no
  total, `BENCAOS`).
- **Progresso no perfil:** `TB_PROGRESSO_JOGO_USUARIO` (migration `20261207180000`), lido por
  `obter_meu_progresso_no_jogo` e somado por `registrar_minha_partida_no_jogo` (só números do jogo;
  partida fora dos limites = 22023). Sem a RPC, o menu diz "Progresso guardado só neste navegador".
- **Movimento reduzido:** a tela não treme nem pisca; o título do andar só aparece e some.
- Esc fecha (o `<Modal>`) fora da partida; com ela rodando, pausa. Sair da sessão fecha o jogo. Nada de `createRoot` nem
  `MutationObserver`; o teclado é ouvido no `document` só com o jogo aberto.
- **Não é recriação de jogo existente:** gênero (ação em salas, roguelite) e mecânicas, com
  personagem, inimigos e cenário do próprio Yeendé.

## Testes

`tests/demais-regras.test.ts` (bloco `lib/jogo-da-aya`) e `tests/demais-telas-na-tela.test.ts`
(bloco `modulos/jogo-da-aya`: uma partida inteira no motor sem canvas, a pausa e o modal).

## Relacionadas

- [[modulo-aya]] — onde fica o gatilho dos três cliques
- [[modulo-comemoracao]] — o outro efeito em canvas, também sob demanda
- [[banco-e-migrations]] — como a migration do progresso chega ao banco
