# Histórias de usuário — Lista de aprovados

Pedidos de 05/10/2026: "Em lista de aprovados: acrescentar status de convocado e tirar o status de
fim de fila" e "Adicionar módulo de carta de convocação". Cada história traz os critérios de
aceite (Dado/Quando/Então) e onde está o teste que a confere.

Papéis: **editor** = Editor em Aprovados (o grupo Gestor, o Contratador); **admin** = Administrador
em Aprovados; **leitor** = quem só consulta a lista.

Banco: `supabase/migrations/20261005180000_convocado_e_carta_de_convocacao.sql` (ensaio e rollback
com o mesmo nome). Tela: `src/modulos/aprovados/` (submódulo `carta-de-convocacao/`).

---

## Entrega 1 — Status Convocado (e o fim do Fim de Fila)

### H1. Marcar um candidato como Convocado

Como **editor**, quero marcar um candidato como **Convocado**, com a data da convocação, para que
a equipe saiba quem já foi chamado para a contratação e aguarda apresentação e documentos.

- **Dado** um candidato sem status numa lista ativa, **quando** escolho "Convocado" no modal de
  status, **então** aparece o campo "Data da convocação", preenchido com hoje e sem aceitar data
  futura.
- **Dado** que salvo com uma data, **então** o banco grava o status, a data
  (`TB_CANDIDATO_APROVADO."DT_CONVOCACAO"`) e o histórico (`TH_CANDIDATO_APROVADO`), e a linha mostra
  "Convocado · em DD/MM/AAAA".
- **Dado** uma data futura, ou uma data com outro status, **então** o banco recusa (22023).
- **Dado** o status "Fim de Fila", **então** ele não aparece em nenhuma opção, filtro ou indicador
  e o banco o recusa (a migration para se ainda houver alguém nele).

Testes: `tests/entrevistas-e-aprovados-na-tela.test.ts` (bloco `componentes/convocado-e-carta`) (H1/H2), ensaio E3/E4,
`tests/convocado-e-carta-de-convocacao-migration.test.js`.

### H2. Seguir o fluxo a partir do Convocado

Como **editor**, quero passar um Convocado para Contratado, Desistente ou Documentação Rejeitada
sem depender do admin, para registrar o resultado da convocação no mesmo dia.

- **Dado** um candidato Convocado, **quando** abro o status como editor, **então** não há cadeado e
  posso escolher o próximo status (Contratado e Migração continuam exigindo matrícula).
- **Dado** um candidato Convocado, **então** "Sem status" fica indisponível para o editor; só o admin
  desfaz a convocação, e aí a data some.
- **Dado** que o Convocado vira Contratado ou Desistente, **então** a data da convocação continua
  registrada.
- **Dado** um candidato Contratado (ou com outro status definido), **então** o editor continua vendo
  o cadeado.

Testes: `tests/entrevistas-e-aprovados-na-tela.test.ts` (bloco `componentes/convocado-e-carta`), ensaio E3 ("editor tirou o status de um
convocado").

### H3. Ver os convocados nos indicadores, filtros, ordem de chamada e CSV

Como **gestor da contratação**, quero ver quantos estão convocados e quem ainda falta chamar, para
não chamar a mesma pessoa duas vezes.

- **Dado** a aba Aprovados, **então** o indicador "Convocados" ocupa o lugar de "Fim de fila" e
  "Contratados" não soma os convocados.
- **Dado** os filtros de status (Aprovados e Convocação), **então** "Convocado" é uma opção.
- **Dado** a aba Convocação, **então** os indicadores mostram "A convocar" (vagas imediatas ainda sem
  chamada) e "Convocados"; Convocado, Contratado e Migração ficam na sua posição e não contam como a
  convocar; Desistente e Documentação Rejeitada saem da fila e o próximo passa a ser a convocar.
- **Dado** "Exportar CSV", **então** o arquivo traz a ordem, a situação na chamada (A convocar, Já
  chamado, Cadastro de reserva, Fora da fila), o status e a data da convocação, com `;`, BOM e células
  protegidas contra fórmula.
- **Dado** a Seleção (`get_selecao_da_area`) e os KPIs de contratados, **então** continuam contando só
  Contratado e Migração.

Testes: `tests/entrevistas-e-aprovados.test.js` (bloco `lista-convocacao-rules`) ("status Convocado", "CSV da ordem de convocação",
"csvDaConvocacao"), `tests/entrevistas-e-aprovados.test.js` (bloco `lista-aprovados-filtros-multiplos`),
`tests/entrevistas-e-aprovados-na-tela.test.ts` (bloco `componentes/convocado-e-carta`) (H3), teste da migration ("contratados continuam só
Contratado e Migração").

### H3a. A lista publicada leva a convocação

Como **gestor da Classificação**, quero que, ao publicar uma nova lista de aprovados, quem já estava
convocado continue convocado com a mesma data, para não perder o andamento da contratação.

- **Dado** um candidato Convocado na lista vigente, **quando** a lista da Classificação é publicada e
  ele casa com alguém da lista nova, **então** a pessoa entra Convocada com a mesma data (gatilho
  `TG_CANDAPROVADO_CONVOCACAO`).
- **Dado** as cartas emitidas na lista anterior, **então** continuam no histórico da pessoa na lista
  nova.

Testes: ensaio E2/E3/E4 ("o gatilho não herdou a data", "a carta da lista antiga não aparece").

---

### H3c. Contratado em outro edital (16/12/2026)

Como equipe de contratação, quero separar quem já trabalha na AgSUS por outro edital de quem está
repetido no mesmo edital, para não tirar da fila quem ainda pode ser chamado.

- O status "Contratado em outro edital" não conta nos contratados do edital; a pessoa continua na
  fila da Convocação, com o número dela, e pode ser chamada.
- Quem edita muda o status dela sem depender do admin (Convocado, Desistente…); a carta de
  convocação a marca como Convocado. Voltar a "sem status" é do admin.
- Entra na mudança de status em lote, guardando a matrícula que houver (opcional).
- Tem card, filtro e coluna próprios nos relatórios (em Outros, no Resumo por cargo).

### H3b. Contratado em outra lista (24/10/2026)

Como **equipe de contratação**, quero que a mesma pessoa marcada Contratado na lista da ampla e na
da cota do mesmo edital (mesma matrícula) conte uma vez só, para que os contratados do edital e as
vagas ocupadas fiquem certos sem eu corrigir linha por linha.

- O sistema decide qual linha é a contratação (job Python, `python/monitora/aprovados/contratacao.py`):
  vale a linha alcançada pela convocação da sua lista; se as duas foram alcançadas, a de ampla
  concorrência. A outra aparece como "Contratado em outra lista · pelo sistema", com o motivo no
  tooltip, e o status gravado continua Contratado.
- "Contratado em outra lista" não conta nos contratados (indicadores, Visão geral, Seleção,
  comemorações), não ocupa vaga na Convocação e tem indicador próprio na aba Aprovados.
- A decisão não muda sozinha; é refeita só quando uma das linhas deixa ou passa a ser Contratado.
- Quando a regra não decide, o selo fica Contratado com alerta e a conferência avisa; o admin do
  módulo escolhe o status "Contratado em outra lista" na linha pela qual a pessoa não foi
  contratada (matrícula opcional, guardada). Marcar Contratado numa linha cuja matrícula já está
  Contratado em outra linha do edital sugere marcar a outra (caixa desmarcada por padrão).

Migration: `supabase/migrations/20261024120000_contratado_em_outra_lista.sql`.

## Entrega 2 — Carta de convocação

### H4. Manter o modelo da carta

Como **editor**, quero manter modelos da carta de convocação da minha área (e, se preciso, de um
edital), com campos que se preenchem sozinhos, para emitir cartas padronizadas sem redigir cada uma.

- **Dado** "Modelos da carta" na aba Convocação, **quando** crio um modelo, **então** começo do texto
  padrão, escolho se vale para a área ou para um edital, e informo título, texto (um parágrafo por
  linha, **negrito**) e os valores padrão de local, documentos (um por linha), contato e prazo em dias.
- **Dado** os campos {NOME}, {CPF}, {CARGO}, {VAGA}, {LOTAÇÃO/UNIDADE}, {EDITAL}, {POSIÇÃO},
  {MODALIDADE}, {DATA_LIMITE}, {LOCAL}, {DOCUMENTOS}, {CONTATO} e {DATA}, **então** posso inseri-los
  pelo botão de cada um, com ou sem acento.
- **Dado** um campo desconhecido ou uma chave sem par, **então** o modelo não salva e a tela diz qual.
- **Dado** que edito um modelo, **então** salvar cria a versão seguinte e pede o motivo; se outra
  pessoa salvou antes, recebo o aviso de conflito (PT409) e nada é sobrescrito.
- **Dado** um modelo que não serve mais, **então** eu o inativo com motivo; ele some da emissão, não
  pode ser editado e continua no histórico das cartas. Nada é apagado.
- **Dado** um leitor, **então** ele vê os modelos e as versões, sem os botões de alterar.

Testes: `tests/lib/carta-de-convocacao.test.js` ("validar o modelo"),
`tests/entrevistas-e-aprovados-na-tela.test.ts` (bloco `componentes/convocado-e-carta`) (H4), ensaio E3.

### H5. Emitir a carta para um ou vários candidatos

Como **editor**, quero gerar a carta de convocação para os candidatos escolhidos, no formato do SEI,
para formalizar a convocação sem copiar dados à mão.

- **Dado** a aba Convocação, **quando** marco candidatos (ou uso "Marcar quem falta convocar") e clico em
  "Carta de convocação", **então** abre a emissão com eles; pela linha ou pela gaveta, abre com um só.
- **Dado** a emissão, **então** escolho o modelo (os do edital de todos os candidatos primeiro), e os
  campos da emissão que o modelo usa vêm da versão vigente — a data limite pelo prazo padrão.
- **Dado** a data limite já passada, ou local/documentos/contato vazios quando o modelo os usa,
  **então** as saídas ficam bloqueadas e a tela diz o que falta; candidato sem algum dado (o CPF, que
  a lista não guarda) gera aviso e sai com o espaço em branco.
- **Dado** "Um documento com todas", **então** a prévia mostra todas as cartas, uma por página; com
  "Uma carta por candidato", navego uma a uma.
- **Dado** as saídas, **então** "Copiar para o SEI" leva HTML com as classes do SEI (uma carta por vez
  na opção por candidato), "DOCX" baixa o Word com papel timbrado (um .zip com um .docx por candidato
  na opção por candidato) e "PDF" abre a impressão — o mesmo gerador do documento oficial da
  Classificação.
- **Dado** a primeira saída, **então** a emissão é registrada (quem, quando, modelo e versão,
  candidatos na ordem, agrupamento, saída e valores); outra saída da mesma carta não registra de novo.
- **Dado** um leitor, **então** ele não vê a escolha de candidatos nem o botão da carta.

Testes: `tests/lib/carta-de-convocacao.test.js` ("preencher a carta", "validar a emissão",
"o documento"), `tests/entrevistas-e-aprovados-na-tela.test.ts` (bloco `componentes/convocado-e-carta`) (H5/H6), ensaio E3/E4.

### H6. Marcar como Convocado depois de emitir

Como **editor**, quero, logo depois de emitir a carta, marcar os candidatos dela como Convocado na data
escolhida, para não ter de abrir o status de um por um.

- **Dado** uma carta registrada, **então** a tela oferece "Marcar como Convocado em [data]" para os
  candidatos da carta sem status ou já convocados.
- **Dado** que confirmo, **então** eles ficam Convocado com a data, o histórico do status aponta a
  carta e quem já tinha outro status fica de fora, com o motivo.

Testes: `tests/entrevistas-e-aprovados-na-tela.test.ts` (bloco `componentes/convocado-e-carta`), ensaio E3 ("marcar convocados") e E4.

### H7. Ver as cartas emitidas na gaveta do candidato

Como **qualquer pessoa que lê a lista**, quero abrir o candidato e ver as cartas de convocação que ele
recebeu, para responder a dúvidas sem procurar no SEI.

- **Dado** o nome do candidato (nas duas abas), **quando** clico, **então** abre a gaveta com os dados
  da lista, o status com a data da convocação e as cartas emitidas, da mais recente: quando, quem,
  modelo e versão, como saiu, prazo, com quantos outros candidatos e se a convocação foi marcada por
  ela.
- **Dado** que a lista foi republicada, **então** as cartas da lista anterior continuam aparecendo.
- **Dado** um editor, **então** a gaveta oferece "Alterar status" e "Carta de convocação".

Testes: `tests/entrevistas-e-aprovados-na-tela.test.ts` (bloco `componentes/convocado-e-carta`) (H7), ensaio E3.

### H8. Exportar a lista de aprovados com os filtros (issue #583)

Como **quem acompanha a lista**, quero baixar os aprovados que estou vendo em XLSX, CSV ou PDF, com a
identificação do edital e a data de emissão, para mandar à área ou anexar ao processo.

- **Dado** a aba Aprovados com filtros de edital, cargo, modalidade ou situação, **quando** clico em
  "Exportar", escolho o formato e confirmo, **então** baixa um arquivo só com esses candidatos, sem
  repetir, na ordem edital → cargo → classificação → nome, com a modalidade e a classificação da lista
  (e o que a decisão judicial mudou, quando houve).
- **Dado** o arquivo, **então** ele traz a área, os editais, os filtros, quantos registros (e de
  quantos da lista vigente), a data dos dados, a data de emissão e o número do registro da exportação.
- **Dado** que a lista mudou no banco desde que a tela carregou, **então** a exportação é recusada,
  nada é baixado e a tela pede Atualizar.
- **Dado** um edital de outra área, de treinamento ou fora da minha coordenação, **então** o banco
  recusa; sem acesso a Aprovados, também.
- **Dado** o CSV, **então** usa `;`, BOM e células protegidas contra fórmula; não confundir com o
  "Exportar CSV" da Convocação.
- **Dado** 13 mil registros, **então** CSV e XLSX saem em menos de um segundo e o PDF é gerado fora da
  thread da tela.

Testes: `tests/entrevistas-e-aprovados-na-tela.test.ts` (bloco `componentes/lista-aprovados`) ("Exportar a lista de aprovados"),
`tests/entrevistas-e-aprovados.test.ts` (bloco `lib/exportacao-da-lista-de-aprovados`), `tests/entrevistas-e-aprovados.test.ts` (bloco `exportacao-de-aprovados-no-banco`).

### H9. Resumo por cargo e status (pedido da CORES, 11/11/2026)

Como **a CORES**, quero ver por cargo, regime, jornada, vaga e modalidade quantos foram aprovados,
contratados, desistiram e seguem no cadastro de reserva, com subtotais e
total, para acompanhar o edital sem montar a planilha à mão.

- **Dado** o Resumo por cargo e status (cartão de Relatórios desde 23/11/2026; a Lista de aprovados
  leva a ele por "Ver em Relatórios"), **então** cada vaga distinta tem a sua linha por modalidade, com
  subtotal por cargo/regime/jornada e total geral, em números pt-BR.
- **Dado** os filtros da lista (edital, cargo, modalidade, situação), **quando** mudam, **então** o
  resumo muda junto; o filtro Situação restringe a base e a tela diz isso.
- **Dado** um vínculo, **então** ele conta em uma coluna só e as colunas fecham Aprovados (Outras
  situações reconcilia o que não é contratado, desistente nem reserva).
- **Dado** o cadastro de reserva, **então** ele vem da fila de convocação, nunca de "aprovados menos
  o resto".
- **Dado** um desistente, **então** ele conta em Desistentes, uma coluna só (16/11/2026: as colunas
  de voluntária e tácita saíram; o sistema não registra o subtipo).
- **Dado** uma área com milhares de vagas, **então** a tabela mostra 50 linhas de vaga por vez e
  carrega mais ao rolar ou em "Carregar mais", sem travar a tela.
- **Dado** um número, **quando** clico, **então** vejo os vínculos dele (o mesmo recorte).
- **Dado** "Exportar", **então** XLSX, CSV ou PDF com as mesmas linhas da tela, sem dado pessoal,
  registrado no banco como RESUMO.

Testes: `tests/entrevistas-e-aprovados.test.ts` (bloco `lib/resumo-por-cargo-e-status`) (reproduz os subtotais da referência com dados
fictícios), `tests/entrevistas-e-aprovados.test.ts` (bloco `lib/exportacao-do-resumo-por-cargo`), `tests/entrevistas-e-aprovados-na-tela.test.ts` (bloco `componentes/lista-aprovados`)
("Resumo por cargo e status (em Relatórios)").
