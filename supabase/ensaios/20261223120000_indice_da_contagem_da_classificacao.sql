-- ENSAIO de supabase/migrations/20261223120000_indice_da_contagem_da_classificacao.sql: roda o corpo e desfaz (rollback).
-- Mede os blocos lidos pela contagem antes e depois do índice (não depende de o banco estar
-- quente). O vacuum não roda em transação: o efeito dele só se mede depois de aplicar.
begin;

set local statement_timeout = '30s';

do $$
declare
  v_plano json;
begin
  execute 'explain (analyze, buffers, timing off, format json)
       select private."FC_NUMERO_EDITAL"(e.edital), sum(e.qt)::integer
         from (select a.edital, count(*) as qt from public."TB_ANALISE_CURRICULAR" a
                where a."CO_AREA" = ''saude-indigena'' and a.ativo group by a.edital) e group by 1' into v_plano;
  raise notice 'antes: % blocos; só pelo índice novo: %',
    (v_plano #>> '{0,Plan,Shared Hit Blocks}')::integer + (v_plano #>> '{0,Plan,Shared Read Blocks}')::integer,
    v_plano::text ~ 'Index Only Scan' and v_plano::text ~ 'IN_ANALISECURR_AREAEDITAL';
end;
$$;

-- 1. O corpo da migration (sem o begin/commit dela) --------------------------------------------
set local lock_timeout = '5s';

do $$
begin
  if md5((select p.prosrc from pg_proc p where p.oid = 'public.listar_editais_classificacao(text)'::regprocedure)) is distinct from '293f521d577fe3a6b3027717eff436c9' then
    raise exception 'listar_editais_classificacao mudou desde o retrato do banco: refaça a migration sobre o corpo atual.' using errcode = '55000';
  end if;
end;
$$;

create index "IN_ANALISECURR_AREAEDITAL" on public."TB_ANALISE_CURRICULAR" using btree ("CO_AREA", edital) where ativo;

comment on index public."IN_ANALISECURR_AREAEDITAL" is 'Análises ativas por área e texto do edital: a contagem de candidatos de listar_editais_classificacao sem abrir a tabela.';

alter table public."TB_ANALISE_CURRICULAR" set (autovacuum_vacuum_scale_factor = 0.02);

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
      -- Análises ativas da área contadas pelo texto do edital e só então numeradas: assim a conta
      -- cabe no índice IN_ANALISECURR_AREAEDITAL, sem abrir a tabela nos trechos já limpos pelo
      -- vacuum. Com o banco frio, o que pesa são os blocos lidos. Número nulo não casa no join.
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
do $$
declare
  v_plano json;
begin
  execute 'explain (analyze, buffers, timing off, format json)
       select private."FC_NUMERO_EDITAL"(e.edital), sum(e.qt)::integer
         from (select a.edital, count(*) as qt from public."TB_ANALISE_CURRICULAR" a
                where a."CO_AREA" = ''saude-indigena'' and a.ativo group by a.edital) e group by 1' into v_plano;
  raise notice 'depois: % blocos; só pelo índice novo: %',
    (v_plano #>> '{0,Plan,Shared Hit Blocks}')::integer + (v_plano #>> '{0,Plan,Shared Read Blocks}')::integer,
    v_plano::text ~ 'Index Only Scan' and v_plano::text ~ 'IN_ANALISECURR_AREAEDITAL';
end;
$$;

do $$
begin
  raise notice 'md5 da função: % (esperado 9f2f52f35ef14916708e568bdb974180); limpeza: %',
    (select md5(p.prosrc) from pg_proc p where p.oid = 'public.listar_editais_classificacao(text)'::regprocedure),
    (select c.reloptions from pg_class c where c.oid = 'public."TB_ANALISE_CURRICULAR"'::regclass);
end;
$$;

rollback;
