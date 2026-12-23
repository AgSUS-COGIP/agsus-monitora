-- ENSAIO de supabase/migrations/20261223180000_pacote_pronto_da_selecao.sql: roda o corpo e desfaz (rollback). Confere que a consulta
-- foi para FC_MONTAR_SELECAO_AREA sem mudança, que o pacote de cada área é igual ao montado na
-- hora, que ele vale para a versão de agora e deixa de valer quando uma fonte muda, que as fontes
-- da marca da tela e os privilégios são os mesmos, e mostra os tempos. Só contagens e tempos.
begin;

set local statement_timeout = '60s';

set local lock_timeout = '5s';

create temporary table ensaio_antes on commit drop as
select p.prosrc as corpo, p.proacl::text as acl, p.prosecdef as definer,
       (select string_agg(f."NO_FONTE", ',' order by f."NO_FONTE")
          from private."TD_FONTE_DA_LEITURA" f where f."NO_LEITURA" = 'selecao_area') as fontes,
       (select count(*) from pg_trigger t where t.tgname like 'TG_VERSAO_FONTE%') as gatilhos
  from pg_proc p where p.oid = 'public.get_selecao_da_area(text)'::regprocedure;

-- O corpo da migration (sem o begin/commit dela) ---------------------------------------------
do $$
begin
  -- md5 do corpo do retrato de 23/12/2026 (supabase/esquema-atual.sql).
  if md5((select p.prosrc from pg_proc p
           where p.oid = 'public.get_selecao_da_area(text)'::regprocedure))
     <> '457eebf5d4974e32648b490e644f4845' then
    raise exception 'get_selecao_da_area mudou desde o retrato de 23/12/2026: refaça a migration sobre o corpo atual.'
      using errcode = '55000';
  end if;
end;
$$;

-- 1. O pacote --------------------------------------------------------------------------------
create unlogged table private."TA_PAINEL_SELECAO" (
  "CO_AREA" text not null,
  "DS_PAYLOAD" json not null,
  "DS_VERSAO_FONTE" text not null,
  "DT_GERACAO" timestamp with time zone not null default now(),
  constraint "PK_TA_PAINEL_SELECAO" primary key ("CO_AREA"),
  constraint "FK_AREA_PAINELSELECAO" foreign key ("CO_AREA") references public."TB_AREA" ("CO_AREA")
);
comment on table private."TA_PAINEL_SELECAO" is
  'Pacote pronto (json) da aba Seleção por área (20261223180000). Só contagens por vaga, nenhum dado de candidato. UNLOGGED: se o banco cair, esvazia, a tela monta na hora e a tarefa refaz.';
comment on column private."TA_PAINEL_SELECAO"."CO_AREA" is 'Área (TB_AREA).';
comment on column private."TA_PAINEL_SELECAO"."DS_PAYLOAD" is 'Json de get_selecao_da_area para quem vê todos os editais da área.';
comment on column private."TA_PAINEL_SELECAO"."DS_VERSAO_FONTE" is 'FC_VERSAO_DAS_FONTES(''selecao_pacote'') no instante da montagem. O pacote só vale enquanto for igual à de agora.';
comment on column private."TA_PAINEL_SELECAO"."DT_GERACAO" is 'Quando o pacote foi montado.';
comment on constraint "PK_TA_PAINEL_SELECAO" on private."TA_PAINEL_SELECAO" is 'Um pacote por área.';
comment on constraint "FK_AREA_PAINELSELECAO" on private."TA_PAINEL_SELECAO" is 'Área do pacote.';
alter table private."TA_PAINEL_SELECAO" enable row level security;
revoke all on private."TA_PAINEL_SELECAO" from public, anon, authenticated, service_role;

-- 2. A montagem: a consulta de get_selecao_da_area, sem mudança ------------------------------
create function private."FC_MONTAR_SELECAO_AREA"(p_area text, p_editais uuid[]) RETURNS json
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
begin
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
         and (p_editais is null or s."CO_MONITORAMENTO" = any (p_editais))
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
comment on function private."FC_MONTAR_SELECAO_AREA"(text, uuid[]) is
  'Monta o json da aba Seleção de uma área (p_editais nulo = todos os editais): a consulta que era de get_selecao_da_area até 20261223180000. Não confere permissão: quem chama confere. Migration que mudar esta função ou uma que ela use esvazia private."TA_PAINEL_SELECAO" (a versão das fontes não vê mudança de código) e roda FC_ATUALIZAR_FONTES_DAS_LEITURAS.';
revoke all on function private."FC_MONTAR_SELECAO_AREA"(text, uuid[]) from public, anon, authenticated, service_role;

-- 3. A versão das fontes de uma leitura, sem a pessoa -----------------------------------------
create function private."FC_VERSAO_DAS_FONTES"(p_leitura text) RETURNS text
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select md5(concat_ws('|',
           p_leitura,
           -- TRUNCATE ou tabela recriada: as somas recomeçam, a versão não repete.
           pg_catalog.pg_relation_filenode('private."TL_VERSAO_FONTE"'::regclass)::text,
           string_agg(f."NO_FONTE" || '=' || coalesce(v.qt, 0)::text, ',' order by f."NO_FONTE")))
    from private."TD_FONTE_DA_LEITURA" f
    left join lateral (
      select sum(x."QT_ALTERACAO") as qt
        from private."TL_VERSAO_FONTE" x
       where x."NO_FONTE" = f."NO_FONTE") v on true
   where f."NO_LEITURA" = p_leitura
  having count(*) > 0;
$$;
comment on function private."FC_VERSAO_DAS_FONTES"(text) is
  'Versão das tabelas de origem de uma leitura (TD_FONTE_DA_LEITURA), igual para todos: a conta de FC_MARCA_DA_LEITURA sem a pessoa e sem a chave. Diz se um pacote pronto ainda vale. Nulo = leitura sem fontes. 20261223180000.';
revoke all on function private."FC_VERSAO_DAS_FONTES"(text) from public, anon, authenticated, service_role;

-- 4. A remontagem ----------------------------------------------------------------------------
create function private."FC_REMONTAR_PAINEL_SELECAO"() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_areas integer;
begin
  -- Num comando só: a versão e a montagem leem o mesmo instante. A mudança confirmada
  -- depois dele tem outra versão, e o pacote deixa de valer sozinho.
  insert into private."TA_PAINEL_SELECAO" as c ("CO_AREA", "DS_PAYLOAD", "DS_VERSAO_FONTE", "DT_GERACAO")
  select a."CO_AREA", private."FC_MONTAR_SELECAO_AREA"(a."CO_AREA", null), v.versao, now()
    from (select private."FC_VERSAO_DAS_FONTES"('selecao_pacote') as versao) v
   cross join public."TB_AREA" a
    left join private."TA_PAINEL_SELECAO" p on p."CO_AREA" = a."CO_AREA"
   where v.versao is not null
     and (p."CO_AREA" is null
          or p."DS_VERSAO_FONTE" <> v.versao
          or p."DT_GERACAO" < now() - interval '24 hours')
  on conflict ("CO_AREA") do update set
    "DS_PAYLOAD" = excluded."DS_PAYLOAD",
    "DS_VERSAO_FONTE" = excluded."DS_VERSAO_FONTE",
    "DT_GERACAO" = excluded."DT_GERACAO";
  get diagnostics v_areas = row_count;
  return v_areas;
end;
$$;
comment on function private."FC_REMONTAR_PAINEL_SELECAO"() is
  'Tarefa agsus_selecao_cache_do_painel (a cada 5 min): remonta o pacote da Seleção das áreas sem pacote, com as fontes mudadas ou de mais de 24 h; sem mudança, só compara a versão. Devolve quantas áreas remontou. 20261223180000.';
revoke all on function private."FC_REMONTAR_PAINEL_SELECAO"() from public, anon, authenticated, service_role;

-- 5. A leitura: confere a permissão e entrega o pacote que ainda vale -------------------------
create or replace function public.get_selecao_da_area(p_area text) RETURNS json
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  v_editais uuid[];
  v_versao text;
  v_payload json;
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

  /*
    Vê a área inteira: o pacote pronto (TA_PAINEL_SELECAO), só se foi montado sobre as fontes
    como estão agora. A versão e o pacote saem do mesmo instante (função STABLE); mudou qualquer
    fonte, monta na hora até a próxima rodada de agsus_selecao_cache_do_painel. Recorte de
    coordenação: sempre na hora.
  */
  if v_editais is null then
    v_versao := private."FC_VERSAO_DAS_FONTES"('selecao_pacote');
    select c."DS_PAYLOAD" into v_payload
      from private."TA_PAINEL_SELECAO" c
     where c."CO_AREA" = p_area and c."DS_VERSAO_FONTE" = v_versao;
    if v_payload is not null then
      return v_payload;
    end if;
  end if;
  return private."FC_MONTAR_SELECAO_AREA"(p_area, v_editais);
end;
$_$;

comment on function public.get_selecao_da_area(text) is
  'Leitura da aba Seleção de uma área (json): o funil de cada vaga (aba Resultado da Auditoria), os convocados (entrevistas vigentes, FC_ENTREVISTAS_VIGENTES, quando o edital tem entrevista; senão o V da planilha) e aprovados/contratados/não contratados da lista vigente (a 2ª vaga de mesmo código ou cargo não repete os aprovados; quem foi contratado pela outra linha do edital conta uma vez nos aprovados, 20261110203000). Exige selecao >= leitor, a área e o recorte da coordenação. Sem os editais desativados, cancelados e de treinamento (vagas, inscritos, aprovados e contratados); a lista vencida continua contando (20261215180000). Quem vê a área inteira recebe o pacote pronto (TA_PAINEL_SELECAO) enquanto as fontes não mudam; senão, monta na hora (FC_MONTAR_SELECAO_AREA, 20261223180000).';

-- 6. As fontes: as do pacote (sem as de permissão) e as da tela, que seguem as mesmas ----------
insert into private."TD_LEITURA_POR_MARCA" ("NO_LEITURA", "DS_FUNCOES", "DS_LEITURA") values
  ('selecao_pacote', '{FC_MONTAR_SELECAO_AREA}',
   'O pacote pronto da Seleção (TA_PAINEL_SELECAO): só as tabelas da montagem, sem permissão. A versão delas (FC_VERSAO_DAS_FONTES) diz se o pacote ainda vale.');
-- O pacote é tirado das outras fontes: refazê-lo não pode mudar a marca da tela.
update private."TD_LEITURA_POR_MARCA"
   set "DS_FONTES_PELA_PESSOA" = "DS_FONTES_PELA_PESSOA" || 'private.TA_PAINEL_SELECAO'::text
 where "NO_LEITURA" = 'selecao_area';
comment on column private."TD_LEITURA_POR_MARCA"."DS_FONTES_PELA_PESSOA" is
  'Tabelas (esquema.TABELA) que a leitura só lê pela permissão de quem chama (20261126190200): ficam fora de TD_FONTE_DA_LEITURA, e o recorte da pessoa entra na chave da marca (FC_MARCA_DA_RPC). Mudar o perfil de outra pessoa não muda a marca. Também o pacote pronto tirado das outras fontes da leitura (TA_PAINEL_SELECAO, 20261223180000): refazê-lo não muda a resposta.';
select private."FC_ATUALIZAR_FONTES_DAS_LEITURAS"();

-- 7. O primeiro pacote e a tarefa -------------------------------------------------------------
select private."FC_REMONTAR_PAINEL_SELECAO"();
insert into public."TB_TAREFA_AGENDADA" ("NO_TAREFA", "ST_PREFIXO", "DS_ROTULO", "CO_CHAVE") values
  ('agsus_selecao_cache_do_painel', 'N', 'Painel da Seleção (pacote pronto)', 'paineis');
select cron.schedule('agsus_selecao_cache_do_painel', '3-59/5 * * * *', $cmd$select private."FC_REMONTAR_PAINEL_SELECAO"();$cmd$);

-- As conferências ----------------------------------------------------------------------------
do $$
declare
  a record;
  r record;
  v_montar text := (select p.prosrc from pg_proc p where p.oid = 'private."FC_MONTAR_SELECAO_AREA"(text,uuid[])'::regprocedure);
  v_t timestamptz;
  v_na_hora json;
  v_n integer;
  v_ms_hora numeric;
  v_ms_pacote numeric;
begin
  select * into a from ensaio_antes;
  if substr(v_montar, strpos(v_montar, 'return (')) is distinct from
     replace(substr(a.corpo, strpos(a.corpo, 'return (')), 'v_editais', 'p_editais') then
    raise exception 'A consulta mudou no caminho para FC_MONTAR_SELECAO_AREA.';
  end if;
  raise notice 'Consulta: a mesma, em FC_MONTAR_SELECAO_AREA.';

  if (select (p.proacl::text, p.prosecdef) from pg_proc p where p.oid = 'public.get_selecao_da_area(text)'::regprocedure)
     is distinct from (a.acl, a.definer) then
    raise exception 'Os privilégios de get_selecao_da_area mudaram.';
  end if;
  if (select string_agg(f."NO_FONTE", ',' order by f."NO_FONTE")
        from private."TD_FONTE_DA_LEITURA" f where f."NO_LEITURA" = 'selecao_area') is distinct from a.fontes then
    raise exception 'As fontes da marca da tela mudaram.';
  end if;
  if (select count(*) from pg_trigger t where t.tgname like 'TG_VERSAO_FONTE%') <> a.gatilhos then
    raise exception 'Os gatilhos de versão mudaram.';
  end if;
  raise notice 'Privilégios, fontes da marca da tela e gatilhos: os mesmos.';
  raise notice 'Fontes do pacote: %', (select string_agg(f."NO_FONTE", ', ' order by f."NO_FONTE")
    from private."TD_FONTE_DA_LEITURA" f where f."NO_LEITURA" = 'selecao_pacote');

  for r in select x."CO_AREA" as area from public."TB_AREA" x order by 1 loop
    v_t := clock_timestamp();
    v_na_hora := private."FC_MONTAR_SELECAO_AREA"(r.area, null);
    v_ms_hora := extract(epoch from clock_timestamp() - v_t) * 1000;
    v_t := clock_timestamp();
    select json_array_length(p."DS_PAYLOAD" -> 'vagas') into v_n
      from private."TA_PAINEL_SELECAO" p
     where p."CO_AREA" = r.area and p."DS_VERSAO_FONTE" = private."FC_VERSAO_DAS_FONTES"('selecao_pacote');
    v_ms_pacote := extract(epoch from clock_timestamp() - v_t) * 1000;
    if v_n is null then
      raise exception 'Sem pacote que valha em %.', r.area;
    end if;
    -- As vagas que empatam na ordem da consulta saem em qualquer ordem: compara pelo id.
    if exists (
      (select v ->> 'id', v::text from private."TA_PAINEL_SELECAO" p, json_array_elements(p."DS_PAYLOAD" -> 'vagas') v where p."CO_AREA" = r.area
       except all select v ->> 'id', v::text from json_array_elements(v_na_hora -> 'vagas') v)
      union all
      (select v ->> 'id', v::text from json_array_elements(v_na_hora -> 'vagas') v
       except all select v ->> 'id', v::text from private."TA_PAINEL_SELECAO" p, json_array_elements(p."DS_PAYLOAD" -> 'vagas') v where p."CO_AREA" = r.area)) then
      raise exception 'O pacote de % não é igual ao montado na hora.', r.area;
    end if;
    raise notice '%: % vagas, pacote igual ao montado na hora; na hora % ms, pacote % ms.',
      r.area, v_n, round(v_ms_hora), round(v_ms_pacote);
  end loop;

  if private."FC_REMONTAR_PAINEL_SELECAO"() <> 0 then
    raise exception 'Sem mudança, a rodada remontou.';
  end if;
  insert into private."TL_VERSAO_FONTE" ("NO_FONTE") values ('public.TB_SELECAO_VAGA');
  if exists (select 1 from private."TA_PAINEL_SELECAO" p
              where p."DS_VERSAO_FONTE" = private."FC_VERSAO_DAS_FONTES"('selecao_pacote')) then
    raise exception 'Uma fonte mudou e o pacote continuou valendo.';
  end if;
  v_n := private."FC_REMONTAR_PAINEL_SELECAO"();
  if v_n <> (select count(*) from public."TB_AREA") then
    raise exception 'Depois da mudança, a rodada remontou % áreas.', v_n;
  end if;
  raise notice 'Sem mudança a rodada não remonta; com mudança o pacote deixa de valer e as % áreas são remontadas.', v_n;
  raise notice 'Tarefa: %', (select j.schedule || ' | ' || j.active || ' | ' || j.command from cron.job j where j.jobname = 'agsus_selecao_cache_do_painel');
end;
$$;

rollback;
