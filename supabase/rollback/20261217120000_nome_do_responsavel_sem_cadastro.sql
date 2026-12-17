/*
  ROLLBACK de supabase/migrations/20261217120000_nome_do_responsavel_sem_cadastro.sql

  Volta FC_NOME_DO_RESPONSAVEL ao corpo de antes (copiado de supabase/esquema-atual.sql), tira
  FC_NOME_PROPRIO e os apelidos sem cadastro. As análises já recompostas continuam com o nome
  padronizado; a da planilha volta ao texto original quando a linha dela mudar.

  Depois: delete from public.migracoes_aplicadas where caminho = 'migrations/20261217120000_nome_do_responsavel_sem_cadastro.sql';
*/
begin;

set local lock_timeout = '3s';

do $$
begin
  if to_regprocedure('private."FC_NOME_PROPRIO"(text)') is null then
    raise exception 'A migration 20261217120000 não está aplicada: nada a desfazer.' using errcode = '55000';
  end if;
end;
$$;

create or replace function private."FC_NOME_DO_RESPONSAVEL"(p_texto text, p_grupo text DEFAULT NULL::text) RETURNS text
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_norm text := private."FC_NOME_NORMALIZADO"(p_texto);
  v_area text;
  v_nome text;
begin
  if v_norm is null then
    return p_texto;
  end if;
  select a."CO_AREA" into v_area
    from public."TB_AREA" a
   where private."FC_NOME_NORMALIZADO"(a."NO_GRUPO_PLANILHA") = private."FC_NOME_NORMALIZADO"(p_grupo)
   limit 1;
  -- 1. apelido ativo (o da área vence o geral).
  select p.nome into v_nome
    from public."TB_APELIDO_RESPONSAVEL" ap
    join public."TB_PERFIL_USUARIO" p on p.id = ap."CO_PERFIL_USUARIO"
   where ap."DS_APELIDO_NORMALIZADO" = v_norm
     and ap."ST_ATIVO" = 'S'
     and (ap."CO_AREA" is null or ap."CO_AREA" = v_area)
   order by ap."CO_AREA" is null
   limit 1;
  -- 2. nome completo idêntico ao de um (e só um) perfil ativo.
  if v_nome is null then
    select case when count(*) = 1 then min(p.nome) end into v_nome
      from public."TB_PERFIL_USUARIO" p
     where p.ativo and private."FC_NOME_NORMALIZADO"(p.nome) = v_norm;
  end if;
  -- 3. sem cadastro: o texto original.
  return coalesce(private."FC_NOME_E_SOBRENOME"(v_nome), p_texto);
end;
$$;
COMMENT ON FUNCTION private."FC_NOME_DO_RESPONSAVEL"(p_texto text, p_grupo text) IS 'Responsável pela análise como o painel mostra: apelido de TB_APELIDO_RESPONSAVEL (da área do grupo ou geral) → nome e sobrenome do perfil; senão nome completo de um perfil ativo → nome e sobrenome; senão o texto original (nunca apaga). Desde 20261016120000.';

drop function if exists private."FC_NOME_PROPRIO"(text);

delete from public."TB_APELIDO_RESPONSAVEL" where "CO_PERFIL_USUARIO" is null;
alter table public."TB_APELIDO_RESPONSAVEL" drop constraint if exists "CK_APELIDORESPONSAVEL_DESTINO";
alter table public."TB_APELIDO_RESPONSAVEL" alter column "CO_PERFIL_USUARIO" set not null;
alter table public."TB_APELIDO_RESPONSAVEL" drop column if exists "NO_RESPONSAVEL";
COMMENT ON COLUMN public."TB_APELIDO_RESPONSAVEL"."CO_PERFIL_USUARIO" IS 'Perfil do cadastro (TB_PERFIL_USUARIO.id) cujo nome e sobrenome substitui o apelido.';

commit;
