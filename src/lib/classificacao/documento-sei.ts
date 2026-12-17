import type {
  AgendaDoDocumento,
  BlocoDoDocumento,
  ColunaDaTabela,
  DocumentoOficial,
  EliminadoDoRetrato,
  ItemDoDocumento,
  LinhaDoRetrato,
  MarcaDaPrevia,
  ModalidadeDoRetrato,
  OpcoesDoDocumento,
  RetratoParaDocumento,
  TabelaDoDocumento,
  VagaDoRetrato,
} from "./tipos-dos-documentos.ts";
import {
  agendaParaDocumento,
  exigirDadoDoDocumento,
  retratoParaDocumento,
} from "./dados-dos-documentos.ts";
type ModeloDeTexto = {
  titulo: string;
  preliminares: string;
  finais: string;
  publico_geral?: string;
};
/*
  O documento oficial de uma lista da Classificação, no modelo das publicações
  da AgSUS no SEI (Comunicado Externo dos editais 83/2026 e 100/2026):

    [timbrado: logo + nome e endereço da agência]        ← o SEI põe
    Brasília, na data da assinatura digital.            (à direita)
    TÍTULO EM CAIXA ALTA                                 (centralizado)
    1. DISPOSIÇÕES PRELIMINARES   1.1. … 1.2. … (1.3.1. …)
    VAGA <código> - <cargo> - <lotação> - <unidade> - <N vagas (…)>
    [tabela da vaga]  — todas as vagas, inclusive as vazias:
                        "Não houve candidatos aptos."
    [*nota de desempate] — logo abaixo de cada tabela (geral ou de cota) com
                        empate de nota resolvido (critério ou empate final);
                        texto em regra.documento.desempate ou o rodapé da regra
    2. DISPOSIÇÕES FINAIS        2.1. …
    [assinatura eletrônica e rodapé "<título> (<nº>) SEI <processo> / pg. N"]
                                                         ← o SEI põe

  `documentoOficial` monta o modelo (sem HTML) a partir do retrato da lista
  registrada (exportacao.ts) e dos textos do edital (regra.documento, com os
  padrões abaixo). Dele saem:
    - `htmlParaSei`: o HTML para colar no editor do SEI (CKEditor), com as
      classes de estilo do SEI (Item_Nivel1/2/3/4 numeram sozinhas, por
      contador de CSS — por isso o número NÃO vai no texto), tabelas com borda
      e largura em %; sem timbrado, assinatura nem rodapé;
    - `textoParaSei`: o mesmo em texto puro (numerado; tabelas por tabulação),
      para a área de transferência e para quem cola fora do SEI;
    - `paginaDaPrevia`: a página "Como fica no SEI" (timbrado simulado, as
      classes do SEI imitadas em CSS) — a prévia na tela e a impressão (PDF);
    - o DOCX com papel timbrado (documento-docx.ts).

  Textos: cada linha das disposições é um item (1.1., 1.2.…); ">" no começo
  desce um nível (1.3.1.), ">>" dois (1.3.3.1.). **negrito** vira negrito.
  Campos entre chaves são trocados pelo do edital: {edital}, {unidade},
  {unidade_sigla}, {ao}, {do}, {autoridade} (", <autoridade>"),
  {autoridade_entre_virgulas} (", <autoridade>,"), {fase}, {fase_min}, {FASE},
  {publico}, {notas_minimas}, {processo}.

  Os textos-padrão saíram das publicações do edital 83/2026 (DSEI Xingu) e do
  100/2026 (CASAI Brasília): resultado preliminar e final da análise
  curricular (geral, por modalidade e reprovados/eliminados), convocação para
  entrevista, resultado preliminar e final da entrevista e resultado final do
  processo seletivo. As listas sem publicação de referência (eliminados da
  entrevista e do resultado final, resultado final preliminar) seguem o mesmo
  modelo.

  Colunas das tabelas: as do padrão de cada publicação ou as que o gestor
  escolheu e ordenou (regra.documento.colunas; colunas-do-documento.ts).

  SÓ NOME COMPLETO — o retrato já não traz CPF, inscrição nem nascimento.
*/
import { MOTIVOS_DE_ELIMINACAO } from "./catalogo.ts";
import {
  COLUNA_DA_ART,
  colunasDoRetrato,
  colunasEscolhidas,
  parcialDaColuna,
} from "./colunas-do-documento.ts";
import { escalar, formatarNota, lerData, ordinal } from "./numeros.ts";
import { documentoDaRegra, normalizarRegra } from "./regra.ts";
import { CABECALHO_PADRAO } from "../base/cabecalho-dos-documentos.ts";
import {
  MARCA_SEM_VALOR_OFICIAL,
  ehEditalDeTreinamento,
} from "../editais/edital-de-treinamento.ts";

export { CABECALHO_PADRAO };
export const LOCAL_PADRAO = "Brasília";

const VAZIA = "Não houve candidatos aptos.";
const VAZIA_ELIMINADOS = "Não houve candidatos eliminados.";
const VAZIA_CONVOCACAO = "Não houve candidatos convocados.";
const VAZIA_PROVISORIA = "Não houve candidatos classificados.";

/* ── Textos-padrão (das publicações) ─────────────────────────────────── */

const AGSUS = "**Agência Brasileira de Apoio à Gestão do SUS (AgSUS)**";
const COMPROMISSO =
  "no exercício de seu compromisso institucional com a transparência, responsabilidade e adequada condução de seus certames";
const DESCLASSIFICADOS =
  "Ressalta-se, ainda, que foram considerados desclassificados os candidatos que deixaram de apresentar documentação obrigatória ou que apresentaram documentos em desconformidade com os itens dispostos no item 8 do edital.";
const QUESTIONARIOS =
  "Igualmente, foram desclassificados os candidatos que não concluíram ou não preencheram integralmente os questionários obrigatórios vinculados à vaga para a qual se inscreveram. Destaca-se que a plataforma de inscrições encaminha comunicação eletrônica ao candidato imediatamente após a inscrição, informando a necessidade de preenchimento do respectivo questionário. Caso a pendência permaneça, novo aviso é enviado na véspera do encerramento das inscrições.";
const NOTA_MINIMA_DOCUMENTAL =
  "Nos termos do item 8.20 do Edital, a pontuação mínima exigida para aptidão na **Avaliação Documental e de Títulos** é de {notas_minimas}.";
/* O 83/2026 cita "do Edital" na documental e "do Edital nº 83/2026" na entrevista. */
const recurso = (etapa: string, { comNumero = true } = {}) =>
  `Os candidatos poderão interpor recurso contra o resultado preliminar ${etapa}, nos termos do item 11 do Edital${comNumero ? " nº {edital}" : ""}, exclusivamente por meio do e-mail recursos.nerssi@agenciasus.org.br, mediante requerimento específico, conforme modelo constante no Anexo VII, no período estabelecido no cronograma.`;
const ELIMINADOS_FINAL = (etapa: string) => [
  `O presente Resultado Final divulga a relação dos candidatos eliminados ${etapa}, os quais, nos termos deste Edital, não atenderam aos requisitos para classificação nesta etapa.`,
  "Em razão da eliminação, os candidatos relacionados nesta publicação não serão convocados para as etapas subsequentes do Processo Seletivo Simplificado.",
  "As publicações referentes às demais etapas do Processo Seletivo Simplificado serão divulgadas no site oficial da AgSUS.",
];
const linhas = (...itens: string[]) => itens.join("\n");

const DOCUMENTAL_PRELIMINARES = linhas(
  `A ${AGSUS}{autoridade}, em conformidade com o **Edital nº {edital}**, referente ao Processo Seletivo Simplificado destinado {ao} **{unidade}**, ${COMPROMISSO}, torna público o **Resultado {fase} da Etapa de Avaliação Documental e de Títulos {publico}**, conforme previsto no item 8 do referido Edital.`,
  "A presente listagem contempla os candidatos classificados por cargo, em ordem decrescente de pontuação, contendo o nome completo e a respectiva nota obtida após a avaliação da documentação apresentada.",
  NOTA_MINIMA_DOCUMENTAL,
  DESCLASSIFICADOS,
  "Apresenta-se, a seguir, a relação {fase_min} dos(as) candidatos(as) aprovados(as) na etapa de Avaliação Documental e de Títulos.",
);
const DOCUMENTAL_ELIMINADOS_PRELIMINARES = linhas(
  `A ${AGSUS}{autoridade}, em conformidade com o **Edital nº {edital}**, referente ao Processo Seletivo Simplificado destinado {ao} **{unidade}**, torna público o **Resultado {fase} da Etapa de Avaliação Documental e de Títulos dos Candidatos Eliminados**, conforme disposto no item 8 do referido edital.`,
  "Conforme disposto no item 8.20 do Edital, a pontuação mínima exigida para aptidão na Avaliação Documental e de Títulos é de {notas_minimas}. Segundo o item 8.21 do Edital, os candidatos que não atingirem a pontuação mínima exigida serão eliminados do processo seletivo.",
  "A relação apresentada neste documento contempla os candidatos que tiveram sua documentação analisada e foram considerados eliminados na etapa de Avaliação Documental e de Títulos em razão do não atendimento a requisitos previstos no edital. Para cada candidato, são informados o nome completo, a pontuação obtida e o respectivo motivo da eliminação, conforme avaliação da documentação apresentada.",
  DESCLASSIFICADOS,
  QUESTIONARIOS,
  "Apresenta-se, a seguir, a relação {fase_min} dos(as) candidatos(as) eliminados(as) na etapa de Avaliação Documental e de Títulos.",
);
const ENTREVISTA_PRELIMINARES = linhas(
  `A ${AGSUS}{autoridade}, em conformidade com o Edital nº {edital}, referente ao Processo Seletivo Simplificado destinado {ao} **{unidade}**, ${COMPROMISSO}, torna público o **Resultado {fase} da Etapa de Entrevistas {publico}**, conforme previsto no item 9 do referido Edital.`,
  "Foram considerados(as) aprovados(as) na etapa de Entrevistas os(as) candidatos(as) relacionados(as) a seguir, por ordem de classificação, com indicação do nome completo e da respectiva nota obtida:",
);
const ENTREVISTA_ELIMINADOS_PRELIMINARES = linhas(
  `A ${AGSUS}{autoridade}, em conformidade com o Edital nº {edital}, referente ao Processo Seletivo Simplificado destinado {ao} **{unidade}**, torna público o **Resultado {fase} da Etapa de Entrevistas dos Candidatos Eliminados**, conforme previsto no item 9 do referido Edital.`,
  "A relação apresentada neste documento contempla os candidatos eliminados na etapa de Entrevistas, com o nome completo, a nota obtida e o respectivo motivo da eliminação.",
);
/*
  As listas da triagem (Avaliação documental, fase F2): a Lista
  Geral de Classificação Provisória por ART (item 8.3.1, caráter provisório,
  não valida documentos) e o Lote de Convocação (item 8.4). Os itens do
  edital ficam no texto e podem ser trocados por edital (regra.documento).
*/
const PROVISORIA_PRELIMINARES = linhas(
  `A ${AGSUS}{autoridade}, em conformidade com o **Edital nº {edital}**, referente ao Processo Seletivo Simplificado destinado {ao} **{unidade}**, ${COMPROMISSO}, torna pública a **Lista Geral de Classificação Provisória – Ranqueamento Eletrônico**, conforme previsto no item 8.3.1 do referido Edital.`,
  "A classificação segue a Nota da Autodeclaração de Requisitos e Títulos (ART), obtida das respostas do candidato ao questionário da plataforma de inscrições, em ordem decrescente.",
  "Esta lista tem caráter provisório e classificatório e não valida os documentos apresentados, que serão conferidos na etapa de Avaliação Documental e de Títulos, nos termos do item 8.4 do Edital.",
  "Apresenta-se, a seguir, a relação dos(as) candidatos(as) por vaga, com a classificação, o nome completo e a nota da ART.",
);
const PROVISORIA_ELIMINADOS_PRELIMINARES = linhas(
  `A ${AGSUS}{autoridade}, em conformidade com o **Edital nº {edital}**, referente ao Processo Seletivo Simplificado destinado {ao} **{unidade}**, torna pública a relação dos **Candidatos Eliminados na Lista Geral de Classificação Provisória**, conforme previsto no item 8.3.1 do referido Edital.`,
  QUESTIONARIOS,
  "A relação apresentada neste documento contempla, por vaga, o nome completo e o motivo da eliminação.",
);
const LOTE_PRELIMINARES = linhas(
  `A ${AGSUS}{autoridade}, em conformidade com o **Edital nº {edital}**, referente ao Processo Seletivo Simplificado destinado {ao} **{unidade}**, ${COMPROMISSO}, torna pública a relação dos(as) candidatos(as) convocados(as) para a **Etapa de Avaliação Documental e de Títulos**, conforme previsto no item 8.4 do referido Edital.`,
  "A avaliação documental é restrita aos candidatos classificados na Lista Geral de Classificação Provisória dentro do limite do lote de convocação. Havendo eliminação ou desistência, novos candidatos poderão ser convocados, respeitada a ordem de classificação.",
  "Apresenta-se, a seguir, a relação dos(as) candidatos(as) convocados(as), por vaga, com a classificação na Lista Provisória, o nome completo e a nota da ART.",
);

const FINAL_PRELIMINARES = linhas(
  `A Agência Brasileira de Apoio à Gestão do SUS (AgSUS){autoridade}, em conformidade com o **Edital nº {edital}**, referente {ao} **{unidade}**, ${COMPROMISSO}, torna público o **Resultado {fase} do Processo Seletivo {publico}**, conforme previsto no item 10 do referido Edital.`,
  "{frase_da_nota}",
  "Foram considerados(as) aprovados(as) na etapa final do Processo Seletivo os(as) candidatos(as) relacionados(as) a seguir, por ordem de classificação, com indicação do nome completo e da respectiva nota obtida:",
);
const FINAL_ELIMINADOS_PRELIMINARES = linhas(
  `A Agência Brasileira de Apoio à Gestão do SUS (AgSUS){autoridade}, em conformidade com o **Edital nº {edital}**, referente {ao} **{unidade}**, torna público o **Resultado {fase} do Processo Seletivo dos Candidatos Eliminados**, conforme previsto no item 10 do referido Edital.`,
  "A relação apresentada neste documento contempla os candidatos eliminados no Processo Seletivo, com o nome completo e o respectivo motivo da eliminação.",
);

/*
  Os modelos por chave (`TIPO_FASE[_ELIMINADOS]`; a convocação não tem fase).
  `publico_geral`: o que {publico} diz na lista geral (o 83 publicou a geral
  da documental como "das Vagas de Ampla Concorrência").
*/
export const MODELOS_PADRAO: Readonly<
  Record<string, ModeloDeTexto | undefined>
> & { PRELIMINAR_PRELIMINAR: ModeloDeTexto } = Object.freeze({
  PROVISORIA: {
    rotulo: "Lista Geral de Classificação Provisória (ART)",
    titulo: "LISTA GERAL DE CLASSIFICAÇÃO PROVISÓRIA - RANQUEAMENTO ELETRÔNICO",
    preliminares: PROVISORIA_PRELIMINARES,
    finais: linhas(
      "A convocação para a etapa de Avaliação Documental e de Títulos observará a ordem desta lista e o limite do lote de convocação previsto no item 8.4 do Edital.",
      "As publicações referentes às próximas etapas do Processo Seletivo Simplificado serão divulgadas na página oficial da AgSUS.",
    ),
  },
  PROVISORIA_ELIMINADOS: {
    rotulo: "Lista Provisória — eliminados",
    titulo: "LISTA GERAL DE CLASSIFICAÇÃO PROVISÓRIA - CANDIDATOS ELIMINADOS",
    preliminares: PROVISORIA_ELIMINADOS_PRELIMINARES,
    finais:
      "Os candidatos relacionados nesta publicação não serão convocados para a etapa de Avaliação Documental e de Títulos.",
  },
  LOTE: {
    rotulo: "Lote de convocação (avaliação documental)",
    titulo: "LOTE DE CONVOCAÇÃO - ETAPA DE AVALIAÇÃO DOCUMENTAL E DE TÍTULOS",
    preliminares: LOTE_PRELIMINARES,
    finais:
      "O resultado da etapa de Avaliação Documental e de Títulos será publicado conforme o cronograma estabelecido no Edital.",
  },
  PRELIMINAR_PRELIMINAR: {
    rotulo: "Avaliação documental — resultado preliminar",
    publico_geral: "das Vagas de Ampla Concorrência",
    titulo: "RESULTADO {FASE} - ETAPA DE ANÁLISE CURRICULAR",
    preliminares: DOCUMENTAL_PRELIMINARES,
    finais: recurso("da etapa Avaliação Documental e de Títulos", {
      comNumero: false,
    }),
  },
  PRELIMINAR_FINAL: {
    rotulo: "Avaliação documental — resultado final",
    publico_geral: "das Vagas de Ampla Concorrência",
    titulo: "RESULTADO {FASE} - ETAPA DE ANÁLISE CURRICULAR",
    preliminares: DOCUMENTAL_PRELIMINARES,
    finais: linhas(
      "Serão convocados para a etapa de Entrevista os candidatos classificados na etapa de Avaliação Documental e de Títulos, observados os critérios, os limites de convocação e a ordem de classificação, nos termos do item 8.24 deste Edital.",
      "A convocação para a etapa de Entrevista será realizada de acordo com a demanda e a organização administrativa {do} {unidade_sigla}. A data, o horário e o local ou o meio de realização da Entrevista serão definidos no respectivo ato de convocação.",
      "As publicações referentes às próximas etapas e às convocações do Processo Seletivo Simplificado serão divulgadas na página oficial da AgSUS.",
    ),
  },
  PRELIMINAR_PRELIMINAR_ELIMINADOS: {
    rotulo: "Avaliação documental — eliminados (preliminar)",
    titulo: "RESULTADO {FASE} - ETAPA DE ANÁLISE CURRICULAR",
    preliminares: DOCUMENTAL_ELIMINADOS_PRELIMINARES,
    finais: linhas(
      "O presente Resultado divulga a relação dos candidatos eliminados na etapa de Avaliação Documental e de Títulos, os quais, nos termos deste Edital, não atenderam aos requisitos para classificação nesta etapa.",
      recurso("da etapa Avaliação Documental e de Títulos", {
        comNumero: false,
      }),
    ),
  },
  PRELIMINAR_FINAL_ELIMINADOS: {
    rotulo: "Avaliação documental — eliminados (final)",
    titulo: "RESULTADO {FASE} - ETAPA DE ANÁLISE CURRICULAR",
    preliminares: DOCUMENTAL_ELIMINADOS_PRELIMINARES,
    finais: linhas(
      ...ELIMINADOS_FINAL("na etapa de Avaliação Documental e de Títulos"),
    ),
  },
  CONVOCACAO: {
    rotulo: "Convocação para entrevista",
    titulo: linhas(
      "COMUNICADO EXTERNO",
      "**EDITAL DE CONVOCAÇÃO PARA ENTREVISTA**",
      "**PROCESSO SELETIVO SIMPLIFICADO – {unidade_sigla} – EDITAL Nº {edital}**",
    ),
    preliminares: linhas(
      "A Agência Brasileira de Apoio à Gestão do SUS (AgSUS){autoridade_entre_virgulas} torna pública a convocação para entrevistas referente ao Processo Seletivo Público Simplificado para o preenchimento de vagas e formação de cadastro de reserva, destinados ao Quadro de Empregados de Projetos da AgSUS, para atuação nas áreas de abrangência {do} {unidade}, regido pelo Edital nº {edital}.",
      "Os candidatos convocados para a entrevista estão dispostos por ordem de convocação, nome, vaga, data e horário da entrevista. Este horário será no horário local de Brasília, DF.",
      "As entrevistas ocorrerão na modalidade virtual, de acordo com o item 9.2 do Edital nº {edital}.",
      ">**Os candidatos convocados receberão o link de acesso às entrevistas em seus respectivos endereços eletrônicos constantes na plataforma de cadastro neste certame.**",
      ">**Os candidatos deverão entrar na chamada com 05 minutos de antecedência do horário agendado e apresentar seu documento original válido com foto e, para candidatos indígenas, a declaração de pertencimento étnico, de acordo com o item 9.3 do referido edital.**",
      ">**Ressaltam-se as seguintes orientações gerais:**",
      ">>**Os candidatos não poderão utilizar aparelhos eletrônicos durante as entrevistas;**",
      ">>**Não está permitida a consulta para as respostas durante a entrevista, seja por meio de material impresso, eletrônico ou por intermédio de outras pessoas;**",
      ">>**O candidato deverá estar em local sem ruído.**",
      "Apresenta-se, a seguir, a lista dos(as) candidatos(as) habilitados(as) para a etapa de entrevistas.",
    ),
    finais:
      "Conforme disposto nos itens 8.25 e 8.25.1, caso as vagas não sejam preenchidas, a Banca Examinadora poderá realizar novas convocações, respeitando rigorosamente a ordem de classificação. A solicitação de novos candidatos para entrevistas deve ser feita formalmente pela Coordenação {do} {unidade_sigla} à AgSUS antes da publicação do resultado preliminar desta etapa.",
  },
  ENTREVISTA_PRELIMINAR: {
    rotulo: "Entrevista — resultado preliminar",
    titulo: "RESULTADO {FASE} - ETAPA DE ENTREVISTA",
    preliminares: ENTREVISTA_PRELIMINARES,
    finais: recurso("da etapa de entrevistas"),
  },
  ENTREVISTA_FINAL: {
    rotulo: "Entrevista — resultado final",
    titulo: "RESULTADO {FASE} - ETAPA DE ENTREVISTA",
    preliminares: ENTREVISTA_PRELIMINARES,
    finais:
      "Esta nota corresponde somente à nota atribuída na etapa de Entrevista. Ressalta-se que será publicada a nota final do processo seletivo{conta_entre_virgulas}. O resultado será divulgado conforme o cronograma estabelecido na última retificação publicada, e a classificação final ocorrerá em ordem decrescente da pontuação total, observados os critérios de desempate previstos no item 10.4.",
  },
  ENTREVISTA_PRELIMINAR_ELIMINADOS: {
    rotulo: "Entrevista — eliminados (preliminar)",
    titulo: "RESULTADO {FASE} - ETAPA DE ENTREVISTA",
    preliminares: ENTREVISTA_ELIMINADOS_PRELIMINARES,
    finais: linhas(
      "O presente Resultado divulga a relação dos candidatos eliminados na etapa de Entrevistas, os quais, nos termos deste Edital, não atenderam aos requisitos para classificação nesta etapa.",
      recurso("da etapa de entrevistas"),
    ),
  },
  ENTREVISTA_FINAL_ELIMINADOS: {
    rotulo: "Entrevista — eliminados (final)",
    titulo: "RESULTADO {FASE} - ETAPA DE ENTREVISTA",
    preliminares: ENTREVISTA_ELIMINADOS_PRELIMINARES,
    finais: linhas(...ELIMINADOS_FINAL("na etapa de Entrevistas")),
  },
  FINAL_FINAL: {
    rotulo: "Resultado final do processo seletivo",
    titulo: "RESULTADO {FASE} - PROCESSO SELETIVO",
    preliminares: FINAL_PRELIMINARES,
    finais: linhas(
      "Os(as) candidatos(as) aprovados(as) dentro do quantitativo de vagas ofertadas para início imediato serão convocados(as) para a realização dos exames médicos admissionais, seguindo rigorosamente a ordem de classificação.",
      "Os(as) candidatos(as) integrantes do cadastro de reserva poderão ser convocados(as) à medida que surgirem novas vagas, observados o prazo de validade do processo seletivo e as necessidades operacionais {do} {unidade_sigla}.",
    ),
  },
  FINAL_PRELIMINAR: {
    rotulo: "Resultado final — versão preliminar",
    titulo: "RESULTADO {FASE} - PROCESSO SELETIVO",
    preliminares: FINAL_PRELIMINARES,
    finais: recurso("do Processo Seletivo"),
  },
  FINAL_FINAL_ELIMINADOS: {
    rotulo: "Resultado final — eliminados",
    titulo: "RESULTADO {FASE} - PROCESSO SELETIVO",
    preliminares: FINAL_ELIMINADOS_PRELIMINARES,
    finais: linhas(...ELIMINADOS_FINAL("no Processo Seletivo")),
  },
  FINAL_PRELIMINAR_ELIMINADOS: {
    rotulo: "Resultado final — eliminados (preliminar)",
    titulo: "RESULTADO {FASE} - PROCESSO SELETIVO",
    preliminares: FINAL_ELIMINADOS_PRELIMINARES,
    finais: recurso("do Processo Seletivo"),
  },
});

const FASE_PADRAO: Readonly<Record<string, string | undefined>> = Object.freeze(
  { FINAL: "FINAL" },
);
/* Listas sem fase no título (a convocação e as da triagem). */
const SEM_FASE = new Set(["CONVOCACAO", "PROVISORIA", "LOTE"]);

/** A fase da publicação: a escolhida, ou a padrão da etapa (FINAL no resultado final). */
export function faseDaPublicacao(tipo: string, fase?: string | null) {
  if (SEM_FASE.has(tipo)) return null;
  return fase === "FINAL" || fase === "PRELIMINAR"
    ? fase
    : FASE_PADRAO[tipo] || "PRELIMINAR";
}

/** A chave do modelo de texto: "PRELIMINAR_FINAL_ELIMINADOS", "CONVOCACAO"… */
export function chaveDoModelo(
  tipo: string,
  fase?: string | null,
  lista = "todas",
) {
  if (tipo === "CONVOCACAO" || tipo === "LOTE") return tipo;
  if (tipo === "PROVISORIA")
    return lista === "eliminados" ? "PROVISORIA_ELIMINADOS" : "PROVISORIA";
  const f = faseDaPublicacao(tipo, fase);
  const chave = `${tipo}_${f}${lista === "eliminados" ? "_ELIMINADOS" : ""}`;
  return MODELOS_PADRAO[chave] ? chave : `${tipo}_${f}`;
}

/** Os textos de um modelo: os do edital (regra.documento.modelos) ou os padrões. */
export function textosDoModelo(
  documento: Partial<ReturnType<typeof documentoDaRegra>> | null | undefined,
  chave: string,
) {
  const padrao = MODELOS_PADRAO[chave] || MODELOS_PADRAO.PRELIMINAR_PRELIMINAR;
  const proprio = documento?.modelos?.[chave] || {};
  return {
    titulo: proprio.titulo || padrao.titulo,
    preliminares: proprio.preliminares || padrao.preliminares,
    finais: proprio.finais || padrao.finais,
  };
}

/* ── Campos do edital ───────────────────────────────────────────────── */

/** "Edital 83/2026 - DSEI Xingu" → "83/2026". */
export function numeroDoEdital(texto: unknown) {
  const m = String(texto ?? "").match(/(\d{1,4})\s*\/\s*(\d{4})/);
  return m ? `${Number(m[1])}/${m[2]}` : String(texto ?? "").trim();
}

/*
  A unidade por extenso e os artigos ("destinado ao Distrito…", "à Casa…").
  `propria` = o que o gestor escreveu (vence a dedução pela sigla).
*/
export function unidadeDoEdital(sigla: unknown, propria: unknown = "") {
  const s = String(sigla ?? "").trim();
  const feminino = (nome: string) =>
    /^(casa|coordena|diretoria|unidade)/i.test(nome);
  if (String(propria ?? "").trim()) {
    const nome = String(propria).trim();
    return feminino(nome)
      ? { nome, sigla: s || nome, ao: "à", do: "da" }
      : { nome, sigla: s || nome, ao: "ao", do: "do" };
  }
  let m = s.match(/^DSEI\s*[-/]?\s*(.+)$/i);
  if (m)
    return {
      nome: `Distrito Sanitário Especial Indígena ${m[1]} (DSEI ${m[1]})`,
      sigla: s,
      ao: "ao",
      do: "do",
    };
  m = s.match(/^CASAI\s*[-/]?\s*(.+)$/i);
  if (m)
    return {
      nome: `Casa de Apoio à Saúde Indígena ${m[1]} (CASAI ${m[1]})`,
      sigla: s,
      ao: "à",
      do: "da",
    };
  return { nome: s, sigla: s, ao: "ao", do: "do" };
}

const UNIDADES = [
  "zero",
  "um",
  "dois",
  "três",
  "quatro",
  "cinco",
  "seis",
  "sete",
  "oito",
  "nove",
  "dez",
  "onze",
  "doze",
  "treze",
  "quatorze",
  "quinze",
  "dezesseis",
  "dezessete",
  "dezoito",
  "dezenove",
  "vinte",
];
const DEZENAS = ["", "", "vinte", "trinta", "quarenta", "cinquenta"];

/** 7 → "7 (sete)"; 7,5 → "7,5". Até 59 por extenso. */
export function numeroComExtenso(valor: unknown) {
  if (!Number.isFinite(valor)) return "";
  const n = Number(valor);
  const digitos = n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  if (!Number.isInteger(n) || n < 0 || n >= 60) return digitos;
  const extenso =
    n <= 20
      ? UNIDADES[n]
      : `${DEZENAS[Math.floor(n / 10)]}${n % 10 ? ` e ${UNIDADES[n % 10]}` : ""}`;
  return `${digitos} (${extenso})`;
}

const NIVEIS_DO_TEXTO: readonly (readonly [string, string])[] = [
  ["superior", "superior"],
  ["tecnico", "técnico"],
  ["medio", "médio"],
  ["fundamental", "fundamental"],
];

/*
  "7 (sete) pontos para nível superior, 6 (seis) pontos para nível técnico e
  médio, e 5 (cinco) pontos para nível fundamental" — das notas mínimas da
  regra (por nível, ou a única). Sem nota mínima: lacuna para o gestor.
*/
export function textoDasNotasMinimas(regraBruta: unknown): string {
  const r = normalizarRegra(regraBruta);
  const pontos = (v: number) =>
    `${numeroComExtenso(v)} ${v === 1 ? "ponto" : "pontos"}`;
  const porNivel = r.documental.nota_minima_por_nivel;
  const grupos: { valor: number; rotulos: string[] }[] = [];
  for (const [nivel, rotulo] of NIVEIS_DO_TEXTO) {
    const v = porNivel[nivel];
    if (v === undefined || v === null) continue;
    const ultimo = grupos.at(-1);
    if (ultimo && ultimo.valor === v) ultimo.rotulos.push(rotulo);
    else grupos.push({ valor: v, rotulos: [rotulo] });
  }
  if (grupos.length) {
    const partes = grupos.map(
      (g) =>
        `${pontos(g.valor)} para nível ${g.rotulos.length > 1 ? `${g.rotulos.slice(0, -1).join(", ")} e ${g.rotulos.at(-1)}` : g.rotulos[0]}`,
    );
    return partes.length > 1
      ? `${partes.slice(0, -1).join(", ")}, e ${partes.at(-1)}`
      : (partes[0] ?? "");
  }
  if (r.documental.nota_minima !== null)
    return pontos(r.documental.nota_minima);
  return "____ (____) pontos";
}

/*
  A conta da nota final, para quem lê o resultado (17/11/2026): sem ela, a nota
  final abaixo da nota da análise curricular parecia perda de pontos (a
  entrevista vai de 0 a 10; a análise, de 0 a 50). Sai da composição da regra
  (o motor soma nota × peso, motor/etapas.ts): pesos iguais que somam 1 são a
  média aritmética; pesos 1 são a soma; outros, a porcentagem de cada nota.
  Com um componente só, não há conta a explicar ("").
*/
const NOTA_DO_COMPONENTE: Readonly<Record<string, string>> = Object.freeze({
  DOCUMENTAL: "nota da análise curricular",
  ENTREVISTA: "nota da entrevista",
  ART: "nota da autodeclaração (ART)",
});
export function textoDaComposicao(regraBruta: unknown): string {
  const conta = contaDaNotaFinal(regraBruta);
  return conta ? `A nota final é ${conta}.` : "";
}

/** "a média aritmética da nota da análise curricular e da nota da entrevista" (ou ""). */
export function contaDaNotaFinal(regraBruta: unknown): string {
  const r = normalizarRegra(regraBruta);
  const componentes = r.composicao.componentes.filter(
    (c) => NOTA_DO_COMPONENTE[c.codigo] && c.peso > 0,
  );
  if (componentes.length < 2) return "";
  const juntar = (partes: string[]) =>
    `${partes.slice(0, -1).join(", ")} e ${partes.at(-1)}`;
  const nomes = componentes.map((c) => `da ${NOTA_DO_COMPONENTE[c.codigo]}`);
  const pesos = componentes.map((c) => c.peso);
  const iguais = pesos.every((p) => Math.abs(p - pesos[0]!) < 1e-9);
  const soma = pesos.reduce((s, p) => s + p, 0);
  if (iguais && Math.abs(soma - 1) < 1e-9)
    return `a média aritmética ${juntar(nomes)}`;
  if (iguais && Math.abs(pesos[0]! - 1) < 1e-9)
    return `a soma ${juntar(nomes)}`;
  const porcento = (p: number) =>
    `${String(Math.round(p * 10000) / 100).replace(".", ",")}%`;
  return `a soma de ${juntar(
    componentes.map(
      (c) => `${porcento(c.peso)} ${`da ${NOTA_DO_COMPONENTE[c.codigo]}`}`,
    ),
  )}`;
}

const MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

/** "2026-10-02" (ou Date) → "2 de outubro de 2026"; dia 1 → "1º de …". */
export function dataPorExtenso(valor: unknown) {
  let d = null;
  if (valor instanceof Date && !Number.isNaN(valor.getTime())) {
    const partes = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Sao_Paulo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      })
        .formatToParts(valor)
        .map((p) => [p.type, p.value]),
    );
    d = lerData(`${partes.year}-${partes.month}-${partes.day}`);
  } else d = lerData(valor);
  if (!d) return "";
  return `${d.dia === 1 ? "1º" : d.dia} de ${MESES[d.mes - 1]} de ${d.ano}`;
}

/* ── O modelo do documento ───────────────────────────────────────────── */

const texto = (valor: unknown) => String(valor ?? "").trim();

/** Troca {campo} pelo valor (campo desconhecido fica como está). */
export function preencher(modelo: unknown, campos: Record<string, unknown>) {
  return String(modelo ?? "").replace(/\{(\w+)\}/g, (inteiro, nome) =>
    Object.prototype.hasOwnProperty.call(campos, nome)
      ? String(campos[nome])
      : inteiro,
  );
}

/**
 * Os campos do edital nos textos: {edital}, {unidade}, {unidade_sigla}, {ao},
 * {do}, {autoridade} (", <autoridade>"), {autoridade_entre_virgulas} e
 * {processo}. Os documentos da Lista de aprovados usam os mesmos.
 */
export function camposDoEdital({
  edital,
  unidade,
  autoridade,
  processo,
}: {
  edital: string;
  unidade: ReturnType<typeof unidadeDoEdital>;
  autoridade?: unknown;
  processo?: unknown;
}): Record<string, string> {
  const a = texto(autoridade);
  return {
    edital,
    unidade: unidade.nome,
    unidade_sigla: unidade.sigla,
    ao: unidade.ao,
    do: unidade.do,
    autoridade: a ? `, ${a}` : "",
    autoridade_entre_virgulas: a ? `, ${a},` : "",
    processo: texto(processo),
  };
}

/** Preenche os campos; campo vazio leva junto o espaço antes dele ("Títulos {publico}**"). */
export function preencherSemVazios(
  modelo: unknown,
  campos: Record<string, unknown>,
) {
  return preencher(
    String(modelo ?? "").replace(/ \{(\w+)\}/g, (inteiro, nome) =>
      campos[nome] === "" ? "" : inteiro,
    ),
    campos,
  ).replace(/ {2,}/g, " ");
}

/** As linhas do texto em itens: { nivel: 2|3|4, texto }. */
export function itensDoTexto(bruto: unknown): ItemDoDocumento[] {
  return String(bruto ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((linha) => linha.trim())
    .filter(Boolean)
    .map((linha) => {
      const m = linha.match(/^(>{1,2})\s*/);
      return {
        nivel: 2 + (m ? (m[1]?.length ?? 0) : 0),
        texto: m ? linha.slice(m[0].length) : linha,
      };
    })
    .filter((item) => item.texto);
}

/** "texto **negrito** texto" → [{ texto, negrito }]. */
export function trechos(textoComMarcas: unknown) {
  const saida = [];
  const partes = String(textoComMarcas ?? "").split(/(\*\*[^*]+?\*\*)/g);
  for (const parte of partes) {
    if (!parte) continue;
    const negrito = /^\*\*[^*]+?\*\*$/.test(parte);
    saida.push({ texto: negrito ? parte.slice(2, -2) : parte, negrito });
  }
  return saida;
}

const semMarcas = (valor: unknown) =>
  trechos(valor)
    .map((t) => t.texto)
    .join("");

/*
  Larguras-base (%) por coluna; o Nome (ou a Vaga) fica com o resto. Na
  avaliação documental (Classificação | Nome | Modalidade de Concorrência |
  Nota Final): 12 | 60 | 16 | 12 — o Nome, que é o texto longo, fica com o
  resto; o título "Modalidade de Concorrência" quebra em duas linhas (a coluna
  só tem siglas: AC, PcD…). Antes 14 | 46 | 28 | 12 deixava a Modalidade larga
  demais no SEI (23/10/2026).
*/
export const LARGURAS_DAS_COLUNAS: Readonly<
  Record<string, number | undefined>
> = Object.freeze({
  Classificação: 12,
  CLASSIFICAÇÃO: 18,
  Nº: 6,
  NOTA: 20,
  "NOTA FINAL": 20,
  "Nota Final": 12,
  Nota: 12,
  "Modalidade de Concorrência": 16,
  MODALIDADE: 14,
  SITUAÇÃO: 16,
  Situação: 14,
  "NOTA DA ANÁLISE CURRICULAR": 18,
  "Nota da análise curricular": 14,
  "NOTA DA ENTREVISTA": 16,
  "Nota da entrevista": 12,
  DATA: 12,
  HORA: 9,
  Justificativa: 34,
  [COLUNA_DA_ART]: 30,
});
const LARGURAS = LARGURAS_DAS_COLUNAS;
const ELASTICAS = new Set(["Nome", "NOME", "Vaga"]);
/* Colunas de texto: à esquerda no modo "textos-esquerda" (números ao centro). */
const TEXTUAIS = new Set([
  ...ELASTICAS,
  "Modalidade de Concorrência",
  "MODALIDADE",
  "Justificativa",
  "Situação",
  "SITUAÇÃO",
]);

/**
 * As colunas da tabela com a largura (%) e o alinhamento: as fixas pela
 * tabela acima, o Nome (ou a Vaga) com o resto. Os documentos da Lista de
 * aprovados também a usam (aprovados/documentos/).
 */
export function colunasComLargura(
  rotulos: string[],
  alinhamento: string,
): ColunaDaTabela[] {
  const fixas = rotulos.filter((r) => !ELASTICAS.has(r));
  const base = Object.fromEntries(fixas.map((r) => [r, LARGURAS[r] ?? 11]));
  let soma = fixas.reduce((s, r) => s + (base[r] ?? 0), 0);
  const elasticas = rotulos.length - fixas.length || 1;
  const minimoElastico = 22 * elasticas;
  if (soma > 100 - minimoElastico) {
    const fator = (100 - minimoElastico) / soma;
    for (const r of fixas) base[r] = Math.floor((base[r] ?? 0) * fator);
    soma = fixas.reduce((s, r) => s + (base[r] ?? 0), 0);
  }
  const resto = 100 - soma;
  const vaga = rotulos.includes("Vaga") && rotulos.includes("NOME");
  return rotulos.map((rotulo) => {
    let largura = base[rotulo] ?? 0;
    if (ELASTICAS.has(rotulo)) {
      largura = vaga
        ? Math.round(resto * (rotulo === "Vaga" ? 0.6 : 0.4))
        : Math.floor(resto / elasticas);
    }
    const esquerda =
      (alinhamento === "textos-esquerda" && TEXTUAIS.has(rotulo)) ||
      rotulo === "Justificativa" ||
      (alinhamento === "nome-esquerda" && ELASTICAS.has(rotulo));
    return {
      rotulo,
      largura,
      alinhamento: esquerda ? "esquerda" : "centro",
    };
  });
}

/*
  Quem entrou no lote por decisão da coordenação (Lista Provisória e Lote:
  l.decisao = o motivo, ex.: "Critério CORES") sai com uma marca no nome
  ("*", "**"… uma por motivo) e a nota de rodapé da tabela.
*/
export const PREFIXO_DA_NOTA_DE_DECISAO =
  "Incluído por decisão da coordenação: ";

export function marcasDasDecisoes(
  linhas: readonly LinhaDoRetrato[] | null | undefined,
) {
  const motivos: string[] = [];
  for (const l of linhas || []) {
    const motivo = String(l?.decisao ?? "").trim();
    if (motivo && !motivos.includes(motivo)) motivos.push(motivo);
  }
  const marca = new Map(motivos.map((m, i) => [m, "*".repeat(i + 1)]));
  return {
    nome: (l: LinhaDoRetrato) => {
      const m = marca.get(String(l?.decisao ?? "").trim());
      return m ? `${l.nome} ${m}` : l.nome;
    },
    notas: motivos.map(
      (m) =>
        `${marca.get(m)} ${PREFIXO_DA_NOTA_DE_DECISAO}${m.replace(/\.$/, "")}.`,
    ),
  };
}

/*
  A nota de desempate: logo abaixo de cada tabela — a geral (ampla
  concorrência) ou a de uma cota (PcD, Pretos e pardos…) — em que dois
  candidatos com a mesma nota (na escala das casas publicadas, como o motor
  agrupa) ficaram em posições diferentes: o empate foi resolvido pelos
  critérios da regra ou pelo empate final (sorteio, decisão, inscrição). Vem
  das posições e notas gravadas na lista (nada é recalculado). Tabela sem
  empate resolvido não leva a nota; empate que fica na mesma posição também
  não. Sem asterisco nas linhas: o "*" fica no começo da nota. O texto: o do
  edital (regra.documento.desempate) ou o padrão — o rodapé da regra, quando
  ele já é a frase do desempate, ou o item 10. Regra sem rodapé (e sem texto
  do edital): sem nota.
*/
export const NOTA_DE_DESEMPATE_PADRAO =
  "*Os critérios de desempate foram considerados conforme item 10 do referido edital.";
const TIPOS_COM_NOTA_DE_DESEMPATE = new Set([
  "PRELIMINAR",
  "ENTREVISTA",
  "FINAL",
  "PROVISORIA",
  "LOTE",
]);
const FALA_DO_DESEMPATE = /crit[ée]rios? de desempate/i;

/** A lista leva a nota de desempate? (não a convocação nem os eliminados) */
export function listaComNotaDeDesempate(tipo: string, lista: string) {
  return TIPOS_COM_NOTA_DE_DESEMPATE.has(tipo) && lista !== "eliminados";
}

/**
 * O padrão da nota: o rodapé da regra, se é a frase do desempate; senão, o
 * item 10. Regra sem rodapé: sem nota ("").
 */
export function notaDeDesempatePadrao(rodape: unknown) {
  const r = texto(rodape);
  if (!r) return "";
  if (!FALA_DO_DESEMPATE.test(r) || r.length > 300 || r.includes("\n"))
    return NOTA_DE_DESEMPATE_PADRAO;
  return r.startsWith("*") ? r : `*${r}`;
}

/** A nota de desempate do edital (a escrita pelo gestor ou o padrão). */
export function notaDeDesempate(
  documento: { desempate?: unknown } | null | undefined,
  rodape: unknown,
) {
  return texto(documento?.desempate) || notaDeDesempatePadrao(rodape);
}

/** Na lista, dois com a mesma nota em posições diferentes (empate resolvido)? */
export function houveDesempate(
  linhas: readonly LinhaDoRetrato[] | null | undefined,
  casas = 2,
) {
  const posicoes = new Map<number, Set<number | undefined>>();
  for (const l of linhas || []) {
    const k = escalar(l?.nota, casas);
    if (k === null) continue;
    if (!posicoes.has(k)) posicoes.set(k, new Set());
    const doGrupo = exigirDadoDoDocumento(posicoes.get(k));
    doGrupo.add(l.posicao);
    if (doGrupo.size > 1) return true;
  }
  return false;
}

function justificativa(e: EliminadoDoRetrato) {
  return [motivos[e.motivo] || e.motivo, e.detalhe]
    .filter(Boolean)
    .join(". ")
    .replace(/\.\./g, ".");
}

const nomeDaModalidade = (
  codigo: string,
  modalidades: ModalidadeDoRetrato[],
) =>
  codigo === "AC"
    ? "AC"
    : modalidades.find((m) => m.codigo === codigo)?.nome || codigo;

const siglaDasModalidades = (
  l: LinhaDoRetrato,
  modalidades: ModalidadeDoRetrato[],
) =>
  (l.modalidades || [])
    .filter((m) => m !== "AC")
    .map((m) =>
      m === "PCD"
        ? "PcD"
        : modalidades.some((x) => x.codigo === m)
          ? m
          : nomeDaModalidade(m, modalidades),
    )
    .join(" / ") || "AC";

/*
  As tabelas de uma lista, no padrão de cada publicação (colunas padrão; o
  gestor escolhe e ordena em "Como fica no SEI" — colunas-do-documento.ts):
    PRELIMINAR  Classificação | Nome | [Modalidade] | Nota Final
                (83/2026; o 100/2026 junta as modalidades no mesmo arquivo;
                as parciais da regra ficam disponíveis, desmarcadas)
    ENTREVISTA  Classificação | NOME | NOTA
    FINAL       CLASSIFICAÇÃO | NOME | [MODALIDADE] | NOTA FINAL
    eliminados  Nome | [Nota (Final)] | Justificativa
    CONVOCACAO  Nº | NOME | Vaga | [Modalidade] | DATA | HORA (fixas: uma
                tabela, agrupada por vaga; data e hora vêm da agenda das
                entrevistas salva — `agenda`, Map analise_id → { data,
                inicio } — e, sem horário, ficam em branco para preencher no
                SEI)
  `guardadas`: regra.documento.colunas[chave] (undefined = o padrão).
*/
const SITUACAO_NO_DOCUMENTO: Readonly<Record<string, string | undefined>> =
  Object.freeze({
    VAGA: "Dentro das vagas",
    CR: "Cadastro reserva",
  });

function tabelasDaLista(
  retrato: RetratoParaDocumento,
  lista: string,
  agenda: AgendaDoDocumento | null,
  guardadas: readonly string[] | undefined,
  chave: string,
  notaDoDesempate = "",
): BlocoDoDocumento[] {
  const casas = retrato.casas ?? 2;
  const tipo = retrato.tipo;
  const modalidades = retrato.modalidades || [];
  const todas = lista === "todas";
  const nota = (v: number | null | undefined) =>
    v === null || v === undefined ? "-" : formatarNota(v, casas);
  const nomeDaLista = (codigo: string) =>
    codigo === "geral"
      ? "Classificação Geral"
      : modalidades.find((m) => m.codigo === codigo)?.nome || codigo;
  const disponiveis = colunasDoRetrato(retrato, lista) || [];
  const rotuloDe = Object.fromEntries(disponiveis.map((c) => [c.id, c.rotulo]));
  const escolhidas = colunasEscolhidas(disponiveis, guardadas, chave);

  const tabela = (
    codigo: string,
    linhasDaLista: LinhaDoRetrato[],
    comModalidade: boolean,
  ): TabelaDoDocumento => {
    const alinhamento =
      tipo === "ENTREVISTA" || tipo === "FINAL"
        ? "centro"
        : tipo === "PROVISORIA" || tipo === "LOTE"
          ? "nome-esquerda"
          : "textos-esquerda";
    // A Modalidade só cabe na tabela da classificação geral (com as modalidades).
    const ids = escolhidas.filter((id) => id !== "MODALIDADE" || comModalidade);
    const decisoes =
      tipo === "PROVISORIA" || tipo === "LOTE"
        ? marcasDasDecisoes(linhasDaLista)
        : { nome: (l: LinhaDoRetrato) => l.nome, notas: [] };
    const celula = (id: string, l: LinhaDoRetrato) => {
      const parcial = parcialDaColuna(id);
      if (parcial) return nota(l.parciais?.[parcial]);
      if (id === "CLASSIFICACAO") return ordinal(l.posicao);
      if (id === "NOME") return decisoes.nome(l);
      if (id === "MODALIDADE") return siglaDasModalidades(l, modalidades);
      if (id === "NOTA") return formatarNota(l.nota, casas);
      if (id === "NOTA_DOCUMENTAL")
        return formatarNota(l.nota_documental, casas);
      if (id === "NOTA_ENTREVISTA")
        return formatarNota(l.nota_entrevista, casas);
      if (id === "SITUACAO")
        return SITUACAO_NO_DOCUMENTO[l.situacao ?? ""] || "-";
      return "";
    };
    return {
      titulo: todas ? nomeDaLista(codigo) : "",
      colunas: colunasComLargura(
        ids.map((id) => rotuloDe[id] ?? id),
        alinhamento,
      ),
      notas: decisoes.notas,
      linhas: linhasDaLista.map((l) => ids.map((id) => celula(id, l))),
      vazia:
        tipo === "LOTE"
          ? VAZIA_CONVOCACAO
          : tipo === "PROVISORIA"
            ? VAZIA_PROVISORIA
            : VAZIA,
    };
  };

  const tabelaDeEliminados = (v: VagaDoRetrato): TabelaDoDocumento => {
    const comNota = (v.eliminados || []).some((e) => e.nota !== undefined);
    // Vaga sem nota nos eliminados: sem a nota e as parciais.
    const ids = escolhidas.filter(
      (id) => comNota || (id !== "NOTA" && !parcialDaColuna(id)),
    );
    const celula = (id: string, e: EliminadoDoRetrato) => {
      const parcial = parcialDaColuna(id);
      if (parcial) return nota(e.parciais?.[parcial]);
      if (id === "NOME") return e.nome;
      if (id === "NOTA") return nota(e.nota);
      if (id === "JUSTIFICATIVA") return justificativa(e);
      return "";
    };
    return {
      titulo: "",
      colunas: colunasComLargura(
        ids.map((id) => rotuloDe[id] ?? id),
        "textos-esquerda",
      ),
      linhas: (v.eliminados || []).map((e) => ids.map((id) => celula(id, e))),
      vazia: VAZIA_ELIMINADOS,
    };
  };

  if (tipo === "CONVOCACAO") {
    const rotulos = [
      "Nº",
      "NOME",
      "Vaga",
      ...(todas && modalidades.length ? ["Modalidade de Concorrência"] : []),
      "DATA",
      "HORA",
    ];
    const linhasDaTabela: string[][] = [];
    for (const v of retrato.vagas) {
      const fonte =
        lista === "todas" || lista === "geral"
          ? v.geral
          : v.listas?.[lista] || [];
      const vaga = [v.codigo, v.cargo, v.lotacao].filter(Boolean).join(" - ");
      for (const l of fonte)
        linhasDaTabela.push([
          String(linhasDaTabela.length + 1),
          l.nome,
          vaga,
          ...(rotulos.length === 6
            ? [siglaDasModalidades(l, modalidades)]
            : []),
          ...dataEHoraDaAgenda(agenda, l.analise_id),
        ]);
    }
    return [
      {
        cabecalho: "",
        tabelas: [
          {
            titulo: "",
            colunas: colunasComLargura(rotulos, "nome-esquerda"),
            linhas: linhasDaTabela,
            vazia: VAZIA_CONVOCACAO,
          },
        ],
      },
    ];
  }

  return retrato.vagas.map((v) => {
    const tabelas: TabelaDoDocumento[] = [];
    // A nota de desempate vai logo abaixo de cada tabela com empate resolvido.
    const comLinhas = (
      codigo: string,
      linhasDaLista: LinhaDoRetrato[],
      comModalidade: boolean,
    ) => {
      const t = tabela(codigo, linhasDaLista, comModalidade);
      if (notaDoDesempate && houveDesempate(linhasDaLista, casas))
        t.notaDeDesempate = notaDoDesempate;
      tabelas.push(t);
    };
    if (lista === "eliminados") tabelas.push(tabelaDeEliminados(v));
    else {
      if (todas || lista === "geral")
        comLinhas("geral", v.geral || [], todas && modalidades.length > 0);
      for (const m of modalidades)
        if (todas || lista === m.codigo)
          comLinhas(m.codigo, v.listas?.[m.codigo] || [], false);
    }
    return { cabecalho: v.cabecalho || "", tabelas };
  });
}

function nomeDaListaNoDocumento(retrato: RetratoParaDocumento, lista: string) {
  if (lista === "eliminados") return "Eliminados";
  if (lista === "todas" || lista === "geral") return "Classificação Geral";
  return (
    (retrato.modalidades || []).find((m) => m.codigo === lista)?.nome || lista
  );
}

function publicoDaLista(
  retrato: RetratoParaDocumento,
  lista: string,
  modeloPadrao: ModeloDeTexto | undefined,
) {
  if (lista === "eliminados") return "";
  // O documento com as listas das cotas não é só "das Vagas de Ampla Concorrência".
  if (lista === "todas" && (retrato.modalidades || []).length) return "";
  if (lista === "todas" || lista === "geral")
    return modeloPadrao?.publico_geral || "";
  const m = (retrato.modalidades || []).find((x) => x.codigo === lista);
  if (!m) return "";
  const sigla = m.codigo === "PCD" ? "PcD" : m.codigo;
  // A regra pode chamar a modalidade pela sigla ("PcD"): o texto usa o nome.
  const nome =
    m.nome.toUpperCase() === m.codigo && m.codigo === "PCD"
      ? "Pessoas com Deficiência"
      : m.nome;
  return `das Vagas Reservadas para ${nome} (${sigla})`;
}

/* "RESULTADO PRELIMINAR - ETAPA DE ANÁLISE CURRICULAR" → "Resultado Preliminar - Etapa de Análise Curricular". */
export function emTitulo(valor: unknown) {
  const menores = new Set([
    "de",
    "da",
    "do",
    "das",
    "dos",
    "e",
    "a",
    "o",
    "para",
  ]);
  return String(valor)
    .toLowerCase()
    .split(/(\s+)/)
    .map((p, i) =>
      i && menores.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1),
    )
    .join("");
}

/* DATA e HORA da convocação: "06/10/2026" e "08:30" da agenda; sem horário, em branco. */
function dataEHoraDaAgenda(
  agenda: AgendaDoDocumento | null,
  analiseId: string | undefined,
): [string, string] {
  const h = analiseId && agenda?.get ? agenda.get(analiseId) : null;
  if (!h?.data || !h?.inicio) return ["", ""];
  const [a, m, d] = String(h.data).split("-");
  return [`${d}/${m}/${a}`, String(h.inicio).slice(0, 5)];
}

/**
 * O modelo do documento oficial de uma lista registrada.
 *   retrato   o retrato da lista (instantaneoDaLista)
 *   lista     "todas" | "geral" | código da modalidade | "eliminados"
 *   fase      PRELIMINAR | FINAL | null (o padrão da etapa)
 *   regra     a configuração da regra do edital (textos em regra.documento,
 *             notas mínimas)
 *   hoje      a data do "Brasília, <data>." do Word quando o gestor não fixa
 *   agenda    na convocação, Map analise_id → { data, inicio } da agenda das
 *             entrevistas salva (agendaPorCandidato); preenche DATA e HORA
 *   treinamento  edital de treinamento (padrão: o do retrato): o título abre
 *             com "TREINAMENTO — SEM VALOR OFICIAL" e o nome do arquivo também
 */
/** @param {unknown} retrato
 * @param {{lista?: string, fase?: string | null, regra?: Record<string, unknown>, agenda?: unknown, treinamento?: boolean}} [opcoes]
 */
export function documentoOficial(
  entrada: unknown,
  {
    lista = "todas",
    fase = null,
    regra = null,
    hoje = new Date(),
    agenda = null,
    treinamento,
  }: OpcoesDoDocumento = {},
): DocumentoOficial {
  const retrato = retratoParaDocumento(entrada, true);
  const ehTreinamento = treinamento ?? ehEditalDeTreinamento(retrato.edital);
  const r = normalizarRegra(regra);
  const doc = documentoDaRegra(r);
  const f = faseDaPublicacao(retrato.tipo, fase);
  const listaEfetiva =
    retrato.tipo === "CONVOCACAO" && lista === "eliminados" ? "todas" : lista;
  const chave = chaveDoModelo(retrato.tipo, f, listaEfetiva);
  const textos = textosDoModelo(doc, chave);
  const unidade = unidadeDoEdital(retrato.edital?.unidade, doc.unidade);
  const edital = doc.edital || numeroDoEdital(retrato.edital?.edital);
  const faseTexto =
    f === "FINAL" ? "Final" : f === "PRELIMINAR" ? "Preliminar" : "";
  const campos: Record<string, string> = {
    ...camposDoEdital({
      edital,
      unidade,
      autoridade: doc.autoridade,
      processo: doc.processo,
    }),
    fase: faseTexto,
    fase_min: faseTexto.toLowerCase(),
    FASE: faseTexto.toUpperCase(),
    publico: publicoDaLista(retrato, listaEfetiva, MODELOS_PADRAO[chave]),
    notas_minimas: textoDasNotasMinimas(r),
    // A conta da nota final pela composição da regra (sem componente a somar, nada).
    frase_da_nota: contaDaNotaFinal(r)
      ? `A nota final do processo seletivo é ${contaDaNotaFinal(r)}.`
      : "",
    conta_entre_virgulas: contaDaNotaFinal(r)
      ? `, que é ${contaDaNotaFinal(r)}`
      : "",
  };
  const limpar = (t: unknown) => preencherSemVazios(t, campos);
  const titulo = itensDoTexto(textos.titulo).map((i) => limpar(i.texto));
  const preliminares = itensDoTexto(textos.preliminares)
    .map((i) => ({ ...i, texto: limpar(i.texto) }))
    .filter((i) => i.texto.trim());
  const finais = itensDoTexto(textos.finais).map((i) => ({
    ...i,
    texto: limpar(i.texto),
  }));
  // A nota de desempate vai abaixo de cada tabela com empate resolvido.
  const nota = listaComNotaDeDesempate(retrato.tipo, listaEfetiva)
    ? limpar(notaDeDesempate(doc, r.rodape || retrato.rodape))
    : "";
  const blocos = tabelasDaLista(
    retrato,
    listaEfetiva,
    agendaParaDocumento(agenda),
    doc.colunas[chave],
    chave,
    nota,
  );
  const desempatePorVaga = blocos.some((b) =>
    b.tabelas.some((t) => t.notaDeDesempate),
  );
  // A conta da nota final (textoDaComposicao), no resultado final com notas.
  const composicao = textoDaComposicao(r);
  if (
    composicao &&
    retrato.tipo === "FINAL" &&
    listaEfetiva !== "eliminados" &&
    ![...preliminares, ...finais].some((i) =>
      /a nota final (do processo seletivo )?é/i.test(semMarcas(i.texto)),
    )
  )
    finais.push({ nivel: 2, texto: composicao });
  // O rodapé da regra (ex.: os critérios de desempate) vale para o resultado
  // final — menos a frase do desempate quando ela já está abaixo das vagas.
  if (
    retrato.rodape &&
    !(desempatePorVaga && FALA_DO_DESEMPATE.test(retrato.rodape)) &&
    retrato.tipo === "FINAL" &&
    listaEfetiva !== "eliminados" &&
    !finais.some((i) => semMarcas(i.texto) === retrato.rodape)
  )
    finais.push({ nivel: 2, texto: retrato.rodape });
  const local = doc.local || LOCAL_PADRAO;
  const tituloPrincipal = semMarcas(
    titulo.find((t) => !/^comunicado externo$/i.test(semMarcas(t))) ||
      titulo[0] ||
      "",
  );
  const nomeDoArquivo = `${emTitulo(tituloPrincipal)} - ${nomeDaListaNoDocumento(retrato, listaEfetiva)}`;
  return {
    chave,
    tipo: retrato.tipo,
    lista: listaEfetiva,
    fase: f,
    titulo: ehTreinamento
      ? [`**${MARCA_SEM_VALOR_OFICIAL}**`, ...titulo]
      : titulo,
    localData: doc.data
      ? `${local}, ${dataPorExtenso(doc.data)}.`
      : `${local}, na data da assinatura digital.`,
    localDataPorExtenso: `${local}, ${dataPorExtenso(doc.data || hoje)}.`,
    preliminares,
    blocos,
    finais,
    nome: ehTreinamento ? `TREINAMENTO - ${nomeDoArquivo}` : nomeDoArquivo,
    treinamento: Boolean(ehTreinamento),
    edital,
    processo: doc.processo,
  };
}

/* ── HTML para o SEI ─────────────────────────────────────────────────── */

const escapar = (valor: unknown) =>
  String(valor ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ] ?? c,
  );

/** "a **b**" → "a <strong>b</strong>" (o texto escapado antes). */
export function htmlDoTrecho(valor: unknown) {
  return trechos(valor)
    .map((t) =>
      t.negrito ? `<strong>${escapar(t.texto)}</strong>` : escapar(t.texto),
    )
    .join("");
}

const BORDA = "border:1px solid #000000";
const CLASSE_DO_ALINHAMENTO = {
  esquerda: "Tabela_Texto_Alinhado_Esquerda",
  centro: "Tabela_Texto_Centralizado",
};

function tabelaHtml(t: TabelaDoDocumento) {
  const abre = `<table border="1" cellpadding="3" cellspacing="0" style="border-collapse:collapse;width:100%;${BORDA}"><tbody>`;
  if (!t.linhas.length)
    return `${abre}<tr><td style="${BORDA}"><p class="Tabela_Texto_Centralizado">${escapar(t.vazia)}</p></td></tr></tbody></table>`;
  const cabeca = `<tr>${t.colunas
    .map(
      (c) =>
        `<td style="width:${c.largura}%;${BORDA};background-color:#d9d9d9"><p class="Tabela_Texto_Centralizado"><strong>${escapar(c.rotulo)}</strong></p></td>`,
    )
    .join("")}</tr>`;
  const corpo = t.linhas
    .map(
      (linha) =>
        `<tr>${linha
          .map(
            (valor, i) =>
              `<td style="width:${exigirDadoDoDocumento(t.colunas[i]).largura}%;${BORDA}"><p class="${CLASSE_DO_ALINHAMENTO[exigirDadoDoDocumento(t.colunas[i]).alinhamento]}">${escapar(valor) || "&nbsp;"}</p></td>`,
          )
          .join("")}</tr>`,
    )
    .join("");
  return `${abre}${cabeca}${corpo}</tbody></table>`;
}

/**
 * O HTML para colar no editor do SEI: classes de estilo do SEI, tabelas com
 * borda; sem timbrado, assinatura e rodapé (o SEI põe).
 */
export function htmlParaSei(doc: DocumentoOficial) {
  // Sem "Brasília, na data da assinatura digital.": o modelo do Comunicado no
  // SEI já traz essa linha (colada, ela saía duas vezes — 23/10/2026).
  const partes: string[] = [];
  for (const linha of doc.titulo)
    partes.push(
      `<p class="Texto_Centralizado_Maiusculas">${htmlDoTrecho(linha)}</p>`,
    );
  partes.push('<p class="Item_Nivel1">Disposições Preliminares</p>');
  for (const item of doc.preliminares)
    partes.push(
      `<p class="Item_Nivel${item.nivel}">${htmlDoTrecho(item.texto)}</p>`,
    );
  for (const bloco of doc.blocos) {
    partes.push('<p class="Texto_Justificado">&nbsp;</p>');
    if (bloco.cabecalho)
      partes.push(
        `<p class="Texto_Centralizado"><strong>${escapar(bloco.cabecalho)}</strong></p>`,
      );
    for (const t of bloco.tabelas) {
      if (t.titulo)
        partes.push(
          `<p class="Texto_Centralizado"><strong>${escapar(t.titulo)}</strong></p>`,
        );
      partes.push(tabelaHtml(t));
      for (const n of t.notas || [])
        partes.push(`<p class="Texto_Alinhado_Esquerda">${escapar(n)}</p>`);
      if (t.notaDeDesempate)
        partes.push(
          `<p class="Texto_Alinhado_Esquerda"><span style="font-size:10pt"><em>${htmlDoTrecho(t.notaDeDesempate)}</em></span></p>`,
        );
    }
  }
  partes.push('<p class="Texto_Justificado">&nbsp;</p>');
  partes.push('<p class="Item_Nivel1">Disposições Finais</p>');
  for (const item of doc.finais)
    partes.push(
      `<p class="Item_Nivel${item.nivel}">${htmlDoTrecho(item.texto)}</p>`,
    );
  return partes.join("\n");
}

/** Os números dos itens (1., 1.1., 1.3.1.…) na ordem do documento. */
export function numeracao(itens: readonly ItemDoDocumento[], secao: number) {
  const contadores = [secao, 0, 0, 0];
  return itens.map((item) => {
    const nivel = Math.min(4, Math.max(2, item.nivel));
    contadores[nivel - 1] = (contadores[nivel - 1] ?? 0) + 1;
    for (let i = nivel; i < 4; i += 1) contadores[i] = 0;
    return `${contadores.slice(0, nivel).join(".")}.`;
  });
}

/** O documento em texto puro (numerado; tabelas separadas por tabulação). */
export function textoParaSei(doc: DocumentoOficial) {
  const saida = [...doc.titulo.map(semMarcas), ""];
  const secao = (
    n: number,
    rotulo: string,
    itens: readonly ItemDoDocumento[],
  ) => {
    saida.push(`${n}. ${rotulo}`);
    const numeros = numeracao(itens, n);
    itens.forEach((item, i) =>
      saida.push(`${numeros[i]} ${semMarcas(item.texto)}`),
    );
    saida.push("");
  };
  secao(1, "DISPOSIÇÕES PRELIMINARES", doc.preliminares);
  for (const bloco of doc.blocos) {
    if (bloco.cabecalho) saida.push(bloco.cabecalho);
    for (const t of bloco.tabelas) {
      if (t.titulo) saida.push(t.titulo);
      if (!t.linhas.length) saida.push(t.vazia);
      else {
        saida.push(t.colunas.map((c) => c.rotulo).join("\t"));
        for (const l of t.linhas) saida.push(l.join("\t"));
      }
      for (const n of t.notas || []) saida.push(n);
      if (t.notaDeDesempate) saida.push(semMarcas(t.notaDeDesempate));
    }
    saida.push("");
  }
  secao(2, "DISPOSIÇÕES FINAIS", doc.finais);
  return saida.join("\n").trim();
}

/* ── A prévia ("Como fica no SEI") e a impressão ─────────────────────── */

/*
  As classes do SEI imitadas: Item_Nivel1 numera, põe em caixa alta, negrito e
  fundo cinza; os níveis seguintes numeram "1.1.", "1.3.1."… com o mesmo recuo.
*/
const ESTILO_DO_SEI = `
  @page { size: A4; margin: 15mm 18mm 18mm 25mm; }
  body { margin: 0; background: #fff; color: #000; font-family: Calibri, Carlito, "Segoe UI", Arial, sans-serif; font-size: 12pt; }
  .folha { max-width: 170mm; margin: 0 auto; padding: 8mm 4mm; counter-reset: item-n1; }
  .timbrado { text-align: center; font-size: 8pt; line-height: 1.35; margin-bottom: 8pt; }
  .timbrado img { width: 22mm; height: auto; display: block; margin: 0 auto 6pt; }
  .timbrado p { margin: 0; }
  p { margin: 6pt 0; }
  p.Texto_Alinhado_Direita { text-align: right; }
  p.Texto_Centralizado, p.Texto_Centralizado_Maiusculas { text-align: center; }
  p.Texto_Centralizado_Maiusculas { text-transform: uppercase; font-size: 13pt; }
  p.Texto_Justificado { text-align: justify; }
  p.Item_Nivel1 { counter-increment: item-n1; counter-reset: item-n2; text-transform: uppercase; font-weight: bold; background: #e6e6e6; text-align: justify; margin-top: 12pt; }
  p.Item_Nivel1::before { content: counter(item-n1) "."; display: inline-block; width: 25mm; font-weight: normal; }
  p.Item_Nivel2 { counter-increment: item-n2; counter-reset: item-n3; text-align: justify; }
  p.Item_Nivel2::before { content: counter(item-n1) "." counter(item-n2) "."; display: inline-block; width: 25mm; }
  p.Item_Nivel3 { counter-increment: item-n3; counter-reset: item-n4; text-align: justify; }
  p.Item_Nivel3::before { content: counter(item-n1) "." counter(item-n2) "." counter(item-n3) "."; display: inline-block; width: 25mm; }
  p.Item_Nivel4 { counter-increment: item-n4; text-align: justify; }
  p.Item_Nivel4::before { content: counter(item-n1) "." counter(item-n2) "." counter(item-n3) "." counter(item-n4) "."; display: inline-block; width: 25mm; }
  table { page-break-inside: auto; }
  tr { page-break-inside: avoid; }
  table p { margin: 0; font-size: 10pt; }
  p.Tabela_Texto_Centralizado { text-align: center; }
  p.Tabela_Texto_Alinhado_Esquerda { text-align: left; }
  p.Texto_Justificado_Recuo_Primeira_Linha { text-align: justify; text-indent: 25mm; }
  p.Texto_Alinhado_Esquerda { text-align: left; }
  .quebra-de-pagina { break-before: page; page-break-before: always; border-top: 1px dashed #999; margin-top: 18pt; padding-top: 12pt; }
  @media print { .quebra-de-pagina { border-top: 0; margin-top: 0; padding-top: 0; } }
`;

/**
 * Uma página no modelo do SEI, para qualquer documento: o timbrado (logo e
 * cabeçalho da agência) e o HTML do SEI (`corpoHtml`) — sem assinatura nem
 * rodapé, que o SEI acrescenta. Vai num iframe sem script (a prévia) ou na impressão
 * (PDF). A carta de convocação também a usa (carta-de-convocacao-documento.ts).
 */
export function paginaNoModeloDoSei(
  { nome, corpoHtml }: { nome: string; corpoHtml: string },
  { cabecalho = CABECALHO_PADRAO, logo = "" }: MarcaDaPrevia = {},
) {
  const linhasDoCabecalho = String(cabecalho || CABECALHO_PADRAO)
    .split(/\r?\n/)
    .map(texto)
    .filter(Boolean);
  const imagem = /^(https?:\/\/|\/)[^"'<>\s]*$/.test(logo)
    ? `<img src="${escapar(logo)}" alt="AgSUS">`
    : "";
  return (
    `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapar(nome)}</title><style>${ESTILO_DO_SEI}</style></head>` +
    `<body><div class="folha"><div class="timbrado">${imagem}${linhasDoCabecalho.map((l) => `<p>${escapar(l)}</p>`).join("")}</div>` +
    `${corpoHtml}</div></body></html>`
  );
}

/**
 * A página "Como fica no SEI" da lista: o timbrado e o HTML do SEI (a
 * assinatura e o rodapé o SEI põe; a prévia não os simula).
 */
export function paginaDaPrevia(
  doc: DocumentoOficial,
  marca: MarcaDaPrevia = {},
) {
  return paginaNoModeloDoSei(
    { nome: doc.nome, corpoHtml: htmlParaSei(doc) },
    marca,
  );
}

const motivos: Readonly<Record<string, string | undefined>> =
  MOTIVOS_DE_ELIMINACAO;
