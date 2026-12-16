/*
  O código da vaga e o cargo num texto só, para os documentos da Lista de
  aprovados e o título da vaga na Convocação.
*/

const texto = (valor: unknown) => String(valor ?? "").trim();

/* "Cargo 31: Assistente – Sede" → "cargo 31 assistente sede" (para comparar). */
const semPontuacao = (valor: string) =>
  valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * O código da vaga e o cargo, sem repetir: em editais da SEDE e de Projetos o
 * "código" já é o título inteiro do cargo ("CARGO 31: ASSISTENTE DE PROJETO –
 * … – SEDE AGSUS"), igual ao cargo ou contido nele; aí sai um texto só.
 */
export function vagaECargo(codigo: unknown, cargo: unknown): string[] {
  const c = texto(codigo);
  const g = texto(cargo);
  const nc = semPontuacao(c);
  const ng = semPontuacao(g);
  if (!nc) return g ? [g] : [];
  if (!ng) return [c];
  if (ng.includes(nc)) return [g];
  if (nc.includes(ng)) return [c];
  return [c, g];
}

/** O título da vaga na tela: diz o que falta, sem repetir o que é igual. */
export function tituloDaVaga(codigo: unknown, cargo: unknown): string {
  if (texto(codigo) && texto(cargo))
    return vagaECargo(codigo, cargo).join(" · ");
  return [
    texto(codigo) || "Sem código de vaga",
    texto(cargo) || "Cargo não informado",
  ].join(" · ");
}
