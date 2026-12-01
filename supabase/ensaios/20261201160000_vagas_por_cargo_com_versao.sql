/*
  ENSAIO de supabase/migrations/20261201160000_vagas_por_cargo_com_versao.sql: a mesma mudança,
  depois a RPC nova chamada como um administrador ativo (a sessão simulada só nesta transação),
  nas três áreas, com todos os editais: a resposta cheia é a da função de sempre mais versao e
  schema_version; a mesma versão devolve só { inalterado, versao }, também com os editais em outra
  ordem. Mostra os tempos e o tamanho (sem dado pessoal). Termina em rollback.
*/

begin;

set local lock_timeout = '5s';

do $guarda$
begin
  if to_regprocedure('public.listar_vagas_por_cargo_da_visao_geral(text, uuid[])') is null then
    raise exception 'public.listar_vagas_por_cargo_da_visao_geral(text, uuid[]) não existe' using errcode = '55000';
  end if;
  if to_regprocedure('public.listar_vagas_por_cargo_da_visao_geral_se_mudou(text, uuid[], text)') is not null then
    raise exception 'A migration 20261201160000 já está aplicada' using errcode = '55000';
  end if;
  if exists (select 1 from private."TD_LEITURA_POR_MARCA" where "NO_LEITURA" = 'vagas_por_cargo_visao_geral') then
    raise exception 'A leitura vagas_por_cargo_visao_geral já está em TD_LEITURA_POR_MARCA' using errcode = '55000';
  end if;
end
$guarda$;

create function public.listar_vagas_por_cargo_da_visao_geral_se_mudou(
  p_area text, p_editais uuid[], p_versao text default null
) returns jsonb
    language plpgsql stable security definer
    set search_path to ''
    set statement_timeout to '10s'
    as $$
declare
  v_area text := lower(btrim(coalesce(p_area, '')));
  v_visiveis uuid[];
  v_marca text;
begin
  -- As conferências da função de sempre, antes de qualquer `inalterado`.
  if (select auth.uid()) is null then
    raise exception 'Sessão não localizada.' using errcode = '28000';
  end if;
  if not private.pode_recurso('dashboard') then
    raise exception 'Sem permissão para este recurso' using errcode = '42501';
  end if;
  if not (v_area = any ((select private."FC_AREAS_USUARIO"())::text[])) then
    raise exception 'Sem permissão para esta área' using errcode = '42501';
  end if;
  if cardinality(coalesce(p_editais, '{}'::uuid[])) > 1000 then
    raise exception 'Editais demais para um relatório.' using errcode = '22023';
  end if;

  v_visiveis := (select private."FC_EDITAIS_VISIVEIS"())::uuid[];
  v_marca := private."FC_MARCA_DA_LEITURA"('vagas_por_cargo_visao_geral', concat_ws('|', v_area,
    md5(array(select distinct e from unnest(coalesce(p_editais, '{}'::uuid[])) e order by e)::text),
    case when v_visiveis is null then 'todos'
         else md5(array(select x from unnest(v_visiveis) x order by x)::text) end));

  -- Sem fontes registradas (não deveria acontecer): a versão sai do próprio conteúdo.
  if v_marca is null then
    return private."FC_SE_MUDOU"(
      public.listar_vagas_por_cargo_da_visao_geral(p_area, p_editais) || jsonb_build_object('schema_version', 1),
      p_versao);
  end if;
  if p_versao = v_marca then
    return jsonb_build_object('inalterado', true, 'versao', v_marca);
  end if;
  return public.listar_vagas_por_cargo_da_visao_geral(p_area, p_editais)
    || jsonb_build_object('schema_version', 1, 'versao', v_marca);
end;
$$;

comment on function public.listar_vagas_por_cargo_da_visao_geral_se_mudou(p_area text, p_editais uuid[], p_versao text) is
  'listar_vagas_por_cargo_da_visao_geral com versão (20261201160000): as mesmas conferências, depois a marca barata da leitura vagas_por_cargo_visao_geral (área, editais pedidos e recorte de quem chama); p_versao igual devolve só { inalterado, versao }, senão a resposta de sempre com versao e schema_version 1.';

revoke all on function public.listar_vagas_por_cargo_da_visao_geral_se_mudou(p_area text, p_editais uuid[], p_versao text) from public;
grant all on function public.listar_vagas_por_cargo_da_visao_geral_se_mudou(p_area text, p_editais uuid[], p_versao text) to authenticated;

insert into private."TD_LEITURA_POR_MARCA" ("NO_LEITURA", "DS_FUNCOES", "DS_LEITURA", "DS_FONTES_PELA_PESSOA")
values ('vagas_por_cargo_visao_geral', array['listar_vagas_por_cargo_da_visao_geral'],
        'Cargos das vagas reabertas da Visão geral (listar_vagas_por_cargo_da_visao_geral_se_mudou).',
        array['public.TB_PERFIL_USUARIO']);

-- As fontes da leitura nova e os gatilhos de versão onde ainda faltam (idempotente para as outras).
select private."FC_ATUALIZAR_FONTES_DAS_LEITURAS"(true);

do $confere$
declare
  v_fontes text[] := array(select "NO_FONTE" from private."TD_FONTE_DA_LEITURA"
                            where "NO_LEITURA" = 'vagas_por_cargo_visao_geral' order by 1);
  v_falta text;
begin
  foreach v_falta in array array['public.TB_SELECAO_VAGA', 'public.TB_QUADRO_VAGA_EDITAL',
                                 'public.TD_CARGO', 'public.TD_CARGO_APELIDO',
                                 'public.TB_LISTA_APROVADO', 'public.TB_CANDIDATO_APROVADO'] loop
    if not (v_falta = any (v_fontes)) then
      raise exception 'A leitura vagas_por_cargo_visao_geral ficou sem a fonte % (fontes: %)', v_falta, v_fontes;
    end if;
    if not exists (select 1 from pg_catalog.pg_trigger t
                    where t.tgrelid = to_regclass(format('%I.%I', split_part(v_falta, '.', 1), split_part(v_falta, '.', 2)))
                      and t.tgname = 'TG_VERSAO_FONTE_INS') then
      raise exception 'A fonte % ficou sem o gatilho de versão', v_falta;
    end if;
  end loop;
  if 'public.TB_PERFIL_USUARIO' = any (v_fontes) then
    raise exception 'TB_PERFIL_USUARIO virou fonte da leitura (o perfil dos outros mudaria a marca)';
  end if;
end
$confere$;

do $simula$
declare
  v_usuario uuid;
  v_area text;
  v_editais uuid[];
  v_inicio timestamptz;
  v_antiga jsonb;
  v_cheia jsonb;
  v_r jsonb;
  v_versao text;
  v_ms_antiga integer;
  v_ms_cheia integer;
  v_ms_inalterada integer;
begin
  select p.user_id into v_usuario
    from public."TB_PERFIL_USUARIO" p
   where p.ativo and p.p_admin and p.user_id is not null
   order by p.created_at
   limit 1;
  if v_usuario is null then
    raise exception 'Sem administrador ativo para simular a chamada';
  end if;
  perform set_config('request.jwt.claims',
                     jsonb_build_object('sub', v_usuario, 'role', 'authenticated')::text, true);

  foreach v_area in array array['saude-indigena', 'projetos', 'sede'] loop
    v_editais := array(select m.id from public."TB_MONITORAMENTO_INDIGENA" m
                        where m."CO_AREA" = v_area order by m.edital);

    v_inicio := clock_timestamp();
    v_antiga := public.listar_vagas_por_cargo_da_visao_geral(v_area, v_editais);
    v_ms_antiga := (extract(epoch from clock_timestamp() - v_inicio) * 1000)::integer;

    v_inicio := clock_timestamp();
    v_cheia := public.listar_vagas_por_cargo_da_visao_geral_se_mudou(v_area, v_editais, null);
    v_ms_cheia := (extract(epoch from clock_timestamp() - v_inicio) * 1000)::integer;
    v_versao := v_cheia ->> 'versao';
    if v_versao is null or v_versao !~ '^m1:' or (v_cheia ->> 'schema_version') is distinct from '1' then
      raise exception '%: a resposta cheia veio sem a marca ou sem schema_version 1', v_area;
    end if;
    if (v_cheia - 'versao' - 'schema_version') is distinct from v_antiga then
      raise exception '%: a resposta cheia não é a da função de sempre', v_area;
    end if;

    v_inicio := clock_timestamp();
    v_r := public.listar_vagas_por_cargo_da_visao_geral_se_mudou(v_area, v_editais, v_versao);
    v_ms_inalterada := (extract(epoch from clock_timestamp() - v_inicio) * 1000)::integer;
    if v_r is distinct from jsonb_build_object('inalterado', true, 'versao', v_versao) then
      raise exception '%: a mesma versão não devolveu inalterado', v_area;
    end if;

    v_r := public.listar_vagas_por_cargo_da_visao_geral_se_mudou(
      v_area, array(select e from unnest(v_editais || v_editais) e order by e desc), v_versao);
    if v_r is distinct from jsonb_build_object('inalterado', true, 'versao', v_versao) then
      raise exception '%: os mesmos editais em outra ordem mudaram a marca', v_area;
    end if;

    raise notice '%: % editais; sempre % ms (% KB); com versão: cheia % ms, inalterada % ms (% bytes)',
      v_area, cardinality(v_editais), v_ms_antiga, octet_length(v_antiga::text) / 1024,
      v_ms_cheia, v_ms_inalterada, octet_length(v_r::text);
  end loop;

  raise notice 'Fontes da leitura: %', (select string_agg("NO_FONTE", ', ' order by "NO_FONTE")
                                          from private."TD_FONTE_DA_LEITURA"
                                         where "NO_LEITURA" = 'vagas_por_cargo_visao_geral');
end
$simula$;

rollback;
