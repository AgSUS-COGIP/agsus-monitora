/*
  O QUE A CÓPIA ANÔNIMA LEVA, COLUNA POR COLUNA

  A regra é negar: tabela que não está em LEVA não vai; coluna de texto que não tem
  regra vira texto fictício. Tabela nova no banco quebra o teste até alguém decidir
  por ela (bloco `copia-anonima` de tests/repositorio-e-banco.test.ts).

  Tratamentos:
    manter      fica como está (código, data, cargo, unidade, situação…)
    nome        nome fictício, sempre o mesmo para a mesma pessoa
    cpf         11 dígitos com dígito verificador ERRADO (não é CPF de ninguém)
    email, telefone, nascimento (só o ano é real)
    codigo      código trocado por outro, sempre o mesmo
    hash        64 caracteres trocados por outros 64
    texto       frase fictícia
    nulo        some
    uuid        identificador trocado por outro, o mesmo em todas as tabelas
    json        objeto relido chave por chave, com estas mesmas regras
    config      regra ou modelo do sistema: fica, trocando só os identificadores
    resposta    questionário: ficam "sim", "não" e números curtos; o resto vira texto
    vazio       {} ou []
*/

/** Vão para a cópia. */
export const LEVA = [
  // Cadastros e configuração
  "public.TB_AREA",
  "public.TB_ABA",
  "public.RL_ABA_AREA",
  "public.TB_GRUPO_ACESSO",
  "public.TA_GRUPO_ACESSO_RECURSO",
  "public.TA_ORIGEM_ANALISE",
  "public.TA_UNIDADE_AREA",
  "public.TA_IMPORTACAO_BLOQUEADA",
  "public.TB_COORDENACAO",
  "public.RL_COORDENACAO_UNIDADE",
  "public.TB_CONFIGURACAO",
  "public.TB_CONFIG_MAPA_SAUDE_INDIG",
  "public.TB_MODELO_CONVOCACAO",
  "public.TB_CATEGORIA_CONVOCACAO",
  "public.TB_CONVOCACAO_EDITAL",
  "public.TB_CRITERIO_CLASSIFICACAO",
  "public.TB_CHAVE_AUTOMACAO",
  "public.TB_ROBO_WORKFLOW",
  "public.TB_TAREFA_AGENDADA",
  "public.TB_SITUACAO_SISTEMA",
  "public.TB_ORIGEM_RECURSO",
  "public.TB_PLANILHA_ANALISE",
  "public.TD_ALDEIA_DSEI",
  "public.TD_CARGO",
  "public.TD_CARGO_APELIDO",
  "public.TD_UNIDADE",
  "public.TB_COORDENADA_LOCAL_VAGA",
  "private.TD_COLUNA_SEM_MARCA",
  "private.TD_FONTE_DA_LEITURA",
  "private.TD_LEITURA_POR_MARCA",
  "public.migracoes_aplicadas",
  // Pessoas da equipe (com nome e e-mail fictícios)
  "public.TB_PERFIL_USUARIO",
  "public.RL_PERFIL_USUARIO_AREA",
  "public.TB_PERMISSAO_RECURSO",
  // Editais
  "public.TB_MONITORAMENTO_INDIGENA",
  "public.TB_CRONOGRAMA_MONIT_INDIG",
  "public.RL_COORDENACAO_EDITAL",
  "public.RL_RESPONSAVEL_EDITAL",
  "public.RL_ANALISTA_EDITAL",
  "public.TB_ORIGEM_ANALISE_EDITAL",
  "public.TB_EDITAL_ANALISE",
  "public.TB_EDITAL_CRITICO",
  "public.TB_PREVISAO_ENTREVISTA_EDITAL",
  "public.TB_CANCELAMENTO_EDITAL",
  "public.TB_DEMANDA_INTERNA",
  "public.RL_DEMANDA_INTERNA_RESPONSAVEL",
  "public.TB_QUADRO_VAGA_EDITAL",
  "public.TA_VAGA_QUADRO_EDITAL",
  "public.TB_LOCAL_VAGA_EDITAL",
  "public.TB_SELECAO_VAGA",
  "public.TB_VAGA_IMEDIATA",
  "public.TH_INSCRICAO_VAGA_EDITAL",
  // Regras do edital (o conteúdo de cada versão mora no histórico)
  "public.TB_REGRA_ANALISE_MODELO",
  "public.TB_REGRA_ANALISE",
  "public.TH_REGRA_ANALISE",
  "public.TB_REGRA_TRIAGEM",
  "public.TH_REGRA_TRIAGEM",
  "public.TB_REGRA_CLASSIFICACAO",
  "public.TH_REGRA_CLASSIFICACAO",
  "public.RL_REGRA_CRITERIO_DESEMPATE",
  "public.TB_REGRA_AGENDA_ENTREVISTA",
  "public.TH_REGRA_AGENDA_ENTREVISTA",
  // Rodadas dos robôs que os inscritos e a pré-classificação citam (chave estrangeira)
  "public.TL_SYNC_EMPREGARE",
  "public.TL_PRE_CLASSIFICACAO",
  // Candidatos
  "public.TB_ANALISE_CURRICULAR",
  "public.TB_EMPREGARE_VAGA",
  "public.TB_EMPREGARE_CANDIDATO",
  "public.TB_PRE_CLASSIF_VAGA",
  "public.TB_PRE_CLASSIFICACAO",
  "public.TB_FICHA_ANALISE",
  "public.TB_LISTA_CLASSIFICACAO",
  "public.TB_LISTA_APROVADO",
  "public.TB_CANDIDATO_APROVADO",
  "public.TB_CONTRATACAO_APROVADO",
  "public.TB_RECURSO_CANDIDATO",
  "public.TB_MODELO_RESPOSTA_RECURSO",
  // Entrevistas
  "public.TB_ROTEIRO_ENTREVISTA",
  "public.TB_ROTEIRO_COMPETENCIA",
  "public.TB_ROTEIRO_ASPECTO",
  "public.TB_ROTEIRO_NIVEL",
  "public.TB_ENTREVISTA_EDITAL",
  "public.TB_ENTREVISTA_VAGA",
  "public.TB_ENTREVISTA_AVALIADOR",
  "public.TB_ENTREVISTA_AVALIADOR_COMPETENCIA",
  "public.TB_ENTREVISTA",
  "public.TB_ENTREVISTA_NOTA",
  "public.TB_ENTREVISTA_AVALIACAO",
  "public.TB_ENTREVISTA_AVALIACAO_ASPECTO",
  "public.TB_ENTREVISTA_OBSERVACAO_AVALIADOR",
  "public.TB_AGENDA_ENTREVISTA",
];

/** Ficam: documentos, conversas, históricos, registros de uso, filas e pacotes refeitos. */
export const NAO_LEVA = [
  /^arquivo\./,
  /^private\.(TA|TB|TH|TL)_/,
  /^public\.(TL|TM)_/,
  // Históricos, menos os que LEVA cita.
  /^public\.TH_/,
  // Documentos e leituras de documentos dos candidatos
  /^public\.TB_(ANEXO_CANDIDATO_APROVADO|ANEXO_RECURSO|EMPREGARE_ANEXO|EMPREGARE_RESPOSTA|LEITURA_ARQUIVO|SUGESTAO_FICHA|RESUMO_PERGUNTA_EDITAL)$/,
  // Texto escrito sobre uma pessoa, data de nascimento e vínculo de trabalho
  /^public\.TB_(RESPOSTA_RECURSO|AJUSTE_PONTUACAO_RECURSO|ITEM_AJUSTE_PONTUACAO|HORA_NASCIMENTO_CANDIDATO|ADMISSAO_CONCILIADA|DECISAO_LOTE|DESEMPATE_CLASSIFICACAO|PREPARO_DESEMPATE|RELATORIO_DESEMPATE|PENDENCIA_APROVADO)$/,
  /^public\.RL_(CARTA_CANDIDATO|ENCERRAMENTO_EDITAL_USUARIO|PERFIL_USUARIO_PAINEL_EXT|SOLIC_ACESSO_PAINEL)$/,
  // Pedidos, rascunhos, avisos e preferências
  /^public\.TB_(PEDIDO_.*|RASCUNHO_REGRA|FILTRO_FILA_ANALISE|SOLICITACAO_ACESSO|PREFERENCIA_USUARIO|PRESENCA_ONLINE_MONITORA|PROGRESSO_JOGO_USUARIO|APELIDO_RESPONSAVEL|AVISO_CONFERENCIA|CASO_AVISO_CONFERENCIA|EVIDENCIA_AVISO_CONFERENCIA|CONGELAMENTO_INSCRICAO|ENTREVISTA_LIBERACAO)$/,
  // Modelos cujo texto está no histórico, painéis externos, ponte da Aya e tabelas calculadas
  /^public\.TB_(MODELO_CARTA_CONVOCACAO|MODELO_ESPELHO_NOTA|PAINEL_EXTERNO|BRIDGE_AYA|CALCULO_RELATORIO_PAINEL|LINHA_RELATORIO_PAINEL|FONTE_COLUNA_PAINEL)$/,
];

/** O tratamento de uma coluna numa tabela só (vence a regra por nome). */
const POR_TABELA = {
  "public.TB_CONFIGURACAO": { valor: "valor-de-configuracao" },
  "public.TB_CONFIG_MAPA_SAUDE_INDIG": { payload: "config" },
  "public.TB_CHAVE_AUTOMACAO": { ST_LIGADA: "desligada" },
  "public.TB_EMPREGARE_CANDIDATO": {
    DS_CHAVE_CANDIDATO: "chave-do-candidato",
    DS_COLUNA_ORIGINAL: "resposta",
    DS_HASH_LINHA: "hash",
    DS_LINK_DETALHE: "nulo",
  },
  "public.TB_EMPREGARE_VAGA": { DS_COLUNA: "vazio" },
  "public.TB_ANALISE_CURRICULAR": {
    candidato: "nome",
    responsavel_analise: "nome",
    cpf_hash: "hash",
    chave_natural: "codigo",
    hash_registro: "hash",
    id_origem: "codigo",
  },
  "public.TB_FICHA_ANALISE": { DS_LANCAMENTO: "json", DS_RESULTADO: "json" },
  "public.TB_LISTA_CLASSIFICACAO": { DS_RESULTADO: "json" },
  "public.TB_CANDIDATO_APROVADO": { nome: "nome", matricula: "codigo" },
  "public.TB_PERFIL_USUARIO": {
    nome: "nome",
    avatar_source: "iniciais",
    avatar_config: "vazio",
  },
  "public.TB_MONITORAMENTO_INDIGENA": {
    responsavel: "nome",
    link_edital: "manter",
    raw_json: "vazio",
  },
  "public.TB_ENTREVISTA": { DS_CHAVE_ORIGEM: "codigo" },
  "public.TB_SELECAO_VAGA": { DS_CHAVE_ORIGEM: "codigo" },
  "public.TB_PRE_CLASSIFICACAO": {
    DS_NOTA_DECLARADA: "json",
    DS_DECLARADA_CONGELADA: "json",
    DS_MODALIDADES: "config",
  },
  "public.TB_PRE_CLASSIF_VAGA": { DS_TAMANHO_MODALIDADE: "config" },
  "public.TB_QUADRO_VAGA_EDITAL": { DS_MODALIDADE_VAGA: "config" },
  "public.TB_VAGA_IMEDIATA": { DS_QUADRO_MANUAL: "config" },
  "public.TA_VAGA_QUADRO_EDITAL": { DS_CANDIDATA: "config" },
  "public.TB_REGRA_ANALISE_MODELO": { DS_CONFIGURACAO: "config" },
  "public.TH_REGRA_ANALISE": { DS_CONFIGURACAO: "config", DS_HASH: "manter" },
  "public.TH_REGRA_TRIAGEM": {
    DS_CONFIGURACAO: "config",
    DS_HASH: "manter",
    DS_ORIGEM: "vazio",
  },
  "public.TH_REGRA_CLASSIFICACAO": { DS_CONFIGURACAO: "config" },
  "public.TH_REGRA_AGENDA_ENTREVISTA": { DS_CONFIGURACAO: "config" },
  "public.TB_LISTA_APROVADO": { arquivo_nome: "texto", arquivo_path: "texto" },
  "public.TB_MODELO_RESPOSTA_RECURSO": { DS_CORPO: "manter" },
  "public.TB_ENTREVISTA_EDITAL": { DS_CONVOCACAO: "config", DS_BANCA: "vazio" },
  "public.TB_ENTREVISTA_AVALIADOR": { NO_AVALIADOR: "nome", NO_ORIGEM: "nome" },
  "public.TB_ENTREVISTA_NOTA": { DS_CRITERIO: "manter" },
  "public.TB_ROTEIRO_ENTREVISTA": {
    DS_NOTAS_PERMITIDAS: "config",
    DS_NOTAS_ELIMINATORIAS: "config",
    DS_DESEMPATE: "config",
    DS_CONVOCACAO_PADRAO: "config",
    DS_BANCA_PADRAO: "vazio",
    DS_DESCRICAO: "manter",
  },
  "public.TB_ROTEIRO_COMPETENCIA": { DS_DESCRICAO: "manter" },
  "public.TB_ROTEIRO_NIVEL": { DS_DESCRICAO: "manter" },
  "public.TB_CATEGORIA_CONVOCACAO": {
    DS_TERMO: "manter",
    DS_POSICAO: "manter",
    DS_CASCATA: "manter",
  },
  "public.TB_ROBO_WORKFLOW": { DS_INPUT_ACEITO: "config" },
  "private.TD_LEITURA_POR_MARCA": {
    DS_FUNCOES: "config",
    DS_FONTES_EXTRAS: "config",
    DS_LEITURA: "manter",
    DS_FONTES_PELA_PESSOA: "config",
  },
  "public.migracoes_aplicadas": { caminho: "manter", hash: "manter" },
  "public.TB_COORDENACAO": { TP_RESPONSAVEL: "manter" },
  "public.TB_CRITERIO_CLASSIFICACAO": { DS_ORIGEM: "manter" },
};

/* Por nome, na ordem: o que identifica pessoa vem antes do que fica. */
const POR_NOME = [
  [/cpf.*hash|hash.*cpf/i, "hash"],
  [/cpf/i, "cpf"],
  [/e-?mail/i, "email"],
  [/telefone|celular|whats/i, "telefone"],
  [/nascimento/i, "nascimento"],
  [
    /^(NO_CANDIDATO.*|NO_USUARIO.*|NO_ANALISTA|NO_AVALIADOR|candidato|nome_candidato|nome|responsavel.*|analista|avaliador)$/i,
    "nome",
  ],
  [
    /^(CO_CANDIDATO(_EMPREGARE|_INFORMADO)?|NU_PROCESSO.*|processo_sei|matricula|codigo_candidato|inscricao|DS_PLANILHA_ID)$/i,
    "codigo",
  ],
  [/hash|^DS_VINCULO$/i, "hash"],
  [/link|url|caminho|_path$|file_id|arquivo_id|avatar/i, "nulo"],
  // Códigos, situações, siglas, datas e horas
  [/^(CO|TP|ST|SG|DT|HR|NU|QT|VL|PC|CG)_/, "manter"],
  [
    /^(NO_(ABA|AREA|VIEW|CARGO.*|LOTACAO.*|UNIDADE|MUNICIPIO|VAGA|MODALIDADE|GRUPO.*|CATEGORIA|CRITERIO|CHAVE|ROBO|WORKFLOW|TAREFA|RECURSO|COORDENACAO|MODELO|ORIGEM_RECURSO|PLANILHA|ALDEIA|EXIBICAO|ROTEIRO|VERSAO|ETAPA|COMPETENCIA|ASPECTO|NIVEL|FONTE|COLUNA|LEITURA))$/,
    "manter",
  ],
  [
    /^DS_(EDITAL|MODALIDADE|ICONE|ROTULO|GRUPO_ACESSO|CHAVE_LUGAR|GRAFIA_NORMALIZADA|VAGA_PLANILHA|TAMANHO_LOTE|FONTE|MOTIVO_ELIMINACAO|RESULTADO_ANTERIOR|SITUACAO_EMPREGARE|STATUS_ANTERIOR_EDITAL)$/,
    "manter",
  ],
  [
    /^(chave|descricao|grupo|unidade|edital|edital_id|codigo_vaga|nome_vaga|cargo|cargos|categoria|modalidade.*|status|status_.*|etapa|etapa_override|regime|carga_horaria|pcd|coord_demandante|sigla.*|tipo.*|id_unidade|uf|uf_sede|ciclo|risco|processo|quantidade_cadastro_reserva|duracao_total_processo|origem|origem_carga|atividade|cronograma_origem|data_.*|nome_oficial|perfil|recurso|nivel|grupo_norm|unidade_norm|edital_norm|motivo_bloqueio)$/,
    "manter",
  ],
];

/* Texto livre que os padrões acima deixariam passar. */
const SEMPRE_TEXTO =
  /motivo|justificativa|observ|coment|parecer_jur|fundament|^analise$/i;
const EXCETO = new Set(["DS_MOTIVO_ELIMINACAO", "CO_MOTIVO_ELIMINACAO"]);

/** O tratamento pelo nome (coluna ou chave de JSON). Sem regra: texto fictício. */
export function tratamentoPeloNome(nome) {
  if (
    SEMPRE_TEXTO.test(nome) &&
    !EXCETO.has(nome) &&
    !/^(CO|TP|ST|DT)_/.test(nome)
  )
    return "texto";
  return POR_NOME.find(([padrao]) => padrao.test(nome))?.[1] ?? "texto";
}

const NAO_E_TEXTO =
  /^(smallint|integer|bigint|numeric|double precision|real|boolean|timestamp|time)/;

/** O tratamento de uma coluna do banco. */
export function tratamentoDaColuna(tabela, coluna, tipo) {
  const daTabela = POR_TABELA[tabela]?.[coluna];
  if (daTabela) return daTabela;
  if (/^uuid/.test(tipo)) return "uuid";
  if (NAO_E_TEXTO.test(tipo)) return "manter";
  if (tipo === "bytea") return "nulo";
  if (/^jsonb?$/.test(tipo) || tipo.endsWith("[]")) return "vazio";
  if (tipo === "date")
    return /nascimento/i.test(coluna) ? "nascimento" : "manter";
  return tratamentoPeloNome(coluna);
}

/** "leva", "nao-leva" ou null (tabela que ninguém decidiu). */
export function destinoDaTabela(tabela) {
  if (LEVA.includes(tabela)) return "leva";
  return NAO_LEVA.some((padrao) => padrao.test(tabela)) ? "nao-leva" : null;
}

/** As regras por tabela, para o teste conferir que apontam para coluna existente. */
export const COLUNAS_COM_REGRA = Object.entries(POR_TABELA).flatMap(
  ([tabela, colunas]) => Object.keys(colunas).map((coluna) => [tabela, coluna]),
);
