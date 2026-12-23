# Agenda dos robôs (o banco pede ao GitHub)

O `schedule` do GitHub Actions, no plano gratuito, atrasa e pula execuções (em 06–07/10/2026 as
sincronizações de hora em hora rodaram a cada 5–8 h). Por isso **o banco é o único agendador**:
o pg_cron chama `private."FC_DISPARAR_ROBO"`, que pede a execução ao GitHub pela API
(`workflow_dispatch`, ramo `main`, `disparado_por = AGENDA`) com o pg_net. Os workflows não têm
mais `schedule`; continuam com o **Rodar agora** e o **Run workflow**.

O **Rodar agora**, as **Opções** e o **Recalcular** da triagem também passam pelo banco
(RPC `disparar_robo`, que confere quem pede e as opções e chama o mesmo `FC_DISPARAR_ROBO` com
`disparado_por` = id de quem clicou): **uma chave só**, a do Vault. Funciona também no computador
(localhost). A antiga função `rodar-carga.js` (pasta `api/`) saiu e a variável **`GITHUB_DISPATCH_TOKEN` da
Vercel pode ser apagada** (Vercel → projeto → Settings → Environment Variables).

Migration: `supabase/migrations/20261008140000_agenda_dos_robos_pelo_banco.sql` (ensaio e rollback
em `supabase/ensaios/` e `supabase/rollback/`).

## Horários (UTC = Brasília + 3 h)

Como está no `cron.job` do banco (conferido em 22/10/2026):

| Tarefa do pg_cron                    | Agenda (UTC)            | Brasília                                           | Ativa                 | Workflow                      |
| ------------------------------------ | ----------------------- | -------------------------------------------------- | --------------------- | ----------------------------- |
| `agsus_robo_sincronizar_entrevistas` | `5 0-10,15,21-23 * * *` | aos :05, de 18h a 7h, às 12h05                     | **não** (desde 16/10) | `sincronizar-entrevistas.yml` |
| `agsus_robo_sincronizar_selecao`     | `10 11,16,21 * * *`     | 8h10, 13h10 e 18h10                                | sim (desde 28/10)     | `sincronizar-selecao.yml`     |
| `agsus_robo_conferencias`            | `0 9 * * *`             | 6h                                                 | sim                   | `conferencias.yml`            |
| `agsus_robo_conferir_disparos`       | `*/15 * * * *`          | a cada 15 min (lê as respostas do GitHub)          | sim                   | —                             |
| `agsus_envios_de_convocacao`         | `*/10 * * * *`          | a cada 10 min, só com a fila ativa e envio na fila | sim                   | `envios-de-convocacao.yml`    |

Pacotes dos painéis: `agsus_analises_cache_do_painel` roda a cada 5 min (`*/5 * * * *`, desde
20261024100000), `agsus_entrevistas_cache_do_painel` aos :25 e `agsus_aprovados_cache_por_area` aos :35.
Desde 20261029180000 a rodada **não monta mais no banco**: com área desatualizada (marca de mudança em
`TL_ALTERACAO_CACHE`, sem pacote ou pacote de mais de 24 h) ela pede o job Python
`pacotes-dos-paineis.yml` (`private."FC_PAINEIS_RODADA"` → `FC_DISPARAR_ROBO`, origem `AGENDA`, chave
**Pacotes dos painéis**), sem repetir um pedido de menos de 4 min; o job monta os três pacotes de todas as
áreas desatualizadas e grava por `paineis_gravar_pacote`, que só valida. Sem área desatualizada, a rodada
custa milissegundos. **Reserva** (o banco monta como antes, com `atualizar_cache_*`): área sem pacote, marca
esperando há mais de 30 min, pacote com mais de 25 h, ou último pedido do job `FALHOU`/`SEM_TOKEN` nos
últimos 30 min. O pacote das entrevistas sai dos dados que já estão no banco: o job não religa nem pede as
sincronizações de Entrevistas e Seleção.

O pacote da **Seleção** (`agsus_selecao_cache_do_painel`, `3-59/5 * * * *`, 20261223180000) não passa
pelo job Python: `private."FC_REMONTAR_PAINEL_SELECAO"()` compara a versão das tabelas de origem e só
monta, no banco, se alguma mudou. Montar custa o que uma abertura do painel custava, e as fontes mudam
poucas vezes por dia. Com a chave desligada, o painel continua certo: monta na hora.

**Entrevistas está DESLIGADA DE PROPÓSITO desde 16/10/2026** (`active = false`; o último pedido
`AGENDA` em `TL_DISPARO_ROBO` é de 16/10, 7h05 de Brasília). A tarefa continua no `cron.job` com a
agenda acima, para religar sem reescrever; até lá, a carga só roda pelo **Rodar agora** (ou Run
workflow), e o Status das atualizações a mostra como "só pelo Rodar agora", sem prazo (não fica
"Atrasada"). Não religue sem combinar com a coordenação. **A Seleção, desligada junto em 16/10, foi
religada em 28/10/2026** (combinado com a coordenação; o primeiro pedido `AGENDA` depois da pausa é
das 13h10 de Brasília) e roda às 8h10, 13h10 e 18h10. Ao religar, o Status das atualizações acompanha
sozinho: o prazo e o "esperado" de cada carga saem da agenda da tarefa no `cron.job`
(`src/lib/automacao/agenda-do-cron.ts`; regra do prazo em `src/lib/automacao/saude-das-cargas.ts`).

O **Contratado em outra lista** (`contratacao-dos-aprovados.yml`, 20261024120000) não tem tarefa
própria: roda todo dia chamado pelo `conferencias.yml` (antes das conferências) e é pedido pelo
banco depois de uma mudança de status que envolve Contratado ou de uma lista nova de aprovados
(gatilhos em `TH_CANDIDATO_APROVADO` e `TH_PUBLICACAO_APROVADO`), com a chave **Conferências**
ligada.

O **Casamento da lista de aprovados** (`casamento-da-lista.yml`, 20261030090000) também não tem
tarefa: o banco o pede a cada prévia de substituição da lista (`pedir_casamento_da_lista`, origem
MONITORA, com o id do pedido).

Robô da Empregare e triagem estão na lista fixa da função; fora a agenda das inscrições
(abaixo), não têm agenda.

No banco em 22/10/2026: entrevistas com `5 0-10,15,21-23 * * *` e conferir disparos com
`*/15 * * * *` (as linhas acima são as da migration de origem); 21, 22 e 23 com `active = false`.

## Chaves da automação (20261022190000)

Ligar e desligar o que roda sozinho é pela tela **Configurações › Automação** (só administrador
global), com motivo e histórico — não mais com `cron.alter_job(..., active := ...)` à mão. Uma
chave por aba; desligada:

- as tarefas do pg_cron da chave ficam com `active = false` (a tela desliga e religa junto) e,
  desde 20261109180000, **a chave manda**: a tarefa `agsus_alinhar_chaves_da_automacao` põe toda
  tarefa com chave no estado da chave a cada 5 min — quem religar ou desligar uma tarefa direto no
  `cron.job` a vê voltar (o acerto fica no histórico da chave, sem usuário). Mude pela tela;
- `FC_DISPARAR_ROBO` não pede nada ao GitHub com origem `AGENDA` (vale mesmo se alguém religar a
  tarefa direto no banco; a tela avisa a tarefa fora do estado da chave);
- o **Rodar agora** do Status das atualizações continua, com confirmação; a linha mostra
  "Desligada pelo administrador" em vez de atraso;
- "Classificação em Python" (20261023170000): gerar uma lista não pede o relatório de desempate
  (`FC_PEDIR_DESEMPATE` confere a chave; o preparo fica `DESLIGADA`);
- "Gerar listas pelo Python" (20261023200000, **nasce desligada**): desligada, o "Gerar" calcula e
  registra na tela, como antes; ligada, pede `classificacao.yml` com `modo=calculo`
  (`pedir_calculo_classificacao`) e registra a lista do Python só igual à da tela. Sem a linha da
  chave, conta como desligada. **Só tem efeito com "Classificação em Python" também ligada**
  (20261024110000: o pedido sai pelo mesmo `classificacao.yml`); com ela desligada, o "Gerar" é o
  da tela e Configurações › Automação avisa que a chave está sem efeito.

| Chave                    | Tarefas do pg_cron                                                                                                                       | Workflow (agenda)                                                             |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Entrevistas              | `agsus_robo_sincronizar_entrevistas`                                                                                                     | `sincronizar-entrevistas.yml`                                                 |
| Seleção                  | `agsus_robo_sincronizar_selecao`                                                                                                         | `sincronizar-selecao.yml`                                                     |
| KPIs do edital           | `agsus_kpis_do_edital_pela_selecao`                                                                                                      | —                                                                             |
| Robô de inscrições       | `agsus_robo_inscricoes_*`                                                                                                                | `robo-empregare.yml`                                                          |
| Triagem automática       | —                                                                                                                                        | `pre-classificacao.yml` chamado no fim do `robo-empregare.yml` (apos_robo)    |
| Conferências             | `agsus_robo_conferencias`                                                                                                                | `conferencias.yml` (chama `contratacao-dos-aprovados.yml` antes)              |
| Pacotes dos painéis      | `agsus_analises_cache_do_painel`, `agsus_aprovados_cache_por_area`, `agsus_entrevistas_cache_do_painel`, `agsus_selecao_cache_do_painel` | `pacotes-dos-paineis.yml` (pedido pela rodada)                                |
| Manutenção do banco      | `agsus_analises_analyze_diario`, `agsus_fila_estatisticas`, `agsus_analises_encerrar_inativas`, `agsus_eventos_acesso_limpeza_mensal`    | —                                                                             |
| Classificação em Python  | —                                                                                                                                        | `classificacao.yml` pedido ao gerar uma lista (20261023170000)                |
| Gerar listas pelo Python | —                                                                                                                                        | `classificacao.yml` (modo calculo) pedido ao clicar em Gerar (20261023200000) |

Sem chave (sempre ligadas): `agsus_robo_conferir_disparos` (fecha os pedidos do Rodar agora),
`agsus_inativar_listas_vencidas`, `agsus_analises_inativar_editais_encerrados` (00:10 de Brasília: edital de análise com o período encerrado fica inativo, 20261111150000), `agsus_analises_limpar_manifesto`, `agsus_cron_limpar_historico` e
`agsus_alinhar_chaves_da_automacao` (o alinhador, 20261109180000). Fora do banco: os gatilhos do Apps Script das planilhas de
análises (incremental a cada 20 min) ficam no Google; a Leitura de arquivos só roda pelo Run
workflow. Os workflows dos robôs só têm `workflow_dispatch` (`tests/editais-cargas-e-paineis.test.js` (bloco `workflows-dos-robos`)
impede `push` e `schedule`).

## Agenda das inscrições (robô da Empregare + triagem)

Durante as inscrições de um edital, a coordenação acompanha inscritos e aptos no cartão
**Inscrições** da aba Triagem (Aya: "Acompanhar inscrições"). Para os números andarem
sozinhos, uma tarefa do pg_cron pede o **robô da Empregare** do edital (`editais` = o número, modo
`normal`); no fim da carga, o próprio workflow roda a **triagem** dos editais carregados
(`--apos-robo`), que grava o retrato diário das inscrições. Uma tarefa só faz as duas coisas.

A tarefa chama `private."FC_AGENDA_DAS_INSCRICOES"(tarefa, editais, até)`: até a data `até`
(Brasília) pede o robô por `FC_DISPARAR_ROBO`; no primeiro horário depois dela, **desliga a
própria tarefa** (`cron.unschedule`) e não pede nada. Migration:
`supabase/migrations/20261009140000_acompanhamento_das_inscricoes.sql` (ensaio e rollback em
`supabase/ensaios/` e `supabase/rollback/`).

Nenhuma tarefa de inscrições está agendada hoje. A do 114/2026 (`agsus_robo_inscricoes_114_2026`,
`0 10,16 * * *` = 7h e 13h, até 15/10/2026) ficou inativa no `cron.job` depois das inscrições e saiu
de vez em `supabase/migrations/20261022150000_remove_agenda_das_inscricoes_do_114.sql` (o rollback a
recria igual, inativa).

O robô só acha as vagas de um edital em inscrição se elas estiverem **ligadas ao edital** em
`TB_EMPREGARE_VAGA` (origem `ligada` em `listar_vagas_empregare`): o edital ainda não tem análise
curricular (de onde o quadro tira o código da vaga) nem Seleção. Ligue os códigos uma vez (para o
114/2026: `supabase/correcoes/20261009-edital-114-vagas-da-empregare.sql`) ou rode o robô uma vez
com `vagas` = os códigos depois de ligá-los.

**Outro edital** (SQL Editor, papel postgres; troque nome, edital e data):

```sql
select cron.schedule('agsus_robo_inscricoes_120_2026', '0 10,16 * * *',
  $$select private."FC_AGENDA_DAS_INSCRICOES"('agsus_robo_inscricoes_120_2026', '120/2026', date '2026-11-30');$$);
```

O nome tem de começar por `agsus_robo_inscricoes_` (a função recusa outro). **A chave "Robô de
inscrições" precisa estar ligada**: com ela desligada, o alinhador desliga a tarefa nova em até 5 min
(e a agenda não pediria nada mesmo assim). Para parar antes:
`select cron.unschedule('agsus_robo_inscricoes_120_2026');`. Mudou o horário? Atualize esta tabela;
o Status das atualizações lê o horário novo do banco.

**Mudar um horário** (SQL Editor do Supabase):

```sql
select cron.alter_job(
  (select jobid from cron.job where jobname = 'agsus_robo_sincronizar_selecao'),
  schedule => '10 11,16,21 * * *');
```

Depois, atualize esta tabela e a lista comentada na migration (para o próximo ambiente). O
prazo e o texto do Status das atualizações saem da agenda do banco, sem mudar o código.

## A chave (token do GitHub)

O banco precisa de um token **fine-grained** que só dispare workflows deste repositório.

1. GitHub → foto → **Settings** → **Developer settings** → **Personal access tokens** →
   **Fine-grained tokens** → **Generate new token**.
2. **Resource owner:** `AgSUS-COGIP`. **Expiration:** a validade que a organização permitir
   (anote a data).
3. **Repository access:** **Only select repositories** → `agsus-monitora`.
4. **Repository permissions** → **Actions: Read and write** (o resto fica sem acesso).
5. Gere e copie o token (ele aparece uma vez só). Se a organização exigir aprovação, espere a
   aprovação antes do passo seguinte.

Cadastrar no Supabase: projeto → **Integrations** → **Vault** → **Secrets** → **Add new secret**,
nome **`github_disparo_robos`** e o token como valor. Não cole o token em outro lugar (chat,
arquivo, issue). O banco lê o segredo só na hora do pedido; o registro dos pedidos
(`TL_DISPARO_ROBO`) guarda workflow, hora, situação e código HTTP — nunca a chave.

### Quando expirar (ou for revogado)

O Status das atualizações mostra **Agenda dos robôs: Falhou** com "HTTP 401" (chave inválida ou
expirada) ou "403/404" (sem permissão no repositório). Gere um token novo com os mesmos passos e,
no Vault, **edite o segredo `github_disparo_robos`** trocando o valor (mesmo nome). O próximo
horário já usa a chave nova; para não esperar, use o **Rodar agora** de cada carga.

Sem o segredo, cada horário registra **SEM_TOKEN** (nada é pedido ao GitHub) e a linha avisa
"Sem chave no Vault". No **Rodar agora**, a linha diz: "A chave de disparo dos robôs expirou ou foi
recusada; um administrador precisa trocá-la no cofre (Vault) com o nome github_disparo_robos".

## Como saber se está funcionando

Configurações › Status das atualizações › **Agenda dos robôs**: último pedido aceito (o GitHub
responde 204), falhas e pedidos sem chave nas últimas 24 h; em "Detalhes", os 20 últimos pedidos.
As cargas (Entrevistas, Seleção, Conferências) continuam com o selo de atraso de sempre.

## A origem de cada disparo (20261020170000)

`TL_DISPARO_ROBO.TP_ORIGEM` diz de onde veio cada execução:

| Origem     | Quando                                                                                                               | `disparado_por` no workflow |
| ---------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| `AGENDA`   | tarefa do pg_cron (`p_origem => 'AGENDA'` no comando, ou a sessão `pg_cron`)                                         | `AGENDA`                    |
| `MONITORA` | Rodar agora, Opções ou Recalcular de quem está logado (`disparar_robo`), com o usuário                               | id do usuário               |
| `MANUAL`   | `private."FC_DISPARAR_ROBO"` chamado direto pelo SQL Editor/API, sem usuário                                         | `manual`                    |
| `GITHUB`   | Run workflow / `gh workflow run`: o 1º passo do workflow registra (`registrar_disparo_externo`), com o ator e o link | vazio                       |

O registro `GITHUB` é feito por `python/monitora/disparo_externo.py` com `continue-on-error`: se
falhar (banco fora, migration não aplicada), o workflow só mostra um aviso e segue.

**Os "AGENDA" de 13 a 15/10/2026 sem tarefa no cron.** Antes desta migration, todo pedido sem
usuário virava `AGENDA`. Na auditoria de 20/10, os pedidos do robô da Empregare às 7h e às 13h de
13, 14 e 15/10 batem com a tarefa `agsus_robo_inscricoes_114_2026` (removida em 22/10). Os outros —
robô em 14/10 17h06, 15/10 00h00, 01h40, 08h06 e 12h14, e triagem em 13/10 20h10,
14/10 17h02, 15/10 01h10, 08h03 e 12h12 — não têm tarefa: são `FC_DISPARAR_ROBO` chamados à mão
pelo SQL (papel postgres), quase todos em par "triagem + robô do 114/2026 com
`anexos = true`" (o filtro gravado em `TL_SYNC_EMPREGARE`), durante a recaptura dos anexos.
O das 00h00 de 15/10 tem horário redondo (pode ter sido uma tarefa avulsa criada e apagada); o
histórico do pg_cron daquele dia ficou no banco antigo e não pôde ser conferido. Daqui em diante,
esses pedidos aparecem como `MANUAL`.

## Catálogo dos robôs (20261109180000)

O que o banco pode pedir ao GitHub e qual chave manda em cada tarefa ficam em duas tabelas, no lugar
das listas fixas que tinham de mudar juntas a cada workflow novo (`c_aceitos` de `FC_DISPARAR_ROBO`, o
CHECK `CK_DISPROBO_NOWORKFLOW`, `FC_CHAVE_DO_WORKFLOW`, `FC_CHAVE_DA_TAREFA` e a lista de
`registrar_disparo_externo`):

| Tabela               | Uma linha por                                  | Colunas que mandam                                                                                     |
| -------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `TB_ROBO_WORKFLOW`   | workflow (`.github/workflows/*.yml`)           | `ST_DISPARAVEL` (o banco pode pedir), `DS_INPUT_ACEITO`, `CO_CHAVE`, `ST_REGISTRO_EXTERNO` (GITHUB)    |
| `TB_TAREFA_AGENDADA` | tarefa do pg_cron (nome exato ou `ST_PREFIXO`) | `CO_CHAVE` (quem liga e desliga), `NO_WORKFLOW` (o que ela pede em todo horário), `DS_ROTULO` (a tela) |

`TL_DISPARO_ROBO.NO_WORKFLOW` é chave estrangeira para `TB_ROBO_WORKFLOW`. A tela lê o catálogo por
`obter_catalogo_dos_robos` (nomes dos pedidos e das tarefas e qual tarefa agenda cada carga). Não há
RPC de escrita: o catálogo muda só por migration.

**Workflow novo** (numa migration): um `insert into public."TB_ROBO_WORKFLOW"` com os inputs que ele
aceita e a chave; se uma tarefa do pg_cron o pedir, um `insert into public."TB_TAREFA_AGENDADA"` com a
chave e o workflow. `FC_DISPARAR_ROBO` não muda. Se o robô também tiver "Rodar agora", ele entra em
`disparar_robo` (opções da tela) e em `ROBOS_DE_CARGA` — `tests/editais-cargas-e-paineis.test.ts` (bloco `catalogo-dos-robos-migration`)
reprova robô da tela ou do `disparar_robo` fora do catálogo.

Os testes desta parte rodam num Postgres de verdade (PGlite, `tests/editais-cargas-e-paineis.test.ts` (bloco `catalogo-dos-robos-no-banco`)):
o banco de hoje, o banco com a migration e o banco com a migration e o rollback respondem igual a cada
workflow × origem × entrada. O ensaio faz a mesma comparação no banco de produção, sem pedir nada ao
GitHub.

## Desligar

```sql
select cron.unschedule('agsus_robo_sincronizar_selecao');  -- uma tarefa
-- todas:
select cron.unschedule(jobid) from cron.job where jobname like 'agsus\_robo\_%';
```

Desligou de vez? Devolva o `schedule` aos workflows (senão eles só rodam pelo Rodar agora) ou
aplique o rollback da migration.
