/*
  LISTA CURTA E POUCOS APTOS (pedido de 02/12/2026)

  Estudo de 02/12/2026 (Saúde Indígena, editais encerrados há 90 dias ou mais: 227 cargos de 30
  editais): o cargo cuja lista tem menos aprovados que vagas imediatas terminou com vaga ociosa em
  100% dos casos, e isso explica ~69% das vagas ociosas; com menos de 2 aptos por vaga depois da
  análise, também em 100%. Um número por etapa previu tão bem quanto um modelo, então a regra é
  simples e diz o motivo:

    - Lista curta: o cargo tem vagas imediatas no quadro e a lista vigente tem menos aprovados que
      elas. `faltam` = vagas - aprovados (quantas vagas não têm ninguém para chamar).
    - Poucos aptos: ainda sem lista, mas com os aptos da análise; o cargo tem menos de
      APTOS_POR_VAGA_MINIMO aptos por vaga imediata.

  Os dados são os de listar_vagas_por_cargo_da_visao_geral (sem dado pessoal): o quadro (vagas
  imediatas por cargo), as vagas da Seleção (código, cargo e aptos) e a lista (aprovados por código
  da vaga). O cargo da lista é o da vaga da Seleção com o mesmo código; o código vem sem ".0" de
  planilha (codigoDaVaga). Cargo da Seleção e do quadro casam como nas vagas reabertas: pelo cargo
  oficial quando os dois têm, senão pelo texto (chaveDoCargo).

  Quando a regra vale (edital, fase, janela) é decisão da Visão geral (visao-geral.ts); aqui só a
  conta de cada edital. Este módulo chega sob demanda, com o das vagas reabertas.
*/
import { chaveDoCargo, codigoDoCargo } from "./vagas-reabertas.ts";
import type {
  CargoComPoucosAptos,
  CargoDaListaCurta,
  ListaCurtaDoEdital,
} from "../../modulos/visao-geral/tipos.ts";

export const APTOS_POR_VAGA_MINIMO = 2;

const txt = (valor: unknown) => String(valor ?? "").trim();
const num = (valor: unknown) => {
  const n = Number(valor || 0);
  return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0;
};
const registros = (valor: unknown): Record<string, unknown>[] =>
  Array.isArray(valor)
    ? valor.filter(
        (x): x is Record<string, unknown> =>
          !!x && typeof x === "object" && !Array.isArray(x),
      )
    : [];

/**
 * A chave para casar a vaga da lista com a da Seleção (conferido em 02/12/2026):
 * - código numérico: só o número, sem ".0" de planilha ("183826.0") e sem o
 *   cargo colado depois ("128074 ASSISTENTE DE PROJETOS", SEDE 31/2025);
 * - edital de banca externa (FGV, FCC, Projetos 04/2026...) não tem código: a
 *   Seleção e a lista usam a descrição da vaga ("CARGO 1: MÉDICO ‐ UBS MÓVEL
 *   ITATIAIA/RJ"), comparada sem diferença de caixa nem de espaços.
 */
export function codigoDaVaga(valor: unknown): string {
  const texto = txt(valor);
  const numero = texto.match(/^(\d+)(?:\.0+)?(?:\s+\D.*)?$/);
  if (numero) return numero[1]!;
  return texto.replace(/\s+/g, " ").toLocaleUpperCase("pt-BR");
}

/* O nome do cargo para a tela: a parte antes do primeiro " - " ("Enfermeiro - Cadastro Reserva"). */
const nomeDoCargo = (valor: unknown) =>
  txt(valor)
    .split(/\s+[-–‐|]\s+/)[0]!
    .trim();

interface CargoDoQuadro {
  codigo: string | null;
  texto: string;
  nome: string;
  vagas: number;
  aprovados: number;
  aptos: number;
  comAptos: boolean;
}

const casa = (
  a: { codigo: string | null; texto: string },
  b: { codigo: string | null; texto: string },
) => (a.codigo && b.codigo ? a.codigo === b.codigo : a.texto === b.texto);

/**
 * A lista curta e os poucos aptos de cada edital (por id), pela resposta de
 * listar_vagas_por_cargo_da_visao_geral. Edital sem nenhum dos dois não entra.
 */
export function listasCurtasDosCargos(
  bruto: unknown,
): Map<string, ListaCurtaDoEdital> {
  const origem =
    bruto && typeof bruto === "object" && !Array.isArray(bruto)
      ? (bruto as Record<string, unknown>)
      : {};

  // O quadro de cada edital, por cargo (vagas imediatas somadas).
  const quadros = new Map<string, CargoDoQuadro[]>();
  for (const q of registros(origem.quadro)) {
    const id = txt(q.monitoramento_id);
    const texto = chaveDoCargo(q.cargo);
    if (!id || !texto) continue;
    const codigo = codigoDoCargo(q.co_cargo);
    const cargos = quadros.get(id) ?? [];
    const atual = cargos.find((c) => casa(c, { codigo, texto }));
    if (atual) atual.vagas += num(q.vagas);
    else
      cargos.push({
        codigo,
        texto,
        nome: nomeDoCargo(q.cargo),
        vagas: num(q.vagas),
        aprovados: 0,
        aptos: 0,
        comAptos: false,
      });
    quadros.set(id, cargos);
  }

  // As vagas da Seleção: o cargo de cada código e os aptos.
  const cargoDoCodigo = new Map<string, CargoDoQuadro>();
  const comAptos = new Set<string>();
  for (const v of registros(origem.vagas)) {
    const id = txt(v.monitoramento_id);
    const cargos = quadros.get(id);
    if (!cargos) continue;
    const texto = chaveDoCargo(v.cargo || v.vaga);
    if (!texto || /^\d+$/.test(texto)) continue;
    const cargo = cargos.find((c) =>
      casa(c, { codigo: codigoDoCargo(v.co_cargo), texto }),
    );
    if (!cargo) continue;
    // O código e, para a vaga sem código (banca externa), a descrição dela.
    for (const chave of new Set([codigoDaVaga(v.codigo), codigoDaVaga(v.vaga)]))
      if (chave) cargoDoCodigo.set(`${id}|${chave}`, cargo);
    if (v.aptos !== null && v.aptos !== undefined && v.aptos !== "") {
      cargo.aptos += num(v.aptos);
      cargo.comAptos = true;
      if (num(v.aptos) > 0) comAptos.add(id);
    }
  }

  // Os aprovados da lista vigente, pelo código da vaga (ou, sem código conhecido, pelo cargo).
  const comLista = new Set<string>();
  for (const l of registros(origem.lista)) {
    const id = txt(l.monitoramento_id);
    if (!id) continue;
    comLista.add(id);
    const cargo =
      cargoDoCodigo.get(`${id}|${codigoDaVaga(l.codigo_vaga)}`) ??
      quadros
        .get(id)
        ?.find((c) => c.texto && c.texto === chaveDoCargo(l.cargo));
    if (cargo) cargo.aprovados += num(l.aprovados);
  }

  const resultado = new Map<string, ListaCurtaDoEdital>();
  for (const [id, cargos] of quadros) {
    const curtos: CargoDaListaCurta[] = [];
    const poucos: CargoComPoucosAptos[] = [];
    for (const c of cargos) {
      if (c.vagas <= 0) continue;
      if (comLista.has(id)) {
        if (c.aprovados < c.vagas)
          curtos.push({
            cargo: c.nome,
            vagas: c.vagas,
            aprovados: c.aprovados,
            faltam: c.vagas - c.aprovados,
          });
      } else if (
        comAptos.has(id) &&
        c.comAptos &&
        c.aptos < APTOS_POR_VAGA_MINIMO * c.vagas
      )
        poucos.push({ cargo: c.nome, vagas: c.vagas, aptos: c.aptos });
    }
    if (!curtos.length && !poucos.length) continue;
    curtos.sort(
      (a, b) => b.faltam - a.faltam || a.cargo.localeCompare(b.cargo, "pt-BR"),
    );
    poucos.sort(
      (a, b) =>
        a.aptos / a.vagas - b.aptos / b.vagas ||
        a.cargo.localeCompare(b.cargo, "pt-BR"),
    );
    resultado.set(id, {
      faltam: curtos.reduce((s, c) => s + c.faltam, 0),
      cargos: curtos,
      poucosAptos: poucos,
    });
  }
  return resultado;
}
