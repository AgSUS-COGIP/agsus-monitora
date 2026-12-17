# Python no MONITORA

Decisão do usuário (05/10/2026): _"pode usar mais o Python, incluir em análises, entrevistas, lista
de classificação, etc."_ — para deixar o sistema mais robusto. Este documento diz **onde** o Python
roda, **o que** ele faz (e o que não faz), **como** criar um job ou uma função nova e o **roteiro**
das próximas entregas.

## O papel do Python

O Python faz o trabalho **pesado, em lote e de conferência**. Ele **não** substitui:

- a lógica que precisa ser instantânea na tela (filtros, prévias, validação do formulário) — essa
  fica em JavaScript, em `src/lib/`;
- a validação do banco — quem decide permissão e integridade são as RPCs `SECURITY DEFINER` do
  Supabase. O Python chama RPC como qualquer outro cliente.

## Onde roda

|              | Funções da Vercel (`api/*.py`)                                                                                     | Jobs no GitHub Actions (`scripts/<job>/`)                                                                                          |
| ------------ | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| Para quê     | pedido curto de quem está na tela (ler um PDF, gerar um arquivo pequeno)                                           | trabalho pesado ou em lote: robô, conferências, recálculos, documentos grandes                                                     |
| Quem dispara | o navegador, com o Bearer do Supabase de quem está logado                                                          | agenda do banco (pg_cron → `workflow_dispatch`, [agenda-dos-robos.md](agenda-dos-robos.md)), o **Rodar agora** ou o "Run workflow" |
| Credencial   | a do usuário (o banco decide pela RLS/RPC); nunca a `service_role`                                                 | `SUPABASE_SERVICE_ROLE_KEY` dos secrets do repositório, só em RPCs concedidas ao `service_role`                                    |
| Limites      | plano **Hobby**: tempo curto (hoje `maxDuration: 30` no `vercel.json`), corpo do pedido de ~4,5 MB, pacote pequeno | até o `timeout-minutes` do workflow (robô: 120 min; conferências: 20 min)                                                          |
| Dependências | só `pyproject.toml` da raiz (hoje: `pdfplumber`, sem Pillow/pypdfium2) — tudo ali entra em toda função Python      | `requirements.txt` próprio do job (ex.: `scripts/robo-empregare/requirements.txt`) ou nenhum                                       |
| Log          | o da Vercel (privado)                                                                                              | **público** (o repositório é público): só contagens, códigos e números de edital                                                   |

Regra prática: se pode passar de alguns segundos, mexer em muitas linhas ou precisar de biblioteca
grande, é **job**. Função da Vercel é para o que a pessoa espera com a tela aberta.

## A base comum: `python/monitora/`

Só biblioteca padrão — não pesa na Vercel nem nos jobs.

| Módulo                  | O que faz                                                                                                                                                   |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `monitora.config`       | `ler("NOME", obrigatoria=…, aceitar=…, dica=…)` e `inteiro(…)`: variável de ambiente com erro claro (`ErroDeConfiguracao`), que cita o nome e nunca o valor |
| `monitora.mascaramento` | `mascarar(texto)`: tira e-mail, CPF, telefone, token JWT, sequências longas de dígitos e o valor das variáveis secretas; `resumo_do_erro(erro)`             |
| `monitora.registro`     | `registro("nome")`: logger que passa toda mensagem (e exceção) pelo mascaramento                                                                            |
| `monitora.supabase_rpc` | `configuracao(guia)` e `chamar(config, "rpc", corpo)`: RPC com a `service_role`, repetindo só erro de rede/5xx, erro mascarado                              |
| `monitora.execucao`     | `disparo(...)` (AGENDA/MONITORA/GITHUB), `identificador(prefixo=…)`, `url_da_execucao()` e `resumir(titulo, linhas)` (GITHUB_STEP_SUMMARY)                  |
| `monitora.fuso`         | `FUSO` (America/Sao_Paulo) e `hoje_em_brasilia()`: a data de hoje das regras (o runner é UTC; nunca `date.today()`)                                         |

Quem usa hoje: o robô da Empregare (`scripts/robo-empregare/`), as conferências
(`scripts/conferencias/`) e a triagem da Avaliação documental (`scripts/pre_classificacao/`,
com a conta em `monitora.avaliacao_documental`).

| Módulo de domínio                                 | O que faz                                                                                                                                                                                                                      |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `monitora.avaliacao_documental.nota_declarada`    | a ART lida da Empregare e a nota declarada pela regra (cópia fiel de `nota-declarada.js`)                                                                                                                                      |
| `monitora.avaliacao_documental.pre_classificacao` | eliminação automática, Provisória por ART, tamanho do lote e "a linha anda" (cópia fiel de `pre-classificacao.js`)                                                                                                             |
| `monitora.avaliacao_documental.distribuicao`      | distribuição das fichas (menor carga, limites) e as fichas novas da distribuição inicial (cópia fiel de `distribuicao.js`)                                                                                                     |
| `monitora.entrevistas.calculo`                    | nota por competência, total e parecer da entrevista, com ou sem aspectos (a regra de `FC_CALCULAR_ENTREVISTA` e de `calcularEntrevista`)                                                                                       |
| `monitora.classificacao`                          | o motor da classificação (cópia fiel de `motor.ts`), o retrato da lista e o relatório de desempate de cada lista gerada (ver abaixo)                                                                                           |
| `monitora.cargos`                                 | a grafia normalizada do cargo (cópia fiel de `FC_NORMALIZAR_GRAFIA_CARGO`) e o casamento grafia → cargo oficial da tabela de cargos (20261104150000), com regra e confiança; prévia em `scripts/cargos/previa_do_casamento.py` |

### Importar a base

- **Job:** o script de entrada põe a pasta no caminho antes dos imports:

  ```python
  sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "python"))
  from monitora import supabase_rpc  # noqa: E402
  ```

- **Função da Vercel:** o mesmo, a partir de `api/` (`parents[1] / "python"`), **e** a pasta no
  pacote da função pelo `vercel.json` (o teste `tests/python/test_monitora.py` cobra):

  ```json
  "functions": { "api/minha-funcao.py": { "maxDuration": 30, "includeFiles": "python/monitora/**" } }
  ```

  Não crie `pyproject.toml` na raiz: a Vercel o leria como projeto Python. As ferramentas ficam em
  `ruff.toml` e `pytest.ini`.

- **Testes:** `pytest.ini` já põe `python/` no caminho (`pythonpath = python`).

## Padrões

- **Banco só por RPC.** O job não lê tabela direto, nem com a `service_role`: cria RPC
  `SECURITY DEFINER`, `search_path ''`, `revoke … from public, anon, authenticated` e
  `grant execute … to service_role` (ver `20261005170000_robo_empregare.sql` e
  `20261005210000_conferencias_de_consistencia.sql`). RPC de job **não** entra em
  `src/lib/rpc-contrato.ts` (o contrato é do front); a que a tela chama, entra.
- **Nada de dado pessoal no log nem no resultado.** Leitura para o job devolve id, código, número
  de edital, contagem; quando precisa achar a mesma pessoa em duas listas, vai um hash. O que o job
  grava para a tela também (os avisos de conferência recusam espaço, `@` e 11 dígitos nos
  exemplos e nos casos); cada caso diz o que a referência é (`tipo`: aprovado, entrevista, lista,
  ajuste, vaga) e nome, vaga, situação e responsável a RPC da tela busca na hora, com a permissão
  de quem lê naquele módulo (`listar_casos_aviso_conferencia`, 20261007120000 e 20261007240000).
- **Log de execução no banco** (`TL_…`): início, fim, situação (`EM_ANDAMENTO`, `CONCLUIDA`,
  `PARCIAL`, `FALHOU`), quem disparou e o endereço da execução; a execução esquecida não segura a
  próxima. Entra no **Status das atualizações** (`get_saude_das_cargas` + `src/lib/automacao/saude-das-cargas.ts`).
- **Rodar agora:** o workflow aceita `workflow_dispatch` com `modo` e `disparado_por`; o robô entra
  na lista fixa `ROBOS_DE_CARGA` de `src/lib/automacao/robos-de-carga.ts` (id = id da linha do Status) e
  nas listas fixas de `disparar_robo` e `FC_DISPARAR_ROBO` (o banco pede ao GitHub com a chave do
  Vault; `docs/agenda-dos-robos.md`).
  Inputs vão por variável de ambiente, nunca interpolados no shell.
- **Saída do processo:** 0 concluída, 2 parcial, 1 erro.
- **Testes** em `tests/python/test_<job>.py`, com banco falso (função `chamar` injetada) e dados
  fictícios; nada fala com o Supabase.
- **Lint e formatação:** `ruff check .` e `ruff format --check .` (configuração em `ruff.toml`).
  O job "Python (ruff e pytest)" do Quality Gate roda os dois e o pytest em todo PR.

### Regra duplicada JS × Python = caso dourado compartilhado

Quando a mesma regra existe nos dois lados (o catálogo das conferências hoje; amanhã as listas
oficiais), os casos ficam num arquivo só em `tests/fixtures/<assunto>/` e **os dois** testes o
leem: o vitest (`tests/*.test.js`) e o pytest (`tests/python/test_*.py`). Exemplo:
`tests/fixtures/conferencias/catalogo.json`, conferido por `tests/editais-cargas-e-paineis.test.js` (bloco `avisos-de-conferencia`) e
`tests/python/test_conferencias.py`. Mudou a regra num lado sem mudar no outro, um dos testes cai.

## Como criar um job novo

1. `scripts/<job>/<job>.py` (entrada, com docstring de uso), regras puras num módulo à parte
   (`regras.py`) e, se precisar de biblioteca, `scripts/<job>/requirements.txt`.
2. Migration com as RPCs (leitura e gravação só `service_role`), o `TL_` da execução, ensaio e
   rollback; a linha nova em `get_saude_das_cargas`.
3. `.github/workflows/<job>.yml`: só `workflow_dispatch` (`modo`, `disparado_por`) — sem `schedule`;
   se tiver agenda, o workflow entra na lista fixa de `FC_DISPARAR_ROBO` e ganha uma tarefa
   `agsus_robo_*` no pg_cron ([agenda-dos-robos.md](agenda-dos-robos.md)) — `concurrency`, `timeout-minutes`, secrets por `env`. Cabeçalho dizendo que o log é
   público.
4. Robô em `ROBOS_DE_CARGA` (`src/lib/automacao/robos-de-carga.ts`) e a linha em `src/lib/automacao/saude-das-cargas.ts`.
5. `tests/python/test_<job>.py`; verbete da Aya em `docs/aya/`; guia de operação em `docs/`.

## Como criar uma função `api/*.py` nova

1. `api/<nome>.py` com `class handler(BaseHTTPRequestHandler)` (ver `api/anexos-do-edital.py`):
   confere o Bearer em `/auth/v1/user`, limita o tamanho do corpo, responde JSON.
2. `vercel.json`: `maxDuration` curto, o mesmo `excludeFiles` de `api/anexos-do-edital.py` (senão o
   repositório inteiro entra na função, a cada deploy) e, se importar a base,
   `includeFiles: "python/monitora/**"`.
3. Biblioteca nova só se indispensável, em `dependencies` do `pyproject.toml` da raiz (entra em todas as
   funções); veja o tamanho do que ela puxa e corte o que não for usado em `override-dependencies`.
4. Testes das funções puras em `tests/python/` (importando o arquivo por `importlib`).

## Primeira entrega: conferências de consistência

Job diário (6h de Brasília) e pelo **Rodar agora**: `scripts/conferencias/`, workflow
`conferencias.yml`, migration `20261005210000_conferencias_de_consistencia.sql`. Lê o banco pelas
RPCs `conferencia_ler_*` e grava avisos (`TB_AVISO_CONFERENCIA`), que aparecem no selo de cada tela e
no cartão "Avisos de conferência" do Status das atualizações. Histórias e critérios:
[historias-de-usuario/conferencias.md](historias-de-usuario/conferencias.md).

A classificação não pede conta ao banco (20261103181500): a última atualização das análises por
edital e as vagas saem das mesmas páginas de `conferencia_ler_analises`, e a linha do quadro de cada
vaga é procurada em `python/monitora/classificacao/quadro_da_vaga.py` (cópia de `FC_TOKENS_VAGA` e
`FC_QUADRO_DA_VAGA`) com as linhas cruas de `conferencia_ler_listas_e_quadros`. Mudou uma das duas
funções do banco? Mude a cópia e rode a seção PARIDADE do ensaio de 20261103181500
(`scripts/conferencias/paridade_do_quadro.py`).

A única escrita além dos avisos: a ficha concluída da Avaliação documental que passou a ter
pendência pela regra vigente vai para Em revisão (`scripts/conferencias/revisao_das_fichas.py`, com
`python/monitora/avaliacao_documental/pendencias_da_ficha.py`; grava pela RPC
`revisar_ficha_concluida_com_pendencia`, que confere de novo no banco), sem mudar nota nem resultado e só
com a chave "Conferências" ligada. Correção de dados em lote é um script com modo
`--seco` primeiro; depois de usado, sai do repositório (o histórico fica no Git).

Limites conhecidos (a acertar com os dados reais, depois do ensaio):

- "Aprovado/Triados": nas análises só existe `Aprovado` (`status_consolidado`); "Triados" é uma
  contagem da Seleção. A conferência usa `Aprovado`.
- Teto de experiência: a regra de classificação ainda não tem esse campo. A conferência lê
  `documental.teto_experiencia` da versão vigente da regra e só confere os editais que o tiverem.
- Nota final × soma: confere `nota_final_ajustada` contra formação + cursos + experiência +
  critério étnico (tolerância 0,01), só quando as quatro parciais existem. Se algum edital somar de
  outro jeito, o aviso pode ser dispensado com justificativa — e a regra, ajustada.
- Mesmo candidato em duas vagas da lista de aprovados: as listas não têm CPF; a pessoa é achada
  pelo código do candidato da análise ou, nas listas por planilha, pelo nome normalizado (em hash).
  O vínculo é a matrícula (em hash, 20261024090000): é crítico só com duas matrículas Contratado
  no mesmo edital; a mesma matrícula em duas linhas (ampla e cota) é o aviso de atenção
  `APROVADOS_MESMA_MATRICULA_EM_DUAS_LINHAS` — desde 20261024120000, só o que o job "Contratado em
  outra lista" não decide (ambíguo) e a mesma matrícula em editais diferentes; editais diferentes com matrículas diferentes
  (recontratação) não geram aviso, porque o MONITORA não tem as datas de admissão e desligamento.

## Pacotes dos painéis (29/10/2026)

- O quê: os pacotes prontos do Painel de análises (`TA_PAINEL_ANALISE`), da Lista de aprovados
  (`TA_CANDIDATO_APROVADO_AREA`) e do Painel de entrevistas (`TA_PAINEL_ENTREVISTA`), que o banco montava
  pelo pg_cron (rodadas de até 117 s), agora são montados em Python: `monitora.paineis.pacotes`, cópia fiel
  de `FC_MONTAR_PAINEL_ANALISE`, `FC_MONTAR_APROVADOS_AREA` e `FC_MONTAR_ENTREVISTAS_AREA` (sem recorte).
- Ordem igual à do banco: a leitura manda o "vocabulário" (os textos que ordenam, na ordem da colação ICU do
  banco) e o Python ordena pela posição neles, nunca pela ordem do Python. Números voltam como o banco os
  escreveu (`monitora.paineis.json_exato`).
- Job: `scripts/paineis/pacotes.py` (`--seco` só monta e resume; `--caches`). Lê `paineis_ler_pendentes`
  e `paineis_ler_fontes` e grava por `paineis_gravar_pacote` (as três só service_role; a de gravação só
  valida o formato, nunca troca um pacote mais novo e apaga só as marcas que a leitura viu).
- Análises, só o que mudou (`20261217230000`): na Saúde Indígena, 96% do pacote (7,8 de 8,1 MB em
  17/12/2026) são os editais inativos, que quase nunca mudam. O job manda essa parte com `linhas_md5` no
  lugar de `linhas`; igual ao guardado, o banco não regrava as linhas. Diferente, não grava nada e responde
  `faltam`, e o job manda o pacote inteiro. O limite da `service_role` é de 30 s por comando; antes, a
  gravação chegou a 25,6 s e estourou em 15/12 e 17/12/2026.
- Quando roda: pedido pela rodada do pg_cron dos pacotes (`.github/workflows/pacotes-dos-paineis.yml`,
  chave **Pacotes dos painéis**); o banco monta como antes na reserva ([agenda-dos-robos.md](agenda-dos-robos.md)).
- Testes: `tests/python/test_pacotes_dos_paineis.py`, com o caso dourado
  `tests/fixtures/paineis/dourado.json` (fontes e o que o SQL montou na mesma foto, numa área de mentira, tirado
  do ensaio `supabase/ensaios/20261029180000_pacotes_dos_paineis_em_python.sql`).

## Contratado em outra lista (24/10/2026)

A mesma matrícula Contratado em duas ou mais linhas do mesmo edital (a lista da ampla e a da cota;
o Empregare separa a vaga por modalidade) é uma contratação só. O job decide qual linha é a
contratação; as outras ficam "Contratado em outra lista" — não contam nos contratados nem ocupam
vaga —, sem mudar o status gravado.

- Regra: `python/monitora/aprovados/contratacao.py` (versão 2). Linha **alcançada** = a posição dela
  está dentro do que a convocação daquela vaga já chamou (a maior posição com status entre os
  outros candidatos da vaga, sem as linhas em conflito nem as já "em outra lista" ou "Contratado
  em outro edital", que continua na fila). Uma só alcançada → ela; mais de uma → a de
  ampla concorrência; nenhuma, ou mais de uma de ampla → vale a **única linha com a admissão
  conciliada com o RH** (`admitido` na leitura, de `TB_ADMISSAO_CONCILIADA`; motivo
  `ADMISSAO_NO_RH`, versão 2, migration `20261116170000`); sem ela, ou com mais de uma →
  **ambíguo** (não decide; a conferência avisa). Sem desempate pela ordem em que a equipe marcou.
- **Congelada**: a decisão fica no instantâneo e não muda sozinha (nem se o alcance mudar). É
  refeita quando a base muda — o conjunto de linhas Contratado da matrícula no edital: o gatilho
  `TG_HISTCANDAPROV_CONTRATACAO` apaga a decisão na hora em que uma linha deixa ou passa a ser
  Contratado (inclusive pelo status explícito) e pede o job. Na publicação de uma lista nova, as
  linhas novas herdam a decisão pelo candidato anterior. O ambíguo é reavaliado a cada rodada.
- Sobrepor: o status explícito "Contratado em outra lista", escolhido na tela pela equipe.
- Job: `scripts/aprovados/contratacao.py` (`--seco` só decide e resume por área: casos resolvidos e
  ambíguos e contratados antes → depois). Lê por `contratacao_ler_aprovados` e grava por
  `gravar_contratacao_dos_aprovados` (só service_role; o banco só valida — linha Contratado na lista
  vigente, vínculo, base igual à de hoje, escolha do mesmo grupo — e guarda em
  `TB_CONTRATACAO_APROVADO`, recalculando os contratados dos editais tocados).
- Quem lê o instantâneo: `FC_ATUALIZAR_CONTRATADOS_DO_EDITAL`, `FC_ATUALIZAR_KPIS_PELA_SELECAO`,
  `get_selecao_da_area`, `listar_acompanhamento_da_visao_geral` (e, por eles, os marcos),
  `conferencia_ler_aprovados` e o pacote da Lista de aprovados (dicionário `contratacao`).
- Quando roda: `.github/workflows/contratacao-dos-aprovados.yml`, pedido pelo banco depois de
  mudança de status que envolve Contratado e de lista nova (chave "Conferências"); todo dia antes
  das conferências (`conferencias.yml` o chama primeiro); e pelo Run workflow.
- Migration: `supabase/migrations/20261024120000_contratado_em_outra_lista.sql`. Testes:
  `tests/python/test_contratacao_dos_aprovados.py`.

## Pendências do edital: o gestor decide no sistema (26/10/2026)

O que antes ia em planilha por área agora é decidido na aba **Pendências** da Lista de aprovados,
com motivo obrigatório, autor, data e histórico (migration `20261026190000_pendencias_do_edital.sql`).

- Detecção (Python): `python/monitora/aprovados/pendencias.py` — Contratado com duas matrículas no
  mesmo edital, Contratado em duas listas que a regra "Contratado em outra lista" não decide (os
  AMBIGUO do instantâneo), pessoa repetida na mesma lista/vaga/modalidade, posição repetida (pessoas
  diferentes) e Convocado há mais de `CONFERENCIA_DIAS_CONVOCADO` dias (padrão 15) em lista ativa.
  Cada pendência tem uma chave estável (sha256): o empate confirmado e as "pessoas diferentes" não voltam.
- Job: `scripts/aprovados/pendencias.py` (`--seco` resume por área e tipo e o que mudaria no
  instantâneo). Lê `pendencias_ler_aprovados` em páginas de 5.000 linhas (sem nome, CPF nem matrícula: hashes curtos) e grava o
  instantâneo inteiro por `gravar_pendencias_do_edital` (só service_role; o banco só valida e guarda:
  novas, mantidas, reabertas, permanentes e saneadas — a aberta que sumiu da lista).
- Quando roda: no mesmo job do "Contratado em outra lista" (`.github/workflows/contratacao-dos-aprovados.yml`),
  logo depois dele — pedido pelo banco depois de mudança que envolve Contratado ou de lista nova, todo
  dia antes das conferências e pelo "Run workflow".
- Decisão (banco, RPCs curtas): `escolher_vinculo_do_contratado`, `escolher_lista_da_contratacao`,
  `manter_linha_da_pessoa_repetida`, `confirmar_empate_da_posicao`, `corrigir_posicao_da_pendencia`
  e `registrar_desfecho_da_pendencia`. Quem decide: o administrador global sempre; os outros, pela
  permissão **Pendências dos aprovados** (`aprovados_pendencias`, Editor ou acima) que o administrador
  global concede na tela de Acessos (grupo ou pessoa), no recorte de área e edital. Cada decisão grava o
  status pelo histórico do status, o histórico da pendência (`TH_PENDENCIA_APROVADO`), recalcula os
  contratados do edital e tira o caso dos avisos `APROVADOS_CONTRATADO_DUPLICADO`,
  `APROVADOS_MESMA_MATRICULA_EM_DUAS_LINHAS` e `APROVADOS_CONVOCADO_SEM_DESFECHO` (o aviso sem caso
  fica resolvido); o caso desses avisos abre a aba Pendências no edital.
- Testes: `tests/python/test_pendencias_do_edital.py` (casos dourados em
  `tests/fixtures/pendencias-do-edital/casos.json`), `supabase/tests/pendencias_do_edital.sql`
  (permissões, motivo, histórico), `tests/pendencias-do-edital-migration.test.js`,
  `tests/lib/pendencias-do-edital.test.js` e `tests/entrevistas-e-aprovados-na-tela.test.ts` (bloco `componentes/pendencias-do-edital`).

## Casamento da lista de aprovados (26/10/2026)

Substituir a lista de aprovados de um edital — pela planilha (XLSX) ou pelo resultado final da
Classificação — leva o estado de quem já estava na lista vigente (status, matrícula, processo SEI,
data da convocação, sub judice, anexos, `CO_CANDIDATO_ANTERIOR`). Quem é a mesma pessoa é conta
do Python; o banco só valida e aplica.

- Regra: `python/monitora/aprovados/casamento.py` (versão 1): a revisão à mão manda; depois a
  mesma análise; depois o nome normalizado (sem acento, sem caixa, só letras e números) único dos
  dois lados; homônimo desempata pela vaga. Plano: vínculos, resumo (casados, entram, sem par,
  status sem dono, preservados, mudam, sub judice mantidos), pendências e quem revisar.
- Fluxo: a tela pede a prévia (`pedir_casamento_da_lista`, que guarda o pedido em
  `TB_PEDIDO_CASAMENTO_LISTA` e pede o job); o job lê (`casamento_ler_pedidos`) e grava o plano
  (`gravar_casamento_da_lista`, só service_role: confere cada vínculo, a revisão à mão e se a
  lista vigente mudou); a tela mostra o plano (`obter_casamento_da_lista`) e, ao confirmar, o
  banco aplica numa transação curta (`aplicar_casamento_da_lista` → `FC_GRAVAR_NOVA_VERSAO_DA_LISTA`).
  Sem lista vigente não há o que casar: o plano sai na hora, sem job.
- Job: `scripts/aprovados/casamento_da_lista.py` (`--pedido <uuid>`; `--seco` só casa e
  resume). Workflow `.github/workflows/casamento-da-lista.yml`, pedido pelo banco a cada prévia.
  Uma lista de 3.150 linhas casa em ~0,25 s.
- Migration: `supabase/migrations/20261030090000_lista_de_aprovados_substituir_preserva_o_estado.sql`.
  Testes: `tests/python/test_casamento_da_lista.py` e `supabase/tests/nova_versao_da_lista_de_aprovados.sql`.

## Segunda entrega: triagem da Avaliação documental

Job `scripts/pre_classificacao/pre_classificacao.py`, workflow `pre-classificacao.yml`, migration
`20261006110000_pre_classificacao_e_lote.sql`. Para cada edital (os pedidos, os da última carga do
robô ou os ativos com vagas da Empregare), lê a regra da avaliação e os inscritos de cada vaga **sem
o cadastro** (nome, e-mail, CPF, telefone e endereço não saem do banco), calcula a Provisória por
ART e o lote e grava o resultado pronto por vaga; o banco confere a forma e as travas e conta de
novo o resumo. No fim de cada edital gravado, lê a distribuição
(`pre_classificacao_ler_distribuicao`, sem nomes) e abre as fichas do lote
(`abrir_fichas_pre_classificacao`, migration `20261006120000_fichas_fila_e_reserva.sql`): na
distribuição inicial, depois que a coordenação distribuiu, as fichas novas já vão para quem tem
menos pendentes (`distribuicao.atribuicoes_dos_novos`); o banco valida cada atribuição, marca
"Fora do lote" quem saiu eliminado e o resumo mostra quantas fichas abriu, atribuiu e tirou do lote.

- **Quando roda:** no fim de cada carga normal ou forçada do robô da Empregare que gravou alguma
  vaga (job "Pré-classificar" em `robo-empregare.yml`, que chama `pre-classificacao.yml` por
  `workflow_call` com `apos_robo`, no grupo de concorrência `pre-classificacao`;
  `DISPARADO_POR=robo`, `--apos-robo`; uma falha ali não muda o resultado do robô), pelo "Recalcular" da aba Triagem (só a coordenação do edital;
  a RPC `disparar_robo` confere `pode_recalcular_pre_classificacao` de quem clicou e
  manda `editais` = o id do edital), pelo "Rodar agora" do Status das atualizações (todos) e pelo
  "Run workflow".
- **Modos:** `normal`, `seco` (calcula e mostra o resumo; um edital com a regra ainda "Conferir"
  sai como prévia; sem regra, o resumo diz "edital sem regra conferida" e quantos inscritos
  aguardam) e `refazer_lote` (recorta o lote do zero enquanto todas as fichas do edital estão
  intocadas — pendentes, nunca atribuídas, reservadas, salvas nem concluídas: quem fica mantém a
  ficha, quem sai tem a ficha `FORA_LOTE` com "Lote refeito em dd/mm" e quem entra ganha ficha
  nova; com ficha iniciada o edital é recusado, "o lote já está em análise: N fichas iniciadas",
  e o banco confere de novo — 20261013110000).
- **Edital sem regra conferida:** não é gravado e não quebra a execução; aparece no resumo do
  Actions e na aba (`ultima_execucao.edital.situacao` = `SEM_REGRA` ou `REGRA_NAO_CONFERIDA`).
- **Casos dourados:** `tests/fixtures/avaliacao-documental/casos-de-pre-classificacao.json` (19
  casos, com o lote pela nota mínima e o desempate do 93/2026), a nota declarada de
  `casos-de-pontuacao.json` e a distribuição de `casos-de-distribuicao.json`, conferidos por
  `tests/avaliacao-e-recursos.test.js` (bloco `lib/avaliacao-documental-pre-classificacao`), `…-distribuicao.test.js`,
  `tests/python/test_pre_classificacao.py` e `tests/python/test_distribuicao.py`.
- **Log público:** contagens, códigos de vaga e de aviso e números de edital. O resultado por edital
  que vai ao banco é recusado se tiver `@` ou 11 dígitos seguidos.

## Classificação em Python — etapa 1: cálculo em paralelo e relatório de desempate (23/10/2026)

O motor da classificação (`src/lib/classificacao/motor.ts`) tem uma cópia fiel em
`python/monitora/classificacao/` (`motor.py`, com `regra.py`, `vagas.py`, `convocacao.py`,
`catalogo.py`, `numeros.py` e `semantica_js.py` — o que o JS faz e o Python não: `String()`,
`Math.round`, a formatação pt-BR do Intl e a ordem alfabética do `localeCompare("pt-BR")`). Mesma
entrada, mesma saída: posições, situação VAGA/CR, eliminados com o motivo, modalidade, explicações
e avisos. **A tela continua com o motor.ts**: nesta etapa o Python roda em paralelo, para conferir.

- **Relatório de desempate** (`desempate.py`): sai da MESMA ordenação (`classificar_com_rastro`).
  Por vaga, lista (geral e cada modalidade) e nota, os grupos de empate; em cada um, os critérios
  aplicados na ordem da regra, o valor de cada candidato, o critério que decidiu cada par e cada
  posição e quem empatou em tudo, com o que o motor fez (sorteio ou decisão registrados, ordem de
  inscrição, mesma posição, pendente), a chave do grupo e o registro. Json estável
  (`VERSAO_DO_RELATORIO`) + texto legível. Sem dado pessoal: candidato = id da análise e código de
  inscrição; a maior idade vira a ordem de idade no grupo e se havia certidão (nunca a data).
- **Job** `scripts/classificacao/classificacao.py --seco` (`--edital <id>` ou `--arquivo <json>`,
  `--tipos`, `--saida <pasta>`): lê pela RPC `classificacao_ler_edital` (só `service_role`; o json
  de `obter_classificacao_do_edital` sem nomes — cada nome vira um apelido de 6 dígitos na ordem
  alfabética do motor, calculada no banco pela collation `CL_NOME_PT_BR_BASE` —, sem o conteúdo das
  listas, sem autores, com a configuração de convocação), roda o Python e o motor da tela pelo Node
  (`classificar-como-a-tela.mjs`) e compara caminho a caminho. Log público: lista, contagens e o
  caminho divergente, sem valores; os relatórios e as divergências com os valores vão só para a
  `--saida` local. Saída 0 sem divergência, 2 com divergência, 1 erro. Sem workflow nesta etapa.
- **Banco** (`20261023140000_classificacao_em_python_e_relatorio_de_desempate.sql`, ensaio e
  rollback com o mesmo nome): `TB_RELATORIO_DESEMPATE` (uma linha por lista gerada, RLS sem
  política), `classificacao_gravar_desempate` (só `service_role`; confere o hash da lista, a versão
  e o tipo do relatório, que cada candidato está na lista, os totais e a ausência de `@`/11 dígitos)
  — ainda sem uso — e `obter_desempate_da_lista` (a tela; Classificação leitor).
- **Tela**: em Classificação › Listas, "Relatório de desempate (XLSX)" e "(PDF)" aparecem só
  quando a lista gerada tem relatório (`src/lib/classificacao/relatorio-de-desempate.ts`).
- **Casos dourados**: `tests/fixtures/classificacao/casos-do-motor.json` (5 editais fictícios × 4
  listas, gerados pelo motor.ts com `scripts/classificacao/gerar-casos-do-motor.mjs`), conferidos
  por `tests/classificacao.test.js` (bloco `lib/classificacao-casos-do-motor`) e `tests/python/test_classificacao_motor.py`;
  o formato do relatório, por `tests/fixtures/classificacao/relatorio-de-desempate.json` (gerado
  pelo Python, lido pela tela: `tests/python/test_classificacao_desempate.py` e
  `tests/classificacao.test.js` (bloco `lib/classificacao-relatorio-de-desempate`)).
- **Conferência real (23/10/2026)**: 114/2026, 93/2026 e 30/2026, as quatro listas: 0 divergência.
- Os apelidos dos nomes saíram na etapa 2a (abaixo): o job passou a ler os nomes reais.

## Classificação em Python — etapa 2a: o relatório de desempate de toda lista gerada (23/10/2026)

Decisão do usuário (23/10/2026): o job usa os **nomes reais** dos candidatos (não apelidos), e a
ordem alfabética do desempate final é a do Python, calculada como o `motor.ts`
(`localeCompare("pt-BR")`, `semantica_js.comparar_base`). Os nomes não vão para o log do Actions
nem para as mensagens de erro; o relatório gravado traz nome e código (documento interno da
comissão).

- **Disparo:** `registrar_lista_classificacao` (o "Gerar" da tela) grava a lista como antes e chama
  `private."FC_PEDIR_DESEMPATE"`: com a chave da automação "Classificação em Python"
  (`classificacao`) ligada, pede `classificacao.yml` por `FC_DISPARAR_ROBO` (origem MONITORA, em
  nome de quem gerou; inputs `modo=desempate` e `listas`) e grava o preparo
  (`TB_PREPARO_DESEMPATE`: `PEDIDO`, `DESLIGADA` ou `SEM_DISPARO`). Nunca derruba o registro da
  lista. O GitHub guarda uma execução só na fila do grupo `classificacao`, então cada execução leva
  também todas as listas que esperam (`classificacao_ler_pedidos_desempate`).
- **Job** `scripts/classificacao/classificacao.py --desempate [--lista …]`: marca `PREPARANDO`,
  lê a lista registrada (`classificacao_ler_lista`: retrato, hash, tipo, versão da regra) e o
  edital (`classificacao_ler_edital`, com nomes), calcula com o Python e monta o retrato que a tela
  grava (`monitora.classificacao.retrato`, cópia de `instantaneoDaLista` +
  `retratoDaClassificacao`). Só com a mesma versão da regra e o retrato **igual** ao registrado
  grava o relatório (`classificacao_gravar_desempate` confere o hash de novo e marca `PRONTO`);
  senão marca `NAO_CONFERE` (os dados mudaram desde a geração, ou o Python e o motor da tela
  divergem); erro numa lista marca `FALHOU` e segue. Log público: número do edital, tipo, id curto
  da lista, contagens e o caminho das diferenças. Saída 0 tudo pronto, 2 com lista não conferida ou
  falha, 1 erro.
- **Tela:** "Relatório de desempate sendo preparado…" enquanto o preparo está `PEDIDO` ou
  `PREPARANDO` (relê a cada 10 s, espera até 15 min); depois os botões XLSX e PDF. `NAO_CONFERE`:
  "os dados mudaram desde esta geração — gere de novo" quando a própria tela vê a geração
  desatualizada; senão, "o cálculo em Python não confere com esta lista — avise o suporte".
- **Banco** (`20261023170000_classificacao_em_python_etapa_2.sql`, ensaio e rollback com o mesmo
  nome): `classificacao_ler_edital` com nomes (sai a collation do apelido), a chave
  `classificacao`, `classificacao.yml` em `FC_CHAVE_DO_WORKFLOW`, `FC_DISPARAR_ROBO` e
  `TL_DISPARO_ROBO`, `TB_PREPARO_DESEMPATE`, `FC_PEDIR_DESEMPATE`, as RPCs do job (só
  `service_role`) e `obter_desempate_da_lista` com o preparo.
- **Conferência real (23/10/2026, nomes reais):** 114/2026, 93/2026 e 30/2026, as quatro listas,
  Python × motor da tela: 0 divergência; a ordem alfabética de 2.891 nomes e 200 mil pares
  sorteados: 0 diferença. O `--desempate` nas 11 listas registradas desses editais: as 3 listas do
  114 com a regra vigente conferem e dariam relatório; as outras não conferem (regra antiga ou
  geradas antes de `totais.aguardando`), como esperado.
- **Etapa 2b** (abaixo): a geração passa a usar a lista calculada pelo Python, com o `motor.ts`
  como conferência (divergiu, a tela avisa e não registra), atrás de uma chave desligada.

## Classificação em Python — etapa 2b: a lista calculada pelo Python, atrás de chave (23/10/2026)

Decisão do usuário (23/10/2026): a troca do cálculo só vai ao ar **depois que a classificação do
114/2026 for publicada com o motor atual**. Por isso tudo fica atrás da chave da automação nova
**"Gerar listas pelo Python"** (`classificacao_calculo`), que nasce **desligada**. Desligada, o
"Gerar" é o de hoje: o `motor.ts` calcula e `registrar_lista_classificacao` registra (a tela faz
uma chamada antes, `pedir_calculo_classificacao`, que só responde `{ligada: false}` sem gravar
nada). Sem a linha da chave na tabela, também conta como desligada (`FC_CALCULO_PELO_PYTHON`).
**As duas chaves** (20261024110000): o cálculo pelo Python só vale com "Gerar listas pelo Python"
**e** "Classificação em Python" (`classificacao`) ligadas, porque o pedido sai pelo mesmo
`classificacao.yml` e `FC_DISPARAR_ROBO` não o pede com `classificacao` desligada (antes, o
"Gerar" ficava sem saída: pedido `SEM_DISPARO` e o caminho da tela recusado com 55000). Com uma só
ligada, o "Gerar" é o da tela; Configurações › Automação mostra "Sem efeito enquanto
"Classificação em Python" estiver desligada" na linha do cálculo, e no Status das atualizações a
linha "Cálculo das listas pelo Python" fica "Desligada pelo administrador" (com o motivo da outra).

- **Ligada, o "Gerar"** pede o cálculo (`pedir_calculo_classificacao`: grava o pedido em
  `TB_PEDIDO_CALCULO_CLASSIFICACAO` e pede `classificacao.yml` com `modo=calculo` por
  `FC_DISPARAR_ROBO`, em nome de quem gerou; o pedido que não chega ao GitHub fica `SEM_DISPARO`).
  A tela mostra "Calculando a lista… (até 5 min)" e relê o pedido a cada 3 s
  (`obter_calculo_classificacao`; `src/lib/classificacao/calculo-em-python.ts`).
- **Job** `classificacao.py --calculo`: lê a fila (`classificacao_ler_pedidos_calculo`: `PEDIDO` e
  `CALCULANDO` dos últimos 30 min), marca `CALCULANDO`, lê o edital com os nomes, confere a versão
  da regra do pedido, calcula com o motor Python e grava o retrato
  (`classificacao_gravar_calculo`: forma, tipo, versão do pedido e a vigente, candidatos do edital,
  tamanho; calcula o hash e marca `PRONTO`). Erro ou regra mudada marca `FALHOU`. **Toda
  execução esvazia as duas filas**, qualquer que seja o modo (o GitHub guarda uma execução só na
  fila do grupo `classificacao`): os cálculos primeiro, depois os relatórios de desempate, e entre um
  relatório e outro olha de novo a fila dos cálculos (alguém espera na tela).
- **A conferência:** pronto, a tela lê o retrato do Python, calcula o seu com o `motor.ts` e compara
  campo a campo (sem ordem de chave; 3.0 = 3). **Igual:** `registrar_lista_calculada` — o banco
  compara de novo, jsonb a jsonb, e registra **o retrato do Python** (o mesmo corpo de registro,
  `FC_REGISTRAR_LISTA_CLASSIFICACAO`, com o hash e o pedido do relatório de desempate, que segue
  como na 2a). **Diferente:** aviso "O cálculo em Python não confere com o da tela (N diferença(s)); a
  lista não foi registrada…", nada registrado, e `registrar_divergencia_do_calculo` grava só o total e
  até 20 caminhos (o banco recusa caminho com valor); o retrato fica no pedido para a análise.
  Falhou, não chegou ao GitHub ou passou de 5 min: aviso com o motivo e "Tentar de novo" (um
  pedido novo).
- **Com a chave ligada**, `registrar_lista_classificacao` (o caminho antigo, de uma aba aberta antes
  da troca) recusa com 55000 ("recarregue a página e gere de novo").
- **O hash da lista é do conteúdo** (`20261024130000_hash_do_retrato_pelo_conteudo.sql`, ensaio e
  rollback com o mesmo nome): o Python grava a nota inteira como `35.0` e a tela como `35`; o
  jsonb guarda a forma, e o hash era `sha256(DS_RESULTADO::text)` — a mesma lista dava dois hashes
  (114/2026, 23/10). Agora `private."FC_HASH_RETRATO_CLASSIFICACAO"` faz o sha256 do texto do jsonb
  com os números sem zeros à direita (`trim_scale`); o retrato gravado não muda (o do Python segue
  com `35.0`). A tela não manda zero à direita, então o hash dela é o de antes. A mesma conta em
  `src/lib/classificacao/hash-do-retrato.ts` e `python/monitora/classificacao/hash_do_retrato.py`,
  com o teste cruzado dos casos dourados (`tests/fixtures/classificacao/hash-dos-retratos.json`,
  `node scripts/classificacao/gerar-hash-dos-retratos.mjs`). Nenhum hash gravado muda.
- **Status das atualizações:** duas linhas, "Relatório de desempate (Classificação em Python)"
  (chave `classificacao`) e "Cálculo das listas pelo Python" (chaves `classificacao_calculo` e
  `classificacao`; qualquer uma desligada = "Desligada pelo administrador"). Cada lista é uma execução
  (`get_saude_das_cargas.classificacao_python`: os 20 últimos preparos e pedidos, com edital, tipo e
  mensagem): falhou quando a mais recente terminada falhou, não conferiu ou não chegou ao GitHub, ou
  quando o pedido espera o job há mais que 30 min (relatório) ou 15 min (cálculo). "Rodar agora" do
  relatório (`disparar_robo('classificacao_desempate')`, modo `normal`) reprocessa os pendentes —
  inclusive os `SEM_DISPARO`, que agora entram em `classificacao_ler_pedidos_desempate`. O workflow
  registra a execução iniciada no GitHub (`monitora.disparo_externo`, `registrar_disparo_externo`).
- **Banco** (`20261023200000_classificacao_em_python_etapa_2b.sql`, ensaio e rollback com o mesmo
  nome). **Ligar** só depois da publicação do 114/2026: Configurações › Automação › "Gerar listas
  pelo Python", com motivo.

## Relatório de desempate, versão 2: cabeçalho, idade, resumo e índice (23/10/2026)

`desempate.py` grava `VERSAO_DO_RELATORIO = 2`; a tela lê a 1 e a 2
(`src/lib/classificacao/relatorio-de-desempate.ts`, `VERSOES_LIDAS`), então o relatório já
gravado continua abrindo. Para ganhar o formato novo, gere a lista de novo ou reprocesse pelo
"Rodar agora" do relatório.

- **Cabeçalho** (`cabecalho_da_lista`): edital (número e unidade), lista (tipo, fase, número da
  geração entre as do mesmo tipo no edital, id), quando (horário de Brasília) e por quem foi
  gerada (nome e sobrenome do cadastro, `FC_NOME_E_SOBRENOME`, em `gerada_por` de `classificacao_ler_lista`) e a versão da regra.
- **Idade**: em anos completos na data de corte da regra (a mesma de "idade" e "60+"),
  calculada no Python a partir da data de nascimento que o job já lê, para todos os candidatos de
  todos os grupos (decisão de 26/10/2026; antes, só onde a idade pesou); sem data de nascimento,
  "—". A ordem de idade no grupo e a certidão só onde o critério idade foi aplicado; a data nunca
  sai. Só exibição: a ordem e a decisão do desempate não mudam.
- **Resumo** (`resumo_dos_grupos`): pares decididos por critério (e em quantos grupos) e como
  terminaram os empates até o fim. A tela recalcula o mesmo resumo dos grupos (vale para a
  versão 1) e o teste confere que é igual ao do Python.
- **Modalidade**: cada grupo leva `listaNome` ("Lista geral" ou "Lista de cota: …") e `cota`.
- **Exportação**: XLSX com Resumo, Grupos, Pares e Candidatos (as três últimas com filtro e
  cabeçalho fixo); PDF com cabeçalho, resumo, índice por vaga com links e a tabela de cada vaga
  com o cabeçalho repetido em cada página (o navegador não numera páginas no índice).
- **Banco** (`20261023230000_relatorio_de_desempate_versao_2.sql`, ensaio e rollback com o mesmo
  nome): `classificacao_ler_lista` com `gerada_por` e `classificacao_gravar_desempate` aceitando
  as versões 1 e 2. **Aplicar antes de mesclar** (o job novo grava a versão 2).

## Terceira entrega: expurgo diário dos anexos do chat (saiu)

O job `scripts/expurgo_anexos_chat/` e o workflow `expurgo-anexos-chat.yml` saíram com o chat
(14/10/2026, `20261014120000_desligar_o_chat.sql`): sem chat não há anexo novo nem mensagem
apagada, e a fila `TB_EXPURGO_ANEXO_CHAT` estava vazia. O histórico fica no git.

## Carga do banco: o que saiu do Postgres e o que vai para o Python (07/10/2026)

Pedido do usuário: _"temos que parar de sobrecarregar o banco; os cálculos da entrevista, de
análises etc. têm que ser em Python"_. Medição real em `pg_stat_statements` (banco no ar desde
02/10/2026 01:22, ~5,5 dias):

| O quê                                                | Chamadas | Média    | Total   |
| ---------------------------------------------------- | -------- | -------- | ------- |
| tarefa `agsus_aprovados_cache_por_area` (2 em 2 min) | 3.951    | 1.042 ms | 4.118 s |
| `realtime.list_changes` (Realtime lendo o WAL)       | 327.849  | 9 ms     | 3.107 s |
| tarefa `agsus_entrevistas_cache_do_painel`           | 3.953    | 686 ms   | 2.711 s |
| tarefa `agsus_analises_cache_do_painel`              | 3.952    | 613 ms   | 2.422 s |
| `finalizar_sync_analises_incremental`                | 1.153    | 1.457 ms | 1.680 s |
| `comparar_analises_incremental_v2`                   | 12.283   | 107 ms   | 1.319 s |
| `obter_marcos_da_area` (Visão geral)                 | 426      | 2.957 ms | 1.260 s |
| `get_monitoramento_dashboard_payload` (sem uso)      | 426      | 711 ms   | 303 s   |

WAL gerado no período: 4,5 GB — 1,8 GB do manifesto da comparação das análises, ~2 GB dos três
caches (JSON grande reescrito a cada remontagem). O banco está numa instância pequena: com o
banco ocioso, ler 3.400 linhas já em memória levou 300 ms (CPU estrangulada); a carga contínua das
tarefas deixava todo o resto lento.

### Feito nesta entrega (o banco só guarda e serve)

- **Caches só quando muda** (`20261007220000_caches_so_quando_muda.sql`, ver
  `docs/banco-de-dados.md` 6.5): gatilhos por comando marcam a área em `TL_ALTERACAO_CACHE`; as
  três tarefas só remontam a área marcada. Ensaio: sem mudança, **1.042/686/613 ms → 8/0,5/0,6
  ms** por execução; cada pacote igual ao cálculo completo antes e depois de mudanças. Estimativa:
  ~1.700 s/dia de tarefas → ~200–300 s/dia (remontagens só com mudança de verdade; a das
  Entrevistas continua de hora em hora, porque a carga horária regrava todas as linhas).
- **Marcos da Visão geral** lidos do pacote do painel de análises: **3,7 s → 1 ms**.
- **Lista de aprovados**: a versão vem da marca, não de uma soma sobre todos os candidatos:
  **105–1.936 ms → 23–47 ms** por área; com a versão que ainda vale, **20 ms → 1–2 ms**.
- **Sem WAL** para os três caches e as tabelas de passagem do sync das análises (`UNLOGGED`):
  ~3,5 dos 4,5 GB. É isso que pesa no `realtime.list_changes` — ele decodifica todo o WAL, mesmo
  o das tabelas fora da publicação. O sync deixa de regravar os editais iguais.
- **Seis índices sem nenhuma leitura** em 5,5 dias saem (`20261007220200_indices_sem_uso.sql`):
  cada linha que o sync grava em `TB_ANALISE_CURRICULAR` mexia em 19 índices.
- **`get_monitoramento_dashboard_payload` sai** (`20261007220100`): ninguém no código chama desde
  #305; as chamadas eram de abas com o bundle antigo, que já tratava o erro.
- **Realtime**: a tela assina só `TB_MONITORAMENTO_INDIGENA` (a
  releitura quando um edital muda, que o usuário vê) — nada a cortar ali. O custo do Realtime é a
  leitura do WAL a cada ~1,5 s, que caiu com o item acima.
- **Cálculo da entrevista em Python** (`monitora.entrevistas.calculo`, Decimal): os 15 casos
  dourados de `tests/fixtures/entrevistas/casos-de-calculo.json` passam no vitest
  (`calcularEntrevista`, a prévia da tela), no pytest e na própria `FC_CALCULAR_ENTREVISTA`
  (ensaio begin…rollback, um roteiro, uma entrevista e as avaliações fictícias por caso). Com
  aspectos (08/10/2026): os casos novos (`caso.aspectos`) rodam também no ensaio
  `supabase/ensaios/20261008100000_aspectos_da_entrevista.sql`, que leva o mesmo json (o vitest
  confere).

### Próximas entregas (plano, em ordem de ganho)

1. **Instantâneo dos painéis montado em Python** (aprovados, entrevistas, análises). Com as
   marcas, o banco só remonta o que mudou; o passo seguinte é o job ler as linhas por RPC (sem
   cadastro além do que o painel mostra), montar o JSON e gravar o instantâneo pronto por RPC de
   gravação (`service_role`), com o banco conferindo forma e tamanho. **Por que não agora:** a
   leitura que pesa (a `VW_ANALISES_DASHBOARD_BASE_TODOS`, 25 mil linhas) continua no banco e o
   instantâneo de 4–8 MB iria e voltaria pela rede; o ganho só aparece com a montagem
   **incremental por edital** (o job lê só as linhas dos editais marcados e troca só a parte
   deles no instantâneo). Pré-requisitos: a marca guardar o edital (hoje é por área), o
   instantâneo dividido por edital e o disparo ao fim de cada sync das análises (que vem do Apps
   Script, não do Actions — usar a RPC `disparar_robo` / `FC_DISPARAR_ROBO` ou um job
   agendado que só roda com marca). Estimativa: 5–7 dias; risco médio (latência entre o sync e o
   painel, hoje ≤ 2 min).
2. **Sincronizações das Entrevistas e da Seleção em Python** (hoje `scripts/sincronizar-*.mjs`).
   Mesmas RPCs de gravação; leitura da planilha pela conta de serviço do Google (JWT RS256 —
   precisa de `google-auth` ou `cryptography` no `requirements.txt` do job, a base `monitora` é só
   biblioteca padrão); as regras de `src/lib/entrevistas/entrevistas-da-planilha.ts` e
   `src/lib/selecao/selecao-da-planilha.ts` portadas com casos dourados compartilhados. Não alivia o banco
   (o custo é das RPCs), mas junta as cargas no mesmo lugar dos outros jobs. Junto: a carga das
   Entrevistas passar a gravar só a linha que mudou (hoje regrava as ~3.400 linhas e o `CO_SYNC` a
   cada hora, o que remonta o pacote e gera WAL). Estimativa: 3–4 dias; risco baixo.
3. **Recálculo em lote das entrevistas** com `monitora.entrevistas.calculo`: um job que, quando um
   roteiro muda (ou pelo Rodar agora), recalcula as entrevistas do edital e grava pela RPC que já
   valida (`lancar_notas_entrevista` ou uma de lote, `service_role`), e uma conferência diária
   (nota/parecer gravados × recalculados) no catálogo das conferências. O banco fica só com a
   validação e a gravação. Estimativa: 2–3 dias; risco baixo (a regra já tem os casos dourados).
4. **`finalizar_sync_analises_incremental`** (1,5 s por sync): medir de novo depois do
   `UNLOGGED` e dos índices; se continuar alto, a detecção de duplicados e de ausentes pode ir
   para o Apps Script/Python, que já tem a planilha inteira na mão.

## Roteiro das próximas entregas Python

Prioridade de cima para baixo. Estimativas em dias de trabalho de uma pessoa, contando testes,
ensaio e conferência no navegador.

### 1. Triagem e lote de convocação depois do robô da Empregare (feita: ver acima)

Insumo da **Avaliação documental** (`docs/biblioteca/modulo-avaliacao-documental.md`, fases F2/F7/F8): depois que o robô grava os candidatos, um job lê as
respostas do questionário (nota declarada), calcula a triagem e o lote de convocação de
cada vaga e grava por RPC; compara com a planilha enquanto ela existir.

- **Como:** job `scripts/pre-classificacao/`, disparado ao fim do robô (passo novo no workflow) e
  pelo Rodar agora; a conta fica no banco/`src/lib` e o Python orquestra, carrega e confere, com o
  arquivo de casos compartilhado (inclusive os do simulador da ficha).
- **Estimativa:** 4–6 dias. **Risco:** médio — depende das perguntas do questionário serem estáveis
  por edital e do piloto 93/2026 (vagas na Seleção; F0 do plano).

### 2. Listas oficiais grandes geradas no servidor

Hoje a Classificação Provisória por ART, os Resultados Preliminar/Final (Aptos e Inaptos) e a
Convocação para entrevista saem no navegador (`src/lib/classificacao/documento-sei.ts`,
`documento-docx.js`, a partir do retrato da lista em `exportacao.js`). Com editais grandes isso pesa
na máquina de quem gera.

- **Como:** job (ou função curta, se couber nos 30 s) que lê o retrato registrado
  (`TB_LISTA_CLASSIFICACAO.DS_RESULTADO`) e gera HTML do SEI, texto e DOCX (`python-docx`, só no
  job). **Antes de trocar**, "testes dourados": um conjunto de retratos fictícios em
  `tests/fixtures/classificacao/` e a saída atual do JS gravada; o pytest compara a saída Python
  com ela (HTML normalizado e texto do DOCX). Só quando bater em todos os modelos (PRELIMINAR,
  CONVOCACAO, ENTREVISTA, FINAL, eliminados) o botão passa a pedir ao servidor; o código JS sai
  depois da confirmação do usuário.
- **Estimativa:** 6–8 dias. **Risco:** médio-alto — muitos textos-padrão e detalhes do SEI
  (numeração por classe, tabelas); a comparação dourada é o que segura.

### 3. Exportações XLSX pesadas

Exportações grandes (análises de uma área inteira, candidatos da Empregare com todas as colunas do
questionário, aprovados com histórico) geradas fora do navegador.

- **Como:** job sob demanda (Rodar agora com parâmetros) que gera o XLSX com `openpyxl` e guarda no
  Storage do Supabase com link temporário; ou função da Vercel para recortes pequenos. Dados pessoais
  só no arquivo, nunca no log; link com validade curta e só para quem pode ver o recorte.
- **Estimativa:** 3–4 dias. **Risco:** médio — permissão do arquivo gerado (o recorte tem de ser o
  da pessoa que pediu) e tamanho no Storage.

### 4. Leitura de PDFs (anexos), quando houver

Já existe a leitura do PDF de anexos do edital (`api/anexos-do-edital.py`, `pdfplumber`). Próximos:
anexos do candidato (documentos da avaliação documental) e conferência de PDFs publicados contra a
lista registrada.

- **Como:** PDF pequeno e com a tela aberta, função da Vercel (limite de ~4,5 MB por pedido); lote,
  job. OCR só em job (biblioteca pesada).
- **Estimativa:** 3–5 dias por tipo de documento. **Risco:** alto — PDFs escaneados e modelos que
  mudam; dados pessoais nos documentos (nada em log, nada fora do banco).

### Sempre

- Novas conferências entram no catálogo (`scripts/conferencias/catalogo.py`, o caso dourado e
  `src/lib/conferencias/avisos-de-conferencia.ts`) com teste nos dois lados.
- Toda entrega Python segue os padrões acima: RPC, log sem dado pessoal, testes, ruff, Status das
  atualizações.
