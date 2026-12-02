/*
  O banco de 02/12/2026 (supabase/esquema-atual.sql) no que o relatório "editais por cargo" lê:
  as tabelas e as chaves, e as funções como estão em produção, copiadas do retrato sem mudança (o
  md5 do prosrc de FC_QUADRO_DA_VAGA e de FC_LINHAS_POR_CARGO_DO_PAINEL é o da guarda da
  migration 20261202180000). Sem dado. Quem usa: tests/apoio/banco-do-relatorio-por-cargo.ts.
*/

CREATE FUNCTION private."FC_EH_TREINAMENTO"(p_marca text) RETURNS boolean
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    SET search_path TO ''
    AS $$
  select coalesce(p_marca, 'N') = 'S';
$$;

CREATE FUNCTION private."FC_TEXTO_BUSCA_RECURSO"(p_texto text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    SET search_path TO ''
    AS $$
  select btrim(regexp_replace(
    translate(lower(coalesce(p_texto, '')), 'áàâãäåéèêëíìîïóòôõöúùûüçñ', 'aaaaaaeeeeiiiiooooouuuucn'),
    '\s+', ' ', 'g'));
$$;

CREATE FUNCTION private."FC_TOKENS_VAGA"(p_texto text) RETURNS text[]
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $_$
  select coalesce(array_agg(distinct t), '{}')
    from regexp_split_to_table(
           regexp_replace(
             translate(lower(
               regexp_replace(
                 regexp_replace(
                   regexp_replace(regexp_replace(coalesce(p_texto, ''), '\s+em\s+excel.*$', '', 'i'),
                                  '\([^)]*$', ' '),
                   '([a-záàâãäéèêëíìîïóòôõöúùûüç])(AC|AL|AM|AP|BA|CE|DF|ES|GO|MA|MG|MS|MT|PA|PB|PE|PI|PR|RJ|RN|RO|RR|RS|SC|SE|SP|TO)(?![A-Za-zÀ-ÿ0-9])',
                   '\1 \2', 'g'),
                 '\([^)]*\)', ' ', 'g')),
               'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),
             '[^a-z0-9]+', ' ', 'g'),
           ' ') t
   where t <> '' and t not in ('a', 'as', 'o', 'os', 'e', 'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'para');
$_$;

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

CREATE TABLE public."TB_QUADRO_VAGA_EDITAL" (
    "CO_QUADRO_VAGA" uuid DEFAULT gen_random_uuid() NOT NULL,
    "CO_MONITORAMENTO" uuid NOT NULL,
    "NU_ORDEM" smallint NOT NULL,
    "NO_CARGO" character varying(300) NOT NULL,
    "NO_LOTACAO" character varying(300),
    "DS_MODALIDADE_VAGA" jsonb DEFAULT '{}'::jsonb NOT NULL,
    "QT_VAGA_IMEDIATA" integer DEFAULT 0 NOT NULL,
    "ST_CADASTRO_RESERVA" character varying(1) DEFAULT 'N'::character varying NOT NULL,
    "TP_ORIGEM" character varying(10) DEFAULT 'PDF'::character varying NOT NULL,
    "DS_ARQUIVO_ORIGEM" character varying(300),
    "ST_REGISTRO_ATIVO" character varying(1) DEFAULT 'S'::character varying NOT NULL,
    "CO_USUARIO_ATUALIZACAO" uuid,
    "DT_CRIACAO" timestamp with time zone DEFAULT now() NOT NULL,
    "DT_DESATIVACAO" timestamp with time zone,
    CONSTRAINT "CK_QUADROVAGA_CARGO" CHECK (((length(btrim(("NO_CARGO")::text)) >= 1) AND (length(btrim(("NO_CARGO")::text)) <= 300))),
    CONSTRAINT "CK_QUADROVAGA_MODALIDADE" CHECK ((jsonb_typeof("DS_MODALIDADE_VAGA") = 'object'::text)),
    CONSTRAINT "CK_QUADROVAGA_QT" CHECK ((("QT_VAGA_IMEDIATA" >= 0) AND ("QT_VAGA_IMEDIATA" <= 9999))),
    CONSTRAINT "CK_QUADROVAGA_STATIVO" CHECK ((("ST_REGISTRO_ATIVO")::text = ANY (ARRAY[('S'::character varying)::text, ('N'::character varying)::text]))),
    CONSTRAINT "CK_QUADROVAGA_STCR" CHECK ((("ST_CADASTRO_RESERVA")::text = ANY (ARRAY[('S'::character varying)::text, ('N'::character varying)::text]))),
    CONSTRAINT "CK_QUADROVAGA_TPORIGEM" CHECK ((("TP_ORIGEM")::text = ANY (ARRAY[('PDF'::character varying)::text, ('MANUAL'::character varying)::text])))
);

CREATE TABLE public."TB_VAGA_IMEDIATA" (
    "CO_EDITAL" text NOT NULL,
    "CO_VAGA" text NOT NULL,
    "NO_CARGO" text,
    "QT_VAGA_IMEDIATA" integer DEFAULT 0 NOT NULL,
    "ST_QUADRO_MANUAL" character varying(1) DEFAULT 'N'::character varying NOT NULL,
    "DS_QUADRO_MANUAL" jsonb DEFAULT '{}'::jsonb NOT NULL,
    "CO_USUARIO_ATUALIZACAO" uuid NOT NULL,
    "DT_CRIACAO" timestamp with time zone DEFAULT now() NOT NULL,
    "DT_ATUALIZACAO" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "CK_VAGA_IMEDIATA_COVAGA" CHECK ((NULLIF(btrim("CO_VAGA"), ''::text) IS NOT NULL)),
    CONSTRAINT "CK_VAGA_IMEDIATA_QT" CHECK (("QT_VAGA_IMEDIATA" >= 0)),
    CONSTRAINT "CK_VAGA_IMEDIATA_QUADRO" CHECK ((jsonb_typeof("DS_QUADRO_MANUAL") = 'object'::text)),
    CONSTRAINT "CK_VAGA_IMEDIATA_STMANUAL" CHECK ((("ST_QUADRO_MANUAL")::text = ANY (ARRAY[('S'::character varying)::text, ('N'::character varying)::text])))
);

CREATE TABLE public."TB_CONVOCACAO_EDITAL" (
    "CO_EDITAL" text NOT NULL,
    "TP_CONVOCACAO" character varying(25) DEFAULT 'COM_PROPORCIONALIDADE'::character varying NOT NULL,
    "CO_MODELO" uuid,
    "QT_PADRAO_IMEDIATA" integer DEFAULT 0 NOT NULL,
    "CO_USUARIO_ATUALIZACAO" uuid NOT NULL,
    "DT_CRIACAO" timestamp with time zone DEFAULT now() NOT NULL,
    "DT_ATUALIZACAO" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "CK_CONV_EDITAL_QTPADRAO" CHECK (("QT_PADRAO_IMEDIATA" >= 0)),
    CONSTRAINT "CK_CONV_EDITAL_TPCONVOCACAO" CHECK ((("TP_CONVOCACAO")::text = ANY (ARRAY[('COM_PROPORCIONALIDADE'::character varying)::text, ('SEM_PROPORCIONALIDADE'::character varying)::text])))
);

CREATE TABLE public."TB_LOCAL_VAGA_EDITAL" (
    "CO_LOCAL_VAGA" uuid DEFAULT gen_random_uuid() NOT NULL,
    "CO_MONITORAMENTO" uuid NOT NULL,
    "CO_MUNICIPIO_IBGE" integer,
    "NO_MUNICIPIO" character varying(100),
    "SG_UF" character varying(2) NOT NULL,
    "NO_CARGO" character varying(300),
    "NO_LOTACAO" character varying(300),
    "QT_VAGA" integer,
    "ST_CADASTRO_RESERVA" character varying(1) DEFAULT 'N'::character varying NOT NULL,
    "TP_ORIGEM" character varying(10) DEFAULT 'PDF'::character varying NOT NULL,
    "DS_ARQUIVO_ORIGEM" character varying(500),
    "DS_PAGINA_ORIGEM" character varying(100),
    "DS_OBSERVACAO" character varying(300),
    "ST_REGISTRO_ATIVO" character varying(1) DEFAULT 'S'::character varying NOT NULL,
    "DT_CRIACAO" timestamp with time zone DEFAULT now() NOT NULL,
    "DT_DESATIVACAO" timestamp with time zone,
    CONSTRAINT "CK_LOCALVAGA_MUNICIPIO" CHECK ((("CO_MUNICIPIO_IBGE" >= 1100000) AND ("CO_MUNICIPIO_IBGE" <= 5399999))),
    CONSTRAINT "CK_LOCALVAGA_MUNICIPIOUF" CHECK ((("CO_MUNICIPIO_IBGE" IS NULL) OR (("SG_UF")::text =
CASE ("CO_MUNICIPIO_IBGE" / 100000)
    WHEN 11 THEN 'RO'::text
    WHEN 12 THEN 'AC'::text
    WHEN 13 THEN 'AM'::text
    WHEN 14 THEN 'RR'::text
    WHEN 15 THEN 'PA'::text
    WHEN 16 THEN 'AP'::text
    WHEN 17 THEN 'TO'::text
    WHEN 21 THEN 'MA'::text
    WHEN 22 THEN 'PI'::text
    WHEN 23 THEN 'CE'::text
    WHEN 24 THEN 'RN'::text
    WHEN 25 THEN 'PB'::text
    WHEN 26 THEN 'PE'::text
    WHEN 27 THEN 'AL'::text
    WHEN 28 THEN 'SE'::text
    WHEN 29 THEN 'BA'::text
    WHEN 31 THEN 'MG'::text
    WHEN 32 THEN 'ES'::text
    WHEN 33 THEN 'RJ'::text
    WHEN 35 THEN 'SP'::text
    WHEN 41 THEN 'PR'::text
    WHEN 42 THEN 'SC'::text
    WHEN 43 THEN 'RS'::text
    WHEN 50 THEN 'MS'::text
    WHEN 51 THEN 'MT'::text
    WHEN 52 THEN 'GO'::text
    WHEN 53 THEN 'DF'::text
    ELSE NULL::text
END))),
    CONSTRAINT "CK_LOCALVAGA_NOMUNICIPIO" CHECK ((("CO_MUNICIPIO_IBGE" IS NULL) = ("NO_MUNICIPIO" IS NULL))),
    CONSTRAINT "CK_LOCALVAGA_QT" CHECK ((("QT_VAGA" >= 0) AND ("QT_VAGA" <= 9999))),
    CONSTRAINT "CK_LOCALVAGA_STATIVO" CHECK ((("ST_REGISTRO_ATIVO")::text = ANY (ARRAY[('S'::character varying)::text, ('N'::character varying)::text]))),
    CONSTRAINT "CK_LOCALVAGA_STCR" CHECK ((("ST_CADASTRO_RESERVA")::text = ANY (ARRAY[('S'::character varying)::text, ('N'::character varying)::text]))),
    CONSTRAINT "CK_LOCALVAGA_TPORIGEM" CHECK ((("TP_ORIGEM")::text = ANY (ARRAY[('PDF'::character varying)::text, ('NOME_VAGA'::character varying)::text, ('MANUAL'::character varying)::text]))),
    CONSTRAINT "CK_LOCALVAGA_UF" CHECK ((("SG_UF")::text = ANY (ARRAY[('RO'::character varying)::text, ('AC'::character varying)::text, ('AM'::character varying)::text, ('RR'::character varying)::text, ('PA'::character varying)::text, ('AP'::character varying)::text, ('TO'::character varying)::text, ('MA'::character varying)::text, ('PI'::character varying)::text, ('CE'::character varying)::text, ('RN'::character varying)::text, ('PB'::character varying)::text, ('PE'::character varying)::text, ('AL'::character varying)::text, ('SE'::character varying)::text, ('BA'::character varying)::text, ('MG'::character varying)::text, ('ES'::character varying)::text, ('RJ'::character varying)::text, ('SP'::character varying)::text, ('PR'::character varying)::text, ('SC'::character varying)::text, ('RS'::character varying)::text, ('MS'::character varying)::text, ('MT'::character varying)::text, ('GO'::character varying)::text, ('DF'::character varying)::text])))
);

ALTER TABLE ONLY public."TB_MONITORAMENTO_INDIGENA" ADD CONSTRAINT monitoramento_indigena_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public."TB_SELECAO_VAGA" ADD CONSTRAINT "PK_TB_SELECAO_VAGA" PRIMARY KEY ("CO_SELECAO_VAGA");
ALTER TABLE ONLY public."TB_LISTA_APROVADO" ADD CONSTRAINT listas_aprovados_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public."TB_CANDIDATO_APROVADO" ADD CONSTRAINT lista_aprovados_candidatos_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public."TB_ENTREVISTA" ADD CONSTRAINT "PK_TB_ENTREVISTA" PRIMARY KEY ("CO_ENTREVISTA");
ALTER TABLE ONLY public."TB_QUADRO_VAGA_EDITAL" ADD CONSTRAINT "PK_TB_QUADRO_VAGA_EDITAL" PRIMARY KEY ("CO_QUADRO_VAGA");
ALTER TABLE ONLY public."TB_VAGA_IMEDIATA" ADD CONSTRAINT "PK_VAGA_IMEDIATA" PRIMARY KEY ("CO_EDITAL", "CO_VAGA");
ALTER TABLE ONLY public."TB_CONVOCACAO_EDITAL" ADD CONSTRAINT "PK_CONVOCACAO_EDITAL" PRIMARY KEY ("CO_EDITAL");
ALTER TABLE ONLY public."TB_LOCAL_VAGA_EDITAL" ADD CONSTRAINT "PK_TB_LOCAL_VAGA_EDITAL" PRIMARY KEY ("CO_LOCAL_VAGA");

CREATE FUNCTION private."FC_QUADRO_DA_VAGA"(p_edital uuid, p_nome_vaga text) RETURNS uuid
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $_$
  with n as (select private."FC_TOKENS_VAGA"(p_nome_vaga) t),
  q as (
    select c."CO_QUADRO_VAGA" id, private."FC_TOKENS_VAGA"(c."NO_CARGO") tc, private."FC_TOKENS_VAGA"(c."NO_LOTACAO") tl
      from public."TB_QUADRO_VAGA_EDITAL" c
     where c."CO_MONITORAMENTO" = p_edital and c."ST_REGISTRO_ATIVO" = 'S'
  ),
  -- Cargo inteiro contido no nome da vaga; fica o cargo mais específico.
  cargo as (
    select q.id, cardinality(q.tc) nc, cardinality(q.tl) nl, cardinality(q.tl) > 0 and q.tl <@ n.t lotacao,
           -- O que sobra do nome além do cargo ("polo base bauru") não pode contradizer a lotação da linha.
           cardinality(q.tl) = 0 or array(
             select t from unnest(n.t) t
              where not t = any (q.tc) and t !~ '^\d+$' and t not in ('vaga', 'vagas', 'cadastro', 'reserva', 'cr')
           ) <@ q.tl compativel
      from q, n where cardinality(q.tc) > 0 and q.tc <@ n.t
  ),
  melhor as (select * from cargo where nc = (select max(nc) from cargo)),
  -- A lotação no nome decide entre as linhas do mesmo cargo.
  com_lotacao as (select * from melhor where lotacao and nl = (select max(nl) from melhor where lotacao))
  select case
           when (select count(*) from com_lotacao) = 1 then (select id from com_lotacao)
           when (select count(*) from com_lotacao) = 0 and (select count(*) from melhor) = 1
            and (select compativel from melhor) then (select id from melhor)
         end;
$_$;

CREATE FUNCTION private."FC_LINHAS_POR_CARGO_DO_PAINEL"(p_area text) RETURNS jsonb
    LANGUAGE plpgsql STABLE
    SET search_path TO ''
    AS $_$
declare
  v_editais uuid[];
  v_resultado json;
  v_aplicado jsonb;
begin
  -- Sem o recorte do usuário: o cálculo vale para a área inteira; o recorte é aplicado na leitura.
  v_editais := null;

  v_resultado := (
    with ed as (
      select m.id, m.edital, m.unidade, m.inscritos
        from public."TB_MONITORAMENTO_INDIGENA" m
       where m."CO_AREA" = p_area and m.ativo
         and not private."FC_EH_TREINAMENTO"(m."ST_TREINAMENTO")
         and (v_editais is null or m.id = any (v_editais))
    ),
    -- As vagas da Seleção (aba Resultado da Auditoria).
    sel as (
      select s."CO_SELECAO_VAGA" as id, s."CO_MONITORAMENTO" as edital_id,
             s."CO_VAGA" as vaga, s."NO_CARGO" as cargo, s."NO_UNIDADE" as unidade,
             s."QT_INSCRITO" as inscritos,
             -- A 2ª vaga de mesmo código (chave com #2…) não recebe de novo os mesmos aprovados.
             s."DS_CHAVE_ORIGEM" !~ '#[0-9]+$' as recebe_aprovados,
             btrim(regexp_replace(private."FC_TEXTO_BUSCA_RECURSO"(s."DS_VAGA_PLANILHA"), '[^a-z0-9]+', ' ', 'g')) as vaga_nome
        from public."TB_SELECAO_VAGA" s
        join ed on ed.id = s."CO_MONITORAMENTO"
       where s."ST_REGISTRO_ATIVO" = 'S'
    ),
    listas as (
      select l.id, ed.id as edital_id
        from ed
        join public."TB_LISTA_APROVADO" l on l.edital_id = ed.id::text and l.vigente is true and l.ativo
    ),
    -- Os aprovados de cada vaga da lista (o "id da vaga" da planilha importada).
    ap as (
      select l.edital_id, c.codigo_vaga, min(c.cargo) as cargo, count(*)::integer as total,
             regexp_replace(coalesce(c.codigo_vaga, ''), '[^0-9]', '', 'g') as vaga_num,
             btrim(regexp_replace(private."FC_TEXTO_BUSCA_RECURSO"(c.codigo_vaga), '[^a-z0-9]+', ' ', 'g')) as vaga_nome
        from listas l
        join public."TB_CANDIDATO_APROVADO" c on c.lista_id = l.id and c.removido_em is null
       group by l.edital_id, c.codigo_vaga
    ),
    -- Cada vaga da lista casada com a da Seleção (as regras de get_selecao_da_area).
    par as (
      select s.id as sel_id, a.edital_id, a.codigo_vaga, a.cargo, a.total
        from sel s
        join ap a on a.edital_id = s.edital_id
       where s.recebe_aprovados
         and ((s.vaga is not null and a.vaga_num = s.vaga)
           or (s.vaga is null and a.vaga_nome <> '' and a.vaga_nome = s.vaga_nome))
    ),
    linhas as (
      select s.edital_id, ed.edital, ed.unidade as unidade_do_edital,
             coalesce(nullif(btrim(s.unidade), ''), ed.unidade) as unidade,
             s.vaga as codigo_vaga,
             case when s.cargo ~ '^[0-9]+$' then coalesce(
                    (select min(p.cargo) from par p where p.sel_id = s.id),
                    (select min(e."NO_CARGO") from public."TB_ENTREVISTA" e
                      where e."CO_AREA" = p_area and e."CO_VAGA" = s.vaga),
                    s.cargo)
                  else s.cargo end as cargo,
             s.inscritos,
             case when exists (select 1 from listas l where l.edital_id = s.edital_id)
                  then coalesce((select sum(p.total) from par p where p.sel_id = s.id), 0)::integer
             end as aprovados
        from sel s
        join ed on ed.id = s.edital_id
      union all
      -- Vaga da lista que a Seleção não tem: os aprovados não somem do relatório.
      select ed.id, ed.edital, ed.unidade, ed.unidade, a.codigo_vaga, a.cargo, null::integer, a.total
        from ap a
        join ed on ed.id = a.edital_id
       where not exists (select 1 from par p
                          where p.edital_id = a.edital_id and p.codigo_vaga is not distinct from a.codigo_vaga)
      union all
      -- Edital sem vaga na Seleção: uma linha com os inscritos do próprio edital (outra fonte do
      -- funil, como a Avaliação documental), para todo edital do Resumo aparecer aqui.
      select ed.id, ed.edital, ed.unidade, ed.unidade, null, null, ed.inscritos, null::integer
        from ed
       where not exists (select 1 from sel s where s.edital_id = ed.id)
    ),
    /*
      Vagas imediatas, na ordem da Classificação (src/lib/classificacao/vagas.ts):
        1. a linha do quadro de vagas do edital (Anexo II) ligada pelo nome da vaga
           (FC_QUADRO_DA_VAGA, a ligação da Classificação), só nos editais que têm quadro;
        2. sem ela, a configuração da convocação: a vaga (TB_VAGA_IMEDIATA) ou o padrão do edital;
        3. sem ela, o local das vagas lido do edital (TB_LOCAL_VAGA_EDITAL), quando um só casa com o cargo;
        4. por último, o número no título da vaga: "2 vagas (1 AC + …)" = 2; "Cadastro Reserva" = 0.
      A ligação pelo código da vaga na Empregare (FC_QUADRO_DA_VAGA_EMPREGARE) fica de fora: na
      Saúde indígena custou ~10 s a mais por cálculo para 36 linhas (medido em 16/11/2026).
      "materialized": a ligação roda uma vez por linha (dentro do WHERE, rodaria por linha do quadro).
    */
    com_texto as materialized (
      select l.*,
             btrim(regexp_replace(private."FC_TEXTO_BUSCA_RECURSO"(l.cargo), '[^a-z0-9]+', ' ', 'g')) as cargo_busca,
             case when l.cargo is not null
                   and exists (select 1 from public."TB_QUADRO_VAGA_EDITAL" q
                                where q."CO_MONITORAMENTO" = l.edital_id and q."ST_REGISTRO_ATIVO" = 'S')
                  then private."FC_QUADRO_DA_VAGA"(l.edital_id, l.cargo) end as quadro_id
        from linhas l
    ),
    final as (
      select l.*,
             (select q."QT_VAGA_IMEDIATA"
                from public."TB_QUADRO_VAGA_EDITAL" q
               where q."CO_QUADRO_VAGA" = l.quadro_id and q."ST_REGISTRO_ATIVO" = 'S') as vagas_no_quadro,
             -- 10000 ou mais na convocação é "chamar todos", não vagas (o quadro vai até 9999).
             case when l.codigo_vaga is not null then coalesce(
               (select v."QT_VAGA_IMEDIATA"
                  from public."TB_VAGA_IMEDIATA" v
                 where v."CO_EDITAL" = l.edital_id::text and v."CO_VAGA" = l.codigo_vaga
                   and v."QT_VAGA_IMEDIATA" < 10000),
               (select c."QT_PADRAO_IMEDIATA"
                  from public."TB_CONVOCACAO_EDITAL" c
                 where c."CO_EDITAL" = l.edital_id::text
                   and c."QT_PADRAO_IMEDIATA" between 1 and 9999)) end as vagas_na_convocacao,
             case when l.cargo_busca <> '' then
               (select max(lv."QT_VAGA")
                  from public."TB_LOCAL_VAGA_EDITAL" lv
                 where lv."CO_MONITORAMENTO" = l.edital_id and lv."ST_REGISTRO_ATIVO" = 'S'
                   and lv."QT_VAGA" is not null
                   and btrim(regexp_replace(private."FC_TEXTO_BUSCA_RECURSO"(lv."NO_CARGO"), '[^a-z0-9]+', ' ', 'g')) <> ''
                   and position(' ' || btrim(regexp_replace(private."FC_TEXTO_BUSCA_RECURSO"(lv."NO_CARGO"), '[^a-z0-9]+', ' ', 'g')) || ' '
                                in ' ' || l.cargo_busca || ' ') > 0
                having count(*) = 1) end as vagas_no_local,
             (regexp_match(private."FC_TEXTO_BUSCA_RECURSO"(l.cargo), '\y(\d{1,4})\s*vagas?\y'))[1]::integer as vagas_no_titulo,
             private."FC_TEXTO_BUSCA_RECURSO"(l.cargo) ~ 'cadastro\s*(de\s*)?reserva' as so_cadastro_reserva
        from com_texto l
    )
    select json_build_object(
      'schema_version', 3,
      'area', p_area,
      'gerado_em', now(),
      'linhas', coalesce((
        select json_agg(json_build_object(
                 'edital_id', f.edital_id,
                 'edital', f.edital,
                 'unidade', f.unidade,
                 'codigo_vaga', f.codigo_vaga,
                 'cargo', f.cargo,
                 'vagas_imediatas', coalesce(f.vagas_no_quadro, f.vagas_na_convocacao, f.vagas_no_local,
                                           f.vagas_no_titulo, case when f.so_cadastro_reserva then 0 end),
                 'inscritos', f.inscritos,
                 'aprovados', f.aprovados
               ) order by f.unidade_do_edital, f.edital, f.unidade, f.codigo_vaga nulls last, f.cargo)
          from final f
      ), '[]'::json)
    )
  );

  -- A fonte escolhida na área para cada coluna editável (20261113220000).
  v_aplicado := private."FC_APLICAR_FONTES_DO_PAINEL"(p_area, 'editais-por-cargo', (v_resultado::jsonb) -> 'linhas');
  return v_aplicado;
end;
$_$;
