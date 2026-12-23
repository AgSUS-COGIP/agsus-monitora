-- Painel de entrevistas: pacote enxuto (23/12/2026).
--
-- A tela baixava quase 5 MB na Saúde Indígena (6.722 entrevistas): cada linha repetia o nome de
-- todos os campos e textos como a unidade, o cargo e o edital. Medido em 23/12 no site: a resposta
-- demora de 1,1 a 2,2 s para começar (o banco lê e converte tudo) e mais 0,3 a 1,5 s para descer.
--
-- Agora o pacote tem também a versão enxuta: os nomes das colunas uma vez, cada texto repetido uma
-- vez (dicionários) e as entrevistas como linhas de valores. Sai também o código da análise, que
-- nenhuma tela usa. É uma coluna calculada pelo próprio banco a partir de DS_PAYLOAD: quem grava o
-- pacote (o robô e a rodada do pg_cron) não muda, e as duas versões nunca divergem.
--
-- A tela nova lê por get_entrevistas_enxutas_se_mudou. As funções de antes ficam para quem está com
-- o site aberto na versão anterior; saem numa migration seguinte. Não mudam: a montagem, a
-- permissão, o recorte por coordenação (na hora) e a marca da leitura.
--
-- Aplicar ANTES de publicar o site novo. Mudou FC_ENXUGAR_ENTREVISTAS? A coluna calculada não se
-- refaz sozinha: esvazie TA_PAINEL_ENTREVISTA na mesma migration.
--
-- Rollback: supabase/rollback/ (só depois de voltar o site). Ensaio: supabase/ensaios/.

begin;

set local lock_timeout = '5s';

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

commit;
