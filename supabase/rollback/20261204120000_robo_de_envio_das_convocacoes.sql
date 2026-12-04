/*
  ROLLBACK de 20261204120000_robo_de_envio_das_convocacoes.sql: tira a tarefa do pg_cron e o robô
  do catálogo. A fila, os envios e os segredos do GitHub não mudam (com a fila ativa, os envios
  ficam NA_FILA até alguém rodar o workflow à mão).
*/

begin;

set local lock_timeout = '5s';

do $guarda$
begin
  if not exists (select 1 from public."TB_ROBO_WORKFLOW" where "NO_WORKFLOW" = 'envios-de-convocacao.yml') then
    raise exception 'A migration 20261204120000 não está aplicada' using errcode = '55000';
  end if;
end
$guarda$;

select cron.unschedule('agsus_envios_de_convocacao')
 where exists (select 1 from cron.job where jobname = 'agsus_envios_de_convocacao');

delete from public."TB_TAREFA_AGENDADA" where "NO_TAREFA" = 'agsus_envios_de_convocacao';
delete from public."TB_ROBO_WORKFLOW" where "NO_WORKFLOW" = 'envios-de-convocacao.yml';

commit;
