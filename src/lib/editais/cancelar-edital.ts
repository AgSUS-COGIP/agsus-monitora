/*
  Cancelar edital (Editais, "⋯" da linha): o cancelamento é registrado no
  banco (`cancelar_edital`, migration 20261209120000) com a data da decisão, o
  motivo e o documento; o status vira "Cancelado" e a lista de aprovados
  vigente sai de circulação (fica guardada). Desfazer
  (`desfazer_cancelamento_edital`) devolve o status de antes e a lista. A
  leitura do modal é `obter_cancelamento_do_edital`.

  Aqui: a ação de cada linha, a leitura normalizada, a validação dos campos
  (a mesma do banco) e os textos do modal. Sem DOM nem banco: a tela é
  `src/modulos/editais/cancelar-edital.tsx`; a gravação,
  `estado.cancelarEdital` e `estado.desfazerCancelamento`.
*/

import { hojeEmBrasilia } from "../cronograma/cronograma-do-edital.ts";
import {
  ANO_MINIMO,
  dataPlausivel,
} from "../cronograma/datas-do-cronograma.ts";

export { acaoDeCancelamentoNaLinha } from "./editais-ativos.ts";

const txt = (valor: unknown) => String(valor ?? "").trim();
const dataCurta = (iso: string) =>
  iso.slice(0, 10).split("-").reverse().join("/");

/** Motivo de 10 a 500 caracteres e documento até 200, como o banco. */
export const MOTIVO_MINIMO = 10;
export const MOTIVO_MAXIMO = 500;
export const DOCUMENTO_MAXIMO = 200;

/* O que o banco recusa (private."FC_TEXTO_SEGURO_DO_AVISO"): e-mail e CPF. */
const CARA_DE_DADO_PESSOAL = /@|\d{11}|\d{3}\.\d{3}\.\d{3}-\d{2}/;

/** Um cancelamento (o aberto ou um do histórico). */
export interface RegistroDoCancelamento {
  id: string;
  dataDecisao: string;
  motivo: string;
  documento: string;
  /** "SISTEMA" (pela tela) ou "MIGRACAO" (já estava cancelado em 09/12/2026). */
  origem: string;
  registradoEm: string;
  registradoPor: string;
  listaRetirada: boolean;
  candidatosDaLista: number | null;
  desfeitoEm: string;
  motivoDesfeito: string;
  desfeitoPor: string;
}

/** A lista de aprovados vigente, nas contagens que o modal mostra. */
export interface ListaVigenteDoCancelamento {
  id: string;
  ativa: boolean;
  candidatos: number;
  /** Com status, matrícula ou sub judice. */
  comSituacao: number;
}

/** A leitura do modal (`obter_cancelamento_do_edital`), já normalizada. */
export interface CancelamentoDoEdital {
  editalId: string;
  edital: string;
  treinamento: boolean;
  cancelado: boolean;
  atual: RegistroDoCancelamento | null;
  historico: RegistroDoCancelamento[];
  listaVigente: ListaVigenteDoCancelamento | null;
  podeCancelar: boolean;
  podeDesfazer: boolean;
  podeRetirarListaComSituacao: boolean;
}

const numero = (valor: unknown): number => {
  const n = Number(valor);
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : 0;
};
const objeto = (valor: unknown): Record<string, unknown> | null =>
  valor && typeof valor === "object" && !Array.isArray(valor)
    ? (valor as Record<string, unknown>)
    : null;

function registro(valor: unknown): RegistroDoCancelamento | null {
  const r = objeto(valor);
  if (!r || !txt(r.id)) return null;
  return {
    id: txt(r.id),
    dataDecisao: txt(r.data_decisao).slice(0, 10),
    motivo: txt(r.motivo),
    documento: txt(r.documento),
    origem: txt(r.origem) || "SISTEMA",
    registradoEm: txt(r.registrado_em),
    registradoPor: txt(r.registrado_por),
    listaRetirada: r.lista_retirada === true,
    candidatosDaLista:
      r.candidatos_da_lista === null || r.candidatos_da_lista === undefined
        ? null
        : numero(r.candidatos_da_lista),
    desfeitoEm: txt(r.desfeito_em),
    motivoDesfeito: txt(r.motivo_desfeito),
    desfeitoPor: txt(r.desfeito_por),
  };
}

/** Lê a resposta de `obter_cancelamento_do_edital`; forma estranha → `null`. */
export function lerCancelamentoDoEdital(
  valor: unknown,
): CancelamentoDoEdital | null {
  const r = objeto(valor);
  if (!r || !txt(r.edital_id)) return null;
  const lista = objeto(r.lista_vigente);
  const historico = Array.isArray(r.historico)
    ? r.historico
        .map(registro)
        .filter((h): h is RegistroDoCancelamento => h !== null)
    : [];
  return {
    editalId: txt(r.edital_id),
    edital: txt(r.edital),
    treinamento: r.treinamento === true,
    cancelado: r.cancelado === true,
    atual: registro(r.atual),
    historico,
    listaVigente:
      lista && txt(lista.id)
        ? {
            id: txt(lista.id),
            ativa: lista.ativa === true,
            candidatos: numero(lista.candidatos),
            comSituacao: numero(lista.com_situacao),
          }
        : null,
    podeCancelar: r.pode_cancelar === true,
    podeDesfazer: r.pode_desfazer === true,
    podeRetirarListaComSituacao: r.pode_retirar_lista_com_situacao === true,
  };
}

/** O que o modal de cancelar preenche. */
export interface DadosDoCancelamento {
  dataDecisao: string;
  motivo: string;
  documento: string;
}

export type ErrosDoCancelamento = Partial<
  Record<keyof DadosDoCancelamento, string>
>;

function erroDoMotivo(valor: string): string {
  const motivo = txt(valor);
  if (motivo.length < MOTIVO_MINIMO || motivo.length > MOTIVO_MAXIMO)
    return `Informe o motivo, de ${MOTIVO_MINIMO} a ${MOTIVO_MAXIMO} caracteres.`;
  if (CARA_DE_DADO_PESSOAL.test(motivo)) return "Sem CPF nem e-mail no motivo.";
  return "";
}

/** Os erros do cancelamento, campo a campo (vazio = pode enviar). */
export function errosDoCancelamento(
  dados: DadosDoCancelamento,
  agora: Date = new Date(),
): ErrosDoCancelamento {
  const erros: ErrosDoCancelamento = {};
  const data = txt(dados.dataDecisao).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data))
    erros.dataDecisao = "Informe a data da decisão.";
  else if (!dataPlausivel(data) || data < `${ANO_MINIMO}-01-01`)
    erros.dataDecisao = "Data impossível.";
  else if (data > hojeEmBrasilia(agora))
    erros.dataDecisao = "A data da decisão não pode ser depois de hoje.";
  const motivo = erroDoMotivo(dados.motivo);
  if (motivo) erros.motivo = motivo;
  const documento = txt(dados.documento);
  if (documento.length > DOCUMENTO_MAXIMO)
    erros.documento = `Use até ${DOCUMENTO_MAXIMO} caracteres.`;
  else if (CARA_DE_DADO_PESSOAL.test(documento))
    erros.documento = "Sem CPF nem e-mail no documento.";
  return erros;
}

/** O erro do motivo de desfazer, ou "". */
export const erroDoMotivoDeDesfazer = erroDoMotivo;

export const semErros = (erros: ErrosDoCancelamento): boolean =>
  !Object.values(erros).some(Boolean);

const candidatos = (n: number) => `${n} candidato${n === 1 ? "" : "s"}`;

/**
 * Por que este edital não se cancela por aqui, ou `null` (pode). Mesma regra
 * do banco: treinamento, já cancelado, sem permissão, e lista com status,
 * matrícula ou sub judice sem quem substitui listas.
 */
export function bloqueioDoCancelamento(
  leitura: CancelamentoDoEdital,
): string | null {
  if (leitura.treinamento)
    return "O edital de treinamento não se cancela. Use Reiniciar treinamento.";
  if (leitura.cancelado) return "Este edital já está cancelado.";
  if (!leitura.podeCancelar)
    return "Seu perfil pode consultar Editais, mas não cancelar editais.";
  const lista = leitura.listaVigente;
  if (lista && lista.comSituacao > 0 && !leitura.podeRetirarListaComSituacao)
    return `A lista de aprovados tem ${candidatos(lista.comSituacao)} com status, matrícula ou sub judice. Só quem substitui listas (administrador ou Importação nível administrador) cancela este edital.`;
  return null;
}

/** O que acontece com a lista ao cancelar (o aviso do modal). */
export function textoDaListaNoCancelamento(
  lista: ListaVigenteDoCancelamento | null,
): string {
  if (!lista) return "O edital não tem lista de aprovados vigente.";
  const situacao = lista.comSituacao
    ? `, ${lista.comSituacao} com status, matrícula ou sub judice`
    : "";
  return `A lista de aprovados vigente (${candidatos(lista.candidatos)}${situacao}) sai da Lista de aprovados, da Convocação, da Visão geral, dos painéis e das exportações, e fica guardada. Nenhuma lista nova entra enquanto o edital estiver cancelado.`;
}

/** A linha que resume o cancelamento aberto (o modal de desfazer). */
export function textoDoCancelamentoAtual(
  atual: RegistroDoCancelamento,
): string {
  const quem =
    atual.origem === "MIGRACAO"
      ? "registrado antes do cancelamento pelo sistema"
      : `registrado por ${atual.registradoPor || "alguém da equipe"}`;
  const documento = atual.documento ? ` (${atual.documento})` : "";
  return `Cancelado em ${dataCurta(atual.dataDecisao)}${documento}, ${quem}: ${atual.motivo}`;
}

/** O que acontece ao desfazer. */
export function textoDoDesfazer(atual: RegistroDoCancelamento): string {
  const lista = atual.listaRetirada
    ? ` e a lista de aprovados retirada${
        atual.candidatosDaLista === null
          ? ""
          : ` (${candidatos(atual.candidatosDaLista)})`
      } volta a ser a vigente`
    : "";
  const status =
    atual.origem === "MIGRACAO"
      ? "o status manual sai (o próximo salvar recalcula pelas datas)"
      : "o status volta a ser o de antes";
  return `Ao desfazer, ${status}${lista}. O cancelamento fica no histórico.`;
}

/** O aviso depois de cancelar. */
export function mensagemDoCancelamento(
  edital: string,
  resposta: unknown,
): string {
  const r = objeto(resposta);
  const lista = objeto(r?.lista_retirada);
  const nome = txt(edital) || "Edital";
  return lista
    ? `${nome} cancelado. A lista de aprovados (${candidatos(numero(lista.candidatos))}) saiu de circulação.`
    : `${nome} cancelado.`;
}

/** O aviso depois de desfazer. */
export function mensagemDoDesfazer(edital: string, resposta: unknown): string {
  const r = objeto(resposta);
  const nome = txt(edital) || "Edital";
  return r?.lista_devolvida === true
    ? `Cancelamento do ${nome} desfeito. A lista de aprovados voltou.`
    : `Cancelamento do ${nome} desfeito.`;
}
