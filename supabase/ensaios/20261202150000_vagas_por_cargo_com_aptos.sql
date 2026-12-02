/*
  ENSAIO de supabase/migrations/20261202150000_vagas_por_cargo_com_aptos.sql: a mesma mudança,
  depois as duas RPCs chamadas como um administrador ativo (sessão simulada só nesta transação),
  nas três áreas: cada vaga traz `aptos`; nenhum código da lista fica sem casar com a Seleção por
  causa do ".0"; a versão nova é "v2" (schema_version 2) e repete como inalterado. Mostra contagens,
  tempos e tamanho (sem dado pessoal). Termina em rollback.
*/

begin;

set local lock_timeout = '5s';

do $guarda$
begin
  if to_regprocedure('public.listar_vagas_por_cargo_da_visao_geral(text, uuid[])') is null then
    raise exception 'public.listar_vagas_por_cargo_da_visao_geral(text, uuid[]) não existe' using errcode = '55000';
  end if;
  if to_regprocedure('public.listar_vagas_por_cargo_da_visao_geral_se_mudou(text, uuid[], text)') is null then
    raise exception 'Falta a migration 20261201160000 (listar_vagas_por_cargo_da_visao_geral_se_mudou)' using errcode = '55000';
  end if;
  if (select p.prosrc from pg_catalog.pg_proc p
       where p.oid = to_regprocedure('public.listar_vagas_por_cargo_da_visao_geral(text, uuid[])')) like '%''aptos''%' then
    raise exception 'A migration 20261202150000 já está aplicada' using errcode = '55000';
  end if;
end
$guarda$;

-- O código da vaga como a Seleção o grava: "183826.0" -> "183826".
update public."TB_CANDIDATO_APROVADO"
   set codigo_vaga = regexp_replace(btrim(codigo_vaga), '\.0+$', '')
 where codigo_vaga ~ '^\s*[0-9]+\.0+\s*$';

create or replace function public.listar_vagas_por_cargo_da_visao_geral(p_area text, p_editais uuid[]) returns jsonb
    language plpgsql stable security definer
    set search_path to ''
    set statement_timeout to '10s'
    as $$
declare
  v_area text := lower(btrim(coalesce(p_area, '')));
  v_visiveis uuid[];
  v_editais uuid[];
  -- Nome do cargo (como veio na vaga ou no quadro) -> o cargo oficial da área, ou nulo.
  v_cargos jsonb;
begin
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

  -- Só os editais pedidos que a pessoa vê; os outros ficam de fora, sem erro.
  v_visiveis := private."FC_EDITAIS_VISIVEIS"();
  select coalesce(array_agg(m.id), '{}') into v_editais
    from public."TB_MONITORAMENTO_INDIGENA" m
   where m.id = any (coalesce(p_editais, '{}'::uuid[]))
     and m."CO_AREA" = v_area
     and not private."FC_EH_TREINAMENTO"(m."ST_TREINAMENTO")
     and (v_visiveis is null or m.id = any (v_visiveis));

  /*
    O cargo oficial de cada nome, de uma vez (26/11/2026): a grafia normalizada do nome casa com o
    nome normalizado de um cargo ativo da área ou com um apelido confirmado e ativo da área (de
    cargo ativo); vale só se casar com um cargo só, senão nulo.
  */
  with nomes as (
    select s."NO_CARGO"::text as nome
      from public."TB_SELECAO_VAGA" s
     where s."ST_REGISTRO_ATIVO" = 'S'
       and s."CO_MONITORAMENTO" = any (v_editais)
       and s."NO_CARGO" is not null
    union
    select q."NO_CARGO"::text
      from public."TB_QUADRO_VAGA_EDITAL" q
     where q."ST_REGISTRO_ATIVO" = 'S'
       and q."CO_MONITORAMENTO" = any (v_editais)
       and q."NO_CARGO" is not null
  ),
  grafias as materialized (
    select n.nome, private."FC_NORMALIZAR_GRAFIA_CARGO"(n.nome) as grafia from nomes n
  ),
  oficiais as materialized (
    select c."CO_CARGO", private."FC_NORMALIZAR_GRAFIA_CARGO"(c."NO_CARGO") as grafia
      from public."TD_CARGO" c
     where c."ST_REGISTRO_ATIVO" = 'S'
       and c."CO_AREA" = v_area
    union
    select a."CO_CARGO", a."DS_GRAFIA_NORMALIZADA"::text
      from public."TD_CARGO_APELIDO" a
      join public."TD_CARGO" c on c."CO_CARGO" = a."CO_CARGO" and c."ST_REGISTRO_ATIVO" = 'S'
     where a."ST_REGISTRO_ATIVO" = 'S'
       and a."ST_CONFIRMADO" = 'S'
       and a."CO_AREA" = v_area
  )
  select coalesce(jsonb_object_agg(x.nome, x.co_cargo), '{}'::jsonb)
    into v_cargos
    from (select g.nome,
                 case when count(distinct o."CO_CARGO") = 1 then min(o."CO_CARGO") end as co_cargo
            from grafias g
            left join oficiais o on o.grafia = g.grafia
           group by g.nome) x;

  return jsonb_build_object(
    'vagas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'monitoramento_id', s."CO_MONITORAMENTO",
               'codigo', s."CO_VAGA",
               'vaga', s."DS_VAGA_PLANILHA",
               'cargo', s."NO_CARGO",
               -- O cargo oficial (TD_CARGO) da grafia; nulo sem cadastro na área ou sem casamento único.
               'co_cargo', (v_cargos ->> s."NO_CARGO"::text)::integer,
               'unidade', s."NO_UNIDADE",
               'inscritos', s."QT_INSCRITO",
               -- Aptos na análise (Lista curta e Poucos aptos, 20261202150000).
               'aptos', s."QT_APTO_ANALISE"
             ) order by s."CO_MONITORAMENTO", s."DS_VAGA_PLANILHA")
        from public."TB_SELECAO_VAGA" s
       where s."ST_REGISTRO_ATIVO" = 'S'
         and s."CO_MONITORAMENTO" = any (v_editais)
    ), '[]'::jsonb),
    'quadro', coalesce((
      select jsonb_agg(jsonb_build_object(
               'monitoramento_id', q."CO_MONITORAMENTO",
               'cargo', q."NO_CARGO",
               'co_cargo', (v_cargos ->> q."NO_CARGO"::text)::integer,
               'lotacao', q."NO_LOTACAO",
               'vagas', q."QT_VAGA_IMEDIATA",
               'reserva', q."ST_CADASTRO_RESERVA" = 'S'
             ) order by q."CO_MONITORAMENTO", q."NU_ORDEM")
        from public."TB_QUADRO_VAGA_EDITAL" q
       where q."ST_REGISTRO_ATIVO" = 'S'
         and q."CO_MONITORAMENTO" = any (v_editais)
    ), '[]'::jsonb),
    'lista', coalesce((
      select jsonb_agg(jsonb_build_object(
               'monitoramento_id', r.edital_id,
               'codigo_vaga', r.codigo_vaga,
               'cargo', r.cargo,
               'aprovados', r.aprovados
             ) order by r.edital_id, r.codigo_vaga, r.cargo)
        from (
          -- O código como a Seleção o grava (sem espaço nas pontas e sem ".0" de planilha).
          select l.edital_id, regexp_replace(btrim(c.codigo_vaga), '\.0+$', '') as codigo_vaga,
                 c.cargo, count(*)::integer as aprovados
            from public."TB_LISTA_APROVADO" l
            join public."TB_CANDIDATO_APROVADO" c on c.lista_id = l.id and c.removido_em is null
           where l.vigente is true
             and l.edital_id = any (array(select e::text from unnest(v_editais) e))
           group by l.edital_id, regexp_replace(btrim(c.codigo_vaga), '\.0+$', ''), c.cargo
        ) r
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.listar_vagas_por_cargo_da_visao_geral_se_mudou(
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
  -- "v2": a resposta ganhou `aptos` (20261202150000); a marca de antes não vale mais.
  v_marca := private."FC_MARCA_DA_LEITURA"('vagas_por_cargo_visao_geral', concat_ws('|', 'v2', v_area,
    md5(array(select distinct e from unnest(coalesce(p_editais, '{}'::uuid[])) e order by e)::text),
    case when v_visiveis is null then 'todos'
         else md5(array(select x from unnest(v_visiveis) x order by x)::text) end));

  -- Sem fontes registradas (não deveria acontecer): a versão sai do próprio conteúdo.
  if v_marca is null then
    return private."FC_SE_MUDOU"(
      public.listar_vagas_por_cargo_da_visao_geral(p_area, p_editais) || jsonb_build_object('schema_version', 2),
      p_versao);
  end if;
  if p_versao = v_marca then
    return jsonb_build_object('inalterado', true, 'versao', v_marca);
  end if;
  return public.listar_vagas_por_cargo_da_visao_geral(p_area, p_editais)
    || jsonb_build_object('schema_version', 2, 'versao', v_marca);
end;
$$;

comment on function public.listar_vagas_por_cargo_da_visao_geral_se_mudou(p_area text, p_editais uuid[], p_versao text) is
  'listar_vagas_por_cargo_da_visao_geral com versão (20261201160000; schema_version 2 desde 20261202150000, com os aptos): as mesmas conferências, depois a marca barata da leitura vagas_por_cargo_visao_geral (área, editais pedidos e recorte de quem chama); p_versao igual devolve só { inalterado, versao }, senão a resposta de sempre com versao e schema_version.';

do $confere$
begin
  if exists (select 1 from public."TB_CANDIDATO_APROVADO" where codigo_vaga ~ '^\s*[0-9]+\.0+\s*$') then
    raise exception 'Ainda há código de vaga com ".0"';
  end if;
end
$confere$;


do $simula$
declare
  v_usuario uuid;
  v_area text;
  v_editais uuid[];
  v_inicio timestamptz;
  v_r jsonb;
  v_cheia jsonb;
  v_versao text;
  v_ms integer;
  v_sem_aptos integer;
  v_codigos_lista integer;
  v_codigos_casam integer;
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
    v_cheia := public.listar_vagas_por_cargo_da_visao_geral_se_mudou(v_area, v_editais, null);
    v_ms := (extract(epoch from clock_timestamp() - v_inicio) * 1000)::integer;
    v_versao := v_cheia ->> 'versao';
    if (v_cheia ->> 'schema_version') is distinct from '2' then
      raise exception '%: a resposta cheia não veio com schema_version 2', v_area;
    end if;
    v_r := public.listar_vagas_por_cargo_da_visao_geral_se_mudou(v_area, v_editais, v_versao);
    if v_r is distinct from jsonb_build_object('inalterado', true, 'versao', v_versao) then
      raise exception '%: a mesma versão não devolveu inalterado', v_area;
    end if;
    select count(*) filter (where not (v ? 'aptos')) into v_sem_aptos
      from jsonb_array_elements(v_cheia -> 'vagas') v;
    if v_sem_aptos > 0 then
      raise exception '%: % vagas sem o campo aptos', v_area, v_sem_aptos;
    end if;
    select count(distinct (l ->> 'monitoramento_id') || '|' || (l ->> 'codigo_vaga')),
           count(distinct (l ->> 'monitoramento_id') || '|' || (l ->> 'codigo_vaga'))
             filter (where exists (select 1 from jsonb_array_elements(v_cheia -> 'vagas') v
                                    where v ->> 'monitoramento_id' = l ->> 'monitoramento_id'
                                      and btrim(v ->> 'codigo') = l ->> 'codigo_vaga'))
      into v_codigos_lista, v_codigos_casam
      from jsonb_array_elements(v_cheia -> 'lista') l;
    raise notice '%: % editais; cheia % ms (% KB); códigos da lista: %, casam com a Seleção: %',
      v_area, cardinality(v_editais), v_ms, octet_length(v_cheia::text) / 1024,
      v_codigos_lista, v_codigos_casam;
  end loop;
end
$simula$;

rollback;
