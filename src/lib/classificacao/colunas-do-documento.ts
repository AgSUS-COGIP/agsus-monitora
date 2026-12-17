import type {
  ColunaDisponivel,
  RetratoParaDocumento,
} from "./tipos-dos-documentos.ts";
import { retratoParaDocumento } from "./dados-dos-documentos.ts";
/*
  As colunas das tabelas do documento oficial (SEI, Word e a prévia "Como
  fica no SEI"), que o gestor escolhe e ordena por publicação.

  Cada publicação (a chave do modelo de texto: PRELIMINAR_PRELIMINAR,
  FINAL_FINAL_ELIMINADOS…) tem as suas colunas disponíveis — conforme o que
  o retrato da lista traz — e um padrão enxuto:
    listas classificadas  Classificação | Nome | [Modalidade] | Nota
                          (na entrevista e na triagem, sem a
                          modalidade, como nas publicações)
    eliminados            Nome | Nota | Justificativa
  As pontuações parciais da avaliação documental (Formação Acadêmica,
  Cursos de Aperfeiçoamento…) e a Situação do resultado final (dentro das
  vagas ou cadastro reserva) ficam disponíveis, desmarcadas. Classificação,
  Nome e Justificativa são obrigatórias. A convocação para entrevista tem
  colunas fixas (Nº, NOME, Vaga, DATA, HORA).

  Não há coluna de inscrição, CPF ou nascimento: o retrato da lista guarda
  só o nome (exportacao.ts) — o documento é público.

  A escolha fica na regra do edital (regra.documento.colunas[chave], a lista
  ordenada dos códigos); sem a chave, o padrão.

  Os documentos da Lista de aprovados (chaves APROVADOS e CONVOCADOS,
  lib/aprovados/documentos/) usam as mesmas regras, com colunas próprias:
    APROVADOS   CLASSIFICAÇÃO | NOME | MODALIDADE | NOTA FINAL | SITUAÇÃO
    CONVOCADOS  Nº | NOME | VAGA | MODALIDADE | CLASSIFICAÇÃO | DATA LIMITE
*/
import { PARCIAIS_DA_DOCUMENTAL } from "./catalogo.ts";

export const COLUNA_DA_ART =
  "Nota da Autodeclaração de Requisitos e Títulos (ART)";

const PREFIXO_DA_PARCIAL = "PARCIAL_";
const OBRIGATORIAS = new Set(["CLASSIFICACAO", "NOME", "JUSTIFICATIVA"]);
const NO_FIM = new Set(["JUSTIFICATIVA"]);
const SEM_MODALIDADE_NO_PADRAO = new Set(["ENTREVISTA", "PROVISORIA", "LOTE"]);
/* Cabeçalhos em caixa alta, como nas publicações do resultado final. */
const CAIXA_ALTA = new Set(["FINAL", "APROVADOS", "CONVOCADOS"]);

/** Classificação, Nome e Justificativa não saem do documento. */
export const colunaObrigatoria = (id: string) => OBRIGATORIAS.has(id);

/** "PARCIAL_FORMACAO" ← "FORMACAO". */
export const colunaDaParcial = (codigo: string) =>
  `${PREFIXO_DA_PARCIAL}${codigo}`;

/** "FORMACAO" ← "PARCIAL_FORMACAO" (ou null). */
export const parcialDaColuna = (id: unknown) =>
  String(id).startsWith(PREFIXO_DA_PARCIAL)
    ? String(id).slice(PREFIXO_DA_PARCIAL.length)
    : null;

export const rotuloDaParcial = (codigo: string) =>
  PARCIAIS_DA_DOCUMENTAL.find(([v]) => v === codigo)?.[1] || codigo;

/** O tipo de lista e se é a dos eliminados, a partir da chave do modelo. */
function partesDaChave(chave: unknown) {
  const texto = String(chave || "");
  return {
    tipo: texto.split("_")[0] ?? "",
    eliminados: texto.endsWith("_ELIMINADOS"),
  };
}

/** As colunas padrão de uma publicação (chave do modelo); null = fixas. */
export function colunasPadrao(chave: unknown) {
  const { tipo, eliminados } = partesDaChave(chave);
  if (tipo === "CONVOCACAO") return null;
  if (tipo === "APROVADOS")
    return ["CLASSIFICACAO", "NOME", "MODALIDADE", "NOTA", "SITUACAO"];
  if (tipo === "CONVOCADOS")
    return [
      "NUMERO",
      "NOME",
      "VAGA",
      "MODALIDADE",
      "CLASSIFICACAO",
      "DATA_LIMITE",
    ];
  if (eliminados) return ["NOME", "NOTA", "JUSTIFICATIVA"];
  return SEM_MODALIDADE_NO_PADRAO.has(tipo)
    ? ["CLASSIFICACAO", "NOME", "NOTA"]
    : ["CLASSIFICACAO", "NOME", "MODALIDADE", "NOTA"];
}

/** O rótulo de uma coluna no documento, no padrão de cada publicação. */
export function rotuloDaColuna(id: string, tipo: string, eliminados = false) {
  const parcial = parcialDaColuna(id);
  if (parcial) return rotuloDaParcial(parcial);
  const caixaAlta = CAIXA_ALTA.has(tipo) && !eliminados;
  switch (id) {
    case "CLASSIFICACAO":
      return caixaAlta ? "CLASSIFICAÇÃO" : "Classificação";
    case "NOME":
      return !eliminados && (caixaAlta || tipo === "ENTREVISTA")
        ? "NOME"
        : "Nome";
    case "MODALIDADE":
      return caixaAlta ? "MODALIDADE" : "Modalidade de Concorrência";
    case "NOTA":
      if (eliminados) return tipo === "ENTREVISTA" ? "Nota" : "Nota Final";
      if (tipo === "PROVISORIA" || tipo === "LOTE") return COLUNA_DA_ART;
      if (tipo === "ENTREVISTA") return "NOTA";
      return caixaAlta ? "NOTA FINAL" : "Nota Final";
    case "SITUACAO":
      return caixaAlta ? "SITUAÇÃO" : "Situação";
    case "NOTA_DOCUMENTAL":
      return caixaAlta
        ? "NOTA DA ANÁLISE CURRICULAR"
        : "Nota da análise curricular";
    case "NOTA_ENTREVISTA":
      return caixaAlta ? "NOTA DA ENTREVISTA" : "Nota da entrevista";
    case "JUSTIFICATIVA":
      return "Justificativa";
    case "NUMERO":
      return "Nº";
    case "VAGA":
      return "VAGA";
    case "DATA_LIMITE":
      return "DATA LIMITE";
    default:
      return id;
  }
}

/* A explicação curta que a tela mostra ao lado de cada coluna. */
const AJUDA: Readonly<Record<string, string | undefined>> = Object.freeze({
  MODALIDADE: "Só na tabela da classificação geral, com as modalidades.",
  SITUACAO: "Dentro das vagas ou cadastro reserva.",
  NOTA_DOCUMENTAL: "A nota da avaliação documental e de títulos.",
  NOTA_ENTREVISTA: "A nota da entrevista.",
});

/**
 * As colunas que esta lista registrada pode mostrar, na ordem natural:
 * [{ id, rotulo, obrigatoria, ajuda }]. null = colunas fixas (convocação).
 *   retrato  o retrato da lista (exportacao.ts)
 *   lista    "todas" | "geral" | código da modalidade | "eliminados"
 */
export function colunasDisponiveis(
  entrada: unknown,
  lista = "todas",
): ColunaDisponivel[] | null {
  if (entrada == null) return null;
  const retrato = retratoParaDocumento(entrada);
  return colunasDoRetrato(retrato, lista);
}

/** O gerador já validou o retrato; reutilizar suas linhas sem outra conversão. */
export function colunasDoRetrato(
  retrato: RetratoParaDocumento,
  lista = "todas",
): ColunaDisponivel[] | null {
  const tipo = retrato.tipo;
  if (!tipo || tipo === "CONVOCACAO") return null;
  const eliminados = lista === "eliminados";
  const parciais = tipo === "PRELIMINAR" ? retrato.parciais || [] : [];
  const modalidades = retrato.modalidades || [];
  let ids;
  if (eliminados) {
    const comNota = (retrato.vagas || []).some((v) =>
      (v.eliminados || []).some((e) => e.nota !== undefined),
    );
    ids = [
      "NOME",
      ...(comNota ? ["NOTA", ...parciais.map(colunaDaParcial)] : []),
      "JUSTIFICATIVA",
    ];
  } else {
    // Resultado final gerado a partir de 16/11/2026: a nota de cada etapa.
    const comEtapas =
      tipo === "FINAL" &&
      (retrato.vagas || []).some((v) =>
        (v.geral || []).some((l) => l.nota_documental !== undefined),
      );
    ids = [
      "CLASSIFICACAO",
      "NOME",
      ...(lista === "todas" && modalidades.length ? ["MODALIDADE"] : []),
      ...(comEtapas ? ["NOTA_DOCUMENTAL", "NOTA_ENTREVISTA"] : []),
      "NOTA",
      ...(tipo === "FINAL" ? ["SITUACAO"] : []),
      ...parciais.map(colunaDaParcial),
    ];
  }
  return ids.map((id) => ({
    id,
    rotulo: rotuloDaColuna(id, tipo, eliminados),
    obrigatoria: OBRIGATORIAS.has(id),
    ajuda: AJUDA[id] || "",
  }));
}

/**
 * As colunas que vão para o documento, na ordem: as guardadas (ou as do
 * padrão) que esta lista tem, com as obrigatórias sempre presentes.
 *   disponiveis  ids (ou o retorno de colunasDisponiveis)
 *   guardadas    regra.documento.colunas[chave] (ou undefined)
 */
export function colunasEscolhidas(
  disponiveis: readonly (string | ColunaDisponivel)[] | null | undefined,
  guardadas: readonly string[] | null | undefined,
  chave: unknown,
) {
  const ids = (disponiveis || []).map((c) =>
    typeof c === "string" ? c : c.id,
  );
  const base = Array.isArray(guardadas)
    ? guardadas
    : colunasPadrao(chave) || [];
  const escolhidas = [...new Set(base)].filter((id) => ids.includes(id));
  const faltando = ids.filter(
    (id) => OBRIGATORIAS.has(id) && !escolhidas.includes(id),
  );
  return [
    ...faltando.filter((id) => !NO_FIM.has(id)),
    ...escolhidas,
    ...faltando.filter((id) => NO_FIM.has(id)),
  ];
}

/**
 * O que guardar depois de mudar as colunas numa lista: as escolhidas aqui,
 * mais as que esta lista não tem (ex.: a Modalidade, ao editar a lista só da
 * classificação geral), cada uma depois da coluna que a antecedia — para a
 * escolha valer também nas outras listas da mesma publicação.
 */
export function colunasParaGuardar(
  escolhidas: readonly string[],
  disponiveis: readonly (string | ColunaDisponivel)[] | null | undefined,
  anteriores: readonly string[] | null | undefined,
  chave: unknown,
) {
  const ids = (disponiveis || []).map((c) =>
    typeof c === "string" ? c : c.id,
  );
  const base = Array.isArray(anteriores)
    ? anteriores
    : colunasPadrao(chave) || [];
  const resultado = [...escolhidas];
  base.forEach((id, i) => {
    if (ids.includes(id) || resultado.includes(id)) return;
    const antes = base
      .slice(0, i)
      .reverse()
      .find((x) => resultado.includes(x));
    resultado.splice(antes ? resultado.indexOf(antes) + 1 : 0, 0, id);
  });
  return resultado;
}

/** As colunas guardadas iguais ao padrão da publicação (não precisam ir à regra). */
export function ehOPadrao(
  colunas: readonly string[] | null | undefined,
  chave: unknown,
) {
  const padrao = colunasPadrao(chave);
  return (
    !Array.isArray(colunas) ||
    (Array.isArray(padrao) &&
      colunas.length === padrao.length &&
      colunas.every((id, i) => id === padrao[i]))
  );
}
