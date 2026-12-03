/*
  O banco de 02/12/2026 (supabase/esquema-atual.sql) no que get_selecao_da_area lê: as tabelas
  e as chaves, e as funções como estão em produção, copiadas do retrato sem mudança (o md5 do
  prosrc de get_selecao_da_area é o da guarda da migration 20261202120000). Sem dado.
  Quem usa: tests/apoio/banco-da-selecao.ts.
*/

CREATE FUNCTION private."FC_NUMERO_EDITAL"(p_texto text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    SET search_path TO ''
    AS $$
  -- "06/2026", "6/2026 (sanitarista)", "Edital 06/2026" -> "6/2026"
  select ltrim(m[1], '0') || '/' || m[2]
    from regexp_match(coalesce(p_texto, ''), '(\d{1,4})\s*/\s*(\d{4})') m;
$$;

CREATE FUNCTION private."FC_TEXTO_BUSCA_RECURSO"(p_texto text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    SET search_path TO ''
    AS $$
  select btrim(regexp_replace(
    translate(lower(coalesce(p_texto, '')), 'áàâãäåéèêëíìîïóòôõöúùûüçñ', 'aaaaaaeeeeiiiiooooouuuucn'),
    '\s+', ' ', 'g'));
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

CREATE TABLE public."TB_SELECAO_VAGA" (
    "CO_SELECAO_VAGA" uuid DEFAULT gen_random_uuid() NOT NULL,
    "CO_AREA" text NOT NULL,
    "CO_MONITORAMENTO" uuid,
    "DS_EDITAL" text NOT NULL,
    "CO_VAGA" text,
    "DS_VAGA_PLANILHA" text NOT NULL,
    "NO_UNIDADE" text,
    "NO_CARGO" text,
    "QT_INSCRITO" integer,
    "QT_APTO_ANALISE" integer,
    "QT_CANCELADO" integer,
    "QT_REPROVADO_QUESTIONARIO" integer,
    "QT_ELIMINADO_NOTA" integer,
    "QT_REPROVADO_ANALISE" integer,
    "QT_TRIADO" integer,
    "QT_TOTAL_ELIMINADO" integer,
    "QT_CONVOCADO_PLANILHA" integer,
    "DS_OBSERVACAO" text,
    "DS_CHAVE_ORIGEM" text NOT NULL,
    "CO_SYNC" text,
    "ST_REGISTRO_ATIVO" character varying(1) DEFAULT 'S'::character varying NOT NULL,
    "DT_CRIACAO" timestamp with time zone DEFAULT now() NOT NULL,
    "DT_ATUALIZACAO" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "CK_SELECAOVAGA_COVAGA" CHECK ((("CO_VAGA" IS NULL) OR ("CO_VAGA" ~ '^[0-9]{1,20}$'::text))),
    CONSTRAINT "CK_SELECAOVAGA_STREGATIVO" CHECK ((("ST_REGISTRO_ATIVO")::text = ANY (ARRAY[('S'::character varying)::text, ('N'::character varying)::text]))),
    CONSTRAINT "CK_SELECAOVAGA_TAMANHOS" CHECK (((length("DS_EDITAL") <= 120) AND (length("DS_VAGA_PLANILHA") <= 400) AND (COALESCE(length("NO_UNIDADE"), 0) <= 200) AND (COALESCE(length("NO_CARGO"), 0) <= 400) AND (COALESCE(length("DS_OBSERVACAO"), 0) <= 1000)))
);

CREATE TABLE public."TB_ENTREVISTA" (
    "CO_ENTREVISTA" uuid DEFAULT gen_random_uuid() NOT NULL,
    "CO_AREA" text NOT NULL,
    "CO_MONITORAMENTO" uuid,
    "CO_ANALISE_CURRICULAR" uuid,
    "TP_LIGACAO_ANALISE" text,
    "NO_UNIDADE" text NOT NULL,
    "DS_EDITAL" text NOT NULL,
    "CO_VAGA" text NOT NULL,
    "NO_CANDIDATO" text NOT NULL,
    "CO_CANDIDATO" text,
    "DS_MODALIDADE" text,
    "NO_CARGO" text,
    "VL_NOTA_TOTAL" numeric(6,2),
    "TP_PARECER" text DEFAULT 'SEM_PARECER'::text NOT NULL,
    "ST_COMPARECEU" character varying(1),
    "DS_LINK_PLANILHA" text,
    "TP_ORIGEM" text DEFAULT 'planilha'::text NOT NULL,
    "DS_CHAVE_ORIGEM" text NOT NULL,
    "CO_SYNC" text,
    "ST_ATIVO" character varying(1) DEFAULT 'S'::character varying NOT NULL,
    "DT_CRIACAO" timestamp with time zone DEFAULT now() NOT NULL,
    "DT_ATUALIZACAO" timestamp with time zone DEFAULT now() NOT NULL,
    "CO_ROTEIRO" uuid,
    "NU_BANCA" smallint,
    "DS_JUSTIFICATIVA_BANCA" text,
    "DT_CONCLUSAO" timestamp with time zone,
    "CO_USUARIO_CONCLUSAO" uuid,
    CONSTRAINT "CK_ENTREVISTA_CONCLUSAO" CHECK ((("DT_CONCLUSAO" IS NOT NULL) OR ("CO_USUARIO_CONCLUSAO" IS NULL))),
    CONSTRAINT "CK_ENTREVISTA_DSJUSTIFICATIVABANCA" CHECK ((COALESCE(length("DS_JUSTIFICATIVA_BANCA"), 0) <= 4000)),
    CONSTRAINT "CK_ENTREVISTA_STATIVO" CHECK ((("ST_ATIVO")::text = ANY (ARRAY[('S'::character varying)::text, ('N'::character varying)::text]))),
    CONSTRAINT "CK_ENTREVISTA_STCOMPARECEU" CHECK ((("ST_COMPARECEU")::text = ANY (ARRAY[('S'::character varying)::text, ('N'::character varying)::text]))),
    CONSTRAINT "CK_ENTREVISTA_TAMANHOS" CHECK (((length("NO_UNIDADE") <= 200) AND (length("DS_EDITAL") <= 120) AND (length("CO_VAGA") <= 60) AND (length("NO_CANDIDATO") <= 200) AND (COALESCE(length("CO_CANDIDATO"), 0) <= 60) AND (COALESCE(length("DS_MODALIDADE"), 0) <= 300) AND (COALESCE(length("NO_CARGO"), 0) <= 400) AND (COALESCE(length("DS_LINK_PLANILHA"), 0) <= 500))),
    CONSTRAINT "CK_ENTREVISTA_TPLIGACAO" CHECK (((("CO_ANALISE_CURRICULAR" IS NULL) AND ("TP_LIGACAO_ANALISE" IS NULL)) OR (("CO_ANALISE_CURRICULAR" IS NOT NULL) AND ("TP_LIGACAO_ANALISE" = ANY (ARRAY['codigo'::text, 'nome'::text]))))),
    CONSTRAINT "CK_ENTREVISTA_TPORIGEM" CHECK (("TP_ORIGEM" = ANY (ARRAY['planilha'::text, 'sistema'::text]))),
    CONSTRAINT "CK_ENTREVISTA_TPPARECER" CHECK (("TP_PARECER" = ANY (ARRAY['APTO'::text, 'INAPTO'::text, 'SEM_PARECER'::text])))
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

CREATE TABLE public."TL_SYNC_SELECAO" (
    "CO_SYNC" text NOT NULL,
    "DT_INICIO" timestamp with time zone DEFAULT now() NOT NULL,
    "DT_FIM" timestamp with time zone,
    "QT_LINHA" integer DEFAULT 0 NOT NULL,
    "QT_SEM_EDITAL" integer,
    "QT_DESATIVADA" integer,
    "TP_SITUACAO" text DEFAULT 'EM_ANDAMENTO'::text NOT NULL,
    "DS_MENSAGEM" text,
    CONSTRAINT "CK_SYNCSELECAO_COSYNC" CHECK (("CO_SYNC" ~ '^[A-Za-z0-9_-]{8,80}$'::text)),
    CONSTRAINT "CK_SYNCSELECAO_TPSITUACAO" CHECK (("TP_SITUACAO" = ANY (ARRAY['EM_ANDAMENTO'::text, 'CONCLUIDA'::text, 'RECUSADA'::text, 'FALHOU'::text])))
);

ALTER TABLE ONLY public."TB_AREA" ADD CONSTRAINT "PK_TB_AREA" PRIMARY KEY ("CO_AREA");
ALTER TABLE ONLY public."TB_MONITORAMENTO_INDIGENA" ADD CONSTRAINT monitoramento_indigena_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public."TB_SELECAO_VAGA" ADD CONSTRAINT "PK_TB_SELECAO_VAGA" PRIMARY KEY ("CO_SELECAO_VAGA");
ALTER TABLE ONLY public."TB_ENTREVISTA" ADD CONSTRAINT "PK_TB_ENTREVISTA" PRIMARY KEY ("CO_ENTREVISTA");
ALTER TABLE ONLY public."TB_LISTA_APROVADO" ADD CONSTRAINT listas_aprovados_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public."TB_CANDIDATO_APROVADO" ADD CONSTRAINT lista_aprovados_candidatos_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public."TB_CONTRATACAO_APROVADO" ADD CONSTRAINT "PK_CONTRATACAO_APROVADO" PRIMARY KEY ("CO_CANDIDATO_APROVADO");
ALTER TABLE ONLY public."TL_SYNC_SELECAO" ADD CONSTRAINT "PK_TL_SYNC_SELECAO" PRIMARY KEY ("CO_SYNC");

CREATE FUNCTION private."FC_EM_OUTRA_LISTA"(p_candidato uuid) RETURNS boolean
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  select coalesce(
    (select x."TP_SITUACAO" = 'OUTRA_LISTA' from public."TB_CONTRATACAO_APROVADO" x
      where x."CO_CANDIDATO_APROVADO" = p_candidato),
    -- Duas buscas pela chave (a linha, depois a anterior): sem junção, o plano não varre as tabelas.
    exists (select 1 from public."TB_CONTRATACAO_APROVADO" x
             where x."CO_CANDIDATO_APROVADO" = (select c."CO_CANDIDATO_ANTERIOR" from public."TB_CANDIDATO_APROVADO" c
                                                  where c.id = p_candidato)
               and x."TP_SITUACAO" = 'OUTRA_LISTA'));
$$;

CREATE FUNCTION private."FC_ENTREVISTAS_VIGENTES"(p_area text DEFAULT NULL::text) RETURNS SETOF uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select distinct on (coalesce(e."CO_ANALISE_CURRICULAR"::text,
                               'candidato:' || coalesce(e."CO_MONITORAMENTO"::text, '') || '|' || e."CO_VAGA" || '|' || e."CO_CANDIDATO",
                               'entrevista:' || e."CO_ENTREVISTA"::text))
         e."CO_ENTREVISTA"
    from public."TB_ENTREVISTA" e
   where e."ST_ATIVO" = 'S'
     and (p_area is null or e."CO_AREA" = p_area)
   order by coalesce(e."CO_ANALISE_CURRICULAR"::text,
                     'candidato:' || coalesce(e."CO_MONITORAMENTO"::text, '') || '|' || e."CO_VAGA" || '|' || e."CO_CANDIDATO",
                     'entrevista:' || e."CO_ENTREVISTA"::text),
            (e."TP_PARECER" in ('APTO', 'INAPTO')) desc,
            (e."VL_NOTA_TOTAL" is not null) desc,
            (e."TP_ORIGEM" = 'sistema') desc,
            e."DT_ATUALIZACAO" desc,
            e."CO_ENTREVISTA" desc;
$$;

CREATE FUNCTION public.get_selecao_da_area(p_area text) RETURNS json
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
    with s as (
      select s.*, private."FC_NUMERO_EDITAL"(s."DS_EDITAL") as numero
        from public."TB_SELECAO_VAGA" s
       where s."CO_AREA" = p_area and s."ST_REGISTRO_ATIVO" = 'S'
         and (v_editais is null or s."CO_MONITORAMENTO" = any (v_editais))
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
    aprovados as (
      select l.edital_id, regexp_replace(coalesce(c.codigo_vaga, ''), '[^0-9]', '', 'g') as vaga,
             -- Quem foi contratado pela outra linha do edital (ampla x cota) é a mesma pessoa:
             -- conta uma vez, como já não conta nos contratados (20261110203000).
             (count(*) filter (where c.status is distinct from 'Contratado em outra lista'
                                 and not private."FC_EM_OUTRA_LISTA"(c.id)))::integer as total,
             (count(*) filter (where c.status in ('Contratado', 'Migração') and not private."FC_EM_OUTRA_LISTA"(c.id)))::integer as contratados
        from listas l
        join public."TB_CANDIDATO_APROVADO" c on c.lista_id = l.id and c.removido_em is null
       group by 1, 2
    ),
    -- Outras bancas (CESPE, FGV…): sem código numérico, o "id da vaga" da lista é
    -- o nome do cargo. Chave: o texto sem acento, caixa nem pontuação.
    aprovados_por_cargo as (
      select l.edital_id,
             btrim(regexp_replace(private."FC_TEXTO_BUSCA_RECURSO"(c.codigo_vaga), '[^a-z0-9]+', ' ', 'g')) as cargo,
             -- Quem foi contratado pela outra linha do edital (ampla x cota) é a mesma pessoa:
             -- conta uma vez, como já não conta nos contratados (20261110203000).
             (count(*) filter (where c.status is distinct from 'Contratado em outra lista'
                                 and not private."FC_EM_OUTRA_LISTA"(c.id)))::integer as total,
             (count(*) filter (where c.status in ('Contratado', 'Migração') and not private."FC_EM_OUTRA_LISTA"(c.id)))::integer as contratados
        from listas l
        join public."TB_CANDIDATO_APROVADO" c on c.lista_id = l.id and c.removido_em is null
       group by 1, 2
    ),
    linhas as (
      select s.*,
             m.edital as edital_cadastrado,
             (s.numero is not null and s.numero in (select x.numero from editais_com_entrevista x)) as usa_entrevistas,
             cv.qt as qt_convocado_entrevistas,
             exists (select 1 from listas l where l.edital_id = s."CO_MONITORAMENTO"::text) as tem_lista,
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
