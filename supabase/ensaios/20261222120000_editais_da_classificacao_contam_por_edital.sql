-- ENSAIO de supabase/migrations/20261222120000_editais_da_classificacao_contam_por_edital.sql: roda o corpo e desfaz (rollback).
-- A função pede permissão de quem chama; o ensaio compara, então, a parte que muda (o CTE an, a
-- contagem de análises por número de edital) do jeito antigo e do novo, em todas as áreas, e mede
-- os dois. Só números de edital e contagens, sem nomes.
begin;

set local statement_timeout = '120s';

create temporary table ensaio_acl on commit drop as
select p.proacl::text as acl, p.provolatile as volatil, p.proconfig::text as config, p.prosecdef as definer
  from pg_proc p where p.oid = 'public.listar_editais_classificacao(text)'::regprocedure;

-- 1. O corpo da migration (sem o begin/commit dela) --------------------------------------------

set local lock_timeout = '5s';

do $$
begin
  if md5((select p.prosrc from pg_proc p where p.oid = 'public.listar_editais_classificacao(text)'::regprocedure)) is distinct from '16f2a6db06a0ca2279fd324a34491056' then
    raise exception 'listar_editais_classificacao mudou desde o retrato do banco: refaça a migration sobre o corpo atual.' using errcode = '55000';
  end if;
end;
$$;

CREATE OR REPLACE FUNCTION public.listar_editais_classificacao(p_area text) RETURNS json
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_editais uuid[];
begin
  if not exists (select 1 from public."TB_AREA" a where a."CO_AREA" = p_area) then
    raise exception 'Área inválida' using errcode = '22023';
  end if;
  if not private.pode_recurso('classificacao', 1) then
    raise exception 'Sem permissão para Classificação' using errcode = '42501';
  end if;
  if not private."FC_PODE_AREA"(p_area) then
    raise exception 'Sem acesso a esta área' using errcode = '42501';
  end if;
  v_editais := (select private."FC_EDITAIS_VISIVEIS"())::uuid[];

  return json_build_object(
    'area', p_area,
    'pode_editar', private.pode_recurso('classificacao', 2),
    'editais', (
      with m as (
        select m.id, m.edital, m.unidade, m.ativo, private."FC_NUMERO_EDITAL"(m.edital) as numero,
               private."FC_EH_TREINAMENTO"(m."ST_TREINAMENTO") as treinamento,
               coalesce(m.status, '') in ('Concluído', 'Cancelado') as encerrado
          from public."TB_MONITORAMENTO_INDIGENA" m
         where m."CO_AREA" = p_area and (v_editais is null or m.id = any (v_editais))
      ),
      -- Análises ativas da área contadas por edital (o texto, como está na análise) e só então
      -- numeradas: FC_NUMERO_EDITAL roda uma vez por edital distinto (~30), não por análise
      -- (2,1 s em 26/11/2026) nem por número do CTE m (uma busca no índice por número: 2,6 s em
      -- 22/12/2026, com 112 números; assim, 11 ms). Número nulo não casa no join, como antes.
      an as (
        select private."FC_NUMERO_EDITAL"(e.edital) as numero, sum(e.qt)::integer as qt
          from (select a.edital, count(*) as qt
                  from public."TB_ANALISE_CURRICULAR" a
                 where a."CO_AREA" = p_area and a.ativo
                 group by a.edital) e
         group by 1
      ),
      ul as (
        select distinct on (l."CO_MONITORAMENTO") l."CO_MONITORAMENTO" as id,
               json_build_object('tipo', l."TP_LISTA", 'em', l."DT_GERACAO", 'publicada', l."ST_PUBLICADA" = 'S') as lista
          from public."TB_LISTA_CLASSIFICACAO" l
         where l."CO_MONITORAMENTO" in (select m.id from m)
         order by l."CO_MONITORAMENTO", l."DT_GERACAO" desc
      )
      select coalesce(json_agg(json_build_object(
               'id', m.id, 'edital', m.edital, 'unidade', m.unidade, 'ativo', m.ativo,
               'treinamento', m.treinamento,
               'candidatos', coalesce(an.qt, 0),
               'versao_regra', r."NU_VERSAO_VIGENTE",
               'nome_regra', h."NO_VERSAO",
               'ultima_lista', ul.lista)
             order by m.ativo desc, m.treinamento, m.encerrado, m.edital), '[]'::json)
        from m
        left join an on an.numero = m.numero
        left join ul on ul.id = m.id
        left join public."TB_REGRA_CLASSIFICACAO" r on r."CO_MONITORAMENTO" = m.id
        left join public."TH_REGRA_CLASSIFICACAO" h
          on h."CO_REGRA_CLASSIFICACAO" = r."CO_REGRA_CLASSIFICACAO" and h."NU_VERSAO" = r."NU_VERSAO_VIGENTE"
       where coalesce(an.qt, 0) > 0 or ul.id is not null
    )
  );
end;
$$;

-- 2. Conferência ---------------------------------------------------------------------------------
create temporary table ensaio_m on commit drop as
select m."CO_AREA" as area, private."FC_NUMERO_EDITAL"(m.edital) as numero
  from public."TB_MONITORAMENTO_INDIGENA" m;

do $$
declare
  v_md5 text;
  v_iguais boolean;
  v_t0 timestamptz;
  v_antigo_ms numeric;
  v_novo_ms numeric;
  v_dif integer;
  v_pares integer;
begin
  select md5(p.prosrc),
         (p.proacl::text, p.provolatile, p.proconfig::text, p.prosecdef)
           is not distinct from (select (a.acl, a.volatil, a.config, a.definer) from ensaio_acl a)
    into v_md5, v_iguais
    from pg_proc p where p.oid = 'public.listar_editais_classificacao(text)'::regprocedure;
  raise notice 'md5 depois: % (esperado 293f521d577fe3a6b3027717eff436c9); privilégios iguais: %', v_md5, v_iguais;

  v_t0 := clock_timestamp();
  create temporary table ensaio_antigo on commit drop as
  select n.area, n.numero,
         (select count(*)::integer from public."TB_ANALISE_CURRICULAR" a
           where a."CO_AREA" = n.area and a.ativo and private."FC_NUMERO_EDITAL"(a.edital) = n.numero) as qt
    from (select distinct area, numero from ensaio_m where numero is not null) n;
  v_antigo_ms := extract(epoch from clock_timestamp() - v_t0) * 1000;

  v_t0 := clock_timestamp();
  create temporary table ensaio_novo on commit drop as
  select x.area, x.numero, x.qt
    from (select e.area, private."FC_NUMERO_EDITAL"(e.edital) as numero, sum(e.qt)::integer as qt
            from (select a."CO_AREA" as area, a.edital, count(*) as qt
                    from public."TB_ANALISE_CURRICULAR" a
                   where a.ativo and a."CO_AREA" in (select distinct area from ensaio_m)
                   group by 1, 2) e
           group by 1, 2) x;
  v_novo_ms := extract(epoch from clock_timestamp() - v_t0) * 1000;

  -- Como no join da função: o número do edital (m) com a contagem, 0 quando não há linha.
  select count(*) into v_pares from (select distinct area, numero from ensaio_m where numero is not null) n;
  select count(*) into v_dif
    from (select distinct area, numero from ensaio_m where numero is not null) n
    left join ensaio_antigo o using (area, numero)
    left join ensaio_novo w using (area, numero)
   where coalesce(o.qt, 0) <> coalesce(w.qt, 0);
  raise notice 'números de edital comparados: %; contagens diferentes: % (esperado 0)', v_pares, v_dif;
  raise notice 'tempo, todas as áreas: antigo % ms, novo % ms', round(v_antigo_ms), round(v_novo_ms);
end;
$$;

rollback;
