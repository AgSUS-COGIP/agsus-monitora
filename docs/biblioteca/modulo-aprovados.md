---
tipo: modulo
area: modulo
atualizado: 2026-12-23
---

# Módulo: Lista de aprovados

Tela `#page-approved` (view `approved`, rota `/<área>/aprovados`), em `src/modulos/aprovados/`.
`criarListaAprovados()` devolve conteúdo e controlador; a rota chama `render()` a cada abertura, e
Editais chama `openImportModal(id, rótulo)` por `carregarTela("approved")`. Área = a atual do app.

Quatro visões: **Aprovados** (indicadores, filtros, tabela de rolagem contínua), **Resumo por
cargo** (contagem por cargo, regime, jornada, vaga e modalidade; pedido da CORES), **Convocação** (ordem
de chamada de cada vaga, pelo modelo de convocação e pelas vagas imediatas) e **Pendências**
(decisões do gestor com motivo e histórico, selo de abertas). As duas primeiras leem os mesmos
candidatos: mudar um status redesenha ambas; decidir uma pendência recarrega a lista.

**Tabela da aba Aprovados** (revisão de 17/11/2026): colunas próprias para Vaga (código), Cargo
(`cargoDaVaga`, o primeiro trecho do texto), Lotação (`localidadeDoCargo`) e Edital com a unidade,
todas ordenáveis. As ações da linha são uma principal com nome ("Mudar status" ou "Abrir") e o
"⋯ Mais ações de <nome>" (`src/lib/aprovados/acoes-da-linha-dos-aprovados.ts`, `AcoesDaLinha`), com
"Ver na Classificação" do edital; na lista inativa, o "Mudar status" apagado leva a dica "Ative a
lista em Listas do edital" (segunda linha do item e `title`). A gaveta do candidato tem a seção Origem (edital, unidade, a
lista importada e a data, e "Ver nota e classificação na Classificação").

**Ativos e Histórico** (19/11/2026, abas Aprovados e Resumo por cargo): a lista de trabalho
(**Ativos**, o padrão) tem os candidatos de lista ativa; a lista inativa e a de edital cancelado ou
desativado (pelo status das linhas do monitoramento) ficam no **Histórico**, a um clique. Desde
09/12/2026, "Cancelar edital" (Editais, [[modulo-editais]]) retira a lista vigente: ela deixa de
vir do banco e não aparece nem no Histórico (fica guardada; desfazer o cancelamento a devolve), e o
banco recusa lista nova para edital cancelado (importar ou publicar dá "Edital cancelado"). O edital
**concluído** fica nos Ativos: é a lista dele que está em convocação (com a regra de Editais, em
23/11/2026 os 85 editais foram para o Histórico e os Ativos ficaram vazios) (`AtivosEHistorico`, com a
contagem de editais por situação; a vista volta no F5). O filtro de Edital, os indicadores, a
contagem e a exportação partem da vista; trocar de vista recomeça os filtros. Um pedido de filtro
(faixa das etapas, Visão geral) de um edital do Histórico abre o Histórico nele. Desde 15/12/2026 a aba Convocação segue o mesmo recorte
(antes misturava as listas inativas e deixava marcá-las para convocar); o sub judice e os modais
seguem com a área inteira. Regra: `src/lib/aprovados/ativos-e-historico-dos-aprovados.ts`.
Nas abas Aprovados e Convocação, o controle diz **Listas ativas N · Inativas N · Todas N** (contagem de listas,
como "Ativo / Inativo / Todos" do painel de Análises); Todas junta as duas. O recorte vai para o
endereço (`?listas=inativas`, `?listas=todas`; sem o parâmetro, as ativas) e o link abre nele.
A aba e o tipo da Central de convocações também (`?aba=convocacao&tipo=entrevista`; o padrão,
Aprovados e "Para contratação", não aparece), por `usarFiltrosNaUrl`; trocar de aba mantém o
recorte das listas. Regras em `src/lib/aprovados/central-de-convocacoes.ts`.

**Ver em Convocações** (#581, 25/11/2026; `src/componentes/ver-em-convocacoes.tsx`): o atalho
de Classificação › Listas (na lista de convocação) e de Conduzir entrevistas › Preparar ›
Convocação para a central em "Para entrevistas", no mesmo edital. Como o "Ver em Relatórios": guarda
a busca da tela (primeira abertura), pede o filtro (`convocacao: "entrevista"` e o `editalId`, que a
central abre na loja de Conduzir depois do `render()` dela, só se estiver na lista de lá) e navega.
Não aparece para quem não veria a central ali (Lista de aprovados e Entrevistas, as duas páginas
ligadas na área). Só leva: gerar continua na Classificação, convocar em Conduzir. O pedido vale
sem esperar a lista de aprovados carregar (a central não depende dela). Prova: o spec
`sessao-simulada` com os quatro perfis a 375px (só Aprovados; + Entrevistas; + Classificação, com o
atalho do Preparar; Conduzir desligada na área) e o passo "Convocações" do tour da aba.

**Resultado final fora da lista** (24/11/2026): no topo, um aviso discreto
(`resultados-fora-da-lista.tsx`) lista os editais da área com o resultado final publicado na
Classificação e sem lista de aprovados vinda dele (sem lista, lista da planilha ou de um resultado
final anterior), com um atalho por edital para Classificação › Listas › Resultado final
(`pedirFiltro` com `tipoDeLista: "FINAL"` e o edital no endereço). Os editais vêm de
`listar_editais_classificacao` (uma leitura por carga; sem acesso à Classificação, sem aviso) e as
listas, das vigentes da abertura; a regra é `resultadosFinaisForaDaLista`
(`src/lib/aprovados/resultado-final-na-lista.ts`). Limite: a RPC devolve só a última lista gerada
de cada edital, então só conta o edital cuja última geração é o resultado final publicado; lista
da Classificação publicada depois dessa geração veio dele (o banco só publica o FINAL mais
recente). Não é o selo de avisos de conferência (esse é do job diário e chegaria um dia depois).

**Filtros** (os mesmos nas abas Aprovados e Resumo por cargo): Edital, Localidade, Cargo, Modalidade
e Situação. A **Localidade** (16/11/2026) sai do texto do cargo (`src/lib/aprovados/localidade-da-vaga.ts`: o
trecho com UF depois de barra, Polo, PB, CASAI, Distrital, Regional, Abrangência, Sede… ou nome de
estado; "DSEI X" é a unidade, não a localidade). Só aparece quando os editais escolhidos têm duas ou
mais localidades (não aparece na SEDE, cujos cargos não trazem lugar); escolhida, o filtro Cargo
oferece só os cargos dela. Duas grafias do mesmo lugar contam como uma. Na exportação, a localidade
vai ao banco como os cargos dela (a conferência do total é por edital, cargo e modalidade).

## Arquivos

```
lista-aprovados.tsx         <ListaAprovados>, criarListaAprovados() e os modais (ModalAberto)
estado.ts                   store sem React: candidatos (pacote compacto por área, cópia no
                            navegador), listas, convocação, anexos, convocações, ações e estado.carta
aba-aprovados.tsx           KPIs (Convocados no lugar de Fim de fila; clicar filtra a Situação),
                            filtros, TabelaInfinita (50 por
                            vez), ações por linha (anexos, status, carta, decisão judicial, sub judice)
central-de-convocacoes.tsx  bloco Convocações no topo da aba Convocação (#581): "Para contratação"
                            (a aba de sempre) e "Para entrevistas" (só com acesso às Entrevistas e
                            com Conduzir entrevistas ligada na área, `usarConducaoLigada`):
                            a convocação da entrevista, só leitura, que o controlador de Conduzir
                            entrevistas entrega (`convocacaoParaLeitura`, a loja de lá, sem estado
                            próprio); a tela baixa só ao escolher essa visão. Abaixo da lista, a
                            agenda dos convocados do edital, só leitura (`AgendaDoEdital`, a mesma
                            do passo 4 de Preparar; sem agenda, estado vazio), com "Editar na
                            Classificação › Agenda" só para quem vê a Classificação
aba-convocacao.tsx          KPIs (os da aba Aprovados no recorte da aba, que filtram a Situação,
                            mais Cadastro de reserva; desde 15/12/2026), escolha para a carta,
                            "Escolher os a convocar", Exportar CSV, uma tabela por vaga
partes.tsx                  selo de status, nome que abre a gaveta, ações, paginação, CampoEditavel
modais.tsx                  status (Convocado pede a data), anexos, sub judice
status-em-lote.tsx          "Mudar status" da seleção da aba Aprovados (status em lote)
gaveta-do-candidato.tsx     dados, status e cartas emitidas
modal-listas-do-edital.tsx  origem, importar XLSX, publicar da Classificação; "Lista de convocação"
                            só resume, com "Editar nas Regras do edital"
resultados-fora-da-lista.tsx o aviso dos resultados finais publicados fora da Lista de aprovados
previa-da-substituicao.tsx  prévia de "Substituir XLSX": casamento do job Python e o motivo
chamada-para-contratacao.tsx ResumoDaChamada e EditorDaChamada (Regras do edital, Chamada)
formulario-de-convocacao.tsx, editor-de-modelo.tsx, previa-da-convocacao.tsx  configuração da
                            convocação (modelo de reserva de vagas)
carta-de-convocacao/        estado.ts (modelos, versão, inativar, emitir SEI/DOCX/PDF registrando
                            uma vez por carta), modal-da-carta.tsx, modelos-da-carta.tsx, carta.css
documentos/                 lista de aprovados e lista de convocados para o SEI e a publicação:
                            modal-do-documento.tsx (na janela "Como fica no SEI" da Classificação,
                            classificacao/janela-do-documento.tsx) e estado.ts (registro no banco →
                            Copiar para o SEI, DOCX ou PDF)
pendencias/                 aba Pendências (migration 20261026190000; detecção em
                            scripts/aprovados/pendencias.py; regras em src/lib/aprovados/pendencias-do-edital.ts)
exportacao/                 "Exportar" da aba Aprovados: modal-da-exportacao.tsx, exportar.ts
                            (registro no banco → arquivo → download); exportar-resumo.ts, o
                            mesmo caminho para o Resumo por cargo (que mora em Relatórios)
recorte-dos-aprovados.ts    o recorte da lista (Ativos × Histórico, filtros e opções), o mesmo
                            da aba Aprovados e do Resumo por cargo de Relatórios
aprovados.css, convocacao.css
```

## Status do candidato

Convocado (com a data), Contratado, Desistente, Migração e Documentação Rejeitada; "Fim de Fila" saiu
(migration `20261005180000`). Status definido só o admin de Aprovados muda, exceto do Convocado para
o seguinte (quem edita faz); deixar sem status é do admin. Contratados (Seleção e KPIs) = Contratado e
Migração. Regras: `src/lib/aprovados/lista-aprovados-rules.ts` (status, trava, resumo) e
`src/lib/aprovados/lista-convocacao-rules.ts` (ordem, "a convocar", CSV). A ordem de convocação é
fixa (27/11/2026): calcula-se com todos, e quem sai (Desistente, Documentação Rejeitada, Contratado
em outra lista) fica no seu número com `saiu`; a vaga imediata dele vai ao primeiro da reserva que a
disputa (`repassarVagas`: a cota, a cascata, a ampla), que mostra "No lugar de…".

**Status em lote** (11/11/2026): na aba Aprovados, quem muda status marca linhas e usa "Mudar
status". A barra da seleção (`BarraDeSelecao`, desde 17/11/2026) separa "Selecionar esta página (N)"
(as linhas desenhadas) de "Selecionar todos os N resultados" (os filtrados e buscados), e a janela
diz quantos serão afetados e se vão além da página. Só Convocado (uma data para todos),
Desistente, Documentação Rejeitada e, para o admin, sem status; Contratado e Migração pedem a
matrícula de cada um e ficam na linha. A janela mostra quem muda, como está hoje e quem fica de fora
e por quê (`src/lib/aprovados/status-em-lote-dos-aprovados.ts`); o banco repete as regras, um a um
(`alterar_status_candidatos_aprovados`, migration `20261111180000`, até 500, histórico em
`TH_CANDIDATO_APROVADO`). Mudar filtro ou busca limpa a seleção.

"Contratado em outra lista" (migration `20261024120000`): situação decidida pelo job Python
`scripts/aprovados/contratacao.py`, no dicionário `contratacao` do pacote; selo, indicadores e
filtro usam `statusEfetivo`, a Convocação usa `statusNaFila`. Regra versão 2 (16/11/2026,
migration `20261116170000`): quando a convocação não decide, vale a única linha com a admissão
conciliada com o RH (motivo `ADMISSAO_NO_RH`); só fica ambíguo se nenhuma ou mais de uma tiver.

## Código do candidato

Desde 17/12/2026 (migration `20261217200000`) a linha guarda o código na Empregare
(`TB_CANDIDATO_APROVADO."CO_CANDIDATO_EMPREGARE"`), que aparece na gaveta. Vem da coluna
`codigo_candidato` do XLSX, **obrigatória** como as outras (a trava é da tela: em branco, a planilha é recusada), ou, na lista publicada da Classificação, da análise (`id_origem`); quem casa
numa troca mantém o que tinha. Na planilha, repetir só vale em outra vaga ou modalidade. No casamento
(forma `CODIGO`), vale antes do nome e só com o mesmo nome; código e nome em desacordo não casam e,
com status ou homônimo, vão para a revisão. As listas de antes ficam sem código até a carga do legado.
É a chave do futuro robô dos dados dos aprovados.

## Exportar a lista (issue #583)

"Exportar", no topo da aba Aprovados, baixa a lista filtrada pela tela (edital, localidade, cargo,
modalidade, situação e o recorte do aviso; a busca da tabela não entra) em XLSX, CSV ou PDF, com área, editais,
filtros, registros, data dos dados, data de emissão e o número do registro. Não confundir com o
"Exportar CSV" da Convocação (ordem de chamada).

- **Primeiro, o banco:** `registrar_exportacao_aprovados` (migration `20261110190000`, para revisão)
  confere sessão, Aprovados leitor e área; aceita só editais da área com lista vigente, fora de
  treinamento e visíveis à coordenação (nenhum id de candidato); recalcula o total da lista vigente
  nos editais, cargos e modalidades e recusa (40001) se a tela tem outro número; grava
  `TL_EXPORTACAO_APROVADO` (sem dado de candidato) e devolve o id e a data de emissão.
- **Depois, o arquivo, no navegador:** conteúdo em `src/lib/aprovados/exportacao/exportacao-da-lista-de-aprovados.ts`
  (linhas sem repetir, CSV por `seguranca/csv-security.ts`, XLSX pelo `arquivosDoXlsx` da Classificação zipado
  com o fflate) e o PDF em `aprovados/exportacao/exportacao-da-lista-de-aprovados-em-pdf.ts`, desenhado por lotes
  (cede a vez à tela a cada 300 linhas e mostra o progresso no botão; um Web Worker duplicaria o
  jsPDF no build). Nada vai a Storage, artifact ou log. Medido com 13 mil linhas: CSV e XLSX em
  ~0,6 s; PDF em alguns segundos.
- **Job Python (fica para depois):** se a lista passar do que o navegador gera bem, o pedido vira
  job no GitHub Actions com Storage privado e link temporário, a partir da mesma RPC.

## Resumo por cargo e status (pedido da CORES)

Desde 23/11/2026 é um **cartão de Relatórios** (grupo Aprovados, [[modulo-paineis-de-dados]]); a
Lista de aprovados ficou com o atalho **Ver em Relatórios** (no topo da aba Aprovados), que abre o
relatório nos editais escolhidos. Continua a mesma lista vigente, com os mesmos filtros (o recorte de
`src/modulos/aprovados/recorte-dos-aprovados.ts`) e a mesma permissão (recurso `aprovados`), sobre o
estado da Lista (o controlador da tela `approved`). Tela em
`src/modulos/paineis-de-dados/resumo-por-cargo.tsx`; conta em
`src/lib/paineis/resumo-por-cargo-e-status.ts` (uma estrutura para a tabela, o detalhe e o arquivo);
arquivo em `src/lib/paineis/exportacao-do-resumo-por-cargo.ts`.

- **Grupos:** edital → cargo + regime + jornada → uma linha por vaga (código) e modalidade, subtotal
  do grupo, do edital (com mais de um) e total geral. Regime e jornada saem do texto do cargo por
  regra explícita (`lerRegimeEJornada`: trecho entre " - " que é só o regime ou só a jornada, e a
  jornada colada ao nome, como "Assistente Social 30h"). O rótulo do grupo leva só o que se sabe; o
  que falta é contado num aviso.
- **Unidade:** o vínculo (linha da lista: edital, vaga, modalidade); nada se junta por nome.
- **Colunas exclusivas, que fecham Aprovados** (títulos uniformes desde 16/11/2026, com a definição
  na dica do cabeçalho, `DICA_DA_COLUNA`): Contratados (Contratado e Migração), Desistentes (uma
  coluna só: o banco não guarda se foi voluntária ou tácita), Em reserva (cadastro de reserva, pela
  fila de convocação: na fila, fora das vagas imediatas, não chamado) e Outros (Convocado, A
  convocar, Documentação Rejeitada, Contratado em outra lista, Não classificado).
- **Congelada:** o cabeçalho fica no topo e a coluna "Cargo e vaga" à esquerda ao rolar (na tela
  larga; no celular a tabela vira cartões).
- **Desenho aos poucos:** 50 linhas de vaga por vez, em grupos inteiros (`resumoAteOLimite`), e mais
  50 ao rolar perto do fim ou em "Carregar mais"; o total geral e a exportação são do recorte todo.
  Desenhar tudo de uma vez travava a tela (13 mil vínculos na Saúde Indígena).
- **Lista inativa** fica no Histórico (Ativos e Histórico, acima); na vista Histórico, fica fora do
  resumo e é contada à parte. O filtro Situação restringe a base (aviso na aba).
- **Exportar** (XLSX, CSV, PDF): o mesmo registro no banco, com `p_conteudo = 'RESUMO'` (migration
  `20261111210000`, para revisão). Sem dado de candidato no arquivo.

## Carta de convocação

### Envios por e-mail

Na Central de convocações, **Preparar e-mail** revisa o assunto, a mensagem e os destinatários por edital. Em **Para contratação**, use a seleção da tabela. Em **Para entrevistas**, escolha entre os candidatos já convocados em Conduzir. O endereço vem do vínculo da análise com o cadastro da vaga no Empregare. Endereços ausentes, divergentes ou repetidos na seleção impedem a confirmação até a revisão do lote.

**Fila e histórico de e-mails** mostra os resultados individuais. _Aceito pelo servidor de e-mail_ indica aceitação pelo SMTP. _Envio incerto_ exige conferir no serviço de correio antes de uma nova convocação. O fluxo usa e-mails de texto simples, até 100 destinatários por lote, sem anexar a carta ou alterar a situação do candidato. O processador revalida o contato antes de cada tentativa.

**Operação.** A fila (migration `20261203135744`, aplicada em 03/12/2026) fica num schema privado e começa pausada. Quem a esvazia é o robô `envios-de-convocacao.yml` (GitHub Actions), pedido pelo banco a cada 10 minutos (tarefa `agsus_envios_de_convocacao`, migration `20261204120000`) só quando a fila está ativa e há envio na fila: até 20 por execução, abaixo do limite diário da conta do Google. O SMTP é o da caixa institucional que envia: `smtp.gmail.com`, porta 587, STARTTLS, com **senha de app** (nunca a senha normal), nos segredos do repositório `CONVOCACOES_SMTP_HOST`, `CONVOCACOES_SMTP_PORT`, `CONVOCACOES_SMTP_FROM`, `CONVOCACOES_SMTP_USER` e `CONVOCACOES_SMTP_PASSWORD` (mais `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`, os dos outros robôs). O relay por IP não serve no GitHub Actions: o IP muda a cada execução.

Para ligar: (1) cadastrar os segredos; (2) rodar o workflow à mão no modo `diagnostico`, que só conecta, liga o TLS e faz login, sem ler a fila nem enviar (resultado `SMTP_OK`, `LOGIN_RECUSADO` ou `SMTP_INDISPONIVEL`); (3) `VITE_CONVOCACOES_EMAIL=true` no build da Vercel; (4) ligar `ST_FILA_ATIVA` em `private."TB_CONFIG_ENVIO_CONVOCACAO"` e mandar um lote controlado de homologação para endereços da equipe antes do primeiro lote real. O robô usa TLS e o log (público) traz só contagens e categorias. O navegador apresenta a prévia desde a publicação, e habilita a confirmação quando a fila está ativa.

Modelos por área (e, se quiser, por edital), versionados — motivo a partir da 2ª versão; inativar
com motivo, nada se apaga. Edita quem tem Editor em Aprovados. Texto, preenchimento e validação:
`src/lib/aprovados/carta-de-convocacao/carta-de-convocacao.ts`; documento (HTML do SEI, texto, prévia/PDF, DOCX, ZIP):
`src/lib/aprovados/carta-de-convocacao/carta-de-convocacao-documento.ts`, que reaproveita o documento da Classificação
(`classificacao/documento-sei.ts`, `documento-docx.ts`, `documento-no-navegador.ts`). Cabeçalho de
Configurações › Marca. Emissão sem identificador confirmado não gera saída nem repete o registro.

Campos: {NOME}, {CPF} (sempre mascarado; a lista não guarda CPF, sai em branco e a emissão avisa),
{CARGO}, {VAGA}, {LOTACAO} / {LOTAÇÃO/UNIDADE}, {UNIDADE}, {EDITAL}, {POSICAO}, {MODALIDADE},
{DATA_LIMITE}, {LOCAL}, {DOCUMENTOS} (sozinho na linha vira lista), {CONTATO} e {DATA}.

## Lista de aprovados e de convocados para o SEI

Pedido da coordenação (12/2026), para os comunicados no SEI e as publicações. "Lista para o SEI"
(aba Aprovados) e "Lista de convocados" (aba Convocação, ao lado da carta), só para Editor em
Aprovados. O documento é um `DocumentoOficial` da Classificação, montado por
`src/lib/aprovados/documentos/documentos-para-publicacao.ts` e saído pelos mesmos geradores
(`htmlParaSei`, `textoParaSei`, `paginaDaPrevia`, `gerarDocxOficial`):

- **Aprovados**: um bloco por vaga ("VAGA cód - CARGO - N VAGAS (1 AC, 1 PP)"), a Classificação
  Geral (uma pessoa por nome na vaga; a modalidade só se alguém concorre a cota) e uma tabela por
  cota com gente. A situação (vagas imediatas ou cadastro reserva) é a da ordem de convocação com
  status e contratação zerados: o resultado publicado, não o de hoje.
- **Convocados**: os escolhidos na Convocação ou os convocados num período (data da convocação),
  em uma tabela (Nº, nome, vaga, modalidade, classificação, data limite), na **ordem de
  convocação** da aba (`ordemDeConvocacao`, com a lista vigente do edital; vagas juntadas numa
  fila saem juntas), e não na da classificação geral (corrigido em 15/12/2026); ou, na escolha
  "Ordem da lista", **na ordem em que foram chamados** (`ordenarPelaChamada`: dia da convocação,
  hora da carta e, no empate, a fila; 15/12/2026), ou **organizada à mão** (`ordem-na-mao.tsx`:
  posição, setas ou arrastar; vale só para a janela). Quando todos têm a mesma data e nenhum
  horário os diferencia, a janela avisa (`chamadasTemOrdem`). A data limite parte do prazo do modelo da carta.
- Sub judice com "*" e a nota abaixo da tabela.
- Painel com as abas Dados, Textos e Colunas, como na Classificação. A aba Colunas é o mesmo
  `colunas-do-documento.tsx`, e as regras ficam em `src/lib/classificacao/colunas-do-documento.ts`,
  com as chaves APROVADOS e CONVOCADOS: Classificação e Nome são obrigatórias e a Modalidade só
  sai na Classificação Geral de vaga com cota.
- **Salvar no edital** (Editor em Aprovados): os campos (edital, processo, unidade, autoridade,
  local), os textos e as colunas ficam na regra de classificação do edital, onde a Classificação
  guarda os dela, como versão nova com motivo automático. Os textos e as colunas vão nas chaves
  APROVADOS e CONVOCADOS; os campos são comuns às publicações do edital. A janela abre com o que
  está salvo (`obter_documento_aprovados`) e grava com `salvar_documento_aprovados` (migration
  `20261214160000`), e o botão fica desligado se o edital não tem regra. A data não se salva: cada
  emissão tem a sua. PT409 se a regra mudou: a janela lê a versão nova e põe por cima só o que se
  mudou nela (`juntarComOSalvo`, 16/12/2026; antes o rascunho inteiro revertia o do colega). Parte
  que os dois mudaram fica com o valor salvo, e o aviso deixa usar o desta janela. Se a versão nova
  não carrega, salvar e as saídas param até "Recarregar".

Registro antes de cada saída: `registrar_documento_aprovados` (migration `20261214120000`) grava em
`TL_EXPORTACAO_APROVADO` (conteúdo APROVADOS ou CONVOCADOS; formato SEI, DOCX ou PDF), confere que
os candidatos são da lista vigente do edital (na de aprovados, a lista inteira) e diz se o edital é
de treinamento (o documento leva a marca).

## Convocação e contratos (tudo em TypeScript)

- Configuração: `src/lib/aprovados/carta-de-convocacao/modelo-de-convocacao.ts`, `aprovados/carta-de-convocacao/configuracao-de-convocacao.ts`; tipos em
  `aprovados/carta-de-convocacao/tipos-da-configuracao-de-convocacao.ts` (reusados pela Classificação). Precedência: quadro manual
  da vaga > total da vaga > padrão do edital; resposta malformada avisa e preserva os mapas.
- Quadro que difere do edital (17/12/2026, etapa 5): o quadro da vaga é comparado com o oficial
  (`obter_quadro_de_vagas`, lido por `lerQuadroDoEdital`) e, se difere, a linha diz "No edital: 1 PCD.
  Aqui: 1 AC." com "Usar o do edital", que só muda o rascunho (quem só lê não vê o botão). Importa
  porque o digitado manda na Lista de convocação e a Classificação usa primeiro o do edital. Regra em
  `aprovados/carta-de-convocacao/quadro-do-edital-na-convocacao.ts`, com o casamento da Classificação
  (vínculo CONFIRMADO, `montarVagas`, `codigoDaCategoria`). A vaga sem vínculo nenhum (a do aprovado
  do Cebraspe, cujo código é o nome; 21/12/2026) acha a linha pelo nome, com a regra do banco
  (`FC_TOKENS_VAGA`/`FC_QUADRO_DA_VAGA`) copiada em `editais/quadro-da-vaga-pelo-nome.ts`, conferida
  contra os mesmos casos do banco que a cópia em Python. Na dúvida, nada aparece: vínculo ambíguo ou
  sem linha (o vínculo manda sobre o nome), nome que não acha uma linha só, linha sem a divisão por
  modalidade ou com divisão que não soma o total, duas filas na
  mesma linha, fila com vagas de linhas diferentes, cota coletiva do modelo (PPIQ) contra edital que
  separa as modalidades, ou quem não acessa o quadro (Editais, Cronograma ou Entrevistas). A vaga na
  fila de outra não avisa. Cota do edital que o modelo não tem avisa sem o botão.
- Fila única (lista dividida por modalidade, 15/12/2026, migration `20261215120000`):
  `TB_VAGA_IMEDIATA."CO_VAGA_FILA"` diz a vaga principal em cuja fila a vaga entra (coluna "Fila"
  da etapa 5; um nível só, conferido em `salvar_configuracao_convocacao`). `configuracaoDaVaga`
  devolve `fila` e o quadro da principal; `montarListaDeConvocacao` agrupa pela principal e junta
  quem está nas duas listas (mesmo nome e mesma nota: uma linha, modalidades somadas, a linha com
  status). A Classificação conta por vaga (`seguirFila: false`). Os filtros de cargo da aba
  Convocação e do Resumo por cargo recortam depois da fila, não antes.
- Cadastro de reserva (16/12/2026): depois das vagas imediatas, a intercalada (`proporcional`; 97/2025
  e 05/2026) segue os percentuais contando a cota das imediatas (`reservaProporcional`, item 5.2.4.1
  do 97/2025); MGI e AgSUS seguem a própria série; posições publicadas (FCC) ainda repetem o quadro
  imediato. O status não muda os números da ordem.
- Quem já foi contratado (16/12/2026): "Contratado em outra lista" só tira da fila o repetido no mesmo
  edital (`repetidosNoEdital`: matrícula ou nome de uma linha Contratado/Migração); quem é de
  outro edital continua na fila, com "em outro edital" no selo.
- "Contratado em outro edital" (migration `20261216150000`) é o status próprio de quem já trabalha na
  AgSUS por outro edital: não conta nos contratados, fica na fila, não trava a linha
  (`statusDePassagem`, como o Convocado), entra no lote com a matrícula que houver e a carta o marca
  como Convocado. A migration não troca ninguém: a equipe separa as linhas antigas.
- Vaga de quem saiu (`repassarVagas`): vai para quem já foi chamado da reserva e,
  sem ele, para o mais bem classificado que a disputa, não para o
  próximo da ordem (05/2026, 5.9); a numeração não muda.
- Convocação: `aprovados/tipos-da-lista-de-convocacao.ts`, `tipos-da-aba-de-convocacao.ts`. Sub judice sem
  código só se associa ao cargo com uma única vaga desse cargo no próprio edital.
- Aprovados: `aprovados/tipos-das-regras-de-aprovados.ts`, `tipos-da-aba-de-aprovados.ts`; campo editável não
  substitui o texto enquanto se digita. Estado e modais: `tipos-do-estado.ts`, `tipos-dos-modais.ts`,
  `src/lib/aprovados/tipos-do-estado-de-aprovados.ts`; marcar convocados exige confirmação de todos os IDs.
- Carta: `src/lib/aprovados/carta-de-convocacao/tipos-da-carta.ts`, `aprovados/carta-de-convocacao/dados-da-carta.ts`; coleção de modelos malformada para a carga.
- Base: `aprovados/aprovados-import.ts` (XLSX), `aprovados/candidatos-aprovados-compactos.ts` (formatos 1 e 2),
  `aprovados/anexos-do-candidato.ts` (PDFs: 2 MB, 5 por candidato; o banco repete), tipos em
  `aprovados/tipos-da-importacao-de-aprovados.ts`.

## Banco

Abertura numa chamada: `abrir_lista_aprovados` (migration `20261029133000`): pacote da área, listas,
convocação, anexos, convocações e pendências; erro por parte em `erros.<parte>`; sem a função
(PGRST202), as chamadas de antes. Migration `20261005180000_convocado_e_carta_de_convocacao`:
`DT_CONVOCACAO`, gatilho na publicação, `TB_MODELO_CARTA_CONVOCACAO`, `TH_MODELO_CARTA_CONVOCACAO`,
`TH_CARTA_CONVOCACAO`, `RL_CARTA_CANDIDATO` e RPCs `alterar_status_candidato_aprovado` (em lote:
`alterar_status_candidatos_aprovados`, 20261111180000),
`marcar_candidatos_convocados`, `listar_modelos_carta_convocacao`, `salvar_modelo_carta_convocacao`,
`definir_modelo_carta_ativo`, `registrar_carta_convocacao`, `listar_cartas_do_candidato`,
`listar_convocacoes_aprovados`. Históricos validados; falha libera nova tentativa.

`listar_convocacoes_aprovados` procura as datas e as cartas em separado (`20261223233000`): num "ou"
só, lia a tabela inteira de candidatos para achar algumas dezenas, e era quase toda a espera da
primeira abertura com o banco parado. A limpeza automática de `TB_CANDIDATO_APROVADO` roda com 2% de
linhas mudadas, para a contagem por lista sair só do índice.

## Testes e histórias

`tests/entrevistas-e-aprovados-na-tela.test.ts` (bloco `componentes/lista-aprovados`), `lista-de-convocacao.test.ts`,
`convocado-e-carta.test.ts`, `tests/entrevistas-e-aprovados-na-tela.test.ts` (bloco `lib/carta-de-convocacao`),
`tests/entrevistas-e-aprovados.test.ts` (bloco `lib/historicos-dos-aprovados`), `tests/demais-regras.test.ts` (bloco `lib/importacao-xlsx-de-aprovados`),
`tests/entrevistas-e-aprovados.test.ts` (bloco `lib/exportacao-da-lista-de-aprovados`), `tests/entrevistas-e-aprovados.test.ts` (bloco `exportacao-de-aprovados-no-banco`),
`tests/entrevistas-e-aprovados.test.ts` (bloco `lib/resumo-por-cargo-e-status`), `tests/entrevistas-e-aprovados.test.ts` (bloco `lib/exportacao-do-resumo-por-cargo`),
`tests/entrevistas-e-aprovados.test.ts` (bloco `lib/resultado-final-na-lista`),
`tests/entrevistas-e-aprovados.test.ts` (bloco `lib/quadro-do-edital-na-convocacao`),
`tests/entrevistas-e-aprovados.test.ts` (blocos `lib/aprovados/documentos-para-publicacao` e
`documentos-de-aprovados-no-banco`), `tests/entrevistas-e-aprovados-na-tela.test.ts` (bloco
`componentes/convocado-e-carta`, H8),
`tests/editais-cargas-e-paineis.test.ts` (bloco `exportacao-do-resumo-migration`),
`tests/entrevistas-e-aprovados.test.js` (bloco `lista-convocacao-rules`), `tests/entrevistas-e-aprovados.test.js` (bloco `lista-aprovados-filtros-multiplos`),
`tests/tipos/modais-dos-aprovados.tsx`.
[Histórias de usuário](../historias-de-usuario/lista-de-aprovados.md); para a Aya,
`docs/aya/regras-da-lista-de-aprovados.md`.

## Relacionadas

- [[modulo-classificacao]] — publica a lista e empresta o documento SEI/DOCX
- [[modulo-editais]] — Chamada para contratação e o modal de listas
- [[python-e-jobs]] — contratação, casamento da lista e pendências
- [[dados-pessoais]] — CPF mascarado, anexos do candidato
- [regras-da-lista-de-aprovados](../aya/regras-da-lista-de-aprovados.md) — o que a Aya responde sobre a tela (a explicação mora lá, não na interface)
