/*
  ROBÔ DE ENVIO DAS CONVOCAÇÕES POR E-MAIL (04/12/2026)

  POR QUE
  A fila de e-mails de convocação (migration 20261203135744) está no banco, pausada, mas nada a
  esvazia: o processador (scripts/processar_envios_convocacao.py) não estava agendado. Ele passa a
  rodar no GitHub Actions (.github/workflows/envios-de-convocacao.yml), com o SMTP da conta
  institucional (smtp.gmail.com com senha de app) nos segredos do repositório. Como os outros
  robôs, quem agenda é o banco (docs/biblioteca/robos-e-agenda.md): o pg_cron pede a execução
  pelo FC_DISPARAR_ROBO.

  O QUE MUDA
    - public."TB_ROBO_WORKFLOW": envios-de-convocacao.yml, disparável, inputs {modo, limite}, sem
      chave da automação (o liga/desliga é o ST_FILA_ATIVA da própria fila).
    - public."TB_TAREFA_AGENDADA" e pg_cron: agsus_envios_de_convocacao, a cada 10 minutos. Só pede
      o robô quando a fila está ativa e há envio NA_FILA: com a fila pausada ou vazia, não gasta
      execução do GitHub. Até 20 por execução e 6 execuções por hora (120/h), abaixo do limite
      diário de envio da conta do Google.
    - Nada muda na fila, nas telas nem nos privilégios.

  GUARDA: a fila existe; o robô e a tarefa ainda não.
  Ensaio: supabase/ensaios/20261204120000_robo_de_envio_das_convocacoes.sql
  Rollback: supabase/rollback/20261204120000_robo_de_envio_das_convocacoes.sql
*/

begin;

set local lock_timeout = '5s';

do $guarda$
begin
  if to_regclass('private."TB_CONFIG_ENVIO_CONVOCACAO"') is null
     or to_regclass('private."TL_ENVIO_CONVOCACAO"') is null then
    raise exception 'Falta a migration 20261203135744 (fila de envios de convocação)' using errcode = '55000';
  end if;
  if exists (select 1 from public."TB_ROBO_WORKFLOW" where "NO_WORKFLOW" = 'envios-de-convocacao.yml')
     or exists (select 1 from public."TB_TAREFA_AGENDADA" where "NO_TAREFA" = 'agsus_envios_de_convocacao')
     or exists (select 1 from cron.job where jobname = 'agsus_envios_de_convocacao') then
    raise exception 'A migration 20261204120000 já está aplicada' using errcode = '55000';
  end if;
end
$guarda$;

insert into public."TB_ROBO_WORKFLOW"
       ("NO_WORKFLOW", "NO_ROBO", "CO_CHAVE", "DS_INPUT_ACEITO", "ST_DISPARAVEL", "ST_REGISTRO_EXTERNO")
values ('envios-de-convocacao.yml', 'Envio das convocações por e-mail', null, '{modo,limite}', 'S', 'N');

insert into public."TB_TAREFA_AGENDADA" ("NO_TAREFA", "ST_PREFIXO", "DS_ROTULO", "CO_CHAVE", "NO_WORKFLOW")
values ('agsus_envios_de_convocacao', 'N', 'Envio das convocações por e-mail', null, 'envios-de-convocacao.yml');

select cron.schedule(
  'agsus_envios_de_convocacao', '*/10 * * * *',
  $c$select private."FC_DISPARAR_ROBO"('envios-de-convocacao.yml', '{"limite": "20"}'::jsonb, null, 'AGENDA')
      where coalesce((select c."ST_FILA_ATIVA" from private."TB_CONFIG_ENVIO_CONVOCACAO" c limit 1), false)
        and exists (select 1 from private."TL_ENVIO_CONVOCACAO" e where e."TP_SITUACAO" = 'NA_FILA')
        and pg_try_advisory_xact_lock(hashtext('agsus_envios_de_convocacao'));$c$);

do $confere$
begin
  if not exists (select 1 from cron.job where jobname = 'agsus_envios_de_convocacao' and schedule = '*/10 * * * *') then
    raise exception 'A tarefa agsus_envios_de_convocacao não ficou agendada';
  end if;
end
$confere$;

commit;
