-- ENSAIO de supabase/migrations/20261207180000_progresso_do_jogo_da_aya.sql: roda o corpo e desfaz (rollback).
-- Uma pessoa ativa qualquer (só o id, nada pessoal na saída) joga três partidas; confere a soma, o
-- melhor andar, os limites, quem não tem sessão e os privilégios. Tudo desfeito no fim.
begin;

set local statement_timeout = '60s';

set local lock_timeout = '5s';

-- 0. Pré-requisitos ---------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('private.current_profile()') is null
     or to_regclass('public."TB_PERFIL_USUARIO"') is null then
    raise exception 'Faltam private.current_profile ou TB_PERFIL_USUARIO.';
  end if;
  if to_regclass('public."TB_PROGRESSO_JOGO_USUARIO"') is not null then
    raise exception 'TB_PROGRESSO_JOGO_USUARIO já existe: esta migration já foi aplicada.';
  end if;
end;
$$;

-- 1. A tabela ----------------------------------------------------------------------------------
create table public."TB_PROGRESSO_JOGO_USUARIO" (
  "CO_PERFIL_USUARIO" uuid not null,
  "NU_MELHOR_ANDAR" integer not null default 0,
  "DT_MELHOR_ANDAR" timestamptz,
  "QT_PARTIDA" integer not null default 0,
  "QT_INIMIGO_DERROTADO" bigint not null default 0,
  "QT_CHEFE_VENCIDO" integer not null default 0,
  "DT_ATUALIZACAO" timestamptz not null default now(),
  constraint "PK_TB_PROGRESSO_JOGO_USUARIO" primary key ("CO_PERFIL_USUARIO"),
  constraint "FK_PERFILUSUARIO_PROGJOGOUSUARIO" foreign key ("CO_PERFIL_USUARIO")
    references public."TB_PERFIL_USUARIO" (id) on delete cascade,
  constraint "CK_PROGJOGOUSUARIO_NUMELHORANDAR" check ("NU_MELHOR_ANDAR" between 0 and 999),
  constraint "CK_PROGJOGOUSUARIO_QUANTIDADES" check (
    "QT_PARTIDA" >= 0 and "QT_INIMIGO_DERROTADO" >= 0 and "QT_CHEFE_VENCIDO" >= 0
  )
);

comment on table public."TB_PROGRESSO_JOGO_USUARIO" is
  'Progresso de cada pessoa no Arquivo Sem Fim, o jogo escondido da Aya (20261207180000), uma linha por perfil; sem linha = nunca jogou. Escrita só por registrar_minha_partida_no_jogo.';
comment on column public."TB_PROGRESSO_JOGO_USUARIO"."CO_PERFIL_USUARIO" is 'Pessoa (TB_PERFIL_USUARIO.id).';
comment on column public."TB_PROGRESSO_JOGO_USUARIO"."NU_MELHOR_ANDAR" is 'O andar mais fundo a que a pessoa chegou.';
comment on column public."TB_PROGRESSO_JOGO_USUARIO"."DT_MELHOR_ANDAR" is 'Quando o melhor andar foi alcançado.';
comment on column public."TB_PROGRESSO_JOGO_USUARIO"."QT_PARTIDA" is 'Partidas terminadas.';
comment on column public."TB_PROGRESSO_JOGO_USUARIO"."QT_INIMIGO_DERROTADO" is 'Inimigos derrotados, somando as partidas (o chefe conta).';
comment on column public."TB_PROGRESSO_JOGO_USUARIO"."QT_CHEFE_VENCIDO" is 'Chefes vencidos, somando as partidas.';
comment on column public."TB_PROGRESSO_JOGO_USUARIO"."DT_ATUALIZACAO" is 'Última partida registrada.';
comment on constraint "PK_TB_PROGRESSO_JOGO_USUARIO" on public."TB_PROGRESSO_JOGO_USUARIO" is 'Uma linha por pessoa.';
comment on constraint "FK_PERFILUSUARIO_PROGJOGOUSUARIO" on public."TB_PROGRESSO_JOGO_USUARIO" is 'Perfil da pessoa; sai junto se o perfil for apagado.';
comment on constraint "CK_PROGJOGOUSUARIO_NUMELHORANDAR" on public."TB_PROGRESSO_JOGO_USUARIO" is 'De 0 (nunca jogou) a 999.';
comment on constraint "CK_PROGJOGOUSUARIO_QUANTIDADES" on public."TB_PROGRESSO_JOGO_USUARIO" is 'Contagens nunca negativas.';

alter table public."TB_PROGRESSO_JOGO_USUARIO" enable row level security;
revoke all on public."TB_PROGRESSO_JOGO_USUARIO" from public, anon, authenticated, service_role;

-- 2. Leitura -----------------------------------------------------------------------------------
create function public.obter_meu_progresso_no_jogo()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_perfil uuid;
  v_linha public."TB_PROGRESSO_JOGO_USUARIO";
begin
  if (select auth.uid()) is null then
    raise exception 'Sessão não localizada.' using errcode = '28000';
  end if;
  select p.id into v_perfil from private.current_profile() p;
  if v_perfil is null then
    raise exception 'Perfil não encontrado.' using errcode = '42501';
  end if;
  select * into v_linha
    from public."TB_PROGRESSO_JOGO_USUARIO" j
   where j."CO_PERFIL_USUARIO" = v_perfil;
  return jsonb_build_object(
    'melhor_andar', coalesce(v_linha."NU_MELHOR_ANDAR", 0),
    'partidas', coalesce(v_linha."QT_PARTIDA", 0),
    'derrotados', coalesce(v_linha."QT_INIMIGO_DERROTADO", 0),
    'chefes_vencidos', coalesce(v_linha."QT_CHEFE_VENCIDO", 0)
  );
end;
$$;

comment on function public.obter_meu_progresso_no_jogo() is
  'Progresso de quem chama no Arquivo Sem Fim (melhor_andar, partidas, derrotados, chefes_vencidos; zeros se nunca jogou). 20261207180000.';
revoke all on function public.obter_meu_progresso_no_jogo() from public, anon;
grant execute on function public.obter_meu_progresso_no_jogo() to authenticated;

-- 3. Uma partida -------------------------------------------------------------------------------
create function public.registrar_minha_partida_no_jogo(
  p_andar integer,
  p_derrotados integer,
  p_chefes_vencidos integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_perfil uuid;
  v_linha public."TB_PROGRESSO_JOGO_USUARIO";
begin
  if (select auth.uid()) is null then
    raise exception 'Sessão não localizada.' using errcode = '28000';
  end if;
  if p_andar is null or p_andar not between 1 and 999
     or p_derrotados is null or p_derrotados not between 0 and 100000
     or p_chefes_vencidos is null or p_chefes_vencidos not between 0 and 200 then
    raise exception 'Partida fora dos limites do jogo.' using errcode = '22023';
  end if;
  select p.id into v_perfil from private.current_profile() p;
  if v_perfil is null then
    raise exception 'Perfil não encontrado.' using errcode = '42501';
  end if;
  insert into public."TB_PROGRESSO_JOGO_USUARIO" as j (
    "CO_PERFIL_USUARIO", "NU_MELHOR_ANDAR", "DT_MELHOR_ANDAR",
    "QT_PARTIDA", "QT_INIMIGO_DERROTADO", "QT_CHEFE_VENCIDO"
  )
  values (v_perfil, p_andar, now(), 1, p_derrotados, p_chefes_vencidos)
  on conflict ("CO_PERFIL_USUARIO") do update set
    "NU_MELHOR_ANDAR" = greatest(j."NU_MELHOR_ANDAR", excluded."NU_MELHOR_ANDAR"),
    "DT_MELHOR_ANDAR" = case
      when excluded."NU_MELHOR_ANDAR" > j."NU_MELHOR_ANDAR" then now()
      else j."DT_MELHOR_ANDAR"
    end,
    "QT_PARTIDA" = j."QT_PARTIDA" + 1,
    "QT_INIMIGO_DERROTADO" = j."QT_INIMIGO_DERROTADO" + excluded."QT_INIMIGO_DERROTADO",
    "QT_CHEFE_VENCIDO" = j."QT_CHEFE_VENCIDO" + excluded."QT_CHEFE_VENCIDO",
    "DT_ATUALIZACAO" = now()
  returning * into v_linha;
  return jsonb_build_object(
    'melhor_andar', v_linha."NU_MELHOR_ANDAR",
    'partidas', v_linha."QT_PARTIDA",
    'derrotados', v_linha."QT_INIMIGO_DERROTADO",
    'chefes_vencidos', v_linha."QT_CHEFE_VENCIDO"
  );
end;
$$;

comment on function public.registrar_minha_partida_no_jogo(integer, integer, integer) is
  'Soma uma partida do Arquivo Sem Fim ao progresso de quem chama (andar 1 a 999, derrotados 0 a 100.000, chefes 0 a 200; fora disso, 22023) e devolve o progresso. 20261207180000.';
revoke all on function public.registrar_minha_partida_no_jogo(integer, integer, integer) from public, anon;
grant execute on function public.registrar_minha_partida_no_jogo(integer, integer, integer) to authenticated;



-- ═══ CONFERÊNCIAS ═══
create temp table t_ensaio (chave text primary key, valor jsonb) on commit drop;
create temp table t_pessoa on commit drop as
  select p.user_id from public."TB_PERFIL_USUARIO" p
   where p.ativo and p.user_id is not null
   order by p.id limit 1;
grant select, insert on t_ensaio to authenticated;

create function pg_temp.tentar(p_sql text) returns text language plpgsql as $f$
begin
  execute p_sql;
  return 'passou';
exception when others then
  return sqlstate;
end;
$f$;

create function pg_temp.jogar() returns void language plpgsql as $f$
begin
  insert into t_ensaio values ('antes', public.obter_meu_progresso_no_jogo());
  perform public.registrar_minha_partida_no_jogo(3, 12, 0);
  perform public.registrar_minha_partida_no_jogo(7, 40, 1);
  insert into t_ensaio values ('depois', public.registrar_minha_partida_no_jogo(2, 5, 0));
  insert into t_ensaio values ('lido', public.obter_meu_progresso_no_jogo());
  insert into t_ensaio values ('andar_zero', to_jsonb(pg_temp.tentar('select public.registrar_minha_partida_no_jogo(0, 0, 0)')));
  insert into t_ensaio values ('andar_nulo', to_jsonb(pg_temp.tentar('select public.registrar_minha_partida_no_jogo(null, 0, 0)')));
  insert into t_ensaio values ('derrotados_demais', to_jsonb(pg_temp.tentar('select public.registrar_minha_partida_no_jogo(5, 100001, 0)')));
  insert into t_ensaio values ('le_a_tabela', to_jsonb(pg_temp.tentar('select 1 from public."TB_PROGRESSO_JOGO_USUARIO"')));
end;
$f$;
grant execute on all functions in schema pg_temp to authenticated;

select set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true),
       set_config('request.jwt.claim.sub', user_id::text, true)
  from t_pessoa;
set local role authenticated;
select pg_temp.jogar();
reset role;

do $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  insert into t_ensaio values ('sem_sessao', to_jsonb(pg_temp.tentar('select public.obter_meu_progresso_no_jogo()')));
end;
$$;

insert into t_ensaio
select 'privilegios', jsonb_build_object(
  'rls', (select c.relrowsecurity from pg_class c where c.oid = 'public."TB_PROGRESSO_JOGO_USUARIO"'::regclass),
  'authenticated_le_tabela', has_table_privilege('authenticated', 'public."TB_PROGRESSO_JOGO_USUARIO"', 'select'),
  'anon_executa', has_function_privilege('anon', 'public.obter_meu_progresso_no_jogo()', 'execute')
                  or has_function_privilege('anon', 'public.registrar_minha_partida_no_jogo(integer, integer, integer)', 'execute'),
  'authenticated_executa', has_function_privilege('authenticated', 'public.registrar_minha_partida_no_jogo(integer, integer, integer)', 'execute'),
  'linhas', (select count(*) from public."TB_PROGRESSO_JOGO_USUARIO"));

-- Reprova o resultado errado.
do $$
declare
  v_depois jsonb := (select valor from t_ensaio where chave = 'depois');
  v_esperado jsonb := '{"melhor_andar": 7, "partidas": 3, "derrotados": 57, "chefes_vencidos": 1}';
begin
  if (select count(*) from t_pessoa) <> 1 then
    raise exception 'Ensaio sem pessoa ativa com user_id.';
  end if;
  if (select valor from t_ensaio where chave = 'antes') <> '{"melhor_andar": 0, "partidas": 0, "derrotados": 0, "chefes_vencidos": 0}'::jsonb then
    raise exception 'Progresso inicial devia ser zero: %', (select valor from t_ensaio where chave = 'antes');
  end if;
  if v_depois <> v_esperado or (select valor from t_ensaio where chave = 'lido') <> v_esperado then
    raise exception 'Soma das partidas errada: %', v_depois;
  end if;
  if (select valor from t_ensaio where chave = 'andar_zero') <> '"22023"'
     or (select valor from t_ensaio where chave = 'andar_nulo') <> '"22023"'
     or (select valor from t_ensaio where chave = 'derrotados_demais') <> '"22023"' then
    raise exception 'Limites da partida não barraram.';
  end if;
  if (select valor from t_ensaio where chave = 'le_a_tabela') = '"passou"' then
    raise exception 'authenticated leu a tabela direto.';
  end if;
  if (select valor from t_ensaio where chave = 'sem_sessao') <> '"28000"' then
    raise exception 'Sem sessão devia dar 28000.';
  end if;
  if (select valor from t_ensaio where chave = 'privilegios')
     <> '{"rls": true, "authenticated_le_tabela": false, "anon_executa": false, "authenticated_executa": true, "linhas": 1}'::jsonb then
    raise exception 'Privilégios errados: %', (select valor from t_ensaio where chave = 'privilegios');
  end if;
end;
$$;

select jsonb_object_agg(chave, valor order by chave) as ensaio from t_ensaio;

rollback;
