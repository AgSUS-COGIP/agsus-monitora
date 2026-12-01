/*
  ROLLBACK de 20261201120000_cadastrar_cargo_no_catalogo.sql

  Tira a RPC. Os cargos que ela cadastrou ficam no catálogo (são dados; apagar desligaria as
  linhas de quadro e as vagas que já casaram com eles): para listá-los,
    select * from public."TD_CARGO" where "CO_CARGO_SIP" is null and "CO_USUARIO_CRIACAO" is not null;
*/

begin;

set local lock_timeout = '5s';

drop function if exists public.cadastrar_cargo(p_area text, p_nome text);

commit;
