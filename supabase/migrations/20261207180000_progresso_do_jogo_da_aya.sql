/*
  PROGRESSO DO JOGO DA AYA (Arquivo Sem Fim)

  Pedido de 07/12/2026: o jogo escondido da Aya (três cliques na Aya do
  painel, ou a sequência seta acima, acima, abaixo, abaixo, esquerda, direita,
  esquerda, direita, B, A) guarda o progresso no perfil da pessoa, para valer
  em qualquer computador. Nenhum dado pessoal além do perfil: só números do jogo.

  O QUE MUDA
    1. public."TB_PROGRESSO_JOGO_USUARIO": uma linha por perfil, com o melhor
       andar (e quando foi alcançado), as partidas, os inimigos derrotados e os
       chefes vencidos. Sem linha = nunca jogou. Escrita só pela RPC.
    2. public.obter_meu_progresso_no_jogo(): o progresso de quem chama.
    3. public.registrar_minha_partida_no_jogo(andar, derrotados, chefes): soma
       uma partida e devolve o progresso. Os limites (andar 1 a 999,
       derrotados 0 a 100.000, chefes 0 a 200 por partida) são os do front
       (src/lib/jogo-da-aya/progresso.ts).

  Sem as RPCs (antes de aplicar), o jogo guarda o progresso no navegador.

  Ensaio: supabase/ensaios/20261207180000_progresso_do_jogo_da_aya.sql
  Rollback: supabase/rollback/20261207180000_progresso_do_jogo_da_aya.sql
*/
begin;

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

notify pgrst, 'reload schema';

commit;
