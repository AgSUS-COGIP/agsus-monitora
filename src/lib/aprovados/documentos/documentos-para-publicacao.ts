import type {
  BlocoDoDocumento,
  ColunaDisponivel,
  DocumentoOficial,
  ItemDoDocumento,
  TabelaDoDocumento,
} from "../../classificacao/tipos-dos-documentos.ts";
import type {
  CandidatoDaConvocacao,
  ConfiguracaoDaVagaParaChamada,
} from "../tipos-da-lista-de-convocacao.ts";
import type { ModeloDaConvocacao } from "../carta-de-convocacao/tipos-da-configuracao-de-convocacao.ts";
/*
  Os documentos da Lista de aprovados para o SEI e para a publicação, pedido da
  coordenação (14/12/2026): a LISTA DE APROVADOS de um edital e a LISTA DE
  CONVOCADOS (convocação para contratação), no padrão do documento da
  Classificação.

  Aqui só se monta o `DocumentoOficial` (título, "1. Disposições
  preliminares", um bloco por vaga com as tabelas, "2. Disposições finais"):
  o HTML do SEI, o texto, a prévia/PDF e o DOCX timbrado são os da
  Classificação (classificacao/documento-sei.ts e documento-docx.ts), que só
  leem esse modelo.

  SÓ NOME COMPLETO — como nas publicações da Classificação: nada de CPF (a
  lista não guarda), matrícula ou status. A modalidade sai em sigla.
  Sub judice: "*" depois do nome e a nota abaixo da tabela.

  LISTA DE APROVADOS (um edital): por vaga (código e cargo, com as vagas
  imediatas do quadro da convocação), a Classificação Geral (Classificação |
  Nome | Modalidade | Nota final | Situação) e uma tabela por reserva com
  candidato (Pretos e pardos, PcD…), na ordem da classificação. A Situação é a
  do resultado: "Vagas imediatas" ou "Cadastro reserva", pela ordem de
  convocação calculada como se ninguém tivesse saído (o status de hoje não
  muda o que foi publicado). A mesma pessoa em duas linhas da vaga (lista de
  planilha: uma na ampla, outra na cota) aparece uma vez na geral, pela linha
  da ampla, e entra na tabela da cota.

  LISTA DE CONVOCADOS (um edital): uma tabela na ordem de convocação — a
  mesma da aba Convocação, montada com a lista inteira do edital (vagas
  juntadas numa fila saem juntas) — e não na da classificação geral; ou, à
  escolha, na ordem em que foram chamados (dia da convocação e hora da carta):
  Nº | Nome | Vaga | Modalidade | Classificação | Data limite (uma data para
  a leva, digitada na tela). Também dá para organizar a ordem à mão. Sem a
  lista do edital, por vaga e classificação.

  COLUNAS: o gestor escolhe e ordena (aba "Colunas", como na Classificação);
  as regras — o padrão, as obrigatórias, os rótulos — são as de
  classificacao/colunas-do-documento.ts, com as chaves APROVADOS e
  CONVOCADOS. A Modalidade só sai na Classificação Geral de vaga com reserva.

  SALVAR NO EDITAL: os campos do edital, os textos e as colunas ficam na regra
  de classificação do edital, onde a Classificação guarda os dela
  (documento.modelos/colunas[APROVADOS|CONVOCADOS]; os campos são comuns),
  por obter_documento_aprovados e salvar_documento_aprovados (migration
  20261214160000). A data não se guarda: cada emissão tem a sua.
*/
import {
  camposDoEdital,
  colunasComLargura,
  dataPorExtenso,
  emTitulo,
  itensDoTexto,
  LOCAL_PADRAO,
  numeroDoEdital,
  preencherSemVazios,
  trechos,
  unidadeDoEdital,
} from "../../classificacao/documento-sei.ts";
import {
  colunaObrigatoria,
  colunasEscolhidas,
  colunasPadrao,
  ehOPadrao,
  rotuloDaColuna,
} from "../../classificacao/colunas-do-documento.ts";
import { formatarNota, ordinal } from "../../classificacao/numeros.ts";
import { MARCA_SEM_VALOR_OFICIAL } from "../../editais/edital-de-treinamento.ts";
import {
  categoriaDaAmpla,
  categoriasDeReserva,
  lerModalidade,
  normalizarModelo,
} from "../carta-de-convocacao/modelo-de-convocacao.ts";
import { montarListaDeConvocacao } from "../lista-convocacao-rules.ts";

export type TipoDoDocumento = "APROVADOS" | "CONVOCADOS";

export interface TextosDoDocumento {
  titulo: string;
  preliminares: string;
  finais: string;
}

/** Os dados do edital que vão nos textos (ajustáveis na tela). */
export interface CamposDoDocumento {
  /** Número do edital ("83/2026"); vazio = o do nome do edital. */
  edital: string;
  processo: string;
  /** A unidade por extenso; vazio = a deduzida da sigla (DSEI, CASAI). */
  unidade: string;
  autoridade: string;
  local: string;
  /** "AAAA-MM-DD"; vazio = "na data da assinatura digital". */
  data: string;
}

export interface CandidatoDoDocumento extends CandidatoDaConvocacao {
  sub_judice?: unknown;
}

export type ObterConfiguracao = (
  editalId: string,
  codigoVaga: string,
) => ConfiguracaoDaVagaParaChamada | null | undefined;

const texto = (valor: unknown) => String(valor ?? "").trim();
const linhas = (...itens: string[]) => itens.join("\n");
const AGSUS = "Agência Brasileira de Apoio à Gestão do SUS (AgSUS)";
const COMPROMISSO =
  "no exercício de seu compromisso institucional com a transparência, responsabilidade e adequada condução de seus certames";

export const NOTA_DO_SUB_JUDICE =
  "* Incluído(a) por decisão judicial (sub judice).";

/** Os textos-padrão (o gestor ajusta na tela antes de copiar ou baixar). */
export const MODELOS_DOS_DOCUMENTOS: Readonly<
  Record<TipoDoDocumento, TextosDoDocumento & { rotulo: string }>
> = Object.freeze({
  APROVADOS: {
    rotulo: "Lista de aprovados",
    titulo: linhas(
      "LISTA DE APROVADOS - PROCESSO SELETIVO SIMPLIFICADO",
      "**EDITAL Nº {edital} – {unidade_sigla}**",
    ),
    preliminares: linhas(
      `A **${AGSUS}**{autoridade}, em conformidade com o **Edital nº {edital}**, referente ao Processo Seletivo Simplificado destinado {ao} **{unidade}**, ${COMPROMISSO}, torna pública a **Lista de Aprovados do Processo Seletivo**, conforme o resultado final publicado.`,
      "A presente lista apresenta, por vaga, os(as) candidatos(as) aprovados(as) em ordem de classificação, com o nome completo, a modalidade de concorrência, a nota final e a situação: dentro das vagas imediatas ou cadastro de reserva.",
      "Os(as) candidatos(as) que concorrem às vagas reservadas constam também da Classificação Geral, nos termos do edital.",
    ),
    finais: linhas(
      "Os(as) candidatos(as) aprovados(as) dentro do quantitativo de vagas imediatas serão convocados(as) para a contratação, seguindo rigorosamente a ordem de classificação e a reserva de vagas prevista no edital.",
      "Os(as) candidatos(as) do cadastro de reserva poderão ser convocados(as) à medida que surgirem novas vagas, observados o prazo de validade do processo seletivo e as necessidades operacionais {do} {unidade_sigla}.",
      "As convocações serão divulgadas na página oficial da AgSUS.",
    ),
  },
  CONVOCADOS: {
    rotulo: "Lista de convocados",
    titulo: linhas(
      "COMUNICADO EXTERNO",
      "**CONVOCAÇÃO PARA CONTRATAÇÃO**",
      "**PROCESSO SELETIVO SIMPLIFICADO – {unidade_sigla} – EDITAL Nº {edital}**",
    ),
    preliminares: linhas(
      `A ${AGSUS}{autoridade_entre_virgulas} torna pública a convocação para contratação dos(as) candidatos(as) aprovados(as) no Processo Seletivo Simplificado destinado {ao} {unidade}, regido pelo **Edital nº {edital}**, relacionados(as) a seguir na ordem de classificação.`,
      "Os(as) convocados(as) deverão apresentar a documentação exigida no edital até a **data limite** indicada, conforme as orientações da carta de convocação enviada ao endereço eletrônico cadastrado na plataforma de inscrições.",
      "O(A) candidato(a) que não apresentar a documentação até a data limite será considerado(a) desistente, nos termos do edital.",
    ),
    finais: linhas(
      "Havendo desistência ou documentação rejeitada, novos(as) candidatos(as) poderão ser convocados(as), respeitada a ordem de classificação.",
      "As próximas convocações serão divulgadas na página oficial da AgSUS.",
    ),
  },
});

/** Os textos-padrão de um documento (cópia, para o rascunho da tela). */
export function textosPadrao(tipo: TipoDoDocumento): TextosDoDocumento {
  const { titulo, preliminares, finais } = MODELOS_DOS_DOCUMENTOS[tipo];
  return { titulo, preliminares, finais };
}

export const CAMPOS_VAZIOS: Readonly<CamposDoDocumento> = Object.freeze({
  edital: "",
  processo: "",
  unidade: "",
  autoridade: "",
  local: "",
  data: "",
});

/* ── As colunas ─────────────────────────────────────────────────────── */

const AJUDA_DAS_COLUNAS: Readonly<Record<string, string>> = Object.freeze({
  MODALIDADE: "Só na Classificação Geral de vaga com reserva.",
  SITUACAO: "Vagas imediatas ou cadastro reserva.",
  VAGA: "Código e cargo.",
  DATA_LIMITE: "A data limite escolhida em Dados.",
});

/** As colunas que o documento pode mostrar, na ordem natural (aba Colunas). */
export function colunasDoDocumento(tipo: TipoDoDocumento): ColunaDisponivel[] {
  return (colunasPadrao(tipo) || []).map((id) => ({
    id,
    rotulo: rotuloDaColuna(id, tipo),
    obrigatoria: colunaObrigatoria(id),
    ajuda: AJUDA_DAS_COLUNAS[id] || "",
  }));
}

/** As colunas que vão para o documento: as escolhidas (null = o padrão), com as obrigatórias. */
function colunasDoTipo(
  tipo: TipoDoDocumento,
  escolhidas: readonly string[] | null | undefined,
) {
  return colunasEscolhidas(colunasDoDocumento(tipo), escolhidas, tipo);
}

/* ── Os ajustes salvos no edital ───────────────────────────────────── */

const CAMPOS_SALVOS = [
  "edital",
  "processo",
  "unidade",
  "autoridade",
  "local",
] as const;
const CAMPOS_DOS_TEXTOS = ["titulo", "preliminares", "finais"] as const;

/** O que obter_documento_aprovados devolve, conferido. */
export interface DocumentoSalvo {
  temRegra: boolean;
  versao: number;
  campos: Omit<CamposDoDocumento, "data">;
  textos: Partial<Record<TipoDoDocumento, Partial<TextosDoDocumento>>>;
  colunas: Partial<Record<TipoDoDocumento, string[]>>;
}

/** Os ajustes de um documento na tela: os campos, os textos e as colunas (null = o padrão). */
export interface AjustesDoDocumento {
  campos: CamposDoDocumento;
  textos: TextosDoDocumento;
  colunas: string[] | null;
}

const objeto = (valor: unknown): Record<string, unknown> =>
  valor && typeof valor === "object" && !Array.isArray(valor)
    ? (valor as Record<string, unknown>)
    : {};
const TIPOS: readonly TipoDoDocumento[] = ["APROVADOS", "CONVOCADOS"];

/** Lê a resposta de obter_documento_aprovados (e de salvar_documento_aprovados). */
export function lerDocumentoSalvo(valor: unknown): DocumentoSalvo {
  const r = objeto(valor);
  const d = objeto(r.documento);
  const modelos = objeto(d.modelos);
  const colunasSalvas = objeto(d.colunas);
  const textos: DocumentoSalvo["textos"] = {};
  const colunas: DocumentoSalvo["colunas"] = {};
  for (const tipo of TIPOS) {
    const m = objeto(modelos[tipo]);
    const proprios = Object.fromEntries(
      CAMPOS_DOS_TEXTOS.map((c) => [c, texto(m[c])] as const).filter(
        ([, v]) => v,
      ),
    );
    if (Object.keys(proprios).length) textos[tipo] = proprios;
    const lista = colunasSalvas[tipo];
    if (Array.isArray(lista) && lista.length)
      colunas[tipo] = lista.map((c) => texto(c)).filter(Boolean);
  }
  const versao = Number(r.versao);
  return {
    temRegra: r.tem_regra === true,
    versao: Number.isInteger(versao) && versao > 0 ? versao : 0,
    campos: Object.fromEntries(
      CAMPOS_SALVOS.map((c) => [c, texto(d[c])]),
    ) as Omit<CamposDoDocumento, "data">,
    textos,
    colunas,
  };
}

/** Os ajustes de partida de um documento: os salvos no edital, ou o padrão. */
export function ajustesSalvos(
  salvo: DocumentoSalvo | null | undefined,
  tipo: TipoDoDocumento,
): AjustesDoDocumento {
  return {
    campos: { ...CAMPOS_VAZIOS, ...(salvo?.campos || {}) },
    textos: { ...textosPadrao(tipo), ...(salvo?.textos[tipo] || {}) },
    colunas: salvo?.colunas[tipo] ? [...salvo.colunas[tipo]] : null,
  };
}

/** Os argumentos de salvar_documento_aprovados: só o que difere do padrão. */
export function pedidoParaSalvar(
  tipo: TipoDoDocumento,
  { campos, textos, colunas }: AjustesDoDocumento,
) {
  const padrao = textosPadrao(tipo);
  const proprios = Object.fromEntries(
    CAMPOS_DOS_TEXTOS.map((c) => [c, texto(textos[c])] as const).filter(
      ([c, v]) => v && v !== texto(padrao[c]),
    ),
  );
  const escolhidas = colunas ? colunasDoTipo(tipo, colunas) : null;
  return {
    p_tipo: tipo,
    p_campos: Object.fromEntries(
      CAMPOS_SALVOS.map((c) => [c, texto(campos[c])]),
    ),
    p_textos: Object.keys(proprios).length ? proprios : null,
    p_colunas: escolhidas && !ehOPadrao(escolhidas, tipo) ? escolhidas : null,
  };
}

/** Os ajustes iguais na forma em que se salvam (a data não conta: não se salva). */
export const mesmosAjustes = (
  tipo: TipoDoDocumento,
  a: AjustesDoDocumento,
  b: AjustesDoDocumento,
) =>
  JSON.stringify(pedidoParaSalvar(tipo, a)) ===
  JSON.stringify(pedidoParaSalvar(tipo, b));

/* ── Outra pessoa salvou enquanto a janela estava aberta ───────────── */

const PARTES_DO_AJUSTE = [
  ...CAMPOS_SALVOS,
  ...CAMPOS_DOS_TEXTOS,
  "colunas",
] as const;
export type ParteDoAjuste = (typeof PARTES_DO_AJUSTE)[number];

/** As partes que as duas pessoas mudaram, com os valores desta janela. */
export interface DisputaDosAjustes {
  partes: ParteDoAjuste[];
  meus: AjustesDoDocumento;
}

const ehCampo = (p: ParteDoAjuste): p is (typeof CAMPOS_SALVOS)[number] =>
  (CAMPOS_SALVOS as readonly string[]).includes(p);

/** O valor de uma parte, comparável (as colunas viram texto). */
const valorDaParte = (a: AjustesDoDocumento, parte: ParteDoAjuste) =>
  parte === "colunas"
    ? JSON.stringify(a.colunas)
    : ehCampo(parte)
      ? a.campos[parte]
      : a.textos[parte];

/** `destino` com as `partes` de `origem`. */
export function comAsPartes(
  destino: AjustesDoDocumento,
  origem: AjustesDoDocumento,
  partes: readonly ParteDoAjuste[],
): AjustesDoDocumento {
  const campos = { ...destino.campos };
  const textos = { ...destino.textos };
  let { colunas } = destino;
  for (const parte of partes)
    if (parte === "colunas") colunas = origem.colunas;
    else if (ehCampo(parte)) campos[parte] = origem.campos[parte];
    else textos[parte] = origem.textos[parte];
  return { campos, textos, colunas };
}

/**
 * Os ajustes desta janela sobre o que está salvo agora. `antes` é o salvo de
 * que a janela partiu: só vai o que ela mudou de lá para cá; o resto é o do
 * banco. O que as duas pessoas mudaram fica com o valor salvo e vai para a
 * disputa, para o gestor escolher: nada se sobrescreve em silêncio.
 */
export function juntarComOSalvo(
  antes: AjustesDoDocumento,
  meus: AjustesDoDocumento,
  salvo: AjustesDoDocumento,
): { ajustes: AjustesDoDocumento; disputa: DisputaDosAjustes | null } {
  const mudou = PARTES_DO_AJUSTE.filter(
    (p) => valorDaParte(meus, p) !== valorDaParte(antes, p),
  );
  const partes = mudou.filter((p) => {
    const doBanco = texto(valorDaParte(salvo, p));
    return (
      doBanco !== texto(valorDaParte(antes, p)) &&
      doBanco !== texto(valorDaParte(meus, p))
    );
  });
  return {
    ajustes: comAsPartes(
      salvo,
      meus,
      mudou.filter((p) => !partes.includes(p)),
    ),
    disputa: partes.length ? { partes, meus } : null,
  };
}

/**
 * A disputa que segue aberta depois de uma mudança na janela: a parte que o
 * gestor acabou de mexer já está resolvida.
 */
export function disputaAberta(
  disputa: DisputaDosAjustes | null,
  de: AjustesDoDocumento,
  para: AjustesDoDocumento,
): DisputaDosAjustes | null {
  const partes = (disputa?.partes || []).filter(
    (p) => valorDaParte(de, p) === valorDaParte(para, p),
  );
  return disputa && partes.length ? { ...disputa, partes } : null;
}

/** Duas disputas numa só; na parte repetida vale a mais nova. */
export function somarDisputas(
  antiga: DisputaDosAjustes | null,
  nova: DisputaDosAjustes | null,
): DisputaDosAjustes | null {
  if (!antiga || !nova) return nova || antiga;
  const soDaAntiga = antiga.partes.filter((p) => !nova.partes.includes(p));
  return {
    partes: [...soDaAntiga, ...nova.partes],
    meus: comAsPartes(nova.meus, antiga.meus, soDaAntiga),
  };
}

/* ── Leitura das linhas ──────────────────────────────────────────────── */

const numero = (valor: unknown) => {
  if (valor === null || valor === undefined || texto(valor) === "") return NaN;
  const n = Number(valor);
  return Number.isFinite(n) ? n : NaN;
};

/** "Ana  Ávila" → "ana avila": a mesma pessoa em duas linhas da vaga. */
const chaveDoNome = (nome: unknown) =>
  texto(nome)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("pt-BR");

/** Classificação (menor primeiro), depois nota (maior primeiro), depois nome. */
function compararPelaClassificacao(
  a: CandidatoDoDocumento,
  b: CandidatoDoDocumento,
) {
  const ca = numero(a.classificacao);
  const cb = numero(b.classificacao);
  if (Number.isFinite(ca) !== Number.isFinite(cb))
    return Number.isFinite(ca) ? -1 : 1;
  if (Number.isFinite(ca) && ca !== cb) return ca - cb;
  const na = numero(a.nota);
  const nb = numero(b.nota);
  if (Number.isFinite(na) !== Number.isFinite(nb))
    return Number.isFinite(na) ? -1 : 1;
  if (Number.isFinite(na) && na !== nb) return nb - na;
  return texto(a.nome).localeCompare(texto(b.nome), "pt-BR");
}

const subJudice = (c: CandidatoDoDocumento) =>
  c.sub_judice === true || texto(c.sub_judice).toLowerCase() === "true";

const nomeNoDocumento = (c: CandidatoDoDocumento) =>
  subJudice(c) ? `${texto(c.nome)} *` : texto(c.nome);

const comNotaDoSubJudice = (
  tabela: TabelaDoDocumento,
  candidatos: readonly CandidatoDoDocumento[],
): TabelaDoDocumento =>
  candidatos.some(subJudice)
    ? { ...tabela, notas: [...(tabela.notas || []), NOTA_DO_SUB_JUDICE] }
    : tabela;

const siglaDaCategoria = (sigla: string) =>
  sigla.toUpperCase() === "PCD" ? "PcD" : sigla;

/**
 * A modalidade em sigla, pelo modelo da convocação: as reservas da pessoa
 * ("PP", "PcD / IND") ou a sigla da ampla ("AC"). Modalidade que o modelo
 * não reconhece sai como está na lista.
 */
export function siglaDaModalidade(
  modalidades: readonly unknown[],
  modelo: ModeloDaConvocacao,
) {
  const reservas = new Set<string>();
  const naoReconhecidas: string[] = [];
  for (const m of modalidades) {
    const lida = lerModalidade(m, modelo);
    lida.reservas.forEach((r) => reservas.add(r));
    if (!lida.reconhecida && texto(m) && !naoReconhecidas.includes(texto(m)))
      naoReconhecidas.push(texto(m));
  }
  const siglas = categoriasDeReserva(modelo)
    .filter((c) => reservas.has(c.id))
    .map((c) => siglaDaCategoria(c.sigla || c.id));
  if (siglas.length) return siglas.join(" / ");
  if (naoReconhecidas.length) return naoReconhecidas.join(" / ");
  return siglaDaCategoria(categoriaDaAmpla(modelo)?.sigla || "AC");
}

/* ── Os campos e os textos ───────────────────────────────────────────── */

export interface EditalDoDocumento {
  /** O nome do edital na lista ("Edital 83/2026 - DSEI Xingu"). */
  nome: string;
  /** A sigla da unidade ("DSEI Xingu"). */
  unidade: string;
  /** Edital de treinamento: o título abre com a marca "sem valor oficial". */
  treinamento?: boolean;
}

/** O que a tela mostra como exemplo em cada campo (o que vale quando vazio). */
export function exemplosDosCampos(edital: EditalDoDocumento) {
  return {
    edital: numeroDoEdital(edital.nome),
    unidade: unidadeDoEdital(edital.unidade).nome,
    local: LOCAL_PADRAO,
  };
}

function cabecaDoDocumento({
  tipo,
  edital,
  campos,
  textos,
  hoje,
}: {
  tipo: TipoDoDocumento;
  edital: EditalDoDocumento;
  campos: CamposDoDocumento;
  textos: TextosDoDocumento;
  hoje: string;
}) {
  const unidade = unidadeDoEdital(edital.unidade, campos.unidade);
  const numeroDoTexto = texto(campos.edital) || numeroDoEdital(edital.nome);
  const valores = camposDoEdital({
    edital: numeroDoTexto,
    unidade,
    autoridade: campos.autoridade,
    processo: campos.processo,
  });
  const preencher = (t: unknown) => preencherSemVazios(t, valores);
  const itens = (bruto: string): ItemDoDocumento[] =>
    itensDoTexto(bruto)
      .map((i) => ({ ...i, texto: preencher(i.texto) }))
      .filter((i) => i.texto.trim());
  const titulo = itensDoTexto(textos.titulo).map((i) => preencher(i.texto));
  const local = texto(campos.local) || LOCAL_PADRAO;
  const data = texto(campos.data);
  const rotulo = MODELOS_DOS_DOCUMENTOS[tipo].rotulo;
  const nome = `${emTitulo(rotulo)} - Edital ${numeroDoTexto.replace("/", "-")}`;
  return {
    chave: tipo,
    tipo,
    lista: "todas",
    fase: null,
    titulo: edital.treinamento
      ? [`**${MARCA_SEM_VALOR_OFICIAL}**`, ...titulo]
      : titulo,
    localData: data
      ? `${local}, ${dataPorExtenso(data)}.`
      : `${local}, na data da assinatura digital.`,
    localDataPorExtenso: `${local}, ${dataPorExtenso(data || hoje)}.`,
    preliminares: itens(textos.preliminares),
    finais: itens(textos.finais),
    nome: edital.treinamento ? `TREINAMENTO - ${nome}` : nome,
    treinamento: Boolean(edital.treinamento),
    edital: numeroDoTexto,
    processo: texto(campos.processo),
  };
}

/* ── Lista de aprovados ──────────────────────────────────────────────── */

const SITUACAO_IMEDIATA = "Vagas imediatas";
const SITUACAO_RESERVA = "Cadastro reserva";
const VAZIA_APROVADOS = "Não houve candidatos aprovados.";

interface PessoaDaVaga {
  geral: CandidatoDoDocumento;
  linhas: CandidatoDoDocumento[];
  reservas: Set<string>;
  imediata: boolean;
}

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

/** "VAGA 40101 - ENFERMEIRO - POLO X/PA - 2 VAGAS (1 AC, 1 PP)". */
function cabecalhoDaVaga(
  codigo: string,
  cargo: string,
  quadro: Record<string, number>,
  modelo: ModeloDaConvocacao,
) {
  const partes = modelo.categorias
    .filter((c) => (quadro[c.id] || 0) > 0)
    .map((c) => `${quadro[c.id]} ${siglaDaCategoria(c.sigla || c.id)}`);
  const total = modelo.categorias.reduce((s, c) => s + (quadro[c.id] || 0), 0);
  const vagas = total
    ? `${total} ${total === 1 ? "VAGA" : "VAGAS"}${partes.length ? ` (${partes.join(", ")})` : ""}`
    : "CADASTRO RESERVA";
  const vagaDoCargo = vagaECargo(codigo, cargo);
  // "VAGA 40101" só para o código curto; o título longo do cargo vai sozinho.
  const [primeira = "", ...resto] = vagaDoCargo;
  const comCodigo =
    primeira === texto(codigo) && /^\S{1,20}$/.test(primeira)
      ? [`VAGA ${primeira}`, ...resto]
      : vagaDoCargo.length
        ? vagaDoCargo
        : ["VAGA"];
  return [...comCodigo, vagas]
    .filter(Boolean)
    .join(" - ")
    .toLocaleUpperCase("pt-BR")
    .replace(/\bPCD\b/g, "PcD");
}

/**
 * Os blocos da lista de aprovados de um edital: um por vaga, na ordem da
 * Convocação (cargo, código). `candidatos` são as linhas vigentes do edital.
 */
export function blocosDosAprovados(
  candidatos: readonly CandidatoDoDocumento[],
  obterConfiguracao: ObterConfiguracao,
  colunas: readonly string[] | null = null,
): BlocoDoDocumento[] {
  const ids = colunasDoTipo("APROVADOS", colunas);
  // O resultado: a ordem calculada com todos, sem o status de hoje.
  const semStatus = candidatos.map((c) => ({
    ...c,
    status: null,
    contratacao_situacao: null,
  }));
  const grupos = montarListaDeConvocacao(semStatus, obterConfiguracao);
  return grupos.map((grupo) => {
    const modelo = grupo.modelo?.categorias
      ? grupo.modelo
      : normalizarModelo(grupo.modelo);
    const imediatas = new Set(
      grupo.linhas
        .filter((l) => l.imediata)
        .map((l) => String(l.candidato.candidato_id)),
    );
    // Uma pessoa por nome na vaga; a linha da geral é a da ampla, se houver.
    const pessoas = new Map<string, PessoaDaVaga>();
    const ordenadas = [...grupo.candidatos].sort(compararPelaClassificacao);
    for (const c of ordenadas) {
      const chave = chaveDoNome(c.nome) || String(c.candidato_id);
      const reservas = lerModalidade(c.modalidade, modelo).reservas;
      const pessoa = pessoas.get(chave);
      if (!pessoa) {
        pessoas.set(chave, {
          geral: c,
          linhas: [c],
          reservas: new Set(reservas),
          imediata: imediatas.has(String(c.candidato_id)),
        });
        continue;
      }
      pessoa.linhas.push(c);
      reservas.forEach((r) => pessoa.reservas.add(r));
      if (imediatas.has(String(c.candidato_id))) pessoa.imediata = true;
      // A linha da ampla é a da classificação geral.
      if (
        !reservas.length &&
        lerModalidade(pessoa.geral.modalidade, modelo).reservas.length
      )
        pessoa.geral = c;
    }
    const geral = [...pessoas.values()].sort((a, b) =>
      compararPelaClassificacao(a.geral, b.geral),
    );
    const temCota = geral.some(
      (p) =>
        p.reservas.size ||
        p.linhas.some((l) => !lerModalidade(l.modalidade, modelo).reconhecida),
    );
    const situacao = (p: PessoaDaVaga) =>
      p.imediata ? SITUACAO_IMEDIATA : SITUACAO_RESERVA;
    const nota = (c: CandidatoDoDocumento) => formatarNota(numero(c.nota), 2);
    const classificacao = (c: CandidatoDoDocumento, indice: number) => {
      const n = numero(c.classificacao);
      return ordinal(Number.isFinite(n) ? n : indice + 1);
    };

    // O valor de cada coluna (a Classificação é a de cada tabela).
    const valor: Record<string, (p: PessoaDaVaga) => string> = {
      NOME: (p) => nomeNoDocumento(p.geral),
      MODALIDADE: (p) =>
        siglaDaModalidade(
          p.linhas.map((l) => l.modalidade),
          modelo,
        ),
      NOTA: (p) => nota(p.geral),
      SITUACAO: situacao,
    };
    const tabela = (
      titulo: string,
      pessoas: PessoaDaVaga[],
      daTabela: string[],
      classificar: (p: PessoaDaVaga, i: number) => string,
    ): TabelaDoDocumento =>
      comNotaDoSubJudice(
        {
          titulo,
          colunas: colunasComLargura(
            daTabela.map((id) => rotuloDaColuna(id, "APROVADOS")),
            "centro",
          ),
          linhas: pessoas.map((p, i) =>
            daTabela.map((id) =>
              id === "CLASSIFICACAO"
                ? classificar(p, i)
                : (valor[id]?.(p) ?? ""),
            ),
          ),
          vazia: VAZIA_APROVADOS,
        },
        pessoas.map((p) => p.geral),
      );
    const semModalidade = ids.filter((id) => id !== "MODALIDADE");
    const tabelas: TabelaDoDocumento[] = [
      tabela(
        "Classificação Geral",
        geral,
        temCota ? ids : semModalidade,
        (p, i) => classificacao(p.geral, i),
      ),
    ];
    for (const categoria of categoriasDeReserva(modelo)) {
      const daCota = geral.filter((p) => p.reservas.has(categoria.id));
      if (!daCota.length) continue;
      const sigla = siglaDaCategoria(categoria.sigla || categoria.id);
      tabelas.push(
        tabela(
          categoria.rotulo ? `${categoria.rotulo} (${sigla})` : sigla,
          daCota,
          semModalidade,
          (_p, i) => ordinal(i + 1),
        ),
      );
    }
    // O Nome à esquerda (as demais colunas são números e siglas).
    for (const t of tabelas)
      t.colunas = t.colunas.map((c) =>
        c.rotulo === "NOME" ? { ...c, alinhamento: "esquerda" } : c,
      );
    return {
      cabecalho: cabecalhoDaVaga(
        grupo.codigoVaga,
        grupo.cargo,
        grupo.quadro,
        modelo,
      ),
      tabelas,
    };
  });
}

/** O documento da lista de aprovados de um edital. */
export function documentoDosAprovados({
  edital,
  candidatos,
  obterConfiguracao,
  campos = CAMPOS_VAZIOS,
  textos = textosPadrao("APROVADOS"),
  colunas = null,
  hoje,
}: {
  edital: EditalDoDocumento;
  candidatos: readonly CandidatoDoDocumento[];
  obterConfiguracao: ObterConfiguracao;
  campos?: CamposDoDocumento;
  textos?: TextosDoDocumento;
  /** As colunas escolhidas, na ordem (null = o padrão). */
  colunas?: readonly string[] | null;
  /** "AAAA-MM-DD" (a data do Word quando o campo Data fica vazio). */
  hoje: string;
}): DocumentoOficial {
  return {
    ...cabecaDoDocumento({ tipo: "APROVADOS", edital, campos, textos, hoje }),
    blocos: blocosDosAprovados(candidatos, obterConfiguracao, colunas),
  };
}

/* ── Lista de convocados ─────────────────────────────────────────────── */

const VAZIA_CONVOCADOS = "Não houve candidatos convocados.";

/** "2026-12-21" → "21/12/2026" (vazio fica vazio). */
export function dataCurta(valor: unknown) {
  const m = texto(valor).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

/**
 * A posição de cada candidato na ordem de convocação do edital (a da aba
 * Convocação): as filas na ordem da aba e, em cada uma, a ordem de chamada.
 * `fila` é a lista inteira do edital, com o status de hoje, como na aba.
 */
export function ordemDeConvocacao(
  fila: readonly CandidatoDoDocumento[],
  obterConfiguracao: ObterConfiguracao,
): Map<string, NaFila> {
  const ordem = new Map<string, NaFila>();
  for (const grupo of montarListaDeConvocacao(fila, obterConfiguracao))
    for (const linha of grupo.linhas)
      ordem.set(String(linha.candidato.candidato_id), {
        posicao: ordem.size,
        // Na fila juntada, quem está nas duas listas tem as modalidades somadas.
        modalidade: linha.candidato.modalidade,
      });
  return ordem;
}

/** O lugar de um candidato na ordem de convocação e a modalidade com que está nela. */
export interface NaFila {
  posicao: number;
  modalidade: unknown;
}

/**
 * Os convocados na ordem do documento: a de convocação, quando vem a
 * `ordem`; quem não está nela (ou sem ela), depois, por cargo, vaga e
 * classificação.
 */
export function ordenarConvocados<T extends CandidatoDoDocumento>(
  candidatos: readonly T[],
  ordem: ReadonlyMap<string, NaFila> | null = null,
): T[] {
  const posicao = (c: T) =>
    ordem?.get(String(c.candidato_id))?.posicao ?? Number.POSITIVE_INFINITY;
  return [...candidatos].sort(
    (a, b) =>
      posicao(a) - posicao(b) ||
      texto(a.cargo).localeCompare(texto(b.cargo), "pt-BR") ||
      texto(a.codigo_vaga).localeCompare(texto(b.codigo_vaga), "pt-BR", {
        numeric: true,
      }) ||
      compararPelaClassificacao(a, b),
  );
}

/** Quando a pessoa foi chamada: o dia da convocação e a hora da (última) carta. */
export interface ChamadaDoCandidato {
  data?: unknown;
  ultimaCarta?: unknown;
}

/**
 * Os convocados na ordem em que foram chamados: pelo dia da convocação e, no
 * mesmo dia, pela hora da carta; quem empata (ou não tem carta) fica na ordem
 * de convocação (ordenarConvocados). Sem dia registrado, no fim.
 */
export function ordenarPelaChamada<T extends CandidatoDoDocumento>(
  candidatos: readonly T[],
  chamadas: ReadonlyMap<string, ChamadaDoCandidato>,
  ordem: ReadonlyMap<string, NaFila> | null = null,
): T[] {
  const naFila = ordenarConvocados(candidatos, ordem);
  const lugar = new Map(naFila.map((c, i) => [c, i]));
  const chamada = (c: T) => chamadas.get(String(c.candidato_id));
  const dia = (c: T) => texto(chamada(c)?.data).slice(0, 10) || "\uffff";
  const hora = (c: T) => texto(chamada(c)?.ultimaCarta) || "\uffff";
  return naFila.sort(
    (a, b) =>
      (dia(a) < dia(b) ? -1 : dia(a) > dia(b) ? 1 : 0) ||
      (hora(a) < hora(b) ? -1 : hora(a) > hora(b) ? 1 : 0) ||
      (lugar.get(a) ?? 0) - (lugar.get(b) ?? 0),
  );
}

/**
 * As chamadas têm o que ordenar? Falso quando todos têm o mesmo dia e a mesma
 * hora (ou nenhuma): aí a ordem em que foram chamados é a de convocação.
 */
export function chamadasTemOrdem(
  candidatos: readonly CandidatoDoDocumento[],
  chamadas: ReadonlyMap<string, ChamadaDoCandidato>,
): boolean {
  const momentos = new Set(
    candidatos.map((c) => {
      const chamada = chamadas.get(String(c.candidato_id));
      return `${texto(chamada?.data).slice(0, 10)}|${texto(chamada?.ultimaCarta)}`;
    }),
  );
  return momentos.size > 1;
}

/**
 * Os convocados na ordem organizada à mão (`ids`). Quem não está nela (entrou
 * depois, ao mudar o período) fica no fim, na ordem em que veio.
 */
export function ordenarNaMao<T extends CandidatoDoDocumento>(
  candidatos: readonly T[],
  ids: readonly string[],
): T[] {
  const lugar = new Map(ids.map((id, i) => [id, i]));
  const de = (c: T) => lugar.get(String(c.candidato_id)) ?? ids.length;
  return [...candidatos].sort((a, b) => de(a) - de(b));
}

/**
 * A tabela única dos convocados: na ordem de convocação; com `chamadas`, na
 * ordem em que foram chamados; com `naMao`, na ordem organizada à mão.
 */
export function tabelaDosConvocados(
  candidatos: readonly CandidatoDoDocumento[],
  obterConfiguracao: ObterConfiguracao,
  dataLimite: string,
  escolhidas: readonly string[] | null = null,
  fila: readonly CandidatoDoDocumento[] | null = null,
  chamadas: ReadonlyMap<string, ChamadaDoCandidato> | null = null,
  naMao: readonly string[] | null = null,
): BlocoDoDocumento {
  const ordem = fila ? ordemDeConvocacao(fila, obterConfiguracao) : null;
  const daRegra = chamadas
    ? ordenarPelaChamada(candidatos, chamadas, ordem)
    : ordenarConvocados(candidatos, ordem);
  const ordenados = naMao ? ordenarNaMao(daRegra, naMao) : daRegra;
  const limite = dataCurta(dataLimite);
  const ids = colunasDoTipo("CONVOCADOS", escolhidas);
  // "Vaga" é o rótulo que divide a largura com o Nome (colunasComLargura).
  const colunas = colunasComLargura(
    ids.map((id) =>
      id === "VAGA" ? "Vaga" : rotuloDaColuna(id, "CONVOCADOS"),
    ),
    "nome-esquerda",
  ).map((c) => (c.rotulo === "Vaga" ? { ...c, rotulo: "VAGA" } : c));
  const tabela: TabelaDoDocumento = {
    titulo: "",
    colunas,
    linhas: ordenados.map((c, i) => {
      const configuracao = obterConfiguracao(
        String(c.edital_id ?? ""),
        texto(c.codigo_vaga),
      );
      const modelo = configuracao?.modelo?.categorias
        ? configuracao.modelo
        : normalizarModelo(configuracao?.modelo);
      const n = numero(c.classificacao);
      const valor: Record<string, () => string> = {
        NUMERO: () => String(i + 1),
        NOME: () => nomeNoDocumento(c),
        VAGA: () => vagaECargo(c.codigo_vaga, c.cargo).join(" - "),
        MODALIDADE: () =>
          siglaDaModalidade(
            [ordem?.get(String(c.candidato_id))?.modalidade ?? c.modalidade],
            modelo,
          ),
        CLASSIFICACAO: () => (Number.isFinite(n) ? ordinal(n) : ""),
        DATA_LIMITE: () => limite,
      };
      return ids.map((id) => valor[id]?.() ?? "");
    }),
    vazia: VAZIA_CONVOCADOS,
  };
  return { cabecalho: "", tabelas: [comNotaDoSubJudice(tabela, ordenados)] };
}

/** O documento da lista de convocados de um edital. */
export function documentoDosConvocados({
  edital,
  candidatos,
  obterConfiguracao,
  dataLimite,
  campos = CAMPOS_VAZIOS,
  textos = textosPadrao("CONVOCADOS"),
  colunas = null,
  fila = null,
  chamadas = null,
  naMao = null,
  hoje,
}: {
  edital: EditalDoDocumento;
  candidatos: readonly CandidatoDoDocumento[];
  obterConfiguracao: ObterConfiguracao;
  /** "AAAA-MM-DD", a mesma para todos; vazio = coluna em branco. */
  dataLimite: string;
  /** A lista inteira do edital, para a ordem de convocação (null = por classificação). */
  fila?: readonly CandidatoDoDocumento[] | null;
  /** O dia e a hora de cada chamada: com eles, a ordem em que foram chamados. */
  chamadas?: ReadonlyMap<string, ChamadaDoCandidato> | null;
  /** Os candidato_id na ordem organizada à mão (vence as outras). */
  naMao?: readonly string[] | null;
  campos?: CamposDoDocumento;
  textos?: TextosDoDocumento;
  /** As colunas escolhidas, na ordem (null = o padrão). */
  colunas?: readonly string[] | null;
  hoje: string;
}): DocumentoOficial {
  return {
    ...cabecaDoDocumento({ tipo: "CONVOCADOS", edital, campos, textos, hoje }),
    blocos: [
      tabelaDosConvocados(
        candidatos,
        obterConfiguracao,
        dataLimite,
        colunas,
        fila,
        chamadas,
        naMao,
      ),
    ],
  };
}

/* ── Quem entra ──────────────────────────────────────────────────────── */

/**
 * Os convocados de um período: quem tem a data da convocação entre `de` e
 * `ate` (inclusive; "AAAA-MM-DD"; vazio = sem limite daquele lado), qualquer
 * que seja o status de hoje — a data fica registrada depois do Convocado.
 * `convocacoes`: candidato_id → { data } (listar_convocacoes_aprovados).
 */
export function convocadosNoPeriodo<T extends CandidatoDoDocumento>(
  candidatos: readonly T[],
  convocacoes: ReadonlyMap<string, { data?: unknown }>,
  { de = "", ate = "" }: { de?: string; ate?: string } = {},
): T[] {
  return candidatos.filter((c) => {
    const data = texto(convocacoes.get(String(c.candidato_id))?.data).slice(
      0,
      10,
    );
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return false;
    if (de && data < de) return false;
    if (ate && data > ate) return false;
    return true;
  });
}

/** O texto sem as marcas de negrito (título da janela, nome do arquivo). */
export const semMarcas = (valor: unknown) =>
  trechos(valor)
    .map((t) => t.texto)
    .join("");
