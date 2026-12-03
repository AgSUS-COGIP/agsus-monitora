/*
  ENSAIO de supabase/migrations/20261203120000_lista_de_aprovados_sem_remontar_na_leitura.sql: a guarda; a resposta de hoje de cada área (como um
  administrador global: a sessão montada aqui, sem id nem e-mail na saída); o corpo novo; a
  resposta nova; a conferência (as mesmas listas, dicionários, linhas e total) e o plano da
  leitura de Projetos. Com o pacote vencido, a resposta de hoje remonta e grava dentro desta
  transação, e tudo é desfeito no fim. Termina em rollback. Sem dado pessoal na saída.
*/

begin;

set local lock_timeout = '5s';
set local statement_timeout = '5min';

do $guarda$
begin
  if md5(replace((select prosrc from pg_proc where oid = to_regprocedure('public.listar_candidatos_aprovados_compacto(text, text)')), E'\r', ''))
       is distinct from '53c33a9aa243bc4980bb505cd409fc59' then
    raise exception 'listar_candidatos_aprovados_compacto mudou desde 03/12/2026: refaça a migration a partir do banco' using errcode = '55000';
  end if;
end
$guarda$;

select count(*) as sessao_montada from (
  select set_config('request.jwt.claims', json_build_object('sub', p.user_id, 'role', 'authenticated', 'email', p.email)::text, true),
         set_config('request.jwt.claim.sub', p.user_id::text, true)
    from public."TB_PERFIL_USUARIO" p
   where p.ativo and p.p_admin and p.user_id is not null
   order by p.created_at limit 1) x;

create temp table estado_antes on commit drop as
  select a."CO_AREA" as area, private."FC_CACHE_DESATUALIZADO"('APROVADOS', a."CO_AREA") as vencido
    from public."TB_AREA" a;

create temp table resposta_antes on commit drop as
  select a."CO_AREA" as area, public.listar_candidatos_aprovados_compacto(a."CO_AREA", null)::jsonb as r
    from public."TB_AREA" a;

create or replace function public.listar_candidatos_aprovados_compacto(p_area text DEFAULT NULL::text, p_versao text DEFAULT NULL::text) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    SET work_mem TO '64MB'
    SET jit TO 'off'
    AS $$
declare
  v_listas json;
  v_linhas json;
  v_area text;
  v_visiveis uuid[];
  v_versao text;
  v_cache private."TA_CANDIDATO_APROVADO_AREA";
  v_tem_cache boolean := false;
  v_sujo boolean;
  v_dicionarios json;
  v_total integer;
  v_gerado_em timestamptz := now();
begin
  if not (private.pode_recurso('aprovados',1)) then raise exception 'Sem permissão para este recurso' using errcode='42501'; end if;
  if private.papel_recurso('aprovados') = '' then
    raise exception 'Perfil sem acesso ao sistema';
  end if;

  -- Sem área: a resposta de antes (formato 1), para o front publicado até o deploy.
  if p_area is null then
    -- Dados da lista vão uma vez por lista (≈110), não repetidos em cada candidato.
    select coalesce(json_object_agg(l.id, json_build_array(
             l.edital_id, m.edital, m.unidade, l.ativo, l.arquivo_nome, l.importado_em
           )), '{}'::json)
      into v_listas
    from public."TB_LISTA_APROVADO" l
    join public."TB_MONITORAMENTO_INDIGENA" m on m.id::text = l.edital_id
    where l.vigente is true
      and not private."FC_EH_TREINAMENTO"(m."ST_TREINAMENTO")
      and m."CO_AREA" = any ((select private."FC_AREAS_USUARIO"())::text[])
        and ((select private."FC_EDITAIS_VISIVEIS"()) is null or m.id = any ((select private."FC_EDITAIS_VISIVEIS"())::uuid[]));

    select coalesce(json_agg(
             case when c.alterado_judicialmente then json_build_array(
               c.id, l.id, c.cargo, c.classificacao, c.nota, c.nome, c.modalidade,
               c.status, c.processo_sei, c.matricula, c.sub_judice, c.codigo_vaga,
               true, c.nota_original, c.modalidade_original, c.classificacao_original
             ) else json_build_array(
               c.id, l.id, c.cargo, c.classificacao, c.nota, c.nome, c.modalidade,
               c.status, c.processo_sei, c.matricula, c.sub_judice, c.codigo_vaga
             ) end
           order by m.edital, c.cargo, c.classificacao nulls last, c.nome), '[]'::json)
      into v_linhas
    from public."TB_LISTA_APROVADO" l
    join public."TB_MONITORAMENTO_INDIGENA" m on m.id::text = l.edital_id
    join public."TB_CANDIDATO_APROVADO" c on c.lista_id = l.id
    where l.vigente is true
      and not private."FC_EH_TREINAMENTO"(m."ST_TREINAMENTO")
      and m."CO_AREA" = any ((select private."FC_AREAS_USUARIO"())::text[])
        and ((select private."FC_EDITAIS_VISIVEIS"()) is null or m.id = any ((select private."FC_EDITAIS_VISIVEIS"())::uuid[]))
      and c.removido_em is null;

    return json_build_object(
      'colunas_da_lista', json_build_array(
        'edital_id', 'edital', 'unidade', 'lista_ativa', 'arquivo_nome', 'importado_em'
      ),
      'listas', v_listas,
      'colunas', json_build_array(
        'candidato_id', 'lista_id', 'cargo', 'classificacao', 'nota', 'nome',
        'modalidade', 'status', 'processo_sei', 'matricula', 'sub_judice',
        'codigo_vaga', 'alterado_judicialmente', 'nota_original',
        'modalidade_original', 'classificacao_original'
      ),
      'linhas', v_linhas,
      'total', json_array_length(v_linhas)
    );
  end if;

  -- Área válida e do usuário: 22023/42501 antes de qualquer leitura.
  v_area := lower(btrim(p_area));
  if not exists (select 1 from public."TB_AREA" a where a."CO_AREA" = v_area) then
    raise exception 'Área inválida: %', p_area using errcode = '22023';
  end if;
  if not (v_area = any ((select private."FC_AREAS_USUARIO"())::text[])) then
    raise exception 'Sem permissão para a lista de aprovados desta área' using errcode = '42501';
  end if;

  v_visiveis := private."FC_EDITAIS_VISIVEIS"();
  select * into v_cache from private."TA_CANDIDATO_APROVADO_AREA" c where c."CO_AREA" = v_area;
  v_tem_cache := found;
  v_sujo := private."FC_CACHE_DESATUALIZADO"('APROVADOS', v_area);

  -- Sem pacote nenhum (a 1ª vez da área), quem vê a área inteira monta e grava. Com o
  -- pacote vencido, não grava (20261203120000): a remontagem com gravação levava até 3,5 s
  -- na mão de quem abria a lista (Projetos, 03/12/2026), e quase toda abertura vinha depois
  -- de uma mudança. Monta na hora abaixo (como quem tem recorte) e a rodada agendada
  -- remonta o pacote; quem já recebeu essa versão recebe "inalterado" sem montar.
  if v_visiveis is null and not v_tem_cache
     and pg_try_advisory_xact_lock(hashtext('aprovados_area:' || v_area)::bigint) then
    perform public.atualizar_cache_aprovados(v_area);
    select * into v_cache from private."TA_CANDIDATO_APROVADO_AREA" c where c."CO_AREA" = v_area;
    v_tem_cache := found;
    v_sujo := private."FC_CACHE_DESATUALIZADO"('APROVADOS', v_area);
  end if;

  -- Versão: a do pacote; com mudança pendente, mais a contagem e a última marca
  -- (a cópia do navegador não vale); com recorte por coordenação, mais o recorte.
  v_versao := coalesce(v_cache."DS_VERSAO_DADOS", '0')
    || case when v_sujo then
         '+' || (select count(*)::text || '.' || max(t."CO_ALTERACAO_CACHE")::text
                   from private."TL_ALTERACAO_CACHE" t
                  where t."TP_CACHE" = 'APROVADOS' and t."CO_AREA" = v_area)
       else '' end
    || case when v_visiveis is null then ''
            else ':' || md5(array(select x from unnest(v_visiveis) x order by x)::text) end;

  if p_versao is not null and p_versao = v_versao then
    return json_build_object('formato', 2, 'area', v_area, 'versao', v_versao, 'inalterado', true);
  end if;

  if v_visiveis is null and v_tem_cache and not v_sujo then
    v_listas := v_cache."DS_LISTAS";
    v_dicionarios := v_cache."DS_DICIONARIOS";
    v_linhas := v_cache."DS_LINHAS";
    v_total := v_cache."QT_CANDIDATOS";
    v_gerado_em := v_cache."DT_GERACAO";
  else
    -- Com recorte, ou pacote ainda sem a mudança de agora: montada na hora.
    v_tem_cache := false;
    select m.p_listas, m.p_dicionarios, m.p_linhas, m.p_total
      into v_listas, v_dicionarios, v_linhas, v_total
      from private."FC_MONTAR_APROVADOS_AREA"(v_area, v_visiveis) m;
  end if;

  return json_build_object(
    'formato', 2,
    'area', v_area,
    'versao', v_versao,
    'inalterado', false,
    'cache', json_build_object('hit', v_tem_cache, 'gerado_em', v_gerado_em),
    'colunas_da_lista', json_build_array(
      'lista_id', 'edital_id', 'edital', 'unidade', 'lista_ativa', 'arquivo_nome', 'importado_em'
    ),
    'listas', v_listas,
    'colunas', json_build_array(
      'candidato_id', 'lista_id', 'cargo', 'classificacao', 'nota', 'nome',
      'modalidade', 'status', 'processo_sei', 'matricula', 'sub_judice',
      'codigo_vaga', 'alterado_judicialmente', 'nota_original',
      'modalidade_original', 'classificacao_original'
    ),
    'dicionarios', v_dicionarios,
    'linhas', v_linhas,
    'total', v_total
  );
end;
$$;

create temp table resposta_depois on commit drop as
  select a."CO_AREA" as area, public.listar_candidatos_aprovados_compacto(a."CO_AREA", null)::jsonb as r
    from public."TB_AREA" a;

do $confere$
declare
  v_diferentes text;
begin
  select string_agg(a.area, ', ' order by a.area) into v_diferentes
    from resposta_antes a join resposta_depois d using (area)
   where (a.r - 'versao' - 'cache') is distinct from (d.r - 'versao' - 'cache');
  if v_diferentes is not null then
    raise exception 'A resposta mudou em: %', v_diferentes;
  end if;
  raise notice 'Resposta igual nas % áreas (vencidas: %)',
    (select count(*) from resposta_antes),
    coalesce((select string_agg(area, ', ') from estado_antes where vencido), 'nenhuma');
end
$confere$;

-- A leitura de Projetos com o corpo novo (a última saída do SQL Editor).
explain (analyze) select public.listar_candidatos_aprovados_compacto('projetos', null);

rollback;
