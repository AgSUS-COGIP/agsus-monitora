-- ENSAIO de supabase/migrations/20261217230000_pacote_das_analises_so_o_que_mudou.sql: roda o corpo e desfaz (rollback).
-- Com o pacote guardado da Saúde Indígena: o md5 certo grava sem mexer nas linhas, o errado não grava
-- nada e diz o que falta, o pacote inteiro continua aceito e os privilégios não mudam. Só contagens e
-- tempos, sem nomes. A leitura usa um instante à frente do pacote guardado, só dentro do ensaio.
begin;

set local statement_timeout = '120s';

create temporary table ensaio_acl on commit drop as
select p.oid, p.proacl::text as acl, p.prosecdef as definer, p.proconfig::text as config
  from pg_proc p where p.oid = 'public.paineis_gravar_pacote(text,text,timestamp with time zone,bigint[],json,text)'::regprocedure;

create temporary table ensaio_antes on commit drop as
select c."TP_ESCOPO" as escopo, md5(c."DS_LINHAS"::text) as linhas, c."QT_LINHAS" as qt, c."DT_GERACAO" as geracao
  from private."TA_PAINEL_ANALISE" c where c."CO_AREA" = 'saude-indigena';

-- 1. O corpo da migration (sem o begin/commit dela) --------------------------------------------
set local lock_timeout = '5s';

do $$
begin
  if md5((select p.prosrc from pg_proc p where p.oid = 'public.paineis_gravar_pacote(text,text,timestamp with time zone,bigint[],json,text)'::regprocedure)) is distinct from '8e99ce94eaac2dc1fc3c568c8e787901' then
    raise exception 'paineis_gravar_pacote mudou desde o retrato do banco: refaça a migration sobre o corpo atual.' using errcode = '55000';
  end if;
end;
$$;

CREATE OR REPLACE FUNCTION public.paineis_gravar_pacote(p_cache text, p_area text, p_lido_em timestamp with time zone, p_marcas bigint[], p_pacote json, p_execucao text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    SET lock_timeout TO '5s'
    SET work_mem TO '16MB'
    AS $_$
declare
  v_cache text := upper(btrim(coalesce(p_cache, '')));
  v_area text := lower(btrim(coalesce(p_area, '')));
  v_versao text := (extract(epoch from p_lido_em) * 1000000)::bigint::text;
  v_ms integer := greatest(0, (extract(epoch from clock_timestamp() - p_lido_em) * 1000)::integer);
  v_escopo text;
  v_parte json;
  v_md5 text;
  v_faltam text[] := '{}';
  v_gravou integer := 0;
  v_marcas integer;
begin
  if v_cache not in ('ANALISES', 'APROVADOS', 'ENTREVISTAS') then
    raise exception 'Pacote desconhecido: %', left(p_cache, 30) using errcode = '22023';
  end if;
  if not exists (select 1 from public."TB_AREA" a where a."CO_AREA" = v_area) then
    raise exception 'Área inválida: %', left(p_area, 40) using errcode = '22023';
  end if;
  -- A leitura é a de agora há pouco: nem do futuro, nem de mais de 1 h (o job leva minutos).
  if p_lido_em is null or p_lido_em > clock_timestamp() + interval '1 minute'
     or p_lido_em < clock_timestamp() - interval '1 hour' then
    raise exception 'Leitura fora do prazo (lido_em).' using errcode = '22023';
  end if;
  if p_marcas is null or array_position(p_marcas, null) is not null then
    raise exception 'Marcas inválidas.' using errcode = '22023';
  end if;
  if coalesce(p_execucao, '') !~ '^[A-Za-z0-9_.:-]{1,80}$' then
    raise exception 'Execução inválida.' using errcode = '22023';
  end if;
  if p_pacote is null or json_typeof(p_pacote) <> 'object' then
    raise exception 'Pacote inválido.' using errcode = '22023';
  end if;

  -- Um gravador por pacote e área de cada vez (o job e a reserva no banco).
  perform pg_advisory_xact_lock(hashtext('paineis_gravar:' || v_cache || ':' || v_area)::bigint);

  if v_cache = 'ANALISES' then
    -- Os três escopos, cada um com as colunas de get_analises_dashboard_payload_v2 (15). No lugar
    -- de linhas pode vir linhas_md5 (20261217230000): as linhas são as que já estão guardadas.
    foreach v_escopo in array array['ativo', 'inativo', 'desativadas'] loop
      v_parte := p_pacote -> v_escopo;
      if v_parte is null or json_typeof(v_parte) <> 'object'
         or not coalesce(case when v_parte -> 'linhas_md5' is null
                              then private."FC_LINHAS_VALIDAS"(v_parte -> 'linhas', array[15])
                              else v_parte -> 'linhas' is null and v_parte ->> 'linhas_md5' ~ '^[0-9a-f]{32}$' end, false)
         or coalesce(json_typeof(v_parte -> 'editais'), '') <> 'array'
         or coalesce(json_typeof(v_parte -> 'concluidas_por_ano'), '') <> 'object'
         or coalesce(json_typeof(v_parte -> 'atualizado_em'), 'null') not in ('string', 'null') then
        raise exception 'Pacote das análises inválido no escopo %.', v_escopo using errcode = '22023';
      end if;
    end loop;
    -- As linhas guardadas são mesmo as do md5? Senão nada é gravado e quem chamou manda o conteúdo.
    -- O for update segura a linha até o fim: a reserva no banco não a troca no meio.
    foreach v_escopo in array array['ativo', 'inativo', 'desativadas'] loop
      v_md5 := p_pacote -> v_escopo ->> 'linhas_md5';
      if v_md5 is not null then
        perform 1 from private."TA_PAINEL_ANALISE" c
          where c."CO_AREA" = v_area and c."TP_ESCOPO" = v_escopo and md5(c."DS_LINHAS"::text) = v_md5
          for update;
        if not found then
          v_faltam := v_faltam || v_escopo;
        end if;
      end if;
    end loop;
    if cardinality(v_faltam) > 0 then
      return jsonb_build_object('ok', true, 'cache', v_cache, 'area', v_area, 'gravados', 0,
                                'marcas_apagadas', 0, 'faltam', to_jsonb(v_faltam), 'ms', v_ms);
    end if;
    foreach v_escopo in array array['ativo', 'inativo', 'desativadas'] loop
      v_parte := p_pacote -> v_escopo;
      if v_parte -> 'linhas_md5' is not null then
        -- Só o que acompanha as linhas; DS_LINHAS e QT_LINHAS ficam como estão.
        update private."TA_PAINEL_ANALISE" c set
          "DS_EDITAIS" = v_parte -> 'editais',
          "DS_VERSAO_DADOS" = v_versao,
          "DT_GERACAO" = p_lido_em,
          "NU_DURACAO_MS" = v_ms,
          "DT_ULTIMA_ATUALIZACAO" = (v_parte ->> 'atualizado_em')::timestamptz,
          "DS_CONCLUIDAS_POR_ANO" = v_parte -> 'concluidas_por_ano'
         where c."CO_AREA" = v_area and c."TP_ESCOPO" = v_escopo and c."DT_GERACAO" < p_lido_em;
        if found then
          v_gravou := v_gravou + 1;
        end if;
        continue;
      end if;
      insert into private."TA_PAINEL_ANALISE" as c (
        "CO_AREA", "TP_ESCOPO", "DS_LINHAS", "DS_EDITAIS", "QT_LINHAS", "DS_VERSAO_DADOS",
        "DT_GERACAO", "NU_DURACAO_MS", "DT_ULTIMA_ATUALIZACAO", "DS_CONCLUIDAS_POR_ANO")
      values (
        v_area, v_escopo, v_parte -> 'linhas', v_parte -> 'editais', json_array_length(v_parte -> 'linhas'),
        v_versao, p_lido_em, v_ms, (v_parte ->> 'atualizado_em')::timestamptz, v_parte -> 'concluidas_por_ano')
      on conflict ("CO_AREA", "TP_ESCOPO") do update set
        "DS_LINHAS" = excluded."DS_LINHAS",
        "DS_EDITAIS" = excluded."DS_EDITAIS",
        "QT_LINHAS" = excluded."QT_LINHAS",
        "DS_VERSAO_DADOS" = excluded."DS_VERSAO_DADOS",
        "DT_GERACAO" = excluded."DT_GERACAO",
        "NU_DURACAO_MS" = excluded."NU_DURACAO_MS",
        "DT_ULTIMA_ATUALIZACAO" = excluded."DT_ULTIMA_ATUALIZACAO",
        "DS_CONCLUIDAS_POR_ANO" = excluded."DS_CONCLUIDAS_POR_ANO"
      -- Nunca troca um pacote mais novo (a reserva no banco remontou depois desta leitura).
      where c."DT_GERACAO" < excluded."DT_GERACAO";
      if found then
        v_gravou := v_gravou + 1;
      end if;
    end loop;
  elsif v_cache = 'APROVADOS' then
    -- Linhas de 12 colunas (16 quando alterada judicialmente), listas de 7.
    if not private."FC_LINHAS_VALIDAS"(p_pacote -> 'linhas', array[12, 16])
       or not private."FC_LINHAS_VALIDAS"(p_pacote -> 'listas', array[7])
       or coalesce(json_typeof(p_pacote -> 'dicionarios'), '') <> 'object'
       or exists (select 1 from unnest(array['cargo', 'modalidade', 'status', 'codigo_vaga']) k
                   where coalesce(json_typeof(p_pacote -> 'dicionarios' -> k), '') <> 'array')
       or coalesce(json_typeof(p_pacote -> 'dicionarios' -> 'contratacao'), '') <> 'object' then
      raise exception 'Pacote da Lista de aprovados inválido.' using errcode = '22023';
    end if;
    insert into private."TA_CANDIDATO_APROVADO_AREA" as c (
      "CO_AREA", "DS_LISTAS", "DS_DICIONARIOS", "DS_LINHAS", "QT_CANDIDATOS",
      "DS_VERSAO_DADOS", "DT_GERACAO", "NU_DURACAO_MS")
    values (
      v_area, p_pacote -> 'listas', p_pacote -> 'dicionarios', p_pacote -> 'linhas',
      json_array_length(p_pacote -> 'linhas'), v_versao, p_lido_em, v_ms)
    on conflict ("CO_AREA") do update set
      "DS_LISTAS" = excluded."DS_LISTAS",
      "DS_DICIONARIOS" = excluded."DS_DICIONARIOS",
      "DS_LINHAS" = excluded."DS_LINHAS",
      "QT_CANDIDATOS" = excluded."QT_CANDIDATOS",
      "DS_VERSAO_DADOS" = excluded."DS_VERSAO_DADOS",
      "DT_GERACAO" = excluded."DT_GERACAO",
      "NU_DURACAO_MS" = excluded."NU_DURACAO_MS"
    where c."DT_GERACAO" < excluded."DT_GERACAO";
    if found then
      v_gravou := 1;
    end if;
  else
    -- O payload de FC_MONTAR_ENTREVISTAS_AREA (schema_version 1), da mesma área.
    if (p_pacote ->> 'schema_version') is distinct from '1'
       or (p_pacote ->> 'area') is distinct from v_area
       or coalesce(json_typeof(p_pacote -> 'gerado_em'), '') <> 'string'
       or coalesce(json_typeof(p_pacote -> 'criterios'), '') <> 'array'
       or not private."FC_LINHAS_VALIDAS"(
            coalesce((select json_agg(json_build_array(e ->> 'id')) from json_array_elements(p_pacote -> 'entrevistas') e
                       where json_typeof(e) = 'object'), '[]'::json), array[1])
       or coalesce(json_typeof(p_pacote -> 'aprovados_sem_entrevista'), '') <> 'array'
       or json_array_length(p_pacote -> 'aprovados_sem_entrevista') > 3000
       or coalesce(json_typeof(p_pacote -> 'ultima_carga'), 'null') not in ('object', 'null') then
      raise exception 'Pacote das entrevistas inválido.' using errcode = '22023';
    end if;
    insert into private."TA_PAINEL_ENTREVISTA" as c
      ("CO_AREA", "DS_PAYLOAD", "QT_ENTREVISTA", "DS_VERSAO_DADOS", "DT_GERACAO", "NU_DURACAO_MS")
    values (v_area, p_pacote, json_array_length(p_pacote -> 'entrevistas'), v_versao, p_lido_em, v_ms)
    on conflict ("CO_AREA") do update set
      "DS_PAYLOAD" = excluded."DS_PAYLOAD", "QT_ENTREVISTA" = excluded."QT_ENTREVISTA",
      "DS_VERSAO_DADOS" = excluded."DS_VERSAO_DADOS", "DT_GERACAO" = excluded."DT_GERACAO",
      "NU_DURACAO_MS" = excluded."NU_DURACAO_MS"
    where c."DT_GERACAO" < excluded."DT_GERACAO";
    if found then
      v_gravou := 1;
    end if;
  end if;

  -- Só as marcas que a leitura viu: as mudanças delas estão no pacote (este ou o mais novo).
  delete from private."TL_ALTERACAO_CACHE" t
   where t."TP_CACHE" = v_cache and t."CO_AREA" = v_area
     and t."CO_ALTERACAO_CACHE" = any (p_marcas);
  get diagnostics v_marcas = row_count;

  return jsonb_build_object('ok', true, 'cache', v_cache, 'area', v_area, 'gravados', v_gravou,
                            'marcas_apagadas', v_marcas, 'ms', v_ms);
end;
$_$;

COMMENT ON FUNCTION public.paineis_gravar_pacote(p_cache text, p_area text, p_lido_em timestamp with time zone, p_marcas bigint[], p_pacote json, p_execucao text) IS 'Job "Pacotes dos painéis" (Python, só service_role): só valida o formato e grava o pacote montado (TA_PAINEL_ANALISE, TA_CANDIDATO_APROVADO_AREA ou TA_PAINEL_ENTREVISTA), com DT_GERACAO = lido_em; nunca troca um pacote mais novo; apaga só as marcas que a leitura viu. Nas análises, uma parte pode vir com linhas_md5 no lugar de linhas: se forem as guardadas, só os dados ao redor mudam; se não, nada é gravado e faltam diz que partes mandar inteiras. 20261029180000 e 20261217230000.';

-- 2. As conferências ---------------------------------------------------------------------------
do $$
declare
  v_inteiro json;
  v_curto json;
  v_errado json;
  v_r jsonb;
  v_lido timestamptz;
  v_t timestamptz;
  v_ms_curto numeric;
  v_ms_inteiro numeric;
begin
  if (select count(*) from ensaio_antes) <> 3 then
    raise exception 'ENSAIO: a Saúde Indígena não tem as três partes guardadas.';
  end if;
  select json_object_agg(c."TP_ESCOPO", json_build_object('linhas', c."DS_LINHAS", 'editais', c."DS_EDITAIS",
           'atualizado_em', c."DT_ULTIMA_ATUALIZACAO", 'concluidas_por_ano', c."DS_CONCLUIDAS_POR_ANO")),
         json_object_agg(c."TP_ESCOPO", case when c."TP_ESCOPO" = 'inativo'
           then json_build_object('linhas_md5', md5(c."DS_LINHAS"::text), 'editais', c."DS_EDITAIS",
                  'atualizado_em', c."DT_ULTIMA_ATUALIZACAO", 'concluidas_por_ano', c."DS_CONCLUIDAS_POR_ANO")
           else json_build_object('linhas', c."DS_LINHAS", 'editais', c."DS_EDITAIS",
                  'atualizado_em', c."DT_ULTIMA_ATUALIZACAO", 'concluidas_por_ano', c."DS_CONCLUIDAS_POR_ANO") end)
    into v_inteiro, v_curto
    from private."TA_PAINEL_ANALISE" c where c."CO_AREA" = 'saude-indigena' and c."TP_ESCOPO" <> 'todos';
  v_errado := replace(v_curto::text, (select linhas from ensaio_antes where escopo = 'inativo'), repeat('0', 32))::json;
  v_lido := clock_timestamp();

  v_r := public.paineis_gravar_pacote('ANALISES', 'saude-indigena', v_lido, '{}', v_errado, 'ensaio');
  if v_r -> 'faltam' is distinct from '["inativo"]'::jsonb or (v_r ->> 'gravados')::int <> 0
     or exists (select 1 from ensaio_antes a join private."TA_PAINEL_ANALISE" c
                  on c."CO_AREA" = 'saude-indigena' and c."TP_ESCOPO" = a.escopo where c."DT_GERACAO" <> a.geracao) then
    raise exception 'ENSAIO: o md5 errado devia gravar nada e pedir a parte: %', v_r;
  end if;

  v_t := clock_timestamp();
  v_r := public.paineis_gravar_pacote('ANALISES', 'saude-indigena', v_lido, '{}', v_curto, 'ensaio');
  v_ms_curto := extract(epoch from clock_timestamp() - v_t) * 1000;
  if (v_r ->> 'gravados')::int <> 3 or v_r ? 'faltam' then
    raise exception 'ENSAIO: o md5 certo devia gravar as três partes: %', v_r;
  end if;

  v_t := clock_timestamp();
  v_r := public.paineis_gravar_pacote('ANALISES', 'saude-indigena', v_lido + interval '1 second', '{}', v_inteiro, 'ensaio');
  v_ms_inteiro := extract(epoch from clock_timestamp() - v_t) * 1000;
  if (v_r ->> 'gravados')::int <> 3 then
    raise exception 'ENSAIO: o pacote inteiro devia continuar aceito: %', v_r;
  end if;

  if exists (select 1 from ensaio_antes a left join private."TA_PAINEL_ANALISE" c
               on c."CO_AREA" = 'saude-indigena' and c."TP_ESCOPO" = a.escopo
              where md5(c."DS_LINHAS"::text) is distinct from a.linhas or c."QT_LINHAS" is distinct from a.qt) then
    raise exception 'ENSAIO: as linhas guardadas mudaram.';
  end if;
  if exists (select 1 from ensaio_acl a join pg_proc p on p.oid = a.oid
              where (p.proacl::text, p.prosecdef, p.proconfig::text) is distinct from (a.acl, a.definer, a.config)) then
    raise exception 'ENSAIO: privilégios ou configuração da função mudaram.';
  end if;
  raise notice 'ENSAIO OK: só o que mudou % ms; pacote inteiro % ms.', round(v_ms_curto), round(v_ms_inteiro);
end;
$$;

rollback;
