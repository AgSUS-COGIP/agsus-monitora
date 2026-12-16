/*
  O edital aberto numa tela da seleção e a lista de editais dela. O edital pode
  chegar por fora da escolha (o endereço, a faixa das etapas, a página do
  edital) antes de a lista carregar, ou não estar nela (a Classificação só
  lista os editais com análise curricular ou lista gerada). A tela nunca
  mostra o id: enquanto a lista carrega, "Carregando…"; fora dela, "Edital
  fora desta lista" (com Trocar). Usado pelo cabeçalho da Classificação, pelo
  seletor de edital (Triagem, Avaliação documental) e pelo das Entrevistas.
*/

import { editalDoEndereco } from "../pagina-do-edital/endereco-do-edital.ts";

export const EDITAL_FORA_DA_LISTA = "Edital fora desta lista";
export const CARREGANDO_O_EDITAL = "Carregando…";

export interface EditalDaLista {
  id?: unknown;
  edital?: string | null;
  unidade?: string | null;
}

export type SituacaoDoEscolhido = "nenhum" | "carregando" | "na-lista" | "fora";

const texto = (valor: unknown) => String(valor ?? "").trim();

/** O edital aberto está na lista da tela? (Sem lista carregada, "carregando".) */
export function situacaoDoEscolhido(
  editais: readonly EditalDaLista[] | null | undefined,
  id: unknown,
  carregado: boolean,
): SituacaoDoEscolhido {
  const escolhido = texto(id);
  if (!escolhido) return "nenhum";
  if ((editais || []).some((ed) => texto(ed?.id) === escolhido))
    return "na-lista";
  return carregado ? "fora" : "carregando";
}

/** "03/2025 · DSEI Alto Rio Solimões", "Carregando…", "Edital fora desta lista" ou "". */
export function rotuloDoEscolhido(
  editais: readonly EditalDaLista[] | null | undefined,
  id: unknown,
  carregado: boolean,
): string {
  const situacao = situacaoDoEscolhido(editais, id, carregado);
  if (situacao === "nenhum") return "";
  if (situacao === "carregando") return CARREGANDO_O_EDITAL;
  if (situacao === "fora") return EDITAL_FORA_DA_LISTA;
  const ed = (editais || []).find((item) => texto(item?.id) === texto(id));
  return (
    [texto(ed?.edital), texto(ed?.unidade)].filter(Boolean).join(" · ") ||
    "Edital"
  );
}

/** "105-2026": o edital pedido pelo número, como no endereço da página dele. */
const PEDIDO_PELO_NUMERO = /^\d{1,4}-\d{4}$/;

/**
 * O id do edital que o endereço pede, entre os da tela: o número ("105-2026")
 * vira o id; o id volta como veio. "" quando o número não está na lista ou é
 * de mais de um edital (o banco só entende o id).
 */
export function idDoEditalPedido(
  pedido: unknown,
  editais: readonly EditalDaLista[] | null | undefined,
): string {
  const pedaco = texto(pedido);
  if (!PEDIDO_PELO_NUMERO.test(pedaco)) return pedaco;
  const achado = editalDoEndereco(
    pedaco,
    (editais || []).map((ed) => ({
      id: texto(ed.id),
      edital: texto(ed.edital),
    })),
  );
  return achado.tipo === "um" ? achado.linha.id : "";
}

/** "O edital 105/2026 não está disponível aqui. Escolha na lista." */
export function avisoDoEditalForaDaLista(pedido: unknown): string {
  return `O edital ${texto(pedido).replace("-", "/")} não está disponível aqui. Escolha na lista.`;
}

/**
 * Abre o edital do endereço numa tela da seleção: pelo id, ou pelo número se
 * ele estiver na lista; senão, avisa e deixa a tela como está.
 */
export function abrirEditalPedido<T>(
  pedido: string,
  editais: readonly EditalDaLista[] | null | undefined,
  abrir: (id: string) => T,
  avisar?: ((mensagem: string, tom: "warning") => unknown) | undefined,
): T | false {
  const id = idDoEditalPedido(pedido, editais);
  if (id) return abrir(id);
  if (texto(pedido)) avisar?.(avisoDoEditalForaDaLista(pedido), "warning");
  return false;
}
