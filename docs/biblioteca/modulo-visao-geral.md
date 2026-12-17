---
tipo: modulo
area: modulo
atualizado: 2026-11-19
---

# Módulo: Visão geral

Página `dashboard`, rota `/<área>/visao-geral`, em React/TypeScript em `src/modulos/visao-geral/`.
`criarVisaoGeral` devolve o conteúdo, que a rota (`src/app/telas.tsx`) desenha no pacote principal,
dentro do ErrorBoundary da tela. O bootstrap, a navegação e a carga do monitoramento continuam em
`src/app/`. Liga o mapa de Projetos ([[modulo-mapa-de-projetos]]); na Saúde Indígena mostra o cartão
do Mapa, e o mapa dos DSEIs é a aba Mapa ([[modulo-mapa-saude-indigena]]), que lê este estado.

## Arquivos

- `estado.ts`: recorte por área, filtros, busca, DSEI, atalhos, colunas, ordenação, exportação e
  acompanhamento dos editais. Não importa React. Também lido pela aba Mapa: com ela aberta,
  `definirLidaPeloMapa(true)` faz o estado calcular e pedir o acompanhamento sem montar a página.
- `visao-geral.tsx`: composição da tela e integração com o mapa de Projetos.
- `cartao-do-mapa.tsx`: o cartão do Mapa (Saúde Indígena): DSEIs com edital, o de mais ociosas e o
  menos preenchido (`resumoDoMapa`), cada DSEI levando à aba Mapa nele, e "Abrir no mapa".
- `paineis.tsx`, `tabela.tsx` e `gaveta.tsx`: cabeçalho, filtros, vagas, pede ação, em andamento,
  processos por projeto, tabela e detalhes.
- `boas-vindas.tsx` e `marcos.ts`: os marcos anuais da equipe (só a comemoração, sem card).
- `tipos.ts`: contratos do estado, callbacks, dados de leitura e componentes.
- `src/lib/visao-geral/visao-geral.ts`: normalização, enriquecimento, recorte, ordenação e CSV.
- Filtros do mapa e da tabela: lógica pura em `src/lib/mapas/filtros-do-mapa.ts`; o estado fica aqui;
  o evento é `agsus:filtros-alterados`.

## Layout: painel de decisão (17/11/2026)

Escolhido entre três prévias (A, painel de decisão; B, mapa em primeiro plano; C, semana de
trabalho). De cima para baixo:

- **Cabeçalho** (`Cabecalho`): saudação e "N editais têm etapa nos próximos 7 dias · Ver
  cronograma" à esquerda; hora da carga, "Filtros (n)", Atualizar, a exportação da tabela (Excel e
  PDF) e "Ver em Relatórios" à direita. Substituiu
  o card de boas-vindas, o topo separado e o card "Filtros" quase vazio.
- **Filtros** (`Filtros`): os campos abrem pelo botão; os chips do recorte e "Limpar tudo" ficam à
  vista com o painel fechado.
- **Vagas** (`Vagas`, `.visao-geral-kpis`): as imediatas e as três parcelas, com a porcentagem e a
  barra da divisão; "Contratações além das vagas imediatas" (`alemDasVagas`, antes "Cadastro
  reserva", que confundia com o cadastro reserva do edital) e inscritos embaixo. Esperam o
  acompanhamento (`aguardandoVagas` no estado, até `ESPERA_MAXIMA_DO_ACOMPANHAMENTO_MS`): antes, a
  tela mostrava as vagas sem o desconto das reabertas e trocava segundos depois. Se ele falha, passa
  do tempo ou vem sem os cargos, `semDescontoDasReabertas` e o KPI diz "sem desconto das
  reabertas".
- **Estado de cada número** (revisão de 17/11/2026, `situacaoDoIndicador` em
  `src/lib/visao-geral/indicadores-do-monitoramento.ts`): carregando (esqueleto), zero confirmado
  ("0"), dado ausente ("—" e "sem dado nos editais": Inscritos sem número em nenhum edital) e não se
  aplica ("—" e "nenhum edital com/sem resultado" em Ociosas/Em seleção). Inscritos mostra a
  cobertura ("informado em X de Y editais") quando parte dos editais não informou; antes o "—" da
  linha somava zero no total. `data-situacao` no `.visao-geral-numero`.
- **Pede ação** (`PedeAcao`) ao lado de **Em andamento, por fase** (`EmAndamento`,
  `andamentoPorFase` em `src/lib/visao-geral/visao-geral.ts`): críticos e pós-resultado (sem lista e
  lista sem status; contratação abaixo de 50% e desistências saíram em 18/11/2026) numa lista. Os
  críticos filtram a página; a pendência do pós-resultado abre os editais dela, do mesmo recorte
  (`EditaisDaPendencia`, `editaisDaPendencia`/`ACAO_DA_PENDENCIA`), cada um com a ação: "Importar
  lista" vai a Editais e abre o modal "Listas do edital"; "Atualizar status" e "Abrir a lista", à
  Lista de aprovados no edital. A volta destaca a linha (`sairPelaLinha`); "Mostrar só esses na
  página" é o filtro de antes. Desde 02/12/2026 (estudo das vagas ociosas: um número por etapa
  previu tão bem quanto um modelo) há mais duas, da conta de `src/lib/visao-geral/lista-curta.ts`
  sobre os cargos (`listar_vagas_por_cargo_da_visao_geral`, que ganhou `aptos` e o código da lista
  sem ".0" na migration `20261202150000`): **Lista curta** (o cargo tem menos aprovados na lista
  vigente que vagas imediatas; "N vagas sem aprovado", menos as que um edital mais novo já
  reabriu; até 180 dias depois do fim do cronograma e fora do "Concluído" à mão) e **Poucos
  aptos** (sem lista, nas fases Recursos, Entrevistas e Resultado, menos de 2 aptos por vaga
  imediata; sem ação na tela). A gaveta mostra os cargos de cada edital e, na lista curta com
  vagas já reabertas, quantas e em que edital ("23 vagas sem aprovado nos cargos; 15 já
  reabertas no edital 125/2026"), para a conta fechar com o total. Nas fases, só as
  com edital aberto, sem as vazias, e numa linha os com cronograma encerrado, os concluídos
  (digitados à mão) e os cancelados.
- **Mapa**: na Saúde Indígena, o cartão do Mapa (o mapa grande foi para a aba Mapa em 18/11/2026);
  em Projetos, o mapa, mais baixo (`--altura-do-mapa-na-visao-geral`), com a altura reservada
  enquanto o módulo baixa (`.visao-geral-mapa-reserva`).
- **Tabela**: a contagem não repete o total; no celular, o cartão mostra só unidade, edital,
  vagas, inscritos, contratados, sem contratação, status e atenção (`data-campo` nas células).
- **Os números levam aos dados** (revisão de 17/11/2026; `NumeroDaLinha` em `tabela.tsx`, regra
  em `src/lib/visao-geral/origem-dos-numeros.ts`): Aprovados, Contratados, Aguardando chamada e
  Inscritos abrem um `Popover` com o destino. A linha é do edital (nunca um código de vaga): a
  Lista de aprovados (`approved`) no edital pelo id, com o status do número (`filtrosDosAprovados`,
  `src/lib/aya/filtro-da-aya.ts`: Contratados = Contratado e Migração, Aguardando chamada = sem
  status); Inscritos, a tela da fonte do funil (Seleção ou Análises). Vai pelo pedido de filtro
  (`src/app/pedido-de-filtro.ts`, `editalId` novo) e `irParaTela`. Só com acesso à tela
  (`telaPermitida`); sem os registros (contratados sem lista vigente, inscritos de outra fonte),
  "Origem agregada; detalhe individual não disponível". `sairPelaLinha` guarda a linha, e ao voltar
  (`definirAberta(true)`) ela se destaca; área, filtros e busca ficam no estado.
- **Composição ao clicar no número** (revisão de 17/11/2026; `composicao-dos-numeros.ts` em
  `src/lib/visao-geral/`, desenho em `composicao.tsx`): o mesmo `Popover` mostra as parcelas, como
  uma conta armada (base, +, −, =). Na faixa (`composicaoDoIndicador`, das linhas do recorte):
  Vagas imediatas = Contratadas + Em seleção + Ociosas e publicadas − reabertas; Contratadas e além
  das vagas = dentro + além; Em seleção/Ociosas = vagas do grupo − contratadas nele. Na linha
  (`composicaoDaLinha`): Contratados, Vagas, Sem contratação e Aprovados. Sem parcela que explique,
  nada; as contas são as dos indicadores, para fechar.
- **Gaveta do edital: Resultado e avisos** (revisão de 17/11/2026): o bloco "Resultado" (aprovados,
  aguardando chamada, desistentes, admissões do RH: 1ª, última e conciliadas, do acompanhamento) e
  os avisos de conferência abertos do edital (`avisos-do-edital.tsx`, por `lazy()`: ele e a central
  de [[modulo-conferencias]] ficam fora do pacote de entrada). A lista é a da área
  (`listar_avisos_conferencia_se_mudou`), recortada pelo edital (`avisosDoEdital`,
  `src/lib/visao-geral/avisos-do-edital.ts`); o administrador global tem "Abrir na central de
  avisos" (`config`, seção `cargas`). O selo de Atenção da tabela abre a gaveta na seção dos avisos
  (`secaoInicial`).
- **Conjuntos de colunas** (revisão de 17/11/2026; `src/lib/visao-geral/presets-de-colunas.ts`):
  "Gestão", "Prazos" e "Contratação" no topo do menu "Colunas" (`aplicarPresetDeColunas` no
  estado, guarda como a escolha uma a uma). Unidade e Edital estão em todos; a ordem é a da tabela;
  o conjunto à vista fica `aria-pressed` (`presetDasColunas`), e mexer numa coluna o desmarca.
- **"O que significa"** (revisão de 17/11/2026): cada indicador da faixa tem um ⓘ
  (`.visao-geral-numero-info`) que abre a Aya com a pergunta do verbete daquele número
  (`PERGUNTA_DO_INDICADOR`, `src/lib/visao-geral/o-que-significa.ts`, por
  `src/app/pergunta-para-a-aya.ts`; ver [[modulo-aya]]). A explicação mora nos verbetes
  "(indicador)" de `docs/aya/regras-da-visao-geral.md`; a tela não tem texto explicativo.
- **Selo do cronograma** (`urgenciaDoCronograma`, `seloDoCronograma`, `descricaoDoCronograma` em
  `src/lib/visao-geral/visao-geral.ts`; conferência de 17/11/2026). "Sem cronograma" só quando o edital não
  tem etapa (`temCronogramaCadastrado`: automático, ou percentual, próxima etapa ou etapa atual
  vindos do banco, que no manual com etapas também vêm desde a migration `20261117190000`). O
  manual com etapas segue as regras da próxima etapa; suspenso e paralisado dizem "Processo
  suspenso/paralisado" (não "Etapa atrasada"). A gaveta escreve "Cronograma cadastrado · cálculo
  manual · suspenso".
- **"Cronograma encerrado", não "Concluído"** (`statusDaVisaoGeral`, item 3 da conferência de
  17/11/2026). O `status` da view é o calculado; com o cálculo automático, "Concluído" só diz que
  a última data passou (em 17/11, 52 editais gravados "Em andamento" calculavam "Concluído"). A
  data passar não prova resultado publicado nem processo homologado, e a validade do cadastro
  reserva é outra conta (`FC_VENCIMENTO_DO_EDITAL`, [[modulo-editais]]). `enriquecerLinhas` troca
  o status por "Cronograma encerrado", e tabela, gaveta, filtro, busca, CSV, fase (no fluxo, no
  lugar de Concluído, tom neutro) e "Em andamento, por fase" ("N com cronograma encerrado") herdam
  a troca. O "Concluído" digitado à mão (cálculo manual) fica "Concluído" (fase fora do fluxo,
  "Processo concluído" no prazo). `ehConcluido` reconhece os dois: pós-resultado e ociosas seguem
  iguais. Sem migration: a Avaliação documental e a Classificação
  continuam lendo o status gravado, e a diferença entre gravado e calculado é aviso das
  [[modulo-conferencias]].

## Dados e carregamento

- As linhas vêm do store compartilhado de `src/componentes/dados-do-monitoramento.ts`. A tela
  valida os campos que usa, aplica o recorte da área e exclui o edital de treinamento. Campos
  adicionais são preservados para os mapas.
- Indicadores, tabela, mapas e CSV usam o mesmo recorte; as regras de críticos e provimento
  continuam nos helpers existentes (`src/lib/visao-geral/criticos-da-visao-geral.ts`).
- **Crítico marcado à mão** (#721, migration `20261110150000`): gestor, coordenador ou
  administrador global marca o edital como crítico, com motivo, no formulário de Editais
  ([[modulo-editais]]). A Visão geral lê `listar_editais_criticos_manuais(p_area)` junto com o
  acompanhamento (falha não derruba a tela; sem mudança, o mesmo objeto) e soma a marcação aos
  motivos automáticos como o mais grave (`marcado`).
- `listar_acompanhamento_da_visao_geral({ p_area })` lê etapas, resumos das listas e, desde a
  migration `20261113210000`, a 1ª e a última admissão de cada edital (`admissoes`, de
  `TB_ADMISSAO_CONCILIADA`: admissões conciliadas com o RH, carregadas por
  `scripts/carregar-admissoes-conciliadas.mjs` a partir da aba "Vínculos conciliados" das
  planilhas de conciliação; sem nome, CPF nem matrícula). O estado
  evita repetir pedidos da mesma carga/área e descarta respostas de cargas ou áreas anteriores.
  Se houver erro, a tela continua com as linhas disponíveis.
- `obter_marcos_da_area({ p_area })` lê os números anuais da equipe. Resposta sem ano inteiro ou
  contagem numérica finita e não negativa não gera comemoração.
- Filtros e colunas são normalizados ao sair do armazenamento; a indisponibilidade do
  armazenamento não impede o uso da página.
- Colunas padrão, para todos (13/11/2026): todas menos Observações. A chave guardada passou a
  `agsus_visible_cols_v3` (Ciclo, 1ª admissão e Última admissão), o que descartou uma vez as
  escolhas antigas. O ciclo é padronizado como "Nº ciclo" (`src/lib/editais/ciclo-do-edital.ts`), é
  filtro em "Mais opções" e voltou ao formulário do edital. Em 1280px a tabela rola de lado; Unidade e Edital ficam presas à esquerda
  (`classe` da coluna na `TabelaInfinita`). No celular, em cartões, rótulo e valor ficam na
  mesma linha e só a página rola.
- O CSV mantém a proteção contra fórmulas e o nome do arquivo usa a data de Brasília.
- **Exportar** (23/11/2026): os dois botões de toda tabela ("Exportar em Excel" e "Salvar em PDF",
  `BotoesDeExportacao`) baixam a tabela de processos como está: as linhas do recorte (filtros,
  busca e atalho) e as colunas à vista, na ordem da tela, com as contagens como número
  (`src/lib/visao-geral/tabela-para-exportar.ts` e `src/lib/base/exportacao-da-tabela.ts`, baixados
  só no clique; `estado.exportar`). Recorte vazio não exporta.
- **Ver em Relatórios** (23/11/2026; `src/componentes/ver-em-relatorios.tsx`, só para quem vê
  Relatórios): o **montador de relatório** saiu daqui e virou o cartão "Montar relatório" de
  Relatórios ([[modulo-paineis-de-dados]]); o atalho abre o montador com o recorte da Visão geral
  como está (`?relatorio=montar-relatorio&origem=visao-geral`; o recorte é o do estado desta tela,
  então busca e atalho valem, mas não viajam num link copiado). O montador (modelo pronto — Resumo
  rápido, Completo, Diretoria — ou a escolha das seções, das colunas e do formato: PDF com o
  timbrado, Excel com uma aba por seção ou CSV) e as regras dele moram em
  `src/modulos/paineis-de-dados/` e `src/lib/paineis/`.
- **Relatório da diretoria** (16/11/2026; migration `20261116120000`; desde 23/11/2026 é um cartão de
  Relatórios, gerado direto dele, além de modelo do montador): o modelo Diretoria leva três
  abas. **Editais** (número, unidade, vagas, divulgação, encerramento e ciclo); **Vagas por cargo**
  (`listar_vagas_por_cargo_da_visao_geral`, recurso dashboard, sem dado pessoal): uma linha por vaga
  com vagas imediatas, inscritos e aprovados; **Aprovados** (`exportar_aprovados_da_diretoria`,
  Aprovados leitor): cargo, nota, classificação, nome, status, matrícula e a admissão conciliada.
  A aba Aprovados só aparece para quem vê a Lista de aprovados (`podeBaixarAprovados`), e o banco
  grava cada download em `TL_EXPORTACAO_APROVADO` (`DIRETORIA`) antes de devolver os nomes. A
  ligação vaga ↔ quadro ↔ lista é feita em `src/lib/paineis/relatorio-da-diretoria.ts`: pelo código da
  vaga, pelo número do começo ou pelo texto (Projetos e SEDE guardam o texto no lugar do código);
  as vagas imediatas vêm do quadro do edital (cargo e lotação) ou do texto da vaga ("2 vagas",
  "Cadastro Reserva" = 0), e sem os dois ficam "—". No PDF, acima de 3 mil aprovados, pede o Excel.

- **Vagas reabertas** (16/11/2026, `src/lib/visao-geral/vagas-reabertas.ts`): o mesmo DSEI reabre o mesmo
  posto em editais novos, e a soma das vagas contava a vaga duas vezes. A vaga sem contratação de
  um edital com resultado, reaberta num edital mais novo da mesma unidade (iniciado depois do fim
  do anterior) e do mesmo cargo, conta só no novo: o edital antigo ganha `vagas_reabertas` no
  enriquecimento e perde essas vagas das vagas imediatas e das ociosas (`vagasEfetivas`,
  `vagasSemContratacao`); as contratadas ficam. Os cargos vêm de
  `listar_vagas_por_cargo_da_visao_geral` (vagas da Seleção e quadro), lida junto com o
  acompanhamento; se falhar, as vagas ficam como cada edital publicou. Desde 01/12/2026 a leitura
  é por versão (`listar_vagas_por_cargo_da_visao_geral_se_mudou`, migration `20261201160000`,
  `criarLeituraPorVersao`): ~1,4 MB na Saúde Indígena, 1,2 a 2 s por abertura, viram só
  `inalterado` quando a marca (área, editais pedidos e recorte) não mudou. O acompanhamento
  (`listar_acompanhamento_da_visao_geral_se_mudou`) e os cargos guardam a última resposta no
  navegador (`criarCopiasPorVersao`, 48 h, de um usuário só): recarregar a página também recebe só
  `inalterado`. Mostrar e revalidar (07/12/2026): com a cópia guardada, a tela desenha na hora
  com ela, os cargos guardados e a marcação da última entrega (`aoPrevia` da busca), sem esperar
  o banco (~1,3 s); a resposta chega depois e, `inalterado`, volta o MESMO objeto e nada
  redesenha. Banco sem a RPC nova: a de sempre. As linhas chegam duas vezes ao abrir (cópia
  da sessão e rede); com a mesma área e os mesmos editais, a segunda carga espera o pedido que
  já está a caminho (`emVoo` em `estado.ts`, 02/12/2026). O "mesmo cargo" é o cargo
  oficial (`co_cargo`, TD_CARGO pela grafia com `FC_CARGO_DA_GRAFIA`, migration `20261117130000`)
  quando os dois lados o têm; na SEDE, em Projetos e na grafia sem casamento, o texto
  (`chaveDoCargo`). Em 17/11/2026, dos 544 pares de editais do mesmo DSEI com o mesmo cargo
  oficial, só 3 casavam só pelo código, sem mudar o total. O módulo da regra chega por
  import dinâmico só quando os cargos chegam (`acompanhamento.reaberturas`), fora do pacote de
  entrada (orçamento de bundle). O KPI mostra "sem N
  reabertas", a gaveta diz de qual edital, a tabela e o CSV mantêm a coluna Vagas como o edital
  publicou e a coluna de vagas sem contratação já sem as reabertas. O mapa por DSEI e o relatório
  usam a mesma conta. Conferência de 16/11/2026 (dados reais, status pelo cronograma): −147 vagas na
  Saúde Indígena (2.263 → 2.116, 14 DSEIs), −10 na SEDE, nenhuma em Projetos. O código da vaga não liga os editais (a Empregare dá código
  novo a cada edital). Explicação para quem usa: seção "Vagas reabertas" da Aya.
  Diferença conhecida: os Relatórios (Editais por cargo, Resumo dos editais) mostram as vagas de cada
  edital como publicadas (pelo quadro, desde #850), sem o desconto; e o "Montar relatório" dos
  Relatórios só traz o desconto se a Visão geral já leu o acompanhamento da área nesta visita.

## Limites da tipagem

- O snapshot e suas coleções de linhas, filtros e colunas têm contratos de leitura; mudanças do
  recorte passam pelas ações do estado. Isso não congela os objetos em tempo de execução.
- Datas continuam como texto, com as regras existentes de calendário.
- Os dados geográficos adicionais seguem como `unknown`: a tipagem não valida todo o schema dos
  mapas nem muda as permissões de edição. `checkJs` segue desligado; JSDoc descreve as
  integrações em JavaScript que ainda restam (ver [[regras-do-codigo]]).

## Verificação

- `tests/telas-com-modulo-simulado-na-tela.test.js` (bloco `modulos/visao-geral`): a tela e o estado, incluindo mapas e troca de área.
- `tests/mapas-e-visao-geral.test.js` (bloco `visao-geral`): as regras.
- `tests/demais-regras.test.ts` (bloco `lib/vagas-reabertas`): a vaga reaberta contada uma vez só.
- `tests/mapas-e-visao-geral.test.js` (bloco `fronteiras-da-visao-geral`): as fronteiras externas.
- `tests/tipos/visao-geral.tsx`: contratos positivos e negativos do compilador.
- Explicações para quem usa: `docs/aya/regras-da-visao-geral.md` (ver [[aya-base-de-conhecimento]]).

## Relacionadas

- [[modulo-mapa-saude-indigena]] — o mapa da Saúde Indígena (a aba Mapa), que lê este estado
- [[modulo-mapa-de-projetos]] — o mapa da área Projetos, ligado aqui
- [[mapas-e-leaflet]] — regras comuns dos mapas
- [[arquitetura-do-front]] — rotas do app único, o recorte por área e de onde vêm as linhas do monitoramento
- [regras-da-visao-geral](../aya/regras-da-visao-geral.md) — o que a Aya responde sobre a tela (a explicação mora lá, não na interface)
