/*
  ROLLBACK de supabase/migrations/20261201160000_vagas_por_cargo_com_versao.sql

  Tira a RPC listar_vagas_por_cargo_da_visao_geral_se_mudou e a leitura vagas_por_cargo_visao_geral
  (com as fontes dela). Os gatilhos de versão criados pela migration ficam: só contam mudanças em
  TL_VERSAO_FONTE e podem servir a outras leituras. O front volta sozinho para a função de sempre
  (a RPC nova some: PGRST202).
*/

begin;

set local lock_timeout = '5s';

do $guarda$
begin
  if to_regprocedure('public.listar_vagas_por_cargo_da_visao_geral_se_mudou(text, uuid[], text)') is null then
    raise exception 'A migration 20261201160000 não está aplicada: nada a desfazer' using errcode = '55000';
  end if;
end
$guarda$;

drop function public.listar_vagas_por_cargo_da_visao_geral_se_mudou(text, uuid[], text);

delete from private."TD_FONTE_DA_LEITURA" where "NO_LEITURA" = 'vagas_por_cargo_visao_geral';
delete from private."TD_LEITURA_POR_MARCA" where "NO_LEITURA" = 'vagas_por_cargo_visao_geral';

commit;
