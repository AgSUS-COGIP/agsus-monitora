-- ENSAIO de supabase/migrations/20261215180000_selecao_sem_editais_invalidos.sql: roda o corpo e desfaz (rollback). Mostra, por área,
-- quantas vagas saem do Painel da Seleção e quantos aprovados e contratados deixam de contar
-- (só contagens), e confere que a função segue com os mesmos privilégios, SECURITY DEFINER, o
-- comentário novo e TB_MONITORAMENTO_INDIGENA entre as fontes da marca (selecao_area).
begin;

set local statement_timeout = '60s';

set local lock_timeout = '5s';

-- 0. O impacto, antes ------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    with inval as (
      select m.id, m."CO_AREA" as area
        from public."TB_MONITORAMENTO_INDIGENA" m
       where not (m.ativo
                and not private."FC_EH_TREINAMENTO"(m."ST_TREINAMENTO")
                and coalesce(nullif(btrim(m.status_override), ''), m.status, '') !~* 'cancel')
    ),
    vagas as (
      select s."CO_AREA" as area, count(*) as qt, count(distinct s."CO_MONITORAMENTO") as editais,
             sum(coalesce(s."QT_INSCRITO", 0)) as inscritos
        from public."TB_SELECAO_VAGA" s
        join inval i on i.id = s."CO_MONITORAMENTO"
       where s."ST_REGISTRO_ATIVO" = 'S'
       group by 1
    ),
    cand as (
      select s_area.area,
             count(*) filter (where c.status is distinct from 'Contratado em outra lista') as aprovados,
             count(*) filter (where c.status in ('Contratado', 'Migração')) as contratados
        from (select distinct s."CO_AREA" as area, s."CO_MONITORAMENTO" as edital
                from public."TB_SELECAO_VAGA" s join inval i on i.id = s."CO_MONITORAMENTO"
               where s."ST_REGISTRO_ATIVO" = 'S') s_area
        join public."TB_LISTA_APROVADO" l on l.edital_id = s_area.edital::text and l.vigente is true
        join public."TB_CANDIDATO_APROVADO" c on c.lista_id = l.id and c.removido_em is null
       group by 1
    )
    select v.area, v.qt, v.editais, v.inscritos, coalesce(c.aprovados, 0) as aprovados,
           coalesce(c.contratados, 0) as contratados
      from vagas v left join cand c on c.area = v.area
     order by 1
  loop
    raise notice 'Sai da Seleção em %: % vaga(s) de % edital(is), % inscritos, até % aprovados e % contratados (antes de tirar quem está em outra lista).',
      r.area, r.qt, r.editais, r.inscritos, r.aprovados, r.contratados;
  end loop;
end;
$$;

create temporary table ensaio_acl on commit drop as
select p.proacl::text as acl, p.prosecdef as definer
  from pg_proc p where p.oid = 'public.get_selecao_da_area(text)'::regprocedure;

-- 1. O corpo da migration (sem o begin/commit dela) --------------------------------------------
do $$
begin
  -- md5 do corpo do retrato de 15/12/2026 (supabase/esquema-atual.sql).
  if md5((select p.prosrc from pg_proc p
           where p.oid = 'public.get_selecao_da_area(text)'::regprocedure))
     <> 'df9ab86d77f3620ec6ef2888bcb973d7' then
    raise exception 'get_selecao_da_area mudou desde o retrato de 15/12/2026: refaça a migration sobre o corpo atual.'
      using errcode = '55000';
  end if;
end;
$$;

create or replace function public.get_selecao_da_area(p_area text) RETURNS json
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  v_editais uuid[];
begin
  if not exists (select 1 from public."TB_AREA" a where a."CO_AREA" = p_area) then
    raise exception 'Área inválida' using errcode = '22023';
  end if;
  if not private.pode_recurso('selecao', 1) then
    raise exception 'Sem permissão para Seleção' using errcode = '42501';
  end if;
  if not private."FC_PODE_AREA"(p_area) then
    raise exception 'Sem acesso a esta área' using errcode = '42501';
  end if;
  v_editais := (select private."FC_EDITAIS_VISIVEIS"())::uuid[];

  return (
    /*
      Edital desativado, cancelado ou de treinamento sai do painel (20261215180000): as vagas,
      os inscritos, os aprovados e os contratados dele. Antes, a Seleção somava esses editais e
      os números não batiam com a Visão geral, os Relatórios e a Lista de aprovados. A lista
      vencida (inativa pela validade) continua contando: o painel mostra os editais concluídos.
      Vaga sem edital ligado fica, como antes.
    */
    with s as (
      select s.*, private."FC_NUMERO_EDITAL"(s."DS_EDITAL") as numero
        from public."TB_SELECAO_VAGA" s
        left join public."TB_MONITORAMENTO_INDIGENA" m on m.id = s."CO_MONITORAMENTO"
       where s."CO_AREA" = p_area and s."ST_REGISTRO_ATIVO" = 'S'
         and (v_editais is null or s."CO_MONITORAMENTO" = any (v_editais))
         and (m.id is null
              or (m.ativo
                  and not private."FC_EH_TREINAMENTO"(m."ST_TREINAMENTO")
                  and coalesce(nullif(btrim(m.status_override), ''), m.status, '') !~* 'cancel'))
    ),
    -- Convocados: a entrevista vigente de cada pessoa (FC_ENTREVISTAS_VIGENTES) por edital e vaga.
    convocados as (
      select private."FC_NUMERO_EDITAL"(e."DS_EDITAL") as numero, e."CO_VAGA" as vaga, count(*)::integer as qt
        from public."TB_ENTREVISTA" e
       where e."CO_AREA" = p_area and e."ST_ATIVO" = 'S'
         and e."CO_ENTREVISTA" in (select v from private."FC_ENTREVISTAS_VIGENTES"(p_area) v)
       group by 1, 2
    ),
    editais_com_entrevista as (
      select distinct c.numero from convocados c where c.numero is not null
    ),
    -- Lista de aprovados vigente dos editais ligados.
    listas as (
      select l.id, l.edital_id
        from public."TB_LISTA_APROVADO" l
       where l.vigente is true
         and l.edital_id in (select s."CO_MONITORAMENTO"::text from s where s."CO_MONITORAMENTO" is not null)
    ),
    /*
      Os candidatos vivos das listas, numa passada só (20261202120000): antes eram duas
      varreduras, com private."FC_EM_OUTRA_LISTA" (função com SET, nunca expandida) até duas
      vezes por candidato em cada uma (429 ms para 13.887 candidatos da Saúde Indígena). A regra
      é a da função: a contratação decidida para a própria linha diz se ela foi contratada pela
      outra lista; sem decisão para ela, vale a da linha anterior (CO_CANDIDATO_ANTERIOR). As
      duas junções são pela chave de TB_CONTRATACAO_APROVADO (uma linha no máximo cada), e
      TP_SITUACAO é obrigatório.
    */
    cand as materialized (
      select l.edital_id, c.codigo_vaga, c.status,
             coalesce(x1."TP_SITUACAO" = 'OUTRA_LISTA', x2."TP_SITUACAO" = 'OUTRA_LISTA', false) as em_outra_lista
        from listas l
        join public."TB_CANDIDATO_APROVADO" c on c.lista_id = l.id and c.removido_em is null
        left join public."TB_CONTRATACAO_APROVADO" x1 on x1."CO_CANDIDATO_APROVADO" = c.id
        left join public."TB_CONTRATACAO_APROVADO" x2 on x2."CO_CANDIDATO_APROVADO" = c."CO_CANDIDATO_ANTERIOR"
    ),
    aprovados as (
      select k.edital_id, regexp_replace(coalesce(k.codigo_vaga, ''), '[^0-9]', '', 'g') as vaga,
             -- Quem foi contratado pela outra linha do edital (ampla x cota) é a mesma pessoa:
             -- conta uma vez, como já não conta nos contratados (20261110203000).
             (count(*) filter (where k.status is distinct from 'Contratado em outra lista'
                                 and not k.em_outra_lista))::integer as total,
             (count(*) filter (where k.status in ('Contratado', 'Migração') and not k.em_outra_lista))::integer as contratados
        from cand k
       group by 1, 2
    ),
    -- Outras bancas (CESPE, FGV…): sem código numérico, o "id da vaga" da lista é
    -- o nome do cargo. Chave: o texto sem acento, caixa nem pontuação. Só dos editais com
    -- vaga sem código, os únicos que o usam (a junção abaixo é por edital e por vaga sem código).
    aprovados_por_cargo as (
      select k.edital_id,
             btrim(regexp_replace(private."FC_TEXTO_BUSCA_RECURSO"(k.codigo_vaga), '[^a-z0-9]+', ' ', 'g')) as cargo,
             -- Quem foi contratado pela outra linha do edital (ampla x cota) é a mesma pessoa:
             -- conta uma vez, como já não conta nos contratados (20261110203000).
             (count(*) filter (where k.status is distinct from 'Contratado em outra lista'
                                 and not k.em_outra_lista))::integer as total,
             (count(*) filter (where k.status in ('Contratado', 'Migração') and not k.em_outra_lista))::integer as contratados
        from cand k
       where k.edital_id in (select s."CO_MONITORAMENTO"::text from s where s."CO_VAGA" is null)
       group by 1, 2
    ),
    linhas as (
      select s.*,
             m.edital as edital_cadastrado,
             (s.numero is not null and s.numero in (select x.numero from editais_com_entrevista x)) as usa_entrevistas,
             cv.qt as qt_convocado_entrevistas,
             -- IN com hash, no lugar do exists correlacionado (uma busca nas listas por vaga).
             coalesce(s."CO_MONITORAMENTO"::text in (select l.edital_id from listas l), false) as tem_lista,
             coalesce(ap.total, apc.total) as qt_aprovado,
             coalesce(ap.contratados, apc.contratados) as qt_contratado
        from s
        left join public."TB_MONITORAMENTO_INDIGENA" m on m.id = s."CO_MONITORAMENTO"
        left join convocados cv on cv.numero = s.numero and cv.vaga = s."CO_VAGA"
        -- A 2ª vaga de mesmo código (chave com #2…) não recebe de novo os mesmos aprovados (20261022200000).
        left join aprovados ap
          on ap.edital_id = s."CO_MONITORAMENTO"::text and ap.vaga = s."CO_VAGA"
         and s."DS_CHAVE_ORIGEM" !~ '#[0-9]+$'
        -- Vaga sem código (outra banca): pelo nome do cargo; a 2ª vaga de mesmo nome
        -- (chave com #2…) não recebe de novo os mesmos aprovados.
        left join aprovados_por_cargo apc
          on s."CO_VAGA" is null
         and s."DS_CHAVE_ORIGEM" !~ '#[0-9]+$'
         and apc.edital_id = s."CO_MONITORAMENTO"::text
         and apc.cargo = btrim(regexp_replace(private."FC_TEXTO_BUSCA_RECURSO"(s."DS_VAGA_PLANILHA"), '[^a-z0-9]+', ' ', 'g'))
    )
    select json_build_object(
      'schema_version', 1,
      'area', p_area,
      'gerado_em', now(),
      'ultima_carga', (
        select json_build_object('em', t."DT_FIM", 'linhas', t."QT_LINHA", 'sem_edital', t."QT_SEM_EDITAL")
          from public."TL_SYNC_SELECAO" t
         where t."TP_SITUACAO" = 'CONCLUIDA'
         order by t."DT_FIM" desc limit 1
      ),
      'vagas', (
        select coalesce(json_agg(json_build_object(
            'id', l."CO_SELECAO_VAGA",
            'edital_id', l."CO_MONITORAMENTO",
            'edital', coalesce(l.edital_cadastrado, l."DS_EDITAL"),
            'edital_planilha', l."DS_EDITAL",
            'unidade', l."NO_UNIDADE",
            'vaga', l."CO_VAGA",
            'vaga_planilha', l."DS_VAGA_PLANILHA",
            'cargo', l."NO_CARGO",
            'inscritos', l."QT_INSCRITO",
            'aptos', l."QT_APTO_ANALISE",
            'cancelados', l."QT_CANCELADO",
            'reprovados_questionario', l."QT_REPROVADO_QUESTIONARIO",
            'eliminados_nota', l."QT_ELIMINADO_NOTA",
            'reprovados_analise', l."QT_REPROVADO_ANALISE",
            'triados', l."QT_TRIADO",
            'total_eliminados', l."QT_TOTAL_ELIMINADO",
            'observacao', l."DS_OBSERVACAO",
            'convocados', case when l.usa_entrevistas then coalesce(l.qt_convocado_entrevistas, 0)
                               else l."QT_CONVOCADO_PLANILHA" end,
            'origem_convocados', case when l.usa_entrevistas then 'entrevistas' else 'planilha' end,
            'aprovados', case when l.tem_lista then coalesce(l.qt_aprovado, 0) end,
            'contratados', case when l.tem_lista then coalesce(l.qt_contratado, 0) end,
            'nao_contratados', case when l.tem_lista then coalesce(l.qt_aprovado, 0) - coalesce(l.qt_contratado, 0) end
          ) order by coalesce(l.edital_cadastrado, l."DS_EDITAL"), l."NO_UNIDADE", l."NO_CARGO", l."CO_VAGA"), '[]'::json)
          from linhas l
      )
    )
  );
end;
$_$;

comment on function public.get_selecao_da_area(text) is
  'Leitura da aba Seleção de uma área (json): o funil de cada vaga (aba Resultado da Auditoria), os convocados (entrevistas vigentes, FC_ENTREVISTAS_VIGENTES, quando o edital tem entrevista; senão o V da planilha) e aprovados/contratados/não contratados da lista vigente (a 2ª vaga de mesmo código ou cargo não repete os aprovados; quem foi contratado pela outra linha do edital conta uma vez nos aprovados, 20261110203000). Exige selecao >= leitor, a área e o recorte da coordenação. Sem os editais desativados, cancelados e de treinamento (vagas, inscritos, aprovados e contratados); a lista vencida continua contando (20261215180000).';

delete from private."TD_COLUNA_SEM_MARCA"
 where "NO_FONTE" = 'public.TB_MONITORAMENTO_INDIGENA'
   and "NO_COLUNA" in ('ativo', 'status', 'status_override', 'ST_TREINAMENTO');

select private."FC_ATUALIZAR_FONTES_DAS_LEITURAS"();

-- 2. Conferências -------------------------------------------------------------------------------
do $$
begin
  if (select p.proacl::text from pg_proc p where p.oid = 'public.get_selecao_da_area(text)'::regprocedure)
     is distinct from (select acl from ensaio_acl)
     or not (select p.prosecdef from pg_proc p where p.oid = 'public.get_selecao_da_area(text)'::regprocedure) then
    raise exception 'Os privilégios ou o SECURITY DEFINER de get_selecao_da_area mudaram.';
  end if;
  if pg_get_functiondef('public.get_selecao_da_area(text)'::regprocedure) not like '%FC_EH_TREINAMENTO%' then
    raise exception 'A função não foi trocada.';
  end if;
  if obj_description('public.get_selecao_da_area(text)'::regprocedure, 'pg_proc') not like '%20261215180000%' then
    raise exception 'O comentário não foi trocado.';
  end if;
  if not exists (
    select 1 from private."TD_FONTE_DA_LEITURA" f
     where f."NO_LEITURA" = 'selecao_area' and f."NO_FONTE" = 'public.TB_MONITORAMENTO_INDIGENA'
  ) then
    raise exception 'TB_MONITORAMENTO_INDIGENA não está entre as fontes da marca da Seleção.';
  end if;
  raise notice 'Ensaio ok: função trocada, privilégios e SECURITY DEFINER iguais, comentário novo, % fonte(s) na marca da Seleção.',
    (select count(*) from private."TD_FONTE_DA_LEITURA" f where f."NO_LEITURA" = 'selecao_area');
end;
$$;

rollback;
