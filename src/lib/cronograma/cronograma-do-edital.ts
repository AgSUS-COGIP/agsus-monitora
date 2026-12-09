/*
  Cronograma de um edital — o que o formulário do Núcleo calcula e valida antes
  de salvar, sem DOM nem rede. A tela é `src/modulos/editais/`.

  O status e a etapa do edital saem das datas quando o cronograma é
  "automático": quem cadastra informa as etapas, e o sistema diz se o edital
  está planejado, em andamento ou concluído. O status excepcional (suspenso,
  cancelado, paralisado) é a única forma de o contrariar, e exige motivo e data.
*/

import type { ValidadeDoFormulario } from "../editais/validade-do-edital.ts";
import {
  ANO_MAXIMO,
  ANO_MINIMO,
  dataPlausivel,
} from "./datas-do-cronograma.ts";

const txt = (valor: unknown) => String(valor ?? "").trim();

/*
  A atividade sem espaços repetidos. O texto colado do PDF da Cebraspe chega
  com espaços duplos ("resultado  final"): o aviso de "sem etapa de resultado
  final" e as leituras do banco que procuram o texto não o achavam (04/2026,
  96/2025 e 97/2025; limpos na migration 20261116150000).
*/
export function atividadeLimpa(valor: unknown): string {
  return txt(valor).replace(/\s+/g, " ");
}

/** As etapas como vão ao banco: renumeradas e com a atividade limpa. */
export function cronogramaParaSalvar<T extends { atividade?: string | null }>(
  etapas: readonly T[],
): (T & { atividade: string; ordem: number })[] {
  return etapas.map((etapa, indice) => ({
    ...etapa,
    atividade: atividadeLimpa(etapa.atividade),
    ordem: indice + 1,
  }));
}

/** Uma etapa como o formulário a guarda (a linha do cronograma no banco). */
export interface EtapaDoCronograma {
  ordem: number;
  atividade: string;
  data_inicio: string;
  data_fim: string;
  origem: string;
  observacao: string;
  concluida: boolean | null;
  confianca_extracao: number | null;
}

/** O que `novaEtapa` aceita: a linha da RPC, do PDF ou do formulário. */
export interface DadosDaEtapa {
  ordem?: number | string | null;
  atividade?: string | null;
  data_inicio?: string | null;
  data_fim?: string | null;
  origem?: string | null;
  observacao?: string | null;
  concluida?: boolean | null;
  confianca_extracao?: number | null;
}

/** Situação excepcional ou automático desligado, para `estadoDoCronograma`. */
export interface OpcoesDoEstadoDoCronograma {
  automatico?: boolean;
  statusExcepcional?: string;
  etapaExcepcional?: string;
  hoje?: Date;
}

export interface EstadoDoCronograma {
  status: string;
  etapa: string;
  proxima: string;
  percentual: number;
}

/** Os campos do edital que `analisarCronograma` confere. */
export interface EditalParaAnalise {
  edital?: string | null;
  unidade?: string | null;
  cronograma_automatico?: boolean | null;
  data_inicio?: string | null;
  data_fim?: string | null;
  status_override?: string | null;
  status_override_motivo?: string | null;
  status_override_data?: string | null;
}

export interface AnaliseDoCronograma {
  erros: string[];
  avisos: string[];
}

export interface IntervaloDeDatas {
  inicio: string;
  fim: string;
}

export type TomDoAviso = "error" | "warning" | "success";

export interface ResultadoDoLote {
  etapas: EtapaDoCronograma[];
  aviso: { texto: string; tom: TomDoAviso };
}

export type SituacaoNaLinhaDoTempo = "done" | "current" | "next" | "future";

/** Só as datas, para a linha do tempo. */
export interface EtapaComDatas {
  data_inicio?: string | null;
  data_fim?: string | null;
}

/** Uma linha do histórico do cronograma (alteração ou errata). */
export interface RegistroDoHistoricoDoCronograma {
  created_at?: string | null;
  acao?: string | null;
  numero_errata?: string | null;
  motivo?: string | null;
  created_by_email?: string | null;
  total_alteracoes?: number | null;
}

/*
  A ação "status" do histórico (20261119120000): o status marcado Concluído em lote na tela de
  Editais, com motivo, quem e quando; não mexe em etapa (as telas não contam alterações nela).
*/
export const TITULO_DO_STATUS_NO_HISTORICO = "Status marcado como Concluído";
export const ehStatusNoHistorico = (item: RegistroDoHistoricoDoCronograma) =>
  item.acao === "status";

/** O que `get_monitoramento_cronograma` devolve. */
export interface CronogramaNoBanco {
  monitoramento?: {
    cronograma_automatico?: boolean | null;
    status_override?: string | null;
    etapa_override?: string | null;
    status_override_motivo?: string | null;
    status_override_data?: string | null;
    status_override_previsao_retomada?: string | null;
    /* Validade do processo seletivo (migration 20261111200000; antes, ausentes). */
    nu_anos_validade?: number | null;
    nu_meses_validade?: number | null;
    st_prorrogado?: boolean | null;
  } | null;
  etapas?: DadosDaEtapa[] | null;
  historico?: RegistroDoHistoricoDoCronograma[] | null;
}

/** O rascunho do cronograma no formulário do edital (`modal-do-edital.tsx`). */
export interface CronogramaDoFormulario {
  carregando: boolean;
  erroDeCarga: string;
  automatico: boolean;
  etapas: EtapaDoCronograma[];
  historico: RegistroDoHistoricoDoCronograma[];
  statusExcepcional: string;
  etapaExcepcional: string;
  motivoExcepcional: string;
  dataExcepcional: string;
  retomada: string;
  motivo: string;
  errata: string;
  /** Validade do processo seletivo (src/lib/editais/validade-do-edital.ts). */
  validade: ValidadeDoFormulario;
}

export const PENDENTE = "Cronograma pendente";

/** As etapas do modelo padrão, na ordem em que um edital da AgSUS corre. */
export const MODELO_PADRAO = Object.freeze([
  "Publicação do Edital",
  "Impugnação do Edital",
  "Período de inscrição e envio dos documentos comprobatórios",
  "Resultado Preliminar da Avaliação Documental e de Títulos",
  "Prazo de recurso do resultado preliminar documental",
  "Resultado Final da Avaliação Documental e de Títulos",
  "Convocação para Entrevista",
  "Período de Entrevistas",
  "Resultado Preliminar das Entrevistas",
  "Prazo para recursos das entrevistas",
  "Resultado final da Entrevista",
  "Resultado final do Processo Seletivo",
]);

/*
  Os status manuais excepcionais do formulário. "Cancelado" não está aqui:
  cancelar é "Cancelar edital" em Editais (cancelar_edital, com a data, o
  motivo e a lista de aprovados retirada), e o banco recusa pôr ou tirar o
  "Cancelado" pelo formulário (20261209120000).
*/
export const STATUS_EXCEPCIONAIS = Object.freeze(["Suspenso", "Paralisado"]);

/** O status excepcional gravado é o cancelamento (o formulário não o muda). */
export const ehCancelamentoNoFormulario = (
  statusExcepcional: unknown,
): boolean =>
  String(statusExcepcional ?? "")
    .trim()
    .toLowerCase()
    .includes("cancel");

/** Uma etapa como o formulário a guarda. */
export function novaEtapa(
  dados: DadosDaEtapa = {},
  ordem = 1,
): EtapaDoCronograma {
  return {
    ordem: Number(dados.ordem || ordem),
    atividade: txt(dados.atividade),
    data_inicio: txt(dados.data_inicio),
    data_fim: txt(dados.data_fim || dados.data_inicio),
    origem: txt(dados.origem || "MANUAL").toUpperCase(),
    observacao: txt(dados.observacao),
    concluida: dados.concluida ?? null,
    confianca_extracao: dados.confianca_extracao ?? null,
  };
}

export const renumerar = <T extends object>(etapas: readonly T[]) =>
  etapas.map((etapa, indice) => ({ ...etapa, ordem: indice + 1 }));

export const etapasDoModeloPadrao = () =>
  MODELO_PADRAO.map((atividade, indice) =>
    novaEtapa({ atividade, origem: "MANUAL" }, indice + 1),
  );

function dataLocal(valor: string) {
  if (!valor) return null;
  const data = new Date(`${valor}T12:00:00`);
  return Number.isNaN(data.getTime()) ? null : data;
}

const dataCurta = (iso: string) => String(iso).split("-").reverse().join("/");

/**
 * O que o cronograma diz do edital hoje.
 *
 * @param {Array} etapas
 * @param {{automatico?: boolean, statusExcepcional?: string, etapaExcepcional?: string, hoje?: Date}} opcoes
 * @returns {{status: string, etapa: string, proxima: string, percentual: number}}
 */
export function estadoDoCronograma(
  etapas: readonly EtapaDoCronograma[] | null | undefined,
  opcoes: OpcoesDoEstadoDoCronograma = {},
): EstadoDoCronograma {
  // Só entram etapas com as duas datas legíveis: data que não se lê não é atual nem concluída.
  const validas = (etapas || [])
    .filter((etapa) => etapa.atividade)
    .map((etapa) => ({
      ...etapa,
      inicio: dataLocal(etapa.data_inicio),
      fim: dataLocal(etapa.data_fim),
    }))
    .filter(
      (etapa): etapa is typeof etapa & { inicio: Date; fim: Date } =>
        etapa.inicio !== null && etapa.fim !== null,
    )
    .sort(
      (a, b) =>
        String(a.data_inicio).localeCompare(String(b.data_inicio)) ||
        a.ordem - b.ordem,
    );
  if (!validas.length || opcoes.automatico === false)
    return { status: PENDENTE, etapa: PENDENTE, proxima: "-", percentual: 0 };

  // `hoje` ausente ou inválido: o dia de agora.
  const referencia =
    opcoes.hoje && !Number.isNaN(opcoes.hoje.getTime())
      ? opcoes.hoje
      : new Date();
  const hoje = new Date(
    referencia.getFullYear(),
    referencia.getMonth(),
    referencia.getDate(),
    12,
  );
  const primeira = validas[0]!;
  const ultima = validas[validas.length - 1]!;
  const atual = validas.find(
    (etapa) => hoje >= etapa.inicio && hoje <= etapa.fim,
  );
  const proxima = validas.find((etapa) => etapa.inicio > hoje);
  const concluidas = validas.filter((etapa) => etapa.fim < hoje).length;

  let status = "Em andamento";
  let etapa =
    atual?.atividade ||
    (proxima ? `Aguardando: ${proxima.atividade}` : ultima.atividade);
  if (hoje < primeira.inicio) {
    status = "Planejado";
    etapa = `Aguardando: ${primeira.atividade}`;
  }
  const terminou = hoje > ultima.fim;
  if (terminou) {
    status = "Concluído";
    etapa = ultima.atividade;
  }
  return {
    status: txt(opcoes.statusExcepcional) || status,
    etapa: txt(opcoes.etapaExcepcional) || etapa,
    proxima: proxima
      ? `${proxima.atividade} — ${dataCurta(proxima.data_inicio)}`
      : "Sem próxima atividade",
    percentual: terminou
      ? 100
      : Math.round((concluidas / validas.length) * 100),
  };
}

/**
 * Erros impedem salvar; avisos pedem confirmação.
 *
 * @param {object} edital o payload do edital (edital, unidade, automático, status excepcional…)
 * @param {Array} etapas
 * @param {string} motivo o motivo da alteração, que vai para o histórico
 */
export function analisarCronograma(
  edital: EditalParaAnalise,
  etapas: readonly EtapaDoCronograma[],
  motivo: unknown,
  { exigirMotivo = true }: { exigirMotivo?: boolean } = {},
): AnaliseDoCronograma {
  const erros: string[] = [];
  const avisos: string[] = [];
  if (!edital.edital || !edital.unidade)
    erros.push("Informe pelo menos edital e unidade.");
  if (edital.cronograma_automatico && !etapas.length)
    erros.push(
      "Adicione pelo menos uma etapa ou desative o cálculo automático.",
    );

  // As datas do próprio edital (com o automático, vêm do cronograma).
  for (const [campo, nome] of [
    ["data_inicio", "início"],
    ["data_fim", "encerramento"],
  ] as const) {
    if (edital[campo] && !dataPlausivel(edital[campo]))
      erros.push(
        `A data de ${nome} do edital (${edital[campo]}) não é possível. Use um ano entre ${ANO_MINIMO} e ${ANO_MAXIMO}.`,
      );
  }
  if (
    edital.data_inicio &&
    edital.data_fim &&
    dataPlausivel(edital.data_inicio) &&
    dataPlausivel(edital.data_fim) &&
    edital.data_fim < edital.data_inicio
  )
    erros.push("A data de encerramento do edital é anterior à de início.");

  const vistas = new Set<string>();
  const ano = Number((txt(edital.edital).match(/\b(20\d{2})\b/) || [])[1]);
  etapas.forEach((etapa, indice) => {
    const rotulo = `Etapa ${indice + 1}`;
    if (!etapa.atividade || !etapa.data_inicio || !etapa.data_fim)
      erros.push(`${rotulo}: preencha atividade, início e fim.`);
    if (
      etapa.data_inicio &&
      etapa.data_fim &&
      etapa.data_fim < etapa.data_inicio
    )
      erros.push(`${rotulo}: a data final é anterior à inicial.`);
    /*
      Ano digitado errado (0202, 2206) era só aviso e salvava: seis etapas
      foram gravadas assim e apareciam no Cronograma como "(666205 dias)".
    */
    for (const [campo, nome] of [
      ["data_inicio", "início"],
      ["data_fim", "fim"],
    ] as const) {
      if (etapa[campo] && !dataPlausivel(etapa[campo]))
        erros.push(
          `${rotulo}: o ano do ${nome} (${etapa[campo].slice(0, 4)}) não é possível. Use um ano entre ${ANO_MINIMO} e ${ANO_MAXIMO}.`,
        );
    }
    const chave = atividadeLimpa(etapa.atividade).toLowerCase();
    if (chave && vistas.has(chave))
      erros.push(`${rotulo}: atividade duplicada.`);
    vistas.add(chave);
    if (
      ano &&
      etapa.data_inicio &&
      Number(etapa.data_inicio.slice(0, 4)) !== ano
    )
      avisos.push(`${rotulo}: data fora do ano ${ano}.`);
  });
  if (
    etapas.length &&
    !etapas.some((etapa) =>
      atividadeLimpa(etapa.atividade).toLowerCase().includes("resultado final"),
    )
  )
    avisos.push("O cronograma não possui uma etapa de resultado final.");
  for (let i = 1; i < etapas.length; i += 1) {
    const anterior = etapas[i - 1]!;
    const atual = etapas[i]!;
    if (
      anterior.data_inicio &&
      atual.data_inicio &&
      atual.data_inicio < anterior.data_inicio
    )
      avisos.push(`A etapa ${i + 1} começa antes da etapa ${i}.`);
    if (
      anterior.data_fim &&
      atual.data_inicio &&
      atual.data_inicio <= anterior.data_fim
    )
      avisos.push(`As etapas ${i} e ${i + 1} possuem datas sobrepostas.`);
  }
  if (
    edital.status_override &&
    (!edital.status_override_motivo || !edital.status_override_data)
  )
    erros.push("Status excepcional exige motivo e data da decisão.");
  if (exigirMotivo && !txt(motivo))
    erros.push("Informe o motivo da alteração do cronograma.");
  return { erros: [...new Set(erros)], avisos: [...new Set(avisos)] };
}

// ── Datas coladas em lote ────────────────────────────────────────────────

const DATA = /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/g;

/* "26" → 2026, "98" → 1998, "2026" → 2026. */
function anoCompleto(ano: string | undefined) {
  const y = Number(ano);
  return y < 100 ? y + (y >= 70 ? 1900 : 2000) : y;
}

function paraIso(
  dia: string | undefined,
  mes: string | undefined,
  ano: string | undefined,
) {
  const y = anoCompleto(ano);
  const data = new Date(y, Number(mes) - 1, Number(dia), 12);
  if (
    data.getFullYear() !== y ||
    data.getMonth() !== Number(mes) - 1 ||
    data.getDate() !== Number(dia)
  )
    return "";
  return `${String(y).padStart(4, "0")}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

function lerData(trecho: string) {
  const partes = String(trecho || "").match(
    /(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/,
  );
  return partes ? paraIso(partes[1], partes[2], partes[3]) : "";
}

/**
 * Uma linha colada: "17/06/2026", "18/06/2026 a 20/06/2026", "18/06 a
 * 20/06/2026" ou "18 a 20/06/2026".
 * @returns {{inicio: string, fim: string} | null}
 */
export function lerLinhaDeDatas(linha: unknown): IntervaloDeDatas | null {
  const limpa = String(linha || "")
    .replace(/[–—]/g, "-")
    .trim();
  const datas = [...limpa.matchAll(DATA)]
    .map((achado) => lerData(achado[0]))
    .filter(Boolean);
  if (datas.length >= 2) return { inicio: datas[0]!, fim: datas[1]! };
  /*
    Os intervalos sem o ano no início vêm antes da data única: eles também
    contêm uma data completa, "20/06/2026", e lidos como data única perdiam o
    primeiro dia. O início não pode vir logo depois de "/", "." ou "-": em
    "18/06 a 20/06/2026" o "06" é o mês, não o dia.
  */
  const semAno = limpa.match(
    /(?<![\d/.-])(\d{1,2})[/.-](\d{1,2})\s*(?:a|até|ate|-)\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/i,
  );
  if (semAno) {
    const [, diaInicio, mesInicio, diaFim, mesFim, ano] = semAno;
    // "29/12 a 05/01/2027": o início é do ano anterior.
    const anoDoInicio =
      Number(mesInicio) > Number(mesFim) ? String(anoCompleto(ano) - 1) : ano;
    return {
      inicio: paraIso(diaInicio, mesInicio, anoDoInicio),
      fim: paraIso(diaFim, mesFim, ano),
    };
  }
  const curto = limpa.match(
    /(?<![\d/.-])(\d{1,2})\s*(?:a|até|ate|-)\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/i,
  );
  if (curto)
    return {
      inicio: paraIso(curto[1], curto[3], curto[4]),
      fim: paraIso(curto[2], curto[3], curto[4]),
    };
  if (datas.length === 1) return { inicio: datas[0]!, fim: datas[0]! };
  return null;
}

/**
 * Aplica as datas coladas às etapas, na ordem.
 * @returns {{etapas: Array, aviso: {texto: string, tom: "error"|"warning"|"success"}}}
 */
export function aplicarDatasEmLote(
  etapas: EtapaDoCronograma[],
  texto: unknown,
): ResultadoDoLote {
  const linhas = String(texto || "")
    .split(/\r?\n/)
    .map((linha) => linha.trim())
    .filter(Boolean);
  if (!etapas.length)
    return {
      etapas,
      aviso: {
        texto: "Use primeiro o modelo padrão para criar as atividades.",
        tom: "error",
      },
    };
  if (!linhas.length)
    return {
      etapas,
      aviso: { texto: "Cole pelo menos uma data ou intervalo.", tom: "error" },
    };

  const lidas = linhas.map(lerLinhaDeDatas);
  const invalidas = lidas.reduce<number[]>((lista, item, indice) => {
    if (!item?.inicio || !item?.fim) lista.push(indice + 1);
    return lista;
  }, []);
  if (invalidas.length)
    return {
      etapas,
      aviso: {
        texto: `Não foi possível interpretar ${invalidas.length === 1 ? "a linha" : "as linhas"} ${invalidas.join(", ")}.`,
        tom: "error",
      },
    };

  const total = Math.min(etapas.length, lidas.length);
  const preenchidas = etapas.map((etapa, indice) =>
    indice < total
      ? {
          ...etapa,
          data_inicio: lidas[indice]!.inicio,
          data_fim: lidas[indice]!.fim,
        }
      : etapa,
  );
  const aviso: ResultadoDoLote["aviso"] =
    lidas.length < etapas.length
      ? {
          texto: `${total} datas aplicadas. Ainda faltam ${etapas.length - lidas.length} etapas para preencher.`,
          tom: "warning",
        }
      : lidas.length > etapas.length
        ? {
            texto: `${total} datas aplicadas. ${lidas.length - etapas.length} linhas excedentes foram ignoradas.`,
            tom: "warning",
          }
        : {
            texto: `${total} etapas preenchidas com sucesso. Revise antes de salvar.`,
            tom: "success",
          };
  return { etapas: preenchidas, aviso };
}

// ── Linha do tempo ───────────────────────────────────────────────────────

/* Criado uma vez: a Visão geral pede "hoje" para cada edital na abertura. */
const DIA_EM_BRASILIA = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Hoje em Brasília, como "AAAA-MM-DD", para comparar com as datas das etapas. */
export function hojeEmBrasilia(agora = new Date()) {
  return DIA_EM_BRASILIA.format(agora);
}

/** Concluída, em andamento, a próxima ou futura — só pelas datas. */
export function situacaoNaLinhaDoTempo(
  etapa: EtapaComDatas,
  indice: number,
  etapas: readonly EtapaComDatas[],
  hoje: string,
): SituacaoNaLinhaDoTempo {
  const inicio = String(etapa.data_inicio || "");
  const fim = String(etapa.data_fim || inicio);
  if (fim && hoje > fim) return "done";
  if (inicio && fim && hoje >= inicio && hoje <= fim) return "current";
  const primeiraFutura = etapas.findIndex(
    (item) => String(item.data_inicio || "") > hoje,
  );
  return indice === primeiraFutura ? "next" : "future";
}

export function formatarData(valor: unknown) {
  if (!valor) return "-";
  const bruto = String(valor).slice(0, 10);
  const partes = bruto.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : bruto;
}

export function formatarDataHora(
  valor: string | number | Date | null | undefined,
) {
  if (!valor) return "-";
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: "America/Sao_Paulo",
    }).format(new Date(valor));
  } catch {
    return String(valor);
  }
}
