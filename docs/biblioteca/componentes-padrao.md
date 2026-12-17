---
tipo: referencia
area: front
atualizado: 2026-12-17
---

# Componentes padrão (`src/ui/`)

O design system em React: toda tela monta com estes componentes, os tokens e os ícones Lucide. A
API completa (uma linha por componente) está em [docs/arquitetura-react.md](../arquitetura-react.md),
"Como usar `ui/`"; aqui, o que existe e as regras de uso.

## Uso

- Índice em `src/ui/index.ts`; `ui.css` só com tokens; `Modal` em `src/ui/modal.tsx` (e o
  `modal-institucional.tsx`).
- Importe do índice: `import { Kpi, GradeDeKpis, Aviso } from "../../ui/index.ts";`.
- O `ui.css` é importado uma vez em `src/main.ts`. O CSS próprio de um módulo aberto sob demanda é
  importado pelo ponto de entrada da tela; só fica no `main.ts`, depois do `ui.css`, o CSS de
  módulo cujas classes aparecem fora da própria tela.
- Os componentes emitem só classes `.ui-*` (para não colidir com `.panel`, `.kpi`, `.card` do
  `app.css`) e nenhum id fixo.
- **Componente entra em `ui/` quando duas telas ou mais repetem a mesma peça**; o que é de uma
  tela só fica no módulo. Não recrie em cada tela.

## O que existe

| Grupo            | Componentes                                                                                                                                                                                                       |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Topo e filtros   | `Tela`, `TopoDoPainel`, `MaisAcoes`, `PainelDeFiltros`, `BotaoDeFiltros`, `ChipsDeFiltro`/`ChipDeFiltro`, `MaisOpcoes`, `LinhaDoRecorte`/`MarcasDoRecorte`                                                        |
| Indicadores      | `Kpi` (card de 78px; com `aoClicar` vira filtro), `GradeDeKpis` (sem indicador sozinho na última linha), `FaixaDeSituacao`, `ListaDePendencias`                                                                   |
| Gráficos         | `CardDeGrafico`, `Grafico` (Chart.js criado uma vez), `paletaDosGraficos` (cores dos tokens)                                                                                                                      |
| Listas e tabelas | `TabelaInfinita` (50 por vez, 10 no celular; avisa `agsus:content-updated`), `CardDaLista` + `TabelaDaLista`, `BarraDaLista`, `usarCargaContinua` + `MaisDaCarga`                                                 |
| Camadas          | `Gaveta`, `TopoDaGaveta`, `Modal` (portal, Esc, foco preso), `Popover`, `MenuDeAcoes`, `usarNavegacaoDaLista` (Anterior/Próximo da ficha)                                                                         |
| Detalhe          | `Secao`, `Kv`, `GradeDeKv`                                                                                                                                                                                        |
| Formulário       | `Campo` (liga o rótulo ao controle), `Segmentado` (radiogroup), `Abas` (tablist), `ContagemDaAba` (o número no rótulo)                                                                                            |
| Estados          | `EstadoVazio`, `Carregando`, `CarregandoConteudo`, `ErroAoCarregar`, `LinhasEsqueleto`, `BlocosEsqueleto`, `Aviso`, `Selo`                                                                                        |
| Ações            | `BotaoDeAcao` (ação que escreve no banco), `AcoesDaLinha`                                                                                                                                                         |
| Seleção em lote  | `BarraDeSelecao` ("Selecionar esta página (N)" ≠ "Selecionar todos os N resultados"; a página vem de `aoMostrar` da tabela; textos em `lib/base/alcance-da-selecao.ts`, a confirmação diz quantos serão afetados) |
| Telas da seleção | `CabecalhoDaTela`, `BarraDaLista`, `FaixaDeSituacao`, `CardDaLista`                                                                                                                                               |
| Utilitários      | `usarEstadoDaSessao` (filtros voltam no F5), `classes(...)`                                                                                                                                                       |

Modais e gavetas (`Modal`, `Gaveta`, `ModalInstitucional`): **clicar no fundo escuro não fecha**,
em nenhum; fecham pelo `Esc` e pelos botões de fechar. Janela com formulário diz se há alteração
não salva: `alterado` (o estado comparado ao de quando abriu) ou, num filho com formulário próprio,
`usarAlteradoNoModal(mudou)`. Com alteração, fechar mostra no alto do cartão "Descartar as
alterações?" — "Continuar editando" (ou `Esc`) volta, "Descartar alterações" fecha (`aoDescartar`,
se houver; o padrão é `aoFechar`). O Cancelar/Fechar de quem usa é um `<FecharModal>` (ou chama
`usarFecharModal()`) para passar pela pergunta; o ✕ da gaveta e do modal institucional já passa.
Salvar fecha direto com `aoFechar`. Janela só de leitura e confirmação sem campo não passam
`alterado`. Não se abre modal a partir de modal para perguntar, nem `window.confirm`.

Anterior e Próximo nas fichas: a gaveta aberta de uma lista vai ao item anterior e ao próximo sem
fechar. Quem abre passa a lista como está na tela (filtro, busca e ordem) a
`usarNavegacaoDaLista(itens, aberto, chaveDe, abrir)` e o resultado a `<Gaveta navegacao>` (ou ao
`TopoDaGaveta`). No topo, ao lado do ✕: ‹ "3 de 41" › (botões só com ícone, `aria-label`
"Anterior"/"Próximo"; na ponta ficam `aria-disabled`, sem sair do foco) e ← → no teclado, fora de
campos e de controles que usam as setas (abas, opções, menus) e só no modal de cima. Com alteração
não salva, trocar mostra a mesma "Descartar as alterações?" (`usarTrocarNoModal`); "Descartar
alterações" vai ao outro item com a gaveta aberta. O corpo da gaveta
recomeça a cada item (`key` pela chave); a gaveta **não leva `key` pelo item** (remontar tira o
foco do botão), e o estado do próprio componente da ficha recomeça à mão (Recursos). O item que sai da lista enquanto está
aberto (decidido no filtro de pendentes) mostra "40 na lista" e "Próximo" leva ao seguinte. Lista
de um item não mostra a navegação. Lógica em `src/lib/base/navegacao-da-lista.ts`. Ligada em
Análises, Recursos, Entrevistas, Visão geral, Lista de aprovados (aba Aprovados) e Classificação;
a ficha da Avaliação documental tem a sua (no cabeçalho da ficha). Guarda:
`tests/casca-sessao-e-interface-na-tela.test.ts` (bloco `ui/navegacao-da-ficha`).

KPI clicável: quando a lista da mesma tela tem um filtro que corresponde ao número, o `Kpi` recebe
`aoClicar` e vira `<button>` (foco, Enter e Espaço do navegador). Filtro leva `ativo`
(`aria-pressed` e `.is-ativo` quando o recorte dele está aplicado); clicar de novo tira o filtro, e
o "Total", se houver, o limpa sem `ativo`. Atalho (abre outra lista) vai sem `ativo`. Sem filtro
correspondente, o número fica estático: não se cria filtro só para o KPI. Ligados hoje: Visão
geral, Editais, Análises (status), Entrevistas (comparecimento e parecer), Recursos (situação e
prazo), Lista de aprovados (Situação) e Pendências dos aprovados (tipo).

Navegador de mês: `NavegadorDeMes` — ‹ anterior, › próximo (só ícone, com `aria-label` e
`title`), o mês à vista (`aria-live`) e o botão do atual; quem usa guarda o mês. No Cronograma
(mês e semana, com "Hoje") e na agenda dos convocados da Classificação, quando ela passa de um mês
(`src/lib/entrevistas/meses-da-agenda.ts`).

Ativos e Histórico: `AtivosEHistorico` + `usarAtivosEHistorico(itens, { chave, ehHistorico,
situacao })` deixam a lista de trabalho só com o que está em curso e o resto a um clique, com a
contagem no rótulo ("Ativos 12", "Histórico 30"; com `todas`, a terceira opção, e `rotulos` para
outros nomes, como "Listas ativas" e "Inativas" na Lista de aprovados) e por situação ("Em andamento 12 · Suspenso 1",
selos com ponto: a cor só complementa). A vista volta no F5 (sessão). Lógica em
`src/lib/base/ativos-e-historico.ts`; a regra dos editais (concluído, cancelado ou desativado vai
para o Histórico) em `src/lib/editais/editais-ativos.ts`. Usado em Editais, nas entradas da
Avaliação documental e da Classificação; em Conduzir entrevistas, os grupos do `<select>`.

Prazos: `SeloDePrazo` diz quanto falta para uma data ("Vence em 12 dias", "Venceu há 3 dias") com
o tom da faixa (vencido, menos de 30, 90 ou 180 dias); a lógica é `src/lib/base/prazos.ts`.

Gráficos: o `Grafico` dentro do `CardDeGrafico` traz a tabela dos valores (leitor de tela e botão
"Tabela" do título) e percorre os itens pelas setas; nada a fazer em quem usa
(`src/ui/tabela-do-grafico.tsx`, DS 13.5). Na tabela, a primeira coluna leva o nome de `item`
("Critério", "Unidade") e a série sem rótulo, o de `valor`; gráfico que abrevia o rótulo devolve
os nomes inteiros em `rotulosCompletos` no `montar` (a tabela quebra a linha, sem reticências). À vista, a tabela cabe no cartão e rola dentro dele
(o `ui.css` desfaz o `table`/`th` globais de `app.css`) e, no celular, continua tabela
(`data-mobile-table="scroll"`), sem virar cartões. Gráfico que filtra a página: `aoEscolher` no `Grafico`
(Enter no item em destaque e o rótulo da tabela à vista; o clique fica no `onClick` das opções) e
o `SeloDoFiltroDoGrafico` ("Filtro de gráfico ativo: … — clique para remover") nas `acoes` do
`CardDeGrafico`. Hoje, o ranking de unidades da Seleção.

Exportação: toda tabela exporta por `BotoesDeExportacao` — "Exportar em Excel" (.xlsx) e "Salvar
em PDF", sempre com esse nome e nessa ordem — no topo da tela (`TopoDoPainel` `exportacao`), no
rodapé da lista (`TabelaDaLista` `exportacao`, ao lado de "Mostrando N de M") ou na barra da tabela. O arquivo sai de `src/lib/base/exportacao-da-tabela.ts` (`arquivoDaTabela`), a
partir do mesmo retrato (título, colunas e linhas); `baixarArquivo` entrega.

O cabeçalho do app (`header.top`, `src/app/casca/topo.tsx` e `topo.css`) é uma linha só: à
esquerda o ☰ e a marca (só com a barra em gaveta, até 900px, e fora das telas das áreas) e o nome
da tela, "● Área › Tela"; à direita o sininho do resumo do dia e a foto com o menu da conta (nome,
e-mail, perfil, Pessoas online, Meus acessos, Pedir mais acesso, Atualizar dados, Tela cheia, no
painel do Popover; os dois de acesso abrem a mesma `Gaveta`, [[modulo-acessos]]). Toda ação é
`.btn.ghost.ui-botao-icone.topo-acao`, com a mesma caixa (`--topo-acao`: 40px no mouse, 44px no
toque). No celular (até 640px) ficam o ☰, o nome da tela (a área pequena em cima), o sininho e a
foto. A busca global abre pelo Ctrl+K. O nome da tela vem do `CabecalhoDaTela`: na tela aberta de
uma área (`DestinoDoTituloDaTela`, dado por `src/app/telas.tsx`), a trilha e o título vão por
portal para o cabeçalho do app e o conteúdo começa pelas ações e indicadores; sem ações, o
cabeçalho da tela nem aparece no conteúdo. Fora disso (Configurações, telas soltas), o nome fica na
tela. O h1 da página (`#pageTitle`) segue no cabeçalho do app, só para o leitor de tela.
Embaixo do cabeçalho da tela, numa linha, `etapas` recebe a faixa das
etapas do edital ([[modulo-pagina-do-edital]], "Fluxo entre as etapas").

Ações do topo da tela: abaixo de 768px, só a principal fica à vista; as outras vão para "Mais
ações" (`MaisAcoes`: o mesmo botão em linha a partir de 768px, atrás do "⋯ Mais ações" abaixo
disso; só o CSS troca, os ids continuam). No `TopoDoPainel`, a principal entra por `principal`
(Novo edital, Novo recurso, Sub judice), sempre por último; sem ela, a principal é o Atualizar.
O `MaisOpcoes` é outra peça: os filtros adicionais, em qualquer largura.

Filtros da tela: a tela é um `Tela` (`.ui-tela`) com o `TopoDoPainel` e o `PainelDeFiltros` dentro.
O painel nasce fechado e não ocupa lugar; o botão "Filtros (n)" dele vai por portal para o topo, entre
a data e o Atualizar, à vista também no celular. `n` são os filtros ativos. Fechado e com filtro, o topo
mostra também "Limpar"; aberto, o painel tem "Limpar tudo" (`podeLimpar` o liga quando há o que limpar
além dos contados). `escopo` é o recorte que já vem ligado e não conta ("Sem as concluídas"). Em tela
com abas, cada aba tem o seu painel e só a aberta passa `ativo`. `tour` marca o botão, que está sempre à
vista. A Visão geral, com cabeçalho próprio, usa o `BotaoDeFiltros` direto. Tela com filtro nova não faz
botão nem faixa própria.

Data do topo: `status={textoDaAtualizacao({ em, mudancaEm })}` ([[textos-da-interface]]).

Grade de indicadores sem órfão: a `.ui-kpis` conta os filhos (`:has`, de 4 a 10) e põe todos numa
linha quando cabem com 140px cada; senão, a metade por linha (8 viram 4 + 4, 7 viram 4 + 3); se nem
a metade cabe, 2 por linha. Só CSS, em `ui.css`; tela que fixa as próprias colunas continua
vencendo. A auditoria visual mede ("Indicador sozinho na última linha") e o CI trava a 1280px.

Chip que liga e desliga um filtro é o `.ui-chip` com `aria-pressed` (contorno quando ligado): as
fases da Visão geral e os tipos do Cronograma (este, desligado, fica riscado). Card que é um botão
inteiro é `.ui-card.ui-card-clicavel` (DS 11.6: hover, foco em volta, escolhido por
`aria-checked`/`aria-pressed` com a borda da marca): os dias do Cronograma e os efeitos de
Comemorações.

Peças de layout só em CSS: `.ui-tela`, `.ui-card`, `.ui-card-clicavel`, `.ui-titulo`, `.ui-linha-de-cards`,
`.ui-pilha`, `.ui-grade-de-campos`, `.ui-acoes`, `.ui-barra-de-salvar`, `.ui-gaveta-*`,
`.ui-texto-principal`/`.ui-texto-secundario`, `.ui-secao-texto`/`.ui-secao-vazio`, `.ui-esqueleto`,
`.btn.small`/`.btn.danger` dentro de `.ui-tela`/`.ui-gaveta`, `.btn.ghost` e `.btn.perigo`.

## Fora de `ui/` (ainda em `src/componentes/`)

- `icone.tsx` — `<Icone nome="…">`, Lucide, do registro de `src/modules/icones.ts` (ver Ícones).
- `multi-select-busca.tsx` — `<MultiSelectBusca>`: seleção múltipla com busca, controlada (a única
  do app; CSS em `src/styles/multi-select-busca.css`). As opções aparecem na ordem em que chegam
  (quem monta ordena: editais pelo número, `compararNumeroDoEdital`); o clique fora numa área
  clicável que não é controle (a linha da tabela) só fecha o menu; num botão ou campo, vale.
- `selo-de-treinamento.tsx` — selo "Treinamento" do edital de treinamento.
- `seletor-de-edital.tsx` — a escolha do edital das telas da seleção (Triagem, Avaliação
  documental, Classificação), com selo e "Mostrar todos".
- `pessoas-online/` ("Pessoas online" no menu da conta, estado em `src/app/presenca.ts`) e
  `aviso-de-versao/` (cartão "O Yeendé foi atualizado" no canto de baixo, acima da arara da Aya;
  no celular, embaixo na largura da tela; "Agora não" e "Atualizar", que vira "Atualizando…";
  regra em `src/app/aviso-de-versao.ts`): filhas da casca. `usar-area-atual.ts`: hook da área atual, suas linhas e os ids dos editais.

`icone.tsx` e `multi-select-busca.tsx` vão para `src/ui/` ao serem tocados.

## Lista longa não se desenha inteira

Lista que pode passar de algumas centenas (convocados, fichas, vínculos, pendências) desenha 50
por vez e mais 50 ao rolar: `TabelaInfinita` ou `TabelaDaLista` para tabela simples; para blocos
por dia ou por vaga e cartões, `usarCargaContinua(recorte, total)` + `MaisDaCarga` depois da lista,
com `gruposAteOLimite` (`src/lib/carga/carga-continua.ts`) cortando os blocos. O `recorte` é estável
(lista memorizada ou chave dos filtros): recriado a cada desenho, a lista volta sempre aos 50.
Exportação continua com tudo. Guarda: `tests/casca-sessao-e-interface-na-tela.test.ts` (bloco `ui/carga-continua`).

## Carregando não é cartão em branco

Bloco que espera uma leitura (o edital escolhido, a fila, a regra…) usa
`CarregandoConteudo` com o que está carregando por escrito ("Carregando o edital 93/2026…"):
indicador girando, linhas de esqueleto e `role="status"`; `semMoldura` dentro de um cartão.
Nunca um `.ui-card` com `.ui-esqueleto-linha` soltas: até 10/11/2026 elas não tinham a classe
base e a tela ficava segundos num cartão vazio (#732). Guarda: `tests/casca-sessao-e-interface-na-tela.test.ts` (bloco `ui/carregando-conteudo`).

## Ícones

**Todo o sistema desenha Lucide**; o Font Awesome não é mais carregado. Dois caminhos:

- **Barra lateral e o que é dela** (Sair, tema, botão de recolher e o ☰ do celular) e componente
  reescrito: SVG Lucide de verdade, pelo registro.
- **Resto do sistema:** o HTML e os módulos ainda escrevem `<i class="fa-solid fa-…">`, e
  `src/styles/icones-lucide.css` desenha em cada classe o ícone Lucide equivalente.

Onde fica:

- `src/modules/icones.ts` — **registro único** dos ícones Lucide, que importa cada ícone pelo nome
  (só os usados entram no bundle). Ícone novo: registre lá. Sem framework,
  `criarIcone(nome, { tamanho })`; em React, `<Icone nome="…" tamanho={…} />`
  (`src/componentes/icone.tsx`). Não misture dois conjuntos no mesmo componente.
- `src/lib/base/mapa-de-icones-lucide.ts` — o mapa Font Awesome → Lucide (`FA_PARA_LUCIDE`).
- `src/styles/icones-lucide.css` — **gerado** por `npm run icones`
  (`scripts/gerar-icones-lucide.mjs`): cada classe `fa-…` vira uma máscara no `::before` do `<i>`
  (`mask-image` com o SVG, `background-color: currentColor`), então segue a cor do texto.
  `img-src data:` já é permitido pela CSP (`vercel.json`). Ícone novo com classe `fa-…`: acrescente
  o par no mapa e rode `npm run icones`; `tests/editais-cargas-e-paineis.test.js` (bloco `icones-lucide`) falha se faltar. Não edite o
  CSS à mão.

Regras:

- Tamanhos 16, 18 e 20px, traço 1,75, na cor do texto ao lado (`stroke: currentColor`).
- O ícone é decorativo (`aria-hidden`); quem nomeia o controle é o texto dele ou um `aria-label`.
  Botão só com ícone: `aria-label` + `title` e alvo de 40×40 ([[acessibilidade-e-mobile]]).
- Nenhum emoji no lugar de ícone (Design System, seção 14).
- Ao reescrever um componente, prefira o registro à classe `fa-…`.

## Relacionadas

- [[design-e-tokens]] — tokens e regras de ouro
- [[nova-tela-e-legado]] — como a tela usa os componentes
- [[acessibilidade-e-mobile]] — foco, alvos de toque e tabelas em cartões
- [[textos-da-interface]] — estados vazios e de erro curtos
- [[ci-e-qualidade]] — os geradores, como o de ícones
- [[testes]] — teste de componente em `tests/ui/`
