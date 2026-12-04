/*
  ENSAIO de supabase/migrations/20261204120000_robo_de_envio_das_convocacoes.sql: a mesma mudança
  e as conferências, sem pedir nada ao GitHub (não chama FC_DISPARAR_ROBO). Termina em rollback.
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
declare
  v_fila boolean := coalesce((select c."ST_FILA_ATIVA" from private."TB_CONFIG_ENVIO_CONVOCACAO" c limit 1), false);
  v_na_fila integer := (select count(*) from private."TL_ENVIO_CONVOCACAO" e where e."TP_SITUACAO" = 'NA_FILA');
begin
  if not exists (select 1 from cron.job where jobname = 'agsus_envios_de_convocacao' and schedule = '*/10 * * * *') then
    raise exception 'A tarefa agsus_envios_de_convocacao não ficou agendada';
  end if;
  if (select "DS_INPUT_ACEITO" from public."TB_ROBO_WORKFLOW" where "NO_WORKFLOW" = 'envios-de-convocacao.yml')
     is distinct from '{modo,limite}'::text[] then
    raise exception 'Inputs do robô diferentes do esperado';
  end if;
  if not private."FC_AUTOMACAO_LIGADA"(private."FC_CHAVE_DO_WORKFLOW"('envios-de-convocacao.yml')) then
    raise exception 'O robô sem chave deveria contar como ligado';
  end if;
  raise notice 'Fila ativa: %; envios NA_FILA: % (com a fila pausada, a tarefa não pede o robô)', v_fila, v_na_fila;
end
$confere$;

rollback;
