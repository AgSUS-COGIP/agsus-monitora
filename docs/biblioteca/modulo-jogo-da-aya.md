---
tipo: modulo
area: modulo
atualizado: 2026-12-08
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
sala.ts          a sala: piso com relevo, estantes, plaquinha do andar, pilares-arquivo (no escuro,
                 os vãos das portas)
tela.ts          a cena na tela: só o pedaço que a câmera enquadra, nítido, com vinheta leve
controle.ts      tela cheia (Fullscreen API, deita o celular), vibração e o controle ligado
desenhos.ts      só dados: paletas dos ambientes, sprites da Aya, cores do canvas
som.ts           efeitos sintetizados com WebAudio; o jogo começa sem som
musica.ts        o tocador da trilha: agenda no WebAudio, um pouco à frente, as notas do tema
estado.ts        o progresso (perfil por RPC; sem ela, localStorage `agsus_monitora_jogo_da_aya`)
jogo-da-aya.css  o palco escuro fixo (igual nos dois temas) e as telas por cima
```

Regras puras em `src/lib/jogo-da-aya/`: `regras.ts` (sala, curva, inimigos, chefe, bênçãos,
colisão), `gatilho.ts` (três cliques e a sequência), `progresso.ts` (leitura da RPC e soma da
partida, os mesmos limites do banco), `camera.ts` (o quadro que segue a Aya, aproximado, e a
seta na borda para o que está fora), `controle.ts` (eixos e botões do controle → ações, família dos botões),
`musica.ts` (as partituras: escala, melodia, baixo e batida de cada tema) e `perigos.ts` (o perigo
de cada ambiente e a gaveta secreta) e `escuro.ts` (o modo no escuro: mapa de salas, portas,
lanterna, Arquivo-Vivo e coração).

## Visual e jeito do Corta!

O jogo segue o Corta!, do Take: canvas na resolução real do aparelho, **tela cheia** (F ou o
botão; sem Fullscreen API, ocupa a janela), **pausa** (P, o botão, Esc com a partida rodando,
sair da aba), **controle** (direcional ou alavanca, embaixo bica, esquerda pena, direita dash,
Start pausa; na escolha da bênção, esquerda/embaixo/direita escolhem 1/2/3) com vibração, e
**qualidade** alta (cena em 4×) ou leve (2×, tela até 960 px). Abaixo de 50 quadros por segundo por
4 s, cai sozinha para leve e avisa; a escolha fica em `agsus_monitora_jogo_da_aya_qualidade`.

**Câmera e leitura da tela (08/12/2026).** A versão de diorama (cena inclinada sobre a mesa,
desfoque de miniatura e luz baixa) deixava a Aya com 1/32 da largura, escura e borrada, e foi
tirada. A câmera segue a Aya aproximada 1,5× (1,25× no chefe), sem sair da sala; quem está fora
da tela ganha uma seta na borda (vermelha: inimigo; branca: o que vai surgir; ouro: o chefe; a
porta aberta, na cor do andar). A escuridão caiu pela metade. O golpe se vê: arco largo e claro
na bicada; no acerto, o inimigo pisca, é jogado para trás, sai uma faísca e o jogo para um
instante.

**Música, perigos, segredo e animação (08/12/2026).** Cada ambiente tem música própria, e o
chefe também (composição própria, em laço, sintetizada; só toca com o som ligado, para na pausa
e na derrota). Cada ambiente tem um perigo, avisado no título do andar: a Sala dos Documentos tem
rajadas de vento de lado (1 s de aviso, a Aya vence andando contra), o Cartório dos Recursos
tem brasas que acendem com um anel de aviso e queimam (uma sempre perto da Aya) e a Galeria das
Entrevistas tem chão de gelo, que escorrega e brilha. Do andar 2 em diante, metade dos andares
esconde uma gaveta num pilar (fresta dourada, brilho de vez em quando): três bicadas abrem e sai
um coração, que cura 1 ou, com a vida cheia, dá +1 coração máximo (até 6). A Aya balança ao
andar, estica na bicada e no dash e amassa no dano; o inimigo surge com um pulo, amassa ao andar
e ao apanhar, e ao cair gira, encolhe e some.

**O Arquivo no Escuro (08/12/2026).** O segundo modo, de suspense, no botão "No escuro" do menu:
um mapa novo de 3×3 salas a cada partida, ligadas por portas nas quatro paredes (uma árvore que
passa por todas, mais duas portas para dar voltas). A Aya tem 3 corações e precisa achar três
chaves e chegar ao alçapão da sala mais longe, que só abre com as três ("Faltam N chaves").
Quase tudo é preto: só a aura em volta da Aya, o cone da lanterna para onde ela olha e um
pouco de luz nas portas e no brilho da chave. X segura o **foco** (cone estreito e longo), que
gasta a pilha (barra branca) e a pilha volta sozinha. O **Arquivo-Vivo** anda solto. Ele vaga
de sala em sala, quase sempre na direção da Aya, e, na mesma sala, a persegue (um pouco mais
devagar que ela; o dash escapa). Se a Aya foge por uma porta, ele vem atrás. Não morre: o foco
nele por 40 quadros o deixa tonto, e então ele foge por uma porta. O **coração** da Aya é o
aviso: bate a uma sala de distância e dispara na mesma sala, com som e um vermelho na borda que
pulsa (com movimento reduzido, a borda fica parada, mais forte quanto mais perto). Os olhos dele
aparecem por cima do escuro, para que nada chegue sem aviso. Não há sangue nem susto barato.
A música é própria, lenta e sem bumbo, porque a batida é o coração. **Mais terror (08/12/2026):** o dash e a
bicada fazem barulho (até 2 e 1 salas), e ele vai à sala do barulho; andar é silencioso. Bicar de
frente para a gaveta de um arquivo **esconde** a Aya: longe da vista dele, ele procura pela sala e
desiste; perto (70 px), ele viu e abre. O fôlego escondida acaba (8 s), e ela sai arfando, o que
também se ouve. Cada chave o deixa mais rápido e mais insistente; com a terceira começa a caçada
("Ele sabe onde você está"). A pilha não volta mais sozinha: a lanterna acesa gasta até a reserva
de 30, o foco gasta o resto e só as três pilhas do mapa devolvem. Perto dele, a lanterna falha. Os
passos dele vêm da esquerda ou da direita e chegam abafados da sala vizinha. De vez em quando, longe,
bate uma porta ou algo se arrasta. Por cima de tudo, há um granulado de filme (parado com movimento
reduzido). O escuro não conta como
partida dos andares: não chama a RPC do progresso.

## Regras e contratos

- **O começo calmo:** no andar 1 os inimigos andam a 75% da velocidade, a traça cai com uma
  bicada e a Aya tem 4 corações. Quem encosta e fere é jogado para trás; depois do dano, 100
  quadros intocável. Bicar, pena e dash valem por 8 quadros depois do toque (o toque rápido não
  se perde). Antes, a Aya caía em 5 s no andar 1 sem conseguir reagir.
- **A curva:** inimigos 7% mais rápidos a cada andar; orçamento de inimigos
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
(bloco `modulos/jogo-da-aya`: uma partida inteira no motor sem canvas, o toque rápido, a pausa e
o modal; o vento empurra, a brasa queima e a gaveta dá coração; no escuro, a porta leva à outra
sala, o foco espanta o Arquivo-Vivo, o alçapão só abre com as três chaves e ele alcança quem fica
parado). O e2e de `sessao-simulada.spec.js` abre o jogo, pausa e entra no escuro.

## Relacionadas

- [[modulo-aya]] — onde fica o gatilho dos três cliques
- [[modulo-comemoracao]] — o outro efeito em canvas, também sob demanda
- [[banco-e-migrations]] — como a migration do progresso chega ao banco
