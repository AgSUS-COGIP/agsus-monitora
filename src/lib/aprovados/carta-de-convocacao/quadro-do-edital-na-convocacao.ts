import type {
  CategoriaDaConvocacao,
  ModeloDaConvocacao,
  VagaDoFormulario,
} from "./tipos-da-configuracao-de-convocacao.ts";
import type {
  QuadroDaVaga,
  VagasPorModalidade,
} from "../../classificacao/tipos-das-vagas.ts";
/*
  O quadro de vagas da etapa 5 (Chamada para contratação) contra o quadro
  oficial do edital (TB_QUADRO_VAGA_EDITAL, por `obter_quadro_de_vagas`). O
  digitado manda na Lista de convocação e a Classificação usa primeiro o do
  edital: quando diferem, as duas telas contam vagas diferentes.

  Nenhum casamento novo aqui: a linha de cada vaga é a do vínculo CONFIRMADO do
  banco (o mesmo que a Classificação usa) e, só para a vaga sem vínculo nenhum
  (a do aprovado do Cebraspe, cujo código é o nome), a que o nome acha sozinha
  pela regra do banco (`linhaPeloNome`); a divisão da linha sai de
  `montarVagas` e a sigla de cada categoria do modelo, de `codigoDaCategoria`.

  Na dúvida não há aviso: vaga com vínculo não confirmado (ambíguo ou sem
  linha), nome que não acha uma linha só, linha sem a divisão por
  modalidade (ou com divisão que não soma o total), linha disputada por duas
  filas do formulário, fila com vagas de linhas diferentes e modelo com cota
  coletiva (PPIQ) para um edital que separa as modalidades.
*/
import { codigosDaModalidade } from "../../classificacao/catalogo.ts";
import {
  codigoDaCategoria,
  vagasPorCodigo,
} from "../../classificacao/convocacao-do-edital.ts";
import { montarVagas } from "../../classificacao/vagas.ts";
import {
  linhaPeloNome,
  linhasEmTokens,
} from "../../editais/quadro-da-vaga-pelo-nome.ts";
import { filaDoQuadro } from "../../editais/vinculos-do-quadro.ts";
import { quadroVazio } from "../lista-convocacao-rules.ts";
import { quadroDaVaga } from "./configuracao-de-convocacao.ts";

export interface QuadroOficial {
  /**
   * O id da linha do quadro da vaga: a do vínculo confirmado; sem vínculo
   * nenhum, a que o código (o nome) acha sozinho; senão null.
   */
  linhaDa: (codigo: string) => string | null;
  /** Id da linha → vagas por modalidade, só das linhas com a divisão inteira. */
  vagas: ReadonlyMap<string, VagasPorModalidade>;
}

export interface DiferencaDoEdital {
  /** "1 PCD", "2 AC + 1 PP" ou "cadastro de reserva". */
  noEdital: string;
  aqui: string;
  /** O que "Usar o do edital" põe no rascunho; null = o modelo não tem a cota do edital. */
  mudanca: Pick<VagaDoFormulario, "imediatas" | "manual" | "quadro"> | null;
}

const somar = (vagas: VagasPorModalidade) =>
  Object.values(vagas).reduce((soma, n) => soma + n, 0);

const linhasDoQuadro = (dados: unknown): QuadroDaVaga[] => {
  const linhas =
    dados && typeof dados === "object" && "linhas" in dados
      ? dados.linhas
      : null;
  return Array.isArray(linhas)
    ? linhas.filter(
        (linha): linha is QuadroDaVaga =>
          Boolean(linha) && typeof linha === "object",
      )
    : [];
};

/** A resposta de `obter_quadro_de_vagas`, linha a linha. */
export function lerQuadroOficial(dados: unknown): QuadroOficial {
  const quadro = linhasDoQuadro(dados);
  const existe = new Set(quadro.map((l) => String(l.id)));
  // Qualquer vínculo manda, até o ambíguo e o "sem linha": o nome só vale sem nenhum.
  const doVinculo = new Map<string, string | null>();
  for (const v of filaDoQuadro(dados).vinculos) {
    const linha =
      v.situacao === "CONFIRMADO" && v.quadro && existe.has(v.quadro)
        ? v.quadro
        : null;
    doVinculo.set(
      v.vaga,
      doVinculo.has(v.vaga) && doVinculo.get(v.vaga) !== linha ? null : linha,
    );
  }
  const emTokens = linhasEmTokens(quadro);
  const peloNome = new Map<string, string | null>();
  const linhaDa = (codigo: string) => {
    if (doVinculo.has(codigo)) return doVinculo.get(codigo) ?? null;
    if (!peloNome.has(codigo))
      peloNome.set(codigo, linhaPeloNome(emTokens, codigo));
    return peloNome.get(codigo) ?? null;
  };

  const vagas = new Map<string, VagasPorModalidade>();
  for (const linha of montarVagas({ quadro }))
    if (
      linha.quadroId &&
      linha.origemDasVagas === "QUADRO" &&
      linha.porModalidade &&
      somar(linha.porModalidade) === linha.total
    )
      vagas.set(linha.quadroId, linha.porModalidade);
  return { linhaDa, vagas };
}

/** As vagas do edital que valem para a fila da vaga; null quando há dúvida. */
function vagasOficiaisDaFila(
  vaga: VagaDoFormulario,
  doFormulario: readonly VagaDoFormulario[],
  oficial: QuadroOficial,
): VagasPorModalidade | null {
  if (vaga.fila) return null;
  const linha = oficial.linhaDa(vaga.codigo);
  const vagas = linha ? oficial.vagas.get(linha) : undefined;
  if (!linha || !vagas) return null;
  const semDuvida = doFormulario.every((outra) => {
    const linhaDaOutra = oficial.linhaDa(outra.codigo);
    if (!linhaDaOutra) return true;
    const mesmaFila = (outra.fila || outra.codigo) === vaga.codigo;
    return mesmaFila === (linhaDaOutra === linha);
  });
  return semDuvida ? vagas : null;
}

/* PPIQ ou "étnico-racial": uma cota para mais de uma modalidade do edital. */
const ehCotaColetiva = (categoria: CategoriaDaConvocacao) =>
  !categoria.ampla &&
  codigosDaModalidade(`${categoria.rotulo} ${categoria.sigla}`).length !== 1;

/**
 * Onde o quadro da vaga no formulário difere do oficial do edital, ou null
 * (iguais, ou não há como comparar sem dúvida).
 */
export function diferencaDoEdital(
  vaga: VagaDoFormulario,
  doFormulario: readonly VagaDoFormulario[],
  modelo: ModeloDaConvocacao,
  oficial: QuadroOficial | null,
): DiferencaDoEdital | null {
  const noEdital = oficial && vagasOficiaisDaFila(vaga, doFormulario, oficial);
  if (!noEdital) return null;
  const aqui = vagasPorCodigo(quadroDaVaga(vaga, modelo), modelo);

  const categoriasDe = (codigo: string) =>
    modelo.categorias.filter((c) => codigoDaCategoria(c) === codigo);
  const usados = Object.keys(noEdital).filter((c) => (noEdital[c] ?? 0) > 0);
  if (
    usados.some((codigo) => !categoriasDe(codigo).length) &&
    modelo.categorias.some(ehCotaColetiva)
  )
    return null;

  const codigos = [
    ...new Set([
      ...modelo.categorias.map(codigoDaCategoria),
      ...Object.keys(noEdital),
    ]),
  ].filter((codigo) => codigo !== null);
  if (codigos.every((c) => (noEdital[c] ?? 0) === (aqui[c] ?? 0))) return null;

  const texto = (vagas: VagasPorModalidade) =>
    codigos
      .filter((codigo) => (vagas[codigo] ?? 0) > 0)
      .map(
        (codigo) =>
          `${vagas[codigo]} ${categoriasDe(codigo)[0]?.sigla || codigo}`,
      )
      .join(" + ") || "cadastro de reserva";
  return {
    noEdital: texto(noEdital),
    aqui: texto(aqui),
    mudanca: mudancaParaOEdital(noEdital, usados, modelo, categoriasDe),
  };
}

/*
  O quadro só vira manual quando a conta do modelo não chega sozinha ao do
  edital: sem necessidade, a vaga deixaria de acompanhar o modelo.
*/
function mudancaParaOEdital(
  noEdital: VagasPorModalidade,
  usados: readonly string[],
  modelo: ModeloDaConvocacao,
  categoriasDe: (codigo: string) => CategoriaDaConvocacao[],
): DiferencaDoEdital["mudanca"] {
  const quadro = quadroVazio(modelo);
  for (const codigo of usados) {
    const [categoria, ...outras] = categoriasDe(codigo);
    if (!categoria || outras.length) return null;
    quadro[categoria.id] = noEdital[codigo] ?? 0;
  }
  const imediatas = somar(noEdital);
  const derivado = quadroDaVaga(
    { manual: false, quadro: {}, imediatas },
    modelo,
  );
  const manual = modelo.categorias.some(
    ({ id }) => derivado[id] !== quadro[id],
  );
  return { imediatas, manual, quadro };
}
