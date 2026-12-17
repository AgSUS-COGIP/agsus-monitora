/*
  ROLLBACK de supabase/migrations/20261215120000_juntar_vagas_numa_fila.sql

  Volta public.listar_configuracao_convocacao e public.salvar_configuracao_convocacao aos corpos
  de antes (copiados de supabase/esquema-atual.sql, retrato de 14/12/2026) e tira a coluna
  TB_VAGA_IMEDIATA."CO_VAGA_FILA" com a CHECK dela. As junções gravadas se perdem: cada vaga volta
  a ter fila própria (a lista e os status não mudam).

  Depois: delete from public.migracoes_aplicadas where caminho = 'migrations/20261215120000_juntar_vagas_numa_fila.sql';
  e volte o front antes (ele lê e grava 'fila').
*/
begin;

set local lock_timeout = '5s';

do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'TB_VAGA_IMEDIATA' and column_name = 'CO_VAGA_FILA'
  ) then
    raise exception 'TB_VAGA_IMEDIATA."CO_VAGA_FILA" não existe: a migration não está aplicada.';
  end if;
end;
$$;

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
                 'quadro', v."DS_QUADRO_MANUAL"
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
      "CO_USUARIO_ATUALIZACAO"
    )
    select v_edital,
           btrim(x.codigo_vaga),
           nullif(btrim(x.cargo), ''),
           greatest(coalesce(x.imediatas, 0), 0),
           case when coalesce(x.manual, false) then 'S' else 'N' end,
           case when jsonb_typeof(coalesce(x.quadro, '{}'::jsonb)) = 'object'
                then coalesce(x.quadro, '{}'::jsonb) else '{}'::jsonb end,
           (select auth.uid())
    from jsonb_to_recordset(p_vagas) as x(
      codigo_vaga text,
      cargo text,
      imediatas integer,
      manual boolean,
      quadro jsonb
    )
    where nullif(btrim(x.codigo_vaga), '') is not null;
    get diagnostics v_total = row_count;
  end if;

  return jsonb_build_object(
    'ok', true,
    'edital_id', v_edital,
    'modelo_id', p_modelo_id,
    'vagas', v_total
  );
end;
$$;


alter table public."TB_VAGA_IMEDIATA" drop constraint if exists "CK_VAGA_IMEDIATA_FILA";
alter table public."TB_VAGA_IMEDIATA" drop column "CO_VAGA_FILA";

commit;
