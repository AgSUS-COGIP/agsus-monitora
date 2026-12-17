/*
  A data de atualização das telas, num formato só e uma vez por tela (no topo):
  quando os dados foram lidos ou conferidos e, se houver, quando mudaram. Só a
  hora do dado mais novo enganava: na segunda de manhã a tela parecia parada
  ("Atualizado em 04/10, 13:05") embora a carga tivesse rodado sem achar
  mudança.

  - hoje: "às 09:32"; outro dia: "em 04/10, 13:05" (horário de Brasília);
  - com mudança anterior: "Atualizado às 09:32 · última mudança em 04/10, 13:05";
  - só um dos dois: "Atualizado às …" / "Atualizado em …";
  - nenhum: null (a tela decide o texto).
*/

const FUSO = "America/Sao_Paulo";

const lerData = (valor: unknown): Date | null => {
  if (valor instanceof Date)
    return Number.isNaN(valor.getTime()) ? null : valor;
  if (valor === null || valor === undefined || valor === "") return null;
  const data = new Date(valor as string | number);
  return Number.isNaN(data.getTime()) ? null : data;
};

const dia = (data: Date) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(data);

const hora = (data: Date) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO,
    hour: "2-digit",
    minute: "2-digit",
  }).format(data);

/** "às 09:32" (mesmo dia de `agora`) ou "em 04/10, 13:05". */
export function quandoFoi(valor: unknown, agora: Date = new Date()): string {
  const data = lerData(valor);
  if (!data) return "";
  if (dia(data) === dia(agora)) return `às ${hora(data)}`;
  return `em ${dia(data).slice(0, 5)}, ${hora(data)}`;
}

/** A data do topo: `em` (leitura ou conferência) e `mudancaEm` (dado mais novo). */
export function textoDaAtualizacao({
  em,
  mudancaEm,
  agora = new Date(),
}: { em?: unknown; mudancaEm?: unknown; agora?: Date } = {}): string | null {
  const atualizado = quandoFoi(em, agora);
  const mudanca = quandoFoi(mudancaEm, agora);
  if (!atualizado) return mudanca ? `Atualizado ${mudanca}` : null;
  const mudouAntes = mudanca && lerData(mudancaEm)! < lerData(em)!;
  return mudouAntes && mudanca !== atualizado
    ? `Atualizado ${atualizado} · última mudança ${mudanca}`
    : `Atualizado ${atualizado}`;
}
