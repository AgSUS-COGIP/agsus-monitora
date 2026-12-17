/*
  RESPONSÁVEL PELA ANÁLISE: UM NOME SÓ TAMBÉM PARA QUEM NÃO TEM CADASTRO

  Desde 20261016120000 o nome da planilha vira o nome e sobrenome do cadastro. Quem não tem
  cadastro ficava como a planilha escreveu, e o filtro mostrava a mesma pessoa duas ou três
  vezes: em maiúsculas e em minúsculas, com e sem acento, abreviada.

  O QUE MUDA
    1. TB_APELIDO_RESPONSAVEL aponta para um perfil OU para um nome escrito
       (NO_RESPONSAVEL), para quem não tem cadastro.
    2. private."FC_NOME_PROPRIO"(texto): "MARIA DA SILVA" → "Maria da Silva". Texto com
       maiúsculas e minúsculas fica como está.
    3. private."FC_NOME_DO_RESPONSAVEL": apelido → nome completo de um perfil ativo → nome e
       sobrenome de um (e só um) perfil ativo, escrito de outro jeito → FC_NOME_PROPRIO.

  As equivalências não estão aqui: são nomes de pessoas, e este repositório é público. Entram
  direto na tabela. As análises que já existem são recompostas junto com essa carga.
  hash_registro não muda: a sincronização continua comparando o que a planilha manda.

  Ensaio e rollback: supabase/ensaios/ e supabase/rollback/, com o mesmo nome.
*/
begin;

set local lock_timeout = '3s';

do $$
begin
  -- md5 do corpo do retrato (supabase/esquema-atual.sql), conferido na produção em 17/12/2026.
  if md5((select p.prosrc from pg_proc p
           where p.oid = 'private."FC_NOME_DO_RESPONSAVEL"(text, text)'::regprocedure))
     <> '3613356ee0bc13bc702c9df22767c59c' then
    raise exception 'FC_NOME_DO_RESPONSAVEL mudou desde o retrato: refaça a migration sobre o corpo atual.'
      using errcode = '55000';
  end if;
end;
$$;

alter table public."TB_APELIDO_RESPONSAVEL" add column "NO_RESPONSAVEL" character varying(120);
alter table public."TB_APELIDO_RESPONSAVEL" alter column "CO_PERFIL_USUARIO" drop not null;
alter table public."TB_APELIDO_RESPONSAVEL"
  add constraint "CK_APELIDORESPONSAVEL_DESTINO"
  check (("CO_PERFIL_USUARIO" is null) <> (nullif(btrim("NO_RESPONSAVEL"), '') is null));
comment on column public."TB_APELIDO_RESPONSAVEL"."NO_RESPONSAVEL" is
  'Nome que substitui o apelido quando a pessoa ou equipe não tem perfil; nulo quando há CO_PERFIL_USUARIO.';
comment on column public."TB_APELIDO_RESPONSAVEL"."CO_PERFIL_USUARIO" is
  'Perfil do cadastro (TB_PERFIL_USUARIO.id) cujo nome e sobrenome substitui o apelido; nulo quando há NO_RESPONSAVEL.';
comment on constraint "CK_APELIDORESPONSAVEL_DESTINO" on public."TB_APELIDO_RESPONSAVEL" is
  'O apelido aponta para um perfil ou para um nome escrito, nunca os dois nem nenhum.';

create function private."FC_NOME_PROPRIO"(p_texto text) returns text
    language sql immutable parallel safe
    set search_path to ''
    as $$
  with t as (select btrim(regexp_replace(p_texto, '\s+', ' ', 'g')) as nome)
  select case
           -- Já tem maiúsculas e minúsculas: alguém escreveu assim de propósito.
           when t.nome <> upper(t.nome) and t.nome <> lower(t.nome) then t.nome
           else (select string_agg(
                          case when u.i > 1 and lower(u.x) in ('de', 'da', 'do', 'dos', 'das', 'e')
                               then lower(u.x) else initcap(lower(u.x)) end,
                          ' ' order by u.i)
                   from unnest(string_to_array(t.nome, ' ')) with ordinality as u(x, i))
         end
    from t;
$$;
comment on function private."FC_NOME_PROPRIO"(text) is
  'Nome todo em maiúsculas ou em minúsculas com a inicial maiúscula e as partículas minúsculas; os outros só perdem espaço sobrando. Desde 20261217120000.';
revoke all on function private."FC_NOME_PROPRIO"(text) from public, anon, authenticated, service_role;

create or replace function private."FC_NOME_DO_RESPONSAVEL"(p_texto text, p_grupo text default null::text) returns text
    language plpgsql stable security definer
    set search_path to ''
    as $$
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
  -- 1. apelido ativo (o da área vence o geral): o perfil ou, sem cadastro, o nome escrito.
  select coalesce(private."FC_NOME_E_SOBRENOME"(p.nome), btrim(ap."NO_RESPONSAVEL")) into v_nome
    from public."TB_APELIDO_RESPONSAVEL" ap
    left join public."TB_PERFIL_USUARIO" p on p.id = ap."CO_PERFIL_USUARIO"
   where ap."DS_APELIDO_NORMALIZADO" = v_norm
     and ap."ST_ATIVO" = 'S'
     and (ap."CO_AREA" is null or ap."CO_AREA" = v_area)
   order by ap."CO_AREA" is null
   limit 1;
  if v_nome is not null then
    return v_nome;
  end if;
  -- 2. nome completo idêntico ao de um (e só um) perfil ativo.
  select case when count(*) = 1 then private."FC_NOME_E_SOBRENOME"(min(p.nome)) end into v_nome
    from public."TB_PERFIL_USUARIO" p
   where p.ativo and private."FC_NOME_NORMALIZADO"(p.nome) = v_norm;
  -- 3. nome e sobrenome de um (e só um) perfil ativo, com outra caixa, acento ou espaço.
  if v_nome is null then
    select case when count(*) = 1 then private."FC_NOME_E_SOBRENOME"(min(p.nome)) end into v_nome
      from public."TB_PERFIL_USUARIO" p
     where p.ativo
       and private."FC_NOME_NORMALIZADO"(private."FC_NOME_E_SOBRENOME"(p.nome)) = v_norm;
  end if;
  -- 4. sem cadastro: o texto da planilha, sem TUDO EM MAIÚSCULAS.
  return coalesce(v_nome, private."FC_NOME_PROPRIO"(p_texto));
end;
$$;
comment on function private."FC_NOME_DO_RESPONSAVEL"(text, text) is
  'Responsável pela análise como o painel mostra: apelido de TB_APELIDO_RESPONSAVEL (da área do grupo ou geral) → nome e sobrenome do perfil ou o nome escrito; senão o perfil ativo de mesmo nome completo ou de mesmo nome e sobrenome; senão o texto da planilha por FC_NOME_PROPRIO (nunca apaga). Desde 20261217120000.';

commit;
