/*
  O banco de 03/12/2026 (supabase/esquema-atual.sql) no que a Lista de aprovados lê
  (listar_candidatos_aprovados_compacto): as tabelas, as chaves e as funções como estão em
  produção, copiadas do retrato sem mudança (o md5 do prosrc de
  listar_candidatos_aprovados_compacto é o da guarda da migration 20261203120000). Sem dado.
  Quem usa: tests/apoio/banco-da-lista-de-aprovados.ts.
*/

CREATE FUNCTION private."FC_EH_TREINAMENTO"(p_marca text) RETURNS boolean
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    SET search_path TO ''
    AS $$
  select coalesce(p_marca, 'N') = 'S';
$$;

CREATE TABLE public."TB_AREA" (
    "CO_AREA" text NOT NULL,
    "NO_AREA" text NOT NULL,
    "NO_GRUPO_PLANILHA" text NOT NULL,
    "NU_ORDEM" smallint NOT NULL,
    "ST_ATIVO" character varying(1) DEFAULT 'S'::character varying NOT NULL,
    "TP_SITUACAO" text DEFAULT 'ATIVA'::text NOT NULL,
    "DS_MENSAGEM_MANUTENCAO" text,
    "DT_PREVISAO_RETORNO" date,
    CONSTRAINT "CK_AREA_COAREA" CHECK (("CO_AREA" ~ '^[a-z]+(-[a-z]+)*$'::text)),
    CONSTRAINT "CK_AREA_MENSAGEM" CHECK ((COALESCE(length("DS_MENSAGEM_MANUTENCAO"), 0) <= 500)),
    CONSTRAINT "CK_AREA_STATIVO" CHECK ((("ST_ATIVO")::text = ANY (ARRAY[('S'::character varying)::text, ('N'::character varying)::text]))),
    CONSTRAINT "CK_AREA_TPSITUACAO" CHECK (("TP_SITUACAO" = ANY (ARRAY['ATIVA'::text, 'MANUTENCAO'::text])))
);

CREATE TABLE public."TB_MONITORAMENTO_INDIGENA" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    processo text,
    edital text NOT NULL,
    id_unidade text,
    sigla_unidade text,
    tipo_unidade text,
    unidade text NOT NULL,
    uf character(2),
    ciclo text,
    cargos text,
    vagas_total integer DEFAULT 0 NOT NULL,
    inscritos integer,
    aptos_analise integer DEFAULT 0,
    cancelados integer DEFAULT 0,
    eliminados_nota integer DEFAULT 0,
    reprovados_analise integer DEFAULT 0,
    total_eliminados integer DEFAULT 0,
    aprovados_analise integer DEFAULT 0 NOT NULL,
    aprovados_prova integer DEFAULT 0 NOT NULL,
    entrevistados integer DEFAULT 0 NOT NULL,
    contratados integer DEFAULT 0 NOT NULL,
    vagas_ociosas integer GENERATED ALWAYS AS (GREATEST((vagas_total - contratados), 0)) STORED,
    data_inicio date,
    data_fim date,
    status text,
    etapa text,
    risco text DEFAULT 'Baixo'::text,
    responsavel text,
    link_edital text,
    observacoes text,
    observacoes_internas text,
    ativo boolean DEFAULT true NOT NULL,
    created_by uuid,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    quantidade_cadastro_reserva text,
    dias_ate_encerramento integer,
    duracao_total_processo text,
    origem_carga text,
    raw_json jsonb DEFAULT '{}'::jsonb NOT NULL,
    cronograma_automatico boolean DEFAULT false NOT NULL,
    cronograma_pdf_path text,
    cronograma_pdf_nome text,
    cronograma_origem text,
    cronograma_revisado_at timestamp with time zone,
    cronograma_revisado_por uuid,
    status_override text,
    etapa_override text,
    status_override_motivo text,
    status_override_data date,
    status_override_previsao_retomada date,
    cronograma_ultima_errata text,
    "CO_AREA" text NOT NULL,
    "NU_ANOS_VALIDADE" smallint DEFAULT 0 NOT NULL,
    "NU_MESES_VALIDADE" smallint DEFAULT 0 NOT NULL,
    "ST_PRORROGADO" boolean DEFAULT false NOT NULL,
    "ST_TREINAMENTO" character varying(1) DEFAULT 'N'::character varying NOT NULL,
    "TP_FONTE_FUNIL" character varying(20),
    "DT_FONTE_FUNIL" timestamp with time zone,
    CONSTRAINT "CK_MONITINDIG_STTREINAMENTO" CHECK ((("ST_TREINAMENTO")::text = ANY (ARRAY[('S'::character varying)::text, ('N'::character varying)::text]))),
    CONSTRAINT "CK_MONITORAMENTO_INDIGENA_VALIDADE" CHECK ((("NU_ANOS_VALIDADE" >= 0) AND ("NU_ANOS_VALIDADE" <= 10) AND (("NU_MESES_VALIDADE" >= 0) AND ("NU_MESES_VALIDADE" <= 11)))),
    CONSTRAINT "CK_MONIT_INDIG_APTOS_INSCRITOS" CHECK (((ativo IS NOT TRUE) OR (aptos_analise IS NULL) OR (inscritos IS NULL) OR (aptos_analise <= inscritos))),
    CONSTRAINT "CK_MONIT_INDIG_DATA_EDITAL" CHECK ((((data_inicio IS NULL) OR ((data_inicio >= '2015-01-01'::date) AND (data_inicio <= '2100-12-31'::date))) AND ((data_fim IS NULL) OR ((data_fim >= '2015-01-01'::date) AND (data_fim <= '2100-12-31'::date))) AND ((data_inicio IS NULL) OR (data_fim IS NULL) OR (data_inicio <= data_fim)))),
    CONSTRAINT "CK_MONIT_INDIG_FONTE_FUNIL" CHECK ((("TP_FONTE_FUNIL" IS NULL) OR (("TP_FONTE_FUNIL")::text = ANY ((ARRAY['AVALIACAO_DOCUMENTAL'::character varying, 'SELECAO'::character varying, 'ANALISES'::character varying])::text[])))),
    CONSTRAINT monitoramento_indigena_aprovados_analise_check CHECK ((aprovados_analise >= 0)),
    CONSTRAINT monitoramento_indigena_aprovados_prova_check CHECK ((aprovados_prova >= 0)),
    CONSTRAINT monitoramento_indigena_aptos_analise_check CHECK ((aptos_analise >= 0)),
    CONSTRAINT monitoramento_indigena_cancelados_check CHECK ((cancelados >= 0)),
    CONSTRAINT monitoramento_indigena_contratados_check CHECK ((contratados >= 0)),
    CONSTRAINT monitoramento_indigena_eliminados_nota_check CHECK ((eliminados_nota >= 0)),
    CONSTRAINT monitoramento_indigena_entrevistados_check CHECK ((entrevistados >= 0)),
    CONSTRAINT monitoramento_indigena_inscritos_check CHECK ((inscritos >= 0)),
    CONSTRAINT monitoramento_indigena_reprovados_analise_check CHECK ((reprovados_analise >= 0)),
    CONSTRAINT monitoramento_indigena_total_eliminados_check CHECK ((total_eliminados >= 0)),
    CONSTRAINT monitoramento_indigena_vagas_total_check CHECK ((vagas_total >= 0))
);

CREATE TABLE public."TB_LISTA_APROVADO" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    edital_id text NOT NULL,
    ativo boolean DEFAULT true NOT NULL,
    vigente boolean DEFAULT true NOT NULL,
    arquivo_nome text NOT NULL,
    arquivo_path text NOT NULL,
    importado_por uuid NOT NULL,
    importado_em timestamp with time zone DEFAULT now() NOT NULL,
    substituido_por uuid,
    substituido_em timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    "DS_EMAIL_IMPORTACAO" character varying(320),
    "NO_USUARIO_IMPORTACAO" character varying(255),
    "DS_EMAIL_SUBSTITUICAO" character varying(320),
    "NO_USUARIO_SUBSTITUICAO" character varying(255),
    "TP_ORIGEM" character varying(15) DEFAULT 'XLSX'::character varying NOT NULL,
    "CO_LISTA_CLASSIFICACAO" uuid,
    CONSTRAINT "CK_LISTAAPROVADO_ORIGEM" CHECK (((("TP_ORIGEM")::text = 'CLASSIFICACAO'::text) = ("CO_LISTA_CLASSIFICACAO" IS NOT NULL))),
    CONSTRAINT "CK_LISTAAPROVADO_TPORIGEM" CHECK ((("TP_ORIGEM")::text = ANY (ARRAY[('XLSX'::character varying)::text, ('CLASSIFICACAO'::character varying)::text])))
);

CREATE TABLE public."TB_CANDIDATO_APROVADO" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    lista_id uuid NOT NULL,
    codigo_vaga text,
    cargo text NOT NULL,
    classificacao integer,
    nota numeric NOT NULL,
    nome text NOT NULL,
    modalidade text,
    status text,
    processo_sei text,
    matricula text,
    sub_judice boolean DEFAULT false NOT NULL,
    removido_em timestamp with time zone,
    removido_por uuid,
    created_by uuid NOT NULL,
    updated_by uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    alterado_judicialmente boolean DEFAULT false NOT NULL,
    nota_original numeric,
    modalidade_original text,
    classificacao_original integer,
    sub_judice_original boolean,
    "CO_ANALISE_CURRICULAR" uuid,
    "TP_SITUACAO_CLASSIFICACAO" character varying(4),
    "CO_CANDIDATO_ANTERIOR" uuid,
    "DT_CONVOCACAO" date,
    observacao_status text,
    CONSTRAINT "CK_CANDAPROVADO_DTCONVOCACAO" CHECK (((("DT_CONVOCACAO" IS NULL) OR (status IS NOT NULL)) AND ((status IS DISTINCT FROM 'Convocado'::text) OR ("DT_CONVOCACAO" IS NOT NULL)))),
    CONSTRAINT "CK_CANDAPROVADO_TPSITUACAO" CHECK ((("TP_SITUACAO_CLASSIFICACAO" IS NULL) OR (("TP_SITUACAO_CLASSIFICACAO")::text = ANY (ARRAY[('VAGA'::character varying)::text, ('CR'::character varying)::text])))),
    CONSTRAINT "CK_CANDIDATO_APROVADO_STATUS" CHECK (((status IS NULL) OR (status = ANY (ARRAY['Convocado'::text, 'Contratado'::text, 'Contratado em outra lista'::text, 'Desistente'::text, 'Migração'::text, 'Documentação Rejeitada'::text])))),
    CONSTRAINT lista_aprovados_classificacao_check CHECK (((classificacao IS NULL) OR (classificacao > 0))),
    CONSTRAINT lista_aprovados_importado_campos_check CHECK (((sub_judice IS TRUE) OR ((NULLIF(btrim(codigo_vaga), ''::text) IS NOT NULL) AND (classificacao IS NOT NULL) AND (NULLIF(btrim(modalidade), ''::text) IS NOT NULL)))),
    CONSTRAINT lista_aprovados_matricula_status_check CHECK (((status <> ALL (ARRAY['Contratado'::text, 'Migração'::text])) OR (NULLIF(btrim(matricula), ''::text) IS NOT NULL))),
    CONSTRAINT lista_aprovados_nota_check CHECK ((nota >= (0)::numeric))
);

CREATE TABLE public."TB_CONTRATACAO_APROVADO" (
    "CO_CANDIDATO_APROVADO" uuid NOT NULL,
    "CO_MONITORAMENTO" uuid NOT NULL,
    "DS_VINCULO" text NOT NULL,
    "TP_SITUACAO" character varying(12) NOT NULL,
    "CO_CANDIDATO_CONTRATACAO" uuid,
    "TP_MOTIVO" character varying(20) NOT NULL,
    "DS_MOTIVO" text NOT NULL,
    "DS_BASE" text NOT NULL,
    "NU_VERSAO_REGRA" smallint NOT NULL,
    "CO_EXECUCAO" text NOT NULL,
    "DT_DECISAO" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "CK_CONTRATAPROV_COEXECUCAO" CHECK (("CO_EXECUCAO" ~ '^contr-[0-9]{8}T[0-9]{6}-[0-9a-f]{8}$'::text)),
    CONSTRAINT "CK_CONTRATAPROV_DSMOTIVO" CHECK (((length(btrim("DS_MOTIVO")) >= 1) AND (length(btrim("DS_MOTIVO")) <= 500))),
    CONSTRAINT "CK_CONTRATAPROV_DSVINCULO" CHECK (("DS_VINCULO" ~ '^[0-9a-f]{64}$'::text)),
    CONSTRAINT "CK_CONTRATAPROV_ESCOLHA" CHECK (
CASE "TP_SITUACAO"
    WHEN 'AMBIGUO'::text THEN (("CO_CANDIDATO_CONTRATACAO" IS NULL) AND (("TP_MOTIVO")::text = ANY ((ARRAY['NENHUMA_ALCANCADA'::character varying, 'MAIS_DE_UMA_AMPLA'::character varying, 'NENHUMA_AMPLA'::character varying])::text[])))
    WHEN 'CONTRATACAO'::text THEN (("CO_CANDIDATO_CONTRATACAO" = "CO_CANDIDATO_APROVADO") AND (("TP_MOTIVO")::text = ANY ((ARRAY['UNICA_ALCANCADA'::character varying, 'AMPLA_ALCANCADA'::character varying, 'HERDADA'::character varying, 'ADMISSAO_NO_RH'::character varying])::text[])))
    ELSE (("CO_CANDIDATO_CONTRATACAO" IS NOT NULL) AND ("CO_CANDIDATO_CONTRATACAO" <> "CO_CANDIDATO_APROVADO") AND (("TP_MOTIVO")::text = ANY ((ARRAY['UNICA_ALCANCADA'::character varying, 'AMPLA_ALCANCADA'::character varying, 'HERDADA'::character varying, 'ADMISSAO_NO_RH'::character varying])::text[])))
END),
    CONSTRAINT "CK_CONTRATAPROV_NUVERSAO" CHECK (("NU_VERSAO_REGRA" > 0)),
    CONSTRAINT "CK_CONTRATAPROV_TPMOTIVO" CHECK ((("TP_MOTIVO")::text = ANY ((ARRAY['UNICA_ALCANCADA'::character varying, 'AMPLA_ALCANCADA'::character varying, 'HERDADA'::character varying, 'ADMISSAO_NO_RH'::character varying, 'NENHUMA_ALCANCADA'::character varying, 'MAIS_DE_UMA_AMPLA'::character varying, 'NENHUMA_AMPLA'::character varying])::text[]))),
    CONSTRAINT "CK_CONTRATAPROV_TPSITUACAO" CHECK ((("TP_SITUACAO")::text = ANY ((ARRAY['CONTRATACAO'::character varying, 'OUTRA_LISTA'::character varying, 'AMBIGUO'::character varying])::text[])))
);

CREATE TABLE public."TB_PERFIL_USUARIO" (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    email text,
    nome text,
    perfil text DEFAULT 'usuario'::text NOT NULL,
    ativo boolean DEFAULT true NOT NULL,
    p_ind boolean DEFAULT false NOT NULL,
    p_cores boolean DEFAULT false NOT NULL,
    p_paineis boolean DEFAULT false NOT NULL,
    p_config boolean DEFAULT false NOT NULL,
    p_admin boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    avatar_source text DEFAULT 'INITIALS'::text NOT NULL,
    avatar_url text,
    avatar_config jsonb DEFAULT '{}'::jsonb NOT NULL,
    google_avatar_url text,
    "CO_COORDENACAO" text,
    CONSTRAINT perfis_usuarios_avatar_source_check CHECK ((avatar_source = ANY (ARRAY['GOOGLE'::text, 'UPLOADED'::text, 'GENERATED'::text, 'INITIALS'::text])))
);

CREATE UNLOGGED TABLE private."TA_CANDIDATO_APROVADO_AREA" (
    "CO_AREA" text NOT NULL,
    "DS_LISTAS" json NOT NULL,
    "DS_DICIONARIOS" json NOT NULL,
    "DS_LINHAS" json NOT NULL,
    "QT_CANDIDATOS" integer NOT NULL,
    "DS_VERSAO_DADOS" text NOT NULL,
    "DT_GERACAO" timestamp with time zone NOT NULL,
    "NU_DURACAO_MS" integer NOT NULL
);

CREATE TABLE private."TL_ALTERACAO_CACHE" (
    "CO_ALTERACAO_CACHE" bigint NOT NULL,
    "TP_CACHE" character varying(20) NOT NULL,
    "CO_AREA" text NOT NULL,
    "NO_TABELA_ORIGEM" character varying(63) NOT NULL,
    "DT_ALTERACAO" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "CK_TLALTERCACHE_TPCACHE" CHECK ((("TP_CACHE")::text = ANY (ARRAY[('APROVADOS'::character varying)::text, ('ANALISES'::character varying)::text, ('ENTREVISTAS'::character varying)::text])))
);

ALTER TABLE ONLY public."TB_AREA" ADD CONSTRAINT "PK_TB_AREA" PRIMARY KEY ("CO_AREA");
ALTER TABLE ONLY public."TB_MONITORAMENTO_INDIGENA" ADD CONSTRAINT monitoramento_indigena_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public."TB_LISTA_APROVADO" ADD CONSTRAINT listas_aprovados_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public."TB_CANDIDATO_APROVADO" ADD CONSTRAINT lista_aprovados_candidatos_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public."TB_CONTRATACAO_APROVADO" ADD CONSTRAINT "PK_CONTRATACAO_APROVADO" PRIMARY KEY ("CO_CANDIDATO_APROVADO");
ALTER TABLE ONLY public."TB_PERFIL_USUARIO" ADD CONSTRAINT perfis_usuarios_pkey PRIMARY KEY (id);
ALTER TABLE ONLY private."TA_CANDIDATO_APROVADO_AREA" ADD CONSTRAINT "PK_TA_CANDIDATO_APROVADO_AREA" PRIMARY KEY ("CO_AREA");
ALTER TABLE ONLY private."TL_ALTERACAO_CACHE" ADD CONSTRAINT "PK_TL_ALTERACAO_CACHE" PRIMARY KEY ("CO_ALTERACAO_CACHE");
ALTER TABLE private."TL_ALTERACAO_CACHE" ALTER COLUMN "CO_ALTERACAO_CACHE" ADD GENERATED ALWAYS AS IDENTITY;

CREATE FUNCTION private."FC_CACHE_DESATUALIZADO"(p_tipo text, p_area text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists (
    select 1 from private."TL_ALTERACAO_CACHE" t
     where t."TP_CACHE" = p_tipo and t."CO_AREA" = p_area
  );
$$;

CREATE FUNCTION private."FC_MONTAR_APROVADOS_AREA"(p_area text, p_editais uuid[], OUT p_listas json, OUT p_dicionarios json, OUT p_linhas json, OUT p_total integer) RETURNS record
    LANGUAGE plpgsql STABLE
    SET search_path TO ''
    SET work_mem TO '64MB'
    SET jit TO 'off'
    AS $$
begin
  with listas as (
    select l.id, l.edital_id, m.edital, m.unidade, l.ativo, l.arquivo_nome, l.importado_em,
           (row_number() over (order by m.edital, l.id) - 1)::integer as i
      from public."TB_LISTA_APROVADO" l
      join public."TB_MONITORAMENTO_INDIGENA" m on m.id::text = l.edital_id
     where l.vigente is true
       and m."CO_AREA" = p_area
       and not private."FC_EH_TREINAMENTO"(m."ST_TREINAMENTO")
       and (p_editais is null or m.id = any (p_editais))
  ), cand as materialized (
    select c.id, li.i as lista, li.edital, c.cargo, c.classificacao, c.nota, c.nome,
           c.modalidade, c.status, c.processo_sei, c.matricula, c.sub_judice, c.codigo_vaga,
           c.alterado_judicialmente, c.nota_original, c.modalidade_original, c.classificacao_original
      from listas li
      join public."TB_CANDIDATO_APROVADO" c on c.lista_id = li.id
     where c.removido_em is null
  ), d_cargo as (
    select x.v, (row_number() over (order by x.v) - 1)::integer as i
      from (select distinct cargo as v from cand where cargo is not null) x
  ), d_modalidade as (
    select x.v, (row_number() over (order by x.v) - 1)::integer as i
      from (select distinct modalidade as v from cand where modalidade is not null) x
  ), d_status as (
    select x.v, (row_number() over (order by x.v) - 1)::integer as i
      from (select distinct status as v from cand where status is not null) x
  ), d_codigo as (
    select x.v, (row_number() over (order by x.v) - 1)::integer as i
      from (select distinct codigo_vaga as v from cand where codigo_vaga is not null) x
  )
  select
    (select coalesce(json_agg(json_build_array(
              li.id, li.edital_id, li.edital, li.unidade, li.ativo, li.arquivo_nome, li.importado_em
            ) order by li.i), '[]'::json)
       from listas li),
    json_build_object(
      'cargo', (select coalesce(json_agg(d.v order by d.i), '[]'::json) from d_cargo d),
      'modalidade', (select coalesce(json_agg(d.v order by d.i), '[]'::json) from d_modalidade d),
      'status', (select coalesce(json_agg(d.v order by d.i), '[]'::json) from d_status d),
      'codigo_vaga', (select coalesce(json_agg(d.v order by d.i), '[]'::json) from d_codigo d),
      -- Contratado em outra lista (20261024120000): id → [situação, motivo], só das linhas Contratado
      -- que o job decidiu (CONTRATACAO, OUTRA_LISTA ou AMBIGUO).
      'contratacao', (select coalesce(json_object_agg(x."CO_CANDIDATO_APROVADO", json_build_array(
                         x."TP_SITUACAO", x."DS_MOTIVO")), '{}'::json)
                        from public."TB_CONTRATACAO_APROVADO" x
                        join cand c on c.id = x."CO_CANDIDATO_APROVADO"
                       where c.status = 'Contratado')
    ),
    -- A ordem da função antiga; o id só desempata (antes o empate saía em qualquer ordem).
    (select coalesce(json_agg(
              case when c.alterado_judicialmente then json_build_array(
                c.id, c.lista, dc.i, c.classificacao, c.nota, c.nome, dm.i,
                ds.i, c.processo_sei, c.matricula, c.sub_judice, dv.i,
                true, c.nota_original, c.modalidade_original, c.classificacao_original
              ) else json_build_array(
                c.id, c.lista, dc.i, c.classificacao, c.nota, c.nome, dm.i,
                ds.i, c.processo_sei, c.matricula, c.sub_judice, dv.i
              ) end
            order by c.edital, c.cargo, c.classificacao nulls last, c.nome, c.id), '[]'::json)
       from cand c
       left join d_cargo dc on dc.v = c.cargo
       left join d_modalidade dm on dm.v = c.modalidade
       left join d_status ds on ds.v = c.status
       left join d_codigo dv on dv.v = c.codigo_vaga)
  into p_listas, p_dicionarios, p_linhas;

  p_total := json_array_length(p_linhas);
end;
$$;

CREATE FUNCTION public.atualizar_cache_aprovados(p_area text DEFAULT NULL::text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    SET lock_timeout TO '3s'
    AS $$
declare
  v_area text;
  v_inicio timestamptz;
  v_montado record;
  v_resultado jsonb := '[]'::jsonb;
begin
  if p_area is not null
     and not exists (select 1 from public."TB_AREA" a where a."CO_AREA" = lower(btrim(p_area))) then
    raise exception 'Área inválida: %', p_area using errcode = '22023';
  end if;

  for v_area in
    select a."CO_AREA" from public."TB_AREA" a
     where p_area is null or a."CO_AREA" = lower(btrim(p_area))
     order by a."CO_AREA"
  loop
    -- Uma montagem por área de cada vez (a RPC que já tem a trava a reobtém).
    if not pg_try_advisory_xact_lock(hashtext('aprovados_area:' || v_area)::bigint) then
      v_resultado := v_resultado || jsonb_build_object('area', v_area, 'ok', false, 'erro', 'ocupado');
      continue;
    end if;
    begin
      v_inicio := clock_timestamp();
      -- As marcas saem ANTES da montagem: mudança confirmada durante a montagem
      -- deixa marca nova e o pacote é refeito na próxima rodada.
      delete from private."TL_ALTERACAO_CACHE" t
       where t."TP_CACHE" = 'APROVADOS' and t."CO_AREA" = v_area;
      select * into v_montado from private."FC_MONTAR_APROVADOS_AREA"(v_area, null);

      insert into private."TA_CANDIDATO_APROVADO_AREA" as c (
        "CO_AREA", "DS_LISTAS", "DS_DICIONARIOS", "DS_LINHAS", "QT_CANDIDATOS",
        "DS_VERSAO_DADOS", "DT_GERACAO", "NU_DURACAO_MS"
      ) values (
        v_area, v_montado.p_listas, v_montado.p_dicionarios, v_montado.p_linhas,
        v_montado.p_total, (extract(epoch from v_inicio) * 1000000)::bigint::text, v_inicio,
        (extract(epoch from clock_timestamp() - v_inicio) * 1000)::integer
      )
      on conflict ("CO_AREA") do update set
        "DS_LISTAS" = excluded."DS_LISTAS",
        "DS_DICIONARIOS" = excluded."DS_DICIONARIOS",
        "DS_LINHAS" = excluded."DS_LINHAS",
        "QT_CANDIDATOS" = excluded."QT_CANDIDATOS",
        "DS_VERSAO_DADOS" = excluded."DS_VERSAO_DADOS",
        "DT_GERACAO" = excluded."DT_GERACAO",
        "NU_DURACAO_MS" = excluded."NU_DURACAO_MS";

      v_resultado := v_resultado || jsonb_build_object(
        'area', v_area, 'ok', true, 'candidatos', v_montado.p_total,
        'ms', (extract(epoch from clock_timestamp() - v_inicio) * 1000)::integer);
    exception when others then
      -- Nunca derruba quem chamou: a RPC monta na hora (e as marcas voltam).
      raise warning 'Pacote da lista de aprovados (%) não foi remontado: % (%)', v_area, sqlerrm, sqlstate;
      v_resultado := v_resultado || jsonb_build_object('area', v_area, 'ok', false, 'erro', sqlerrm);
    end;
  end loop;

  return v_resultado;
end;
$$;

CREATE FUNCTION public.listar_candidatos_aprovados_compacto(p_area text DEFAULT NULL::text, p_versao text DEFAULT NULL::text) RETURNS json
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

  -- Quem vê a área inteira e encontrou o pacote vencido (ou sem pacote) remonta e
  -- grava. Falhou a gravação (transação só de leitura, trava), monta na hora abaixo.
  if v_visiveis is null and (v_sujo or not v_tem_cache)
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
