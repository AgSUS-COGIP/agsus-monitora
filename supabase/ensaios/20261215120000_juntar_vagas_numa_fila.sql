-- ENSAIO de supabase/migrations/20261215120000_juntar_vagas_numa_fila.sql: roda o corpo e desfaz (rollback). Confere os
-- pré-requisitos, a coluna e a CHECK, que as duas RPCs seguem com os mesmos privilégios, que a
-- leitura devolve 'fila' e que a configuração gravada hoje volta igual (só contagens na saída).
begin;

set local statement_timeout = '60s';

set local lock_timeout = '5s';

-- 0. Pré-requisitos ---------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'TB_VAGA_IMEDIATA' and column_name = 'CO_VAGA_FILA'
  ) then
    raise exception 'CO_VAGA_FILA já existe: esta migration já foi aplicada.';
  end if;
  if to_regclass('public."TB_VAGA_IMEDIATA"') is null
     or to_regclass('public."TB_CONVOCACAO_EDITAL"') is null
     or to_regprocedure('public.listar_configuracao_convocacao()') is null
     or to_regprocedure('public.salvar_configuracao_convocacao(text,boolean,uuid,integer,jsonb)') is null
     or to_regprocedure('private.pode_recurso(text,integer)') is null then
    raise exception 'Faltam tabelas ou funções de que esta migration depende.';
  end if;
end;
$$;

create temporary table ensaio_antes on commit drop as
select "CO_EDITAL", "CO_VAGA", "QT_VAGA_IMEDIATA", "ST_QUADRO_MANUAL", "DS_QUADRO_MANUAL"
  from public."TB_VAGA_IMEDIATA";

-- 1. O corpo da migration (sem o begin/commit dela) --------------------------------------------

alter table public."TB_VAGA_IMEDIATA" add column if not exists "CO_VAGA_FILA" text;

alter table public."TB_VAGA_IMEDIATA" drop constraint if exists "CK_VAGA_IMEDIATA_FILA";
alter table public."TB_VAGA_IMEDIATA" add constraint "CK_VAGA_IMEDIATA_FILA" check (
  "CO_VAGA_FILA" is null
  or (nullif(btrim("CO_VAGA_FILA"), '') is not null and "CO_VAGA_FILA" <> "CO_VAGA")
);

comment on column public."TB_VAGA_IMEDIATA"."CO_VAGA_FILA" is
  'Codigo da vaga (CO_VAGA do mesmo edital) em cuja fila de convocacao esta entra, para lista dividida por modalidade. Nulo = fila propria. A vaga principal tem fila propria e manda nas imediatas e no quadro.';

create or replace function public.listar_configuracao_convocacao() RETURNS TABLE(edital_id text, proporcionalidade boolean, modelo_id uuid, padrao_imediata integer, vagas jsonb)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not ((private.pode_recurso('aprovados') or private.pode_recurso('importacao',2))) then raise exception 'Sem permissão para este recurso' using errcode='42501'; end if;
  if private.monitora_role() = '' then
    raise exception 'Perfil sem acesso ao sistema';
  end if;
  return query
  select c."CO_EDITAL",
         c."TP_CONVOCACAO" = 'COM_PROPORCIONALIDADE',
         c."CO_MODELO",
         c."QT_PADRAO_IMEDIATA",
         coalesce(
           (
             select jsonb_agg(
               jsonb_build_object(
                 'codigo_vaga', v."CO_VAGA",
                 'cargo', v."NO_CARGO",
                 'imediatas', v."QT_VAGA_IMEDIATA",
                 'manual', v."ST_QUADRO_MANUAL" = 'S',
                 'quadro', v."DS_QUADRO_MANUAL",
                 'fila', v."CO_VAGA_FILA"
               )
               order by v."CO_VAGA"
             )
             from public."TB_VAGA_IMEDIATA" v
             where v."CO_EDITAL" = c."CO_EDITAL"
           ),
           '[]'::jsonb
         )
  from public."TB_CONVOCACAO_EDITAL" c
  where c."CO_EDITAL" in (
    select m.id::text from public."TB_MONITORAMENTO_INDIGENA" m
     where m."CO_AREA" = any ((select private."FC_AREAS_USUARIO"())::text[])
      and ((select private."FC_EDITAIS_VISIVEIS"()) is null or m.id = any ((select private."FC_EDITAIS_VISIVEIS"())::uuid[]))
  )
  order by c."CO_EDITAL";
end;
$$;


create or replace function public.salvar_configuracao_convocacao(p_edital_id text, p_proporcionalidade boolean, p_modelo_id uuid, p_padrao_imediata integer, p_vagas jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_edital text := btrim(p_edital_id);
  v_tipo text := case
    when coalesce(p_proporcionalidade, true) then 'COM_PROPORCIONALIDADE'
    else 'SEM_PROPORCIONALIDADE'
  end;
  v_total integer := 0;
begin
  perform private."FC_EXIGIR_AREA_EDITAL"(p_edital_id);
  if not (private.pode_recurso('importacao',2)) then raise exception 'Sem permissão para este recurso' using errcode='42501'; end if;
  if not private.pode_recurso('importacao',2) then
    raise exception 'Perfil sem permissao para configurar a convocacao';
  end if;
  if nullif(v_edital, '') is null then
    raise exception 'Edital nao informado';
  end if;
  if not exists (
    select 1 from public."TB_MONITORAMENTO_INDIGENA" m where m.id::text = v_edital
  ) then
    raise exception 'Edital nao encontrado na Equipe Nucleo';
  end if;
  if p_modelo_id is not null and not exists (
    select 1 from public."TB_MODELO_CONVOCACAO" where "CO_MODELO" = p_modelo_id
  ) then
    raise exception 'Modelo de convocacao nao encontrado';
  end if;
  if p_vagas is not null and jsonb_typeof(p_vagas) <> 'array' then
    raise exception 'A lista de vagas precisa ser um arranjo';
  end if;

  insert into public."TB_CONVOCACAO_EDITAL"(
    "CO_EDITAL", "TP_CONVOCACAO", "CO_MODELO",
    "QT_PADRAO_IMEDIATA", "CO_USUARIO_ATUALIZACAO"
  ) values (
    v_edital, v_tipo, p_modelo_id,
    greatest(coalesce(p_padrao_imediata, 0), 0),
    (select auth.uid())
  )
  on conflict ("CO_EDITAL") do update
  set "TP_CONVOCACAO" = excluded."TP_CONVOCACAO",
      "CO_MODELO" = excluded."CO_MODELO",
      "QT_PADRAO_IMEDIATA" = excluded."QT_PADRAO_IMEDIATA",
      "CO_USUARIO_ATUALIZACAO" = excluded."CO_USUARIO_ATUALIZACAO",
      "DT_ATUALIZACAO" = now();

  delete from public."TB_VAGA_IMEDIATA" where "CO_EDITAL" = v_edital;

  if p_vagas is not null and jsonb_array_length(p_vagas) > 0 then
    insert into public."TB_VAGA_IMEDIATA"(
      "CO_EDITAL", "CO_VAGA", "NO_CARGO",
      "QT_VAGA_IMEDIATA", "ST_QUADRO_MANUAL", "DS_QUADRO_MANUAL",
      "CO_VAGA_FILA", "CO_USUARIO_ATUALIZACAO"
    )
    select v_edital,
           btrim(x.codigo_vaga),
           nullif(btrim(x.cargo), ''),
           greatest(coalesce(x.imediatas, 0), 0),
           case when coalesce(x.manual, false) then 'S' else 'N' end,
           case when jsonb_typeof(coalesce(x.quadro, '{}'::jsonb)) = 'object'
                then coalesce(x.quadro, '{}'::jsonb) else '{}'::jsonb end,
           case when btrim(x.fila) <> btrim(x.codigo_vaga) then nullif(btrim(x.fila), '') end,
           (select auth.uid())
    from jsonb_to_recordset(p_vagas) as x(
      codigo_vaga text,
      cargo text,
      imediatas integer,
      manual boolean,
      quadro jsonb,
      fila text
    )
    where nullif(btrim(x.codigo_vaga), '') is not null;
    get diagnostics v_total = row_count;
  end if;

  -- A fila de uma vaga é outra vaga deste edital, que tem fila própria (sem corrente).
  if exists (
    select 1
      from public."TB_VAGA_IMEDIATA" f
     where f."CO_EDITAL" = v_edital
       and f."CO_VAGA_FILA" is not null
       and not exists (
         select 1
           from public."TB_VAGA_IMEDIATA" p
          where p."CO_EDITAL" = v_edital
            and p."CO_VAGA" = f."CO_VAGA_FILA"
            and p."CO_VAGA_FILA" is null
       )
  ) then
    raise exception 'A fila de uma vaga precisa ser outra vaga deste edital, com fila própria.'
      using errcode = '22023';
  end if;

  return jsonb_build_object(
    'ok', true,
    'edital_id', v_edital,
    'modelo_id', p_modelo_id,
    'vagas', v_total
  );
end;
$$;



-- 2. Conferências -------------------------------------------------------------------------------
do $$
declare
  v_linhas integer;
begin
  if has_function_privilege('anon', 'public.listar_configuracao_convocacao()', 'execute')
     or has_function_privilege('anon', 'public.salvar_configuracao_convocacao(text,boolean,uuid,integer,jsonb)', 'execute')
     or not has_function_privilege('authenticated', 'public.listar_configuracao_convocacao()', 'execute')
     or not has_function_privilege('authenticated', 'public.salvar_configuracao_convocacao(text,boolean,uuid,integer,jsonb)', 'execute') then
    raise exception 'Privilégios fora do esperado.';
  end if;

  if exists (select 1 from public."TB_VAGA_IMEDIATA" where "CO_VAGA_FILA" is not null) then
    raise exception 'A coluna nova não nasceu vazia.';
  end if;

  -- A CHECK recusa a vaga na fila dela mesma.
  begin
    update public."TB_VAGA_IMEDIATA" set "CO_VAGA_FILA" = "CO_VAGA"
     where ctid = (select ctid from public."TB_VAGA_IMEDIATA" limit 1);
    get diagnostics v_linhas = row_count;
    if v_linhas > 0 then
      raise exception 'A CHECK aceitou a vaga na própria fila.';
    end if;
  exception when check_violation then null;
  end;

  -- O que está gravado não mudou.
  if exists (
    select "CO_EDITAL", "CO_VAGA", "QT_VAGA_IMEDIATA", "ST_QUADRO_MANUAL", "DS_QUADRO_MANUAL"
      from public."TB_VAGA_IMEDIATA"
    except
    select * from ensaio_antes
  ) or (select count(*) from public."TB_VAGA_IMEDIATA") <> (select count(*) from ensaio_antes) then
    raise exception 'A configuração das vagas mudou.';
  end if;

  if pg_get_functiondef('public.listar_configuracao_convocacao()'::regprocedure) not like '%''fila'', v."CO_VAGA_FILA"%'
     or pg_get_functiondef('public.salvar_configuracao_convocacao(text,boolean,uuid,integer,jsonb)'::regprocedure) not like '%"CO_VAGA_FILA"%' then
    raise exception 'As funções não foram trocadas.';
  end if;

  raise notice 'Ensaio ok: coluna e CHECK criadas, privilégios certos, % vaga(s) configurada(s) intactas.',
    (select count(*) from ensaio_antes);
end;
$$;

rollback;
