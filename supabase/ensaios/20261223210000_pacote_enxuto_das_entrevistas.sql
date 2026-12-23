-- ENSAIO de supabase/migrations/20261223210000_pacote_enxuto_das_entrevistas.sql: roda o corpo e desfaz (rollback). Confere, em cada área,
-- que o pacote enxuto desempacotado é igual ao de hoje (menos o código da análise), que os
-- privilégios estão certos e que gravar de novo refaz a coluna; mostra tamanhos e tempos.
-- Só contagens, tamanhos e tempos: nenhum dado de candidato.
begin;

set local statement_timeout = '60s';

set local lock_timeout = '5s';

-- O corpo da migration (sem o begin/commit dela) ---------------------------------------------
-- 1. A versão enxuta de um pacote -------------------------------------------------------------
create function private."FC_ENXUGAR_ENTREVISTAS"(p_pacote json) returns json
    language sql immutable parallel safe
    set search_path to ''
    as $$
  with e as materialized (
    select r.ordem,
           r.id,
           r.edital_id collate "C" as edital_id,
           r.edital collate "C" as edital,
           r.edital_planilha collate "C" as edital_planilha,
           r.unidade collate "C" as unidade,
           r.vaga collate "C" as vaga,
           r.cargo collate "C" as cargo,
           r.candidato,
           r.codigo,
           r.modalidade collate "C" as modalidade,
           r.nota,
           r.parecer collate "C" as parecer,
           r.compareceu,
           r.origem collate "C" as origem,
           r.atualizado_em collate "C" as atualizado_em,
           r.link collate "C" as link,
           r.notas,
           coalesce(json_typeof(r.analise) = 'object', false) as tem_analise,
           (r.analise ->> 'ligacao') collate "C" as analise_ligacao,
           r.analise -> 'nota' as analise_nota,
           (r.analise ->> 'resultado') collate "C" as analise_resultado,
           (r.analise ->> 'etapa') collate "C" as analise_etapa,
           (r.analise ->> 'responsavel') collate "C" as analise_responsavel,
           r.analise -> 'ativo' as analise_ativo
      from rows from (json_to_recordset(p_pacote -> 'entrevistas') as (
             id text, edital_id text, edital text, edital_planilha text, unidade text, vaga text,
             cargo text, candidato text, codigo text, modalidade text, nota json, parecer text,
             compareceu text, origem text, atualizado_em text, link text, notas json, analise json
           )) with ordinality as r (
             id, edital_id, edital, edital_planilha, unidade, vaga, cargo, candidato,
             codigo, modalidade, nota, parecer, compareceu, origem, atualizado_em, link,
             notas, analise, ordem)
  ),
  -- Cada texto repetido vira a posição dele no dicionário (a mesma ordem dos dois lados).
  ec as (
    select e.ordem,
           e.id,
           case when e.edital_id is not null then dense_rank() over (order by e.edital_id) - 1 end as edital_id,
           case when e.edital is not null then dense_rank() over (order by e.edital) - 1 end as edital,
           case when e.edital_planilha is not null then dense_rank() over (order by e.edital_planilha) - 1 end as edital_planilha,
           case when e.unidade is not null then dense_rank() over (order by e.unidade) - 1 end as unidade,
           case when e.vaga is not null then dense_rank() over (order by e.vaga) - 1 end as vaga,
           case when e.cargo is not null then dense_rank() over (order by e.cargo) - 1 end as cargo,
           e.candidato,
           e.codigo,
           case when e.modalidade is not null then dense_rank() over (order by e.modalidade) - 1 end as modalidade,
           e.nota,
           case when e.parecer is not null then dense_rank() over (order by e.parecer) - 1 end as parecer,
           e.compareceu,
           case when e.origem is not null then dense_rank() over (order by e.origem) - 1 end as origem,
           case when e.atualizado_em is not null then dense_rank() over (order by e.atualizado_em) - 1 end as atualizado_em,
           case when e.link is not null then dense_rank() over (order by e.link) - 1 end as link,
           e.notas,
           e.tem_analise,
           case when e.analise_ligacao is not null then dense_rank() over (order by e.analise_ligacao) - 1 end as analise_ligacao,
           e.analise_nota,
           case when e.analise_resultado is not null then dense_rank() over (order by e.analise_resultado) - 1 end as analise_resultado,
           case when e.analise_etapa is not null then dense_rank() over (order by e.analise_etapa) - 1 end as analise_etapa,
           case when e.analise_responsavel is not null then dense_rank() over (order by e.analise_responsavel) - 1 end as analise_responsavel,
           e.analise_ativo
      from e
  ),
  s as materialized (
    select r.ordem,
           r.candidato,
           r.codigo,
           r.vaga collate "C" as vaga,
           r.cargo collate "C" as cargo,
           r.edital collate "C" as edital,
           r.unidade collate "C" as unidade,
           r.nota,
           r.modalidade collate "C" as modalidade
      from rows from (json_to_recordset(p_pacote -> 'aprovados_sem_entrevista') as (
             candidato text, codigo text, vaga text, cargo text, edital text, unidade text, nota json, modalidade text
           )) with ordinality as r (candidato, codigo, vaga, cargo, edital, unidade, nota, modalidade, ordem)
  ),
  sc as (
    select s.ordem,
           s.candidato,
           s.codigo,
           case when s.vaga is not null then dense_rank() over (order by s.vaga) - 1 end as vaga,
           case when s.cargo is not null then dense_rank() over (order by s.cargo) - 1 end as cargo,
           case when s.edital is not null then dense_rank() over (order by s.edital) - 1 end as edital,
           case when s.unidade is not null then dense_rank() over (order by s.unidade) - 1 end as unidade,
           s.nota,
           case when s.modalidade is not null then dense_rank() over (order by s.modalidade) - 1 end as modalidade
      from s
  )
  select json_build_object(
    'schema_version', 2,
    'area', p_pacote -> 'area',
    'gerado_em', p_pacote -> 'gerado_em',
    'ultima_carga', p_pacote -> 'ultima_carga',
    'criterios', p_pacote -> 'criterios',
    'entrevistas', json_build_object(
      'colunas', json_build_array(
          'id', 'edital_id', 'edital', 'edital_planilha', 'unidade', 'vaga',
          'cargo', 'candidato', 'codigo', 'modalidade', 'nota', 'parecer',
          'compareceu', 'origem', 'atualizado_em', 'link', 'notas', 'tem_analise',
          'analise_ligacao', 'analise_nota', 'analise_resultado', 'analise_etapa', 'analise_responsavel', 'analise_ativo'),
      'dicionarios', json_build_object(
          'edital_id', (select coalesce(json_agg(distinct e.edital_id order by e.edital_id) filter (where e.edital_id is not null), '[]'::json) from e),
          'edital', (select coalesce(json_agg(distinct e.edital order by e.edital) filter (where e.edital is not null), '[]'::json) from e),
          'edital_planilha', (select coalesce(json_agg(distinct e.edital_planilha order by e.edital_planilha) filter (where e.edital_planilha is not null), '[]'::json) from e),
          'unidade', (select coalesce(json_agg(distinct e.unidade order by e.unidade) filter (where e.unidade is not null), '[]'::json) from e),
          'vaga', (select coalesce(json_agg(distinct e.vaga order by e.vaga) filter (where e.vaga is not null), '[]'::json) from e),
          'cargo', (select coalesce(json_agg(distinct e.cargo order by e.cargo) filter (where e.cargo is not null), '[]'::json) from e),
          'modalidade', (select coalesce(json_agg(distinct e.modalidade order by e.modalidade) filter (where e.modalidade is not null), '[]'::json) from e),
          'parecer', (select coalesce(json_agg(distinct e.parecer order by e.parecer) filter (where e.parecer is not null), '[]'::json) from e),
          'origem', (select coalesce(json_agg(distinct e.origem order by e.origem) filter (where e.origem is not null), '[]'::json) from e),
          'atualizado_em', (select coalesce(json_agg(distinct e.atualizado_em order by e.atualizado_em) filter (where e.atualizado_em is not null), '[]'::json) from e),
          'link', (select coalesce(json_agg(distinct e.link order by e.link) filter (where e.link is not null), '[]'::json) from e),
          'analise_ligacao', (select coalesce(json_agg(distinct e.analise_ligacao order by e.analise_ligacao) filter (where e.analise_ligacao is not null), '[]'::json) from e),
          'analise_resultado', (select coalesce(json_agg(distinct e.analise_resultado order by e.analise_resultado) filter (where e.analise_resultado is not null), '[]'::json) from e),
          'analise_etapa', (select coalesce(json_agg(distinct e.analise_etapa order by e.analise_etapa) filter (where e.analise_etapa is not null), '[]'::json) from e),
          'analise_responsavel', (select coalesce(json_agg(distinct e.analise_responsavel order by e.analise_responsavel) filter (where e.analise_responsavel is not null), '[]'::json) from e)),
      'linhas', (
        select coalesce(json_agg(json_build_array(
          ec.id, ec.edital_id, ec.edital, ec.edital_planilha, ec.unidade, ec.vaga,
          ec.cargo, ec.candidato, ec.codigo, ec.modalidade, ec.nota, ec.parecer,
          ec.compareceu, ec.origem, ec.atualizado_em, ec.link, ec.notas, ec.tem_analise,
          ec.analise_ligacao, ec.analise_nota, ec.analise_resultado, ec.analise_etapa, ec.analise_responsavel, ec.analise_ativo) order by ec.ordem), '[]'::json) from ec)),
    'aprovados_sem_entrevista', json_build_object(
      'colunas', json_build_array('candidato', 'codigo', 'vaga', 'cargo', 'edital', 'unidade', 'nota', 'modalidade'),
      'dicionarios', json_build_object(
          'vaga', (select coalesce(json_agg(distinct s.vaga order by s.vaga) filter (where s.vaga is not null), '[]'::json) from s),
          'cargo', (select coalesce(json_agg(distinct s.cargo order by s.cargo) filter (where s.cargo is not null), '[]'::json) from s),
          'edital', (select coalesce(json_agg(distinct s.edital order by s.edital) filter (where s.edital is not null), '[]'::json) from s),
          'unidade', (select coalesce(json_agg(distinct s.unidade order by s.unidade) filter (where s.unidade is not null), '[]'::json) from s),
          'modalidade', (select coalesce(json_agg(distinct s.modalidade order by s.modalidade) filter (where s.modalidade is not null), '[]'::json) from s)),
      'linhas', (
        select coalesce(json_agg(json_build_array(
          sc.candidato, sc.codigo, sc.vaga, sc.cargo, sc.edital, sc.unidade, sc.nota, sc.modalidade) order by sc.ordem), '[]'::json) from sc)));
$$;
comment on function private."FC_ENXUGAR_ENTREVISTAS"(json) is
  'O pacote das entrevistas (FC_MONTAR_ENTREVISTAS_AREA) em linhas de valores: nomes das colunas uma vez e textos repetidos em dicionários (a posição, a partir de 0). Sem o código da análise. Quem lê: desempacotar, em src/lib/entrevistas/pacote-enxuto.ts. Mudou aqui: esvaziar TA_PAINEL_ENTREVISTA, porque DS_PAYLOAD_ENXUTO não se refaz sozinha. 20261223210000.';
revoke all on function private."FC_ENXUGAR_ENTREVISTAS"(json) from public, anon, authenticated, service_role;

-- 2. A coluna, calculada na gravação ----------------------------------------------------------
alter table private."TA_PAINEL_ENTREVISTA"
  add column "DS_PAYLOAD_ENXUTO" json
  generated always as (private."FC_ENXUGAR_ENTREVISTAS"("DS_PAYLOAD")) stored;
comment on column private."TA_PAINEL_ENTREVISTA"."DS_PAYLOAD_ENXUTO" is
  'DS_PAYLOAD em linhas de valores (FC_ENXUGAR_ENTREVISTAS), calculada pelo banco na gravação. É o que a tela baixa (20261223210000).';

-- 3. A leitura da tela ------------------------------------------------------------------------
create function public.get_entrevistas_enxutas_se_mudou(p_area text, p_versao text default null) returns jsonb
    language plpgsql stable security definer
    set search_path to ''
    as $$
declare
  v_marca text;
  v_editais uuid[];
  v_payload json;
begin
  if not exists (select 1 from public."TB_AREA" a where a."CO_AREA" = p_area) then
    raise exception 'Área inválida' using errcode = '22023';
  end if;
  if not private.pode_recurso('entrevistas', 1) then
    raise exception 'Sem permissão para Entrevistas' using errcode = '42501';
  end if;
  if not private."FC_PODE_AREA"(p_area) then
    raise exception 'Sem acesso a esta área' using errcode = '42501';
  end if;

  -- A marca é a de get_entrevistas_da_area: as fontes são as mesmas, só o formato muda.
  v_marca := private."FC_MARCA_DA_RPC"('get_entrevistas_da_area', p_area => p_area);
  if p_versao = v_marca then
    return jsonb_build_object('inalterado', true, 'versao', v_marca);
  end if;

  -- Vê todos os editais: o pacote pronto. Recorte de coordenação, ou sem pacote: na hora.
  v_editais := (select private."FC_EDITAIS_VISIVEIS"())::uuid[];
  if v_editais is null then
    select c."DS_PAYLOAD_ENXUTO" into v_payload
      from private."TA_PAINEL_ENTREVISTA" c where c."CO_AREA" = p_area;
  end if;
  if v_payload is null then
    v_payload := private."FC_ENXUGAR_ENTREVISTAS"(private."FC_MONTAR_ENTREVISTAS_AREA"(p_area, v_editais));
  end if;

  if v_marca is null then
    return private."FC_SE_MUDOU"(v_payload::jsonb, p_versao);
  end if;
  return v_payload::jsonb || jsonb_build_object('versao', v_marca);
end;
$$;
comment on function public.get_entrevistas_enxutas_se_mudou(text, text) is
  'Leitura do Painel de entrevistas de uma área, no formato enxuto (FC_ENXUGAR_ENTREVISTAS) e com versão: p_versao igual à marca devolve só { inalterado, versao }. Exige entrevistas >= leitor, a área e o recorte da coordenação. 20261223210000.';
revoke all on function public.get_entrevistas_enxutas_se_mudou(text, text) from public, anon, authenticated, service_role;
grant execute on function public.get_entrevistas_enxutas_se_mudou(text, text) to authenticated, service_role;

-- As conferências ------------------------------------------------------------------------------
create function pg_temp.desempacotar(p_tabela json) returns table (ordem bigint, linha jsonb)
  language sql as $f$
  select l.ordem, (
      select jsonb_object_agg(c.nome,
               case when p_tabela -> 'dicionarios' -> c.nome is not null and json_typeof(l.v -> (c.i::int - 1)) = 'number'
                    then (p_tabela -> 'dicionarios' -> c.nome -> (l.v ->> (c.i::int - 1))::int)::jsonb
                    else (l.v -> (c.i::int - 1))::jsonb end)
        from json_array_elements_text(p_tabela -> 'colunas') with ordinality c(nome, i))
    from json_array_elements(p_tabela -> 'linhas') with ordinality l(v, ordem)
$f$;

create temporary table ensaio on commit drop as
select c."CO_AREA" as area,
       (select count(*) from pg_temp.desempacotar(c."DS_PAYLOAD_ENXUTO" -> 'entrevistas')) as entrevistas,
       c."QT_ENTREVISTA" as esperadas,
       (select count(*)
          from json_array_elements(c."DS_PAYLOAD" -> 'entrevistas') with ordinality a(v, ordem)
          full join pg_temp.desempacotar(c."DS_PAYLOAD_ENXUTO" -> 'entrevistas') d on d.ordem = a.ordem
         where (a.v::jsonb - 'analise') || jsonb_build_object(
                 'tem_analise', json_typeof(a.v -> 'analise') = 'object',
                 'analise_ligacao', a.v -> 'analise' -> 'ligacao', 'analise_nota', a.v -> 'analise' -> 'nota',
                 'analise_resultado', a.v -> 'analise' -> 'resultado', 'analise_etapa', a.v -> 'analise' -> 'etapa',
                 'analise_responsavel', a.v -> 'analise' -> 'responsavel', 'analise_ativo', a.v -> 'analise' -> 'ativo')
               is distinct from d.linha) as entrevistas_diferentes,
       (select count(*)
          from json_array_elements(c."DS_PAYLOAD" -> 'aprovados_sem_entrevista') with ordinality a(v, ordem)
          full join pg_temp.desempacotar(c."DS_PAYLOAD_ENXUTO" -> 'aprovados_sem_entrevista') d on d.ordem = a.ordem
         where (a.v::jsonb - 'analise_id') is distinct from d.linha) as aprovados_diferentes,
       (c."DS_PAYLOAD"::jsonb - '{schema_version,entrevistas,aprovados_sem_entrevista}'::text[])
         is distinct from (c."DS_PAYLOAD_ENXUTO"::jsonb - '{schema_version,entrevistas,aprovados_sem_entrevista}'::text[]) as resto_diferente,
       octet_length(c."DS_PAYLOAD"::text) / 1024 as kb_antes,
       octet_length(c."DS_PAYLOAD_ENXUTO"::text) / 1024 as kb_depois
  from private."TA_PAINEL_ENTREVISTA" c;

do $$
declare
  v_inicio timestamptz;
  v_enxugar integer;
begin
  if not exists (select 1 from ensaio) then
    raise exception 'ENSAIO: nenhuma área com pacote.';
  end if;
  if exists (select 1 from ensaio e where e.entrevistas <> e.esperadas or e.entrevistas_diferentes > 0
                or e.aprovados_diferentes > 0 or e.resto_diferente) then
    raise exception 'ENSAIO: pacote enxuto diferente do atual: %', (select json_agg(e) from ensaio e);
  end if;
  if has_function_privilege('anon', 'public.get_entrevistas_enxutas_se_mudou(text, text)', 'execute')
     or not has_function_privilege('authenticated', 'public.get_entrevistas_enxutas_se_mudou(text, text)', 'execute')
     or has_function_privilege('authenticated', 'private."FC_ENXUGAR_ENTREVISTAS"(json)', 'execute') then
    raise exception 'ENSAIO: privilégios errados.';
  end if;
  -- Gravar o pacote (o que o robô faz) refaz a coluna; o tempo a mais é o de enxugar.
  update private."TA_PAINEL_ENTREVISTA" set "DS_PAYLOAD" = jsonb_set("DS_PAYLOAD"::jsonb, '{area}', '"ensaio"')::json;
  if exists (select 1 from private."TA_PAINEL_ENTREVISTA" c where c."DS_PAYLOAD_ENXUTO" ->> 'area' <> 'ensaio') then
    raise exception 'ENSAIO: gravar o pacote não refez a coluna.';
  end if;
  v_inicio := clock_timestamp();
  perform octet_length(private."FC_ENXUGAR_ENTREVISTAS"(c."DS_PAYLOAD")::text) from private."TA_PAINEL_ENTREVISTA" c;
  v_enxugar := extract(epoch from clock_timestamp() - v_inicio) * 1000;
  raise notice 'ENSAIO ok: enxugar as áreas todas leva % ms. %', v_enxugar, (select json_agg(e) from ensaio e);
end;
$$;

select * from ensaio order by area;

rollback;
