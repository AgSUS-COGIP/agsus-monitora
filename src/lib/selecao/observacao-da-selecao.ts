/*
  A coluna Observação da planilha Auditoria é texto livre e traz nome de
  candidato ("Candidata Fulana foi retirada…"). O painel mostra só o TIPO do
  alerta, com a quantidade e o código da vaga quando há: nunca o texto da
  planilha. O que não se reconhece sai como "Observação na planilha".
*/
import { normalizarBusca } from "../entrevistas/entrevistas-do-painel.ts";

const plural = (n: number, um: string, varios: string) =>
  `${n} ${n === 1 ? um : varios}`;

export function tipoDaObservacao(valor: unknown): string | null {
  const t = normalizarBusca(String(valor ?? "").trim());
  if (!t) return null;
  const quantos = Number(/^(\d{1,5})\b/.exec(t)?.[1] ?? 0);

  if (/\baptos\b/.test(t) && /\b(eliminad|pendente)/.test(t))
    return "Candidato eliminado ou pendente na aba de aptos";
  if (/\btrocad/.test(t)) return "Candidato trocado por outro";
  if (/\b(retirad|excluid|removid)/.test(t))
    return quantos > 1
      ? `${quantos} candidatos retirados da aba de aptos`
      : "Candidato retirado da aba de aptos";
  if (/\bremanej/.test(t)) {
    const vaga = /(\bda|\bpara)\b[^\d]*(\d{4,})/.exec(t);
    const base = plural(quantos || 1, "remanejado", "remanejados");
    if (!vaga) return base;
    return `${base} ${vaga[1] === "da" ? "da" : "para a"} vaga ${vaga[2]}`;
  }
  if (/\binteressad/.test(t))
    return plural(quantos || 1, "interessado", "interessados");
  if (/\bnota minima\b/.test(t)) return "Nota mínima do edital mudou";
  if (/\bdois questionarios\b/.test(t)) return "Houve dois questionários";
  return "Observação na planilha";
}
