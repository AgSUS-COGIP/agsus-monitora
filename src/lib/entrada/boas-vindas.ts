/*
  Mensagem de boas-vindas da Visão geral: saudação pelo primeiro nome e uma
  informação do dia tirada dos próprios editais — nada de frase genérica.

  Funções puras; o componente fica em `src/modulos/visao-geral/boas-vindas.tsx`.
*/

import { hojeEmBrasilia } from "../cronograma/cronograma-do-edital.ts";
import { dataPlausivel } from "../cronograma/datas-do-cronograma.ts";

const texto = (valor: unknown): string => String(valor ?? "").trim();

/* "AAAA-MM-DD" + n dias, sem fuso (meio-dia UTC não vira o dia ao somar). */
function somarDias(iso: string, dias: number): string {
  const data = new Date(`${iso}T12:00:00Z`);
  data.setUTCDate(data.getUTCDate() + dias);
  return data.toISOString().slice(0, 10);
}

export function saudacao(hora: number): string {
  if (hora < 12) return "Bom dia";
  if (hora < 18) return "Boa tarde";
  return "Boa noite";
}

/** "YASSURY SOUSA" → "Yassury"; "maria de fátima" → "Maria". */
export function primeiroNome(nome: unknown): string {
  const primeiro = texto(nome).split(/\s+/)[0] || "";
  if (!primeiro) return "";
  const minusculo = primeiro.toLocaleLowerCase("pt-BR");
  return minusculo.charAt(0).toLocaleUpperCase("pt-BR") + minusculo.slice(1);
}

/** Data local no formato AAAA-MM-DD (a do banco, sem fuso). */
export function chaveDoDia(data: Date = new Date()): string {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

/**
 * Editais com etapa hoje (a que está em andamento, `cronograma_atividade_atual`),
 * próxima etapa da área (a que começa depois de hoje: é o que o banco manda) e
 * total de editais com etapa nos `dias` dias (7: de hoje a hoje + 6, contando
 * a de hoje; decisão de 11/11/2026, antes contava 8), com o dia
 * de Brasília (como a tabela e o cronograma, não o relógio do computador) e
 * sem os editais cancelados (a etapa deles não vai acontecer).
 */
export function resumirEtapasDosEditais(
  linhas: unknown,
  hoje: Date = new Date(),
  dias = 7,
) {
  const inicio = hojeEmBrasilia(hoje);
  const fim = somarDias(inicio, dias - 1);
  const editais = (Array.isArray(linhas) ? linhas : []) as ({
    cronograma_proxima_data?: unknown;
    cronograma_proxima_atividade?: unknown;
    cronograma_atividade_atual?: unknown;
    edital?: unknown;
    status?: unknown;
  } | null)[];
  let noDia = 0;
  let naSemana = 0;
  let proxima: { data: string; atividade: string; edital: string } | null =
    null;
  for (const linha of editais) {
    if (!linha || /^cancelad/i.test(texto(linha.status))) continue;
    const data = texto(linha.cronograma_proxima_data).slice(0, 10);
    const temProxima = dataPlausivel(data) && data >= inicio;
    const temHoje =
      Boolean(texto(linha.cronograma_atividade_atual)) || data === inicio;
    if (temHoje) noDia++;
    if (temHoje || (temProxima && data <= fim)) naSemana++;
    if (!temProxima) continue;
    if (!proxima || data < proxima.data) {
      proxima = {
        data,
        atividade: texto(linha.cronograma_proxima_atividade),
        edital: texto(linha.edital),
      };
    }
  }
  return { hoje: noDia, naSemana, proxima };
}

/** "5 editais têm etapa hoje." ou vazio. */
export function resumoDeHoje(quantidade: number): string {
  if (!quantidade) return "";
  if (quantidade === 1) return "1 edital tem etapa hoje.";
  return `${quantidade.toLocaleString("pt-BR")} editais têm etapa hoje.`;
}

export function resumoDoDia(quantidade: number): string {
  if (!quantidade) return "Nenhum edital com etapa nos próximos 7 dias.";
  if (quantidade === 1) return "1 edital tem etapa nos próximos 7 dias.";
  return `${quantidade.toLocaleString("pt-BR")} editais têm etapa nos próximos 7 dias.`;
}
