-- Lista de aprovados: abre sem ler a tabela inteira de candidatos (23/12/2026).
--
-- abrir_lista_aprovados levava 1,1 s em média no banco (1.358 aberturas; a pior, 19,7 s). Medido
-- em 23/12 por partes: aquecida, 45 ms; na primeira leitura depois de um tempo parado, só as datas
-- de convocação levaram 1,2 s. A consulta pedia "tem data ou tem carta" num "or", e o banco lia os
-- 58.576 candidatos para achar 47, sem nunca usar o índice da data.
--
-- 1. listar_convocacoes_aprovados procura as datas e as cartas em separado e junta. Mesma resposta,
--    mesma permissão, mesmo recorte: na Saúde Indígena, de 7,9 mil páginas para menos de 500.
-- 2. A limpeza automática da tabela passa a rodar com 2% de linhas mudadas, não 20%: sem ela, a
--    contagem de candidatos por lista, que é só de índice, também abre a tabela. É o mesmo ajuste
--    de TB_ANALISE_CURRICULAR (20261223120000).
--
-- Rollback: supabase/rollback/. Ensaio: supabase/ensaios/.

begin;

set local lock_timeout = '5s';

do $$
begin
  if md5((select p.prosrc from pg_proc p
           where p.oid = 'public.listar_convocacoes_aprovados(text)'::regprocedure))
     <> 'c5a51224576ded02e976e2cc3f9c1a33' then
    raise exception 'listar_convocacoes_aprovados mudou desde o retrato de 23/12/2026: refaça sobre o corpo atual.'
      using errcode = '55000';
  end if;
end;
$$;

-- 1. As datas e as cartas, cada uma pelo seu índice --------------------------------------------
create or replace function public.listar_convocacoes_aprovados(p_area text) RETURNS json
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_area text := lower(btrim(coalesce(p_area, '')));
begin
  if not private.pode_recurso('aprovados', 1) then
    raise exception 'Sem permissão para este recurso' using errcode = '42501';
  end if;
  if not exists (select 1 from public."TB_AREA" a where a."CO_AREA" = v_area) then
    raise exception 'Área inválida: %', p_area using errcode = '22023';
  end if;
  if not (v_area = any ((select private."FC_AREAS_USUARIO"())::text[])) then
    raise exception 'Sem permissão para a lista de aprovados desta área' using errcode = '42501';
  end if;

  return coalesce((
    with recursive herdeiros(origem, atual, nivel) as (
      select distinct r."CO_CANDIDATO_APROVADO", r."CO_CANDIDATO_APROVADO", 0
        from public."RL_CARTA_CANDIDATO" r
      union all
      select h.origem, c.id, h.nivel + 1
        from herdeiros h
        join public."TB_CANDIDATO_APROVADO" c on c."CO_CANDIDATO_ANTERIOR" = h.atual
       where h.nivel < 50
    ),
    cartas as (
      select h.atual as candidato, count(distinct r."CO_CARTA_CONVOCACAO") as qt, max(e."DT_EMISSAO") as ultima
        from herdeiros h
        join public."RL_CARTA_CANDIDATO" r on r."CO_CANDIDATO_APROVADO" = h.origem
        join public."TH_CARTA_CONVOCACAO" e on e."CO_CARTA_CONVOCACAO" = r."CO_CARTA_CONVOCACAO"
       group by h.atual
    ),
    -- Data OU carta em duas buscas: juntas num só "or", o banco lia a tabela inteira de candidatos
    -- e nunca usava IN_CANDAPROVADO_DTCONVOCACAO. Cada pessoa é buscada pela chave, uma vez só
    -- (lateral e materialized): solta, a junção com as listas voltava a percorrer os candidatos
    -- de todas as listas da área (20261223233000).
    chamados as materialized (
      select c.id, c.lista_id, c."DT_CONVOCACAO"
        from (select x.id from public."TB_CANDIDATO_APROVADO" x where x."DT_CONVOCACAO" is not null
              union
              select k.candidato from cartas k) h
       cross join lateral (
         select y.id, y.lista_id, y."DT_CONVOCACAO", y.removido_em
           from public."TB_CANDIDATO_APROVADO" y where y.id = h.id limit 1) c
       where c.removido_em is null
    ),
    vivos as (
      select c.id, c."DT_CONVOCACAO"
        from chamados c
        join public."TB_LISTA_APROVADO" l on l.id = c.lista_id and l.vigente is true
        join public."TB_MONITORAMENTO_INDIGENA" m on m.id::text = l.edital_id
       where m."CO_AREA" = v_area
         and ((select private."FC_EDITAIS_VISIVEIS"()) is null
              or m.id = any ((select private."FC_EDITAIS_VISIVEIS"())::uuid[]))
    )
    select json_agg(json_build_object(
             'candidato_id', v.id, 'data_convocacao', v."DT_CONVOCACAO",
             'cartas', coalesce(k.qt, 0), 'ultima_carta', k.ultima))
      from vivos v
      left join cartas k on k.candidato = v.id
  ), '[]'::json);
end;
$$;

comment on function public.listar_convocacoes_aprovados(text) is
  'Os candidatos das listas vigentes da área com data da convocação ou carta emitida (também nas listas anteriores): candidato_id, data_convocacao, quantas cartas e a última emissão. Aprovados >= leitor, a área do usuário e o recorte da coordenação. Data e carta em duas buscas, para usar IN_CANDAPROVADO_DTCONVOCACAO (20261223233000).';

-- 2. A limpeza automática mais cedo --------------------------------------------------------------
-- Não reescreve a tabela nem trava leitura ou gravação; o autovacuum passa sozinho em minutos.
alter table public."TB_CANDIDATO_APROVADO" set (autovacuum_vacuum_scale_factor = 0.02);

commit;
