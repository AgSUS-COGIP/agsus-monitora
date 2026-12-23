-- ENSAIO de supabase/migrations/20261223233000_datas_de_convocacao_pelo_indice.sql: roda o corpo e desfaz (rollback). Confere, em cada área e
-- para um administrador e uma pessoa com recorte por coordenação (se houver), que a resposta é
-- igual à de antes, que ela lê menos páginas e que os privilégios não mudaram. Só contagens e tempos.
begin;

set local statement_timeout = '20s';

set local lock_timeout = '5s';

create temporary table ensaio_acl on commit drop as
select p.proacl::text as acl, p.prosecdef as definer from pg_proc p
 where p.oid = 'public.listar_convocacoes_aprovados(text)'::regprocedure;

create function pg_temp.convocacoes() returns table (pessoa int, area text, linhas jsonb, ms numeric, paginas bigint)
  language plpgsql as $f$
declare
  v record;
  v_inicio timestamptz;
  v_plano json;
begin
  for v in
    select u.pessoa, u.user_id, u.email, a."CO_AREA" as area
      from ((select 1 as pessoa, p.user_id, p.email from public."TB_PERFIL_USUARIO" p
               join public."TB_GRUPO_ACESSO" g on g."CO_GRUPO_ACESSO" = p.perfil
              where g."ST_ADMIN_GLOBAL" and p.user_id is not null order by p.user_id limit 1)
            union all
            (select 2, p.user_id, p.email from public."TB_PERFIL_USUARIO" p
              where p."CO_COORDENACAO" is not null and p.user_id is not null order by p.user_id limit 1)) u
     cross join public."TB_AREA" a
     order by 1, 4
  loop
    perform set_config('request.jwt.claims', json_build_object('sub', v.user_id, 'email', v.email, 'role', 'authenticated')::text, true),
            set_config('request.jwt.claim.sub', v.user_id::text, true);
    pessoa := v.pessoa;
    area := v.area;
    v_inicio := clock_timestamp();
    begin
      select coalesce(jsonb_agg(x order by x ->> 'candidato_id'), '[]'::jsonb) into linhas
        from jsonb_array_elements(public.listar_convocacoes_aprovados(v.area)::jsonb) x;
    exception when insufficient_privilege then
      linhas := '"sem permissao"'::jsonb;
    end;
    ms := round(extract(epoch from clock_timestamp() - v_inicio)::numeric * 1000, 1);
    paginas := null;
    if jsonb_typeof(linhas) = 'array' then
      execute format('explain (analyze, buffers, format json) select public.listar_convocacoes_aprovados(%L)', v.area) into v_plano;
      paginas := (v_plano -> 0 -> 'Plan' ->> 'Shared Hit Blocks')::bigint + (v_plano -> 0 -> 'Plan' ->> 'Shared Read Blocks')::bigint;
    end if;
    return next;
  end loop;
end;
$f$;

create temporary table ensaio_antes on commit drop as select * from pg_temp.convocacoes();

-- O corpo da migration (sem o begin/commit dela) ---------------------------------------------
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

-- As conferências ------------------------------------------------------------------------------
create temporary table ensaio_depois on commit drop as select * from pg_temp.convocacoes();

do $$
begin
  if not exists (select 1 from ensaio_antes a where jsonb_typeof(a.linhas) = 'array') then
    raise exception 'ENSAIO: nenhuma leitura para comparar.';
  end if;
  if exists (select 1 from ensaio_antes a full join ensaio_depois d on d.pessoa = a.pessoa and d.area = a.area
              where a.linhas is distinct from d.linhas) then
    raise exception 'ENSAIO: a resposta mudou.';
  end if;
  if exists (select 1 from ensaio_acl e, pg_proc p
              where p.oid = 'public.listar_convocacoes_aprovados(text)'::regprocedure
                and (e.acl is distinct from p.proacl::text or e.definer is distinct from p.prosecdef)) then
    raise exception 'ENSAIO: os privilégios mudaram.';
  end if;
  if (select sum(d.paginas) from ensaio_depois d) >= (select sum(a.paginas) from ensaio_antes a) then
    raise exception 'ENSAIO: a leitura não ficou menor (% páginas, antes %).',
      (select sum(d.paginas) from ensaio_depois d), (select sum(a.paginas) from ensaio_antes a);
  end if;
  raise notice 'ENSAIO ok: %', (
    select json_agg(json_build_object('pessoa', a.pessoa, 'area', a.area,
             'linhas', case when jsonb_typeof(a.linhas) = 'array' then jsonb_array_length(a.linhas) end,
             'ms_antes', a.ms, 'ms_depois', d.ms, 'paginas_antes', a.paginas, 'paginas_depois', d.paginas) order by a.pessoa, a.area)
      from ensaio_antes a join ensaio_depois d on d.pessoa = a.pessoa and d.area = a.area);
end;
$$;

rollback;
