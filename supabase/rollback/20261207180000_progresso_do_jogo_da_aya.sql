/*
  ROLLBACK de 20261207180000_progresso_do_jogo_da_aya.sql

  Tira as duas RPCs e a tabela do progresso do jogo da Aya (apaga o progresso
  gravado). O front trata a ausência da RPC: o progresso volta a ficar só no
  navegador.
*/
begin;

set local lock_timeout = '5s';

do $$
begin
  if to_regclass('public."TB_PROGRESSO_JOGO_USUARIO"') is null then
    raise exception 'TB_PROGRESSO_JOGO_USUARIO não existe: a migration não foi aplicada.';
  end if;
end;
$$;

drop function if exists public.registrar_minha_partida_no_jogo(integer, integer, integer);
drop function if exists public.obter_meu_progresso_no_jogo();
drop table if exists public."TB_PROGRESSO_JOGO_USUARIO";

notify pgrst, 'reload schema';

commit;
