/*
  LISTA DE APROVADOS SEM REMONTAR NA LEITURA (03/12/2026)

  POR QUE
  abrir_lista_aprovados (a Lista de aprovados) tem média de 1,2 s e pior caso de 17,6 s
  (pg_stat_statements, 614 chamadas desde 16/11/2026). Com o pacote da área em dia, abre em 42
  a 166 ms (1ª leitura de Projetos, fria: 992 ms). O tempo alto vem de quem abre a lista com o
  pacote vencido: listar_candidatos_aprovados_compacto remonta e grava o pacote na hora
  (atualizar_cache_aprovados: apagar as marcas, montar, gravar ~0,9 MB) antes de responder.
  NU_DURACAO_MS dessa remontagem: Projetos 3.497 ms e SEDE 1.864 ms (03/12/2026), contra 140 a
  518 ms da montagem sozinha. E quase toda abertura vem depois de uma mudança: ~40 mudanças de
  candidato por dia (TL_ALTERACAO_CACHE) para ~36 aberturas por dia.
  (docs/_arquivo/consultas-lentas-2026-11-26.md)

  O QUE MUDA
    - listar_candidatos_aprovados_compacto: com o pacote vencido, não remonta nem grava; monta a
      resposta na hora (FC_MONTAR_APROVADOS_AREA, o caminho de quem tem recorte de
      coordenação e de quando a gravação falha). A versão já é "pacote + marcas", comparada antes
      da montagem: quem já recebeu essa versão recebe "inalterado" sem montar. Sem pacote nenhum
      (a 1ª vez da área), continua montando e gravando.
    - A remontagem gravada fica com a rodada agendada (agsus_aprovados_cache_por_area) e com o
      "Sincronizar"/importação, que chamam atualizar_cache_aprovados.
    - A resposta é a mesma (listas, dicionários, linhas, total); muda só "cache.hit" (falso com o
      pacote vencido) e a versão segue a regra que já existia para o pacote vencido. Assinatura,
      permissões e comentário: sem mudança.

  GUARDA: o corpo de listar_candidatos_aprovados_compacto é o do retrato de 03/12/2026 (md5 do
  prosrc sem \r).
  Ensaio: supabase/ensaios/20261203120000_lista_de_aprovados_sem_remontar_na_leitura.sql
  Rollback: supabase/rollback/20261203120000_lista_de_aprovados_sem_remontar_na_leitura.sql
  Teste: tests/repositorio-e-banco.test.ts (bloco lista-de-aprovados-sem-remontar-na-leitura)
*/

begin;

set local lock_timeout = '5s';

do $guarda$
begin
  if md5(replace((select prosrc from pg_proc where oid = to_regprocedure('public.listar_candidatos_aprovados_compacto(text, text)')), E'\r', ''))
       is distinct from '53c33a9aa243bc4980bb505cd409fc59' then
    raise exception 'listar_candidatos_aprovados_compacto mudou desde 03/12/2026: refaça a migration a partir do banco' using errcode = '55000';
  end if;
end
$guarda$;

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

commit;
