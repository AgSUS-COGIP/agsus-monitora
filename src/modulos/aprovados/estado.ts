import { publicacaoDoEdital } from "../../lib/aprovados/dados-do-historico-de-publicacoes.ts";
import type { DadosDaPublicacaoDoEdital } from "../../lib/aprovados/tipos-do-estado-de-aprovados.ts";
import type {
  SnapshotDosAprovados,
  OpcoesDoEstadoDosAprovados,
  CandidatoAprovado,
  AnexoDoAprovado,
  ConvocacaoDoAprovado,
  ModalDosAprovados,
  CamposDoStatus,
  CamposSubJudice,
  ResultadoDosCandidatos,
  RespostaDosAprovados,
} from "./tipos-do-estado.ts";
import type {
  ModeloDaConvocacao,
  FormularioDaConvocacao,
} from "../../lib/aprovados/carta-de-convocacao/tipos-da-configuracao-de-convocacao.ts";
import {
  candidatosDoPacote,
  listasDoEstado,
  anexosDoEstado,
  convocacoesDoEstado,
  resultadoDaMarcacao,
  registroDosAprovados,
} from "../../lib/aprovados/dados-do-estado-de-aprovados.ts";
/*
  Estado da Lista de Aprovados, fora do React: os candidatos, as listas e a
  configuração de convocação que o banco devolve, qual modal está aberto, e as
  ações que escrevem no banco. Os componentes leem com `useSyncExternalStore`;
  a rota chega aqui pelo controlador de `lista-aprovados.tsx`
  (`criarListaAprovados`, src/app/telas.tsx). Este arquivo não importa React.

  As duas abas da página — aprovados e convocação — leem os MESMOS candidatos.
  É o que as faz andarem juntas sem sincronização nenhuma: mudar o status de
  alguém recarrega o estado, o array é substituído, e as duas tabelas são
  redesenhadas. Lista inativa idem — a trava vem de `lista_ativa`, que é campo
  do candidato.

  O que é só da tela (filtros, página, aba, rascunho do formulário) fica nos
  componentes.

  Status e anexos entram na tela assim que o banco confirma (`aplicarLocal`):
  esperar a releitura dos milhares de candidatos deixava a linha antiga por
  segundos, como se nada tivesse sido salvo. A releitura corre depois, sem
  travar os botões, e é descartada se outra mudança local chegou no meio.

  Sem tela de carregamento: antes da primeira carga a página desenha skeleton
  (`carregado` falso), e uma falha nela vira `erroAoCarregar`, com "Tentar de
  novo". As ações passam por `executar`: `acao` diz qual está em curso, o botão
  dela mostra o rótulo e os outros ficam desativados até terminar.

  Os candidatos vêm só da área atual do menu (`areaAtual`, de
  `dados-do-monitoramento.ts`): trocar de área e abrir a página busca os da
  área nova. A primeira abertura de uma área mostra a cópia guardada no
  navegador (IndexedDB, regras em `lib/carga/cache-de-payload.ts`) e pergunta ao
  banco, por trás, se a `versao` dela ainda vale — o banco calcula a versão dos
  próprios dados a cada chamada e só manda o pacote de novo se ela mudou. A
  releitura depois de uma escrita nunca usa a cópia: vai ao banco, que devolve
  os dados com a escrita (ver a migration 20260929210000).
*/

/*
  Versão da cópia guardada: o endereço do bundle traz o hash do conteúdo, e
  cada publicação invalida as cópias antigas sozinha.
*/
const VERSAO_DA_COPIA = `1:${import.meta.url}`;

import { readApprovedWorkbook } from "../../lib/aprovados/aprovados-import.ts";
import {
  LISTA_DE_APROVADOS,
  pacoteInalterado,
} from "../../lib/aprovados/candidatos-aprovados-compactos.ts";
import {
  versaoDoPacote,
  criarCacheDePayload,
  ehErroDeAcesso,
  revalidarPayload,
} from "../../lib/carga/cache-de-payload";
import { armazenamentoDePayload } from "../../modules/cache-de-payload-indexeddb.ts";
import { obterDadosDoMonitoramento } from "../../componentes/dados-do-monitoramento.ts";
import {
  canAlterarPorDecisaoJudicial,
  canChangeCandidateStatus,
  canConfigureCallList,
  canImportApprovedList,
  canManageSubJudice,
  canReplaceApprovedList,
  canViewCore,
} from "../../lib/acessos/access-roles.ts";
import {
  canAlterarCandidatoSubJudice,
  canDesfazerAlteracaoSubJudice,
  canEditCandidateAttachments,
  canEditCandidateStatus,
  canEditSubJudice,
  nomeDeArquivoSeguro,
  podeTirarOStatus,
  statusEhConvocado,
  STATUS_CONTRATADO_EM_OUTRA_LISTA,
  statusGuardaMatricula,
  statusNeedsMatricula,
  statusTravado,
} from "../../lib/aprovados/lista-aprovados-rules.ts";
import { hojeEmBrasilia } from "../../lib/aprovados/carta-de-convocacao/carta-de-convocacao.ts";
import {
  ehFalhaDeConexao,
  mensagemDeFalha,
} from "../../lib/carga/falha-de-rede";
import type {
  FormatoDaExportacao,
  PedidoDaExportacao,
} from "../../lib/aprovados/exportacao/exportacao-da-lista-de-aprovados.ts";
import {
  exportarListaDeAprovados,
  type GerarPdf,
} from "./exportacao/exportar.ts";
import {
  exportarResumoPorCargo,
  type GerarPdfDoResumo,
} from "./exportacao/exportar-resumo.ts";
import type { ResumoPorCargoEStatus } from "../../lib/paineis/resumo-por-cargo-e-status.ts";
import {
  argumentosDaConfiguracao,
  fixarIdsNovos,
  formatarTaxa,
  lerConfiguracoesDoBanco,
  lerModelosDoBanco,
  modeloParaSalvar,
  somaDasReservas,
} from "../../lib/aprovados/carta-de-convocacao/configuracao-de-convocacao.ts";
import { lerQuadroOficial } from "../../lib/aprovados/carta-de-convocacao/quadro-do-edital-na-convocacao.ts";
import { PLANILHAS } from "../../lib/base/planilhas.ts";
import { motivoValido } from "../../lib/aprovados/publicacao-de-aprovados.ts";
import {
  acompanharCasamento,
  INTERVALO_DO_CASAMENTO_MS,
  pedidoLido,
  PRAZO_DO_CASAMENTO_MS,
} from "../../lib/aprovados/casamento-da-lista.ts";
import type { PreviaDaSubstituicao } from "./tipos-do-estado.ts";
import { irParaTela } from "../../app/ir-para-tela.ts";
import { criarEstadoDaCarta } from "./carta-de-convocacao/estado.ts";
import { criarEstadoDosDocumentos } from "./documentos/estado.ts";
import type { TipoDoDocumento } from "../../lib/aprovados/documentos/documentos-para-publicacao.ts";
import {
  copiarParaAreaDeTransferencia,
  imprimirPagina,
  logoEmPng,
} from "../classificacao/documento-no-navegador.ts";
import {
  arquivoEmBase64,
  pdfDoBase64,
  problemaDosAnexos,
} from "../../lib/aprovados/anexos-do-candidato.ts";

const BUCKET = PLANILHAS.listaAprovadosImportada.bucket;
const LIMITE_DO_XLSX = 10 * 1024 * 1024;
const TIPO_DO_XLSX =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const text = (value: unknown) => String(value ?? "").trim();
const mensagemDe = (erro: unknown): string =>
  String(registroDosAprovados(erro).message || erro || "");

/*
  A cópia dos aprovados guarda, junto do pacote dos candidatos, as listas da
  área (`listas_da_area`: poucas linhas, edital, nome, ativa), para a tela
  abrir inteira sem rede. O `listas` do pacote é outra coisa (o compacto).
*/
function comListas(pacote: unknown, listas: unknown): unknown {
  return pacote && typeof pacote === "object"
    ? { ...pacote, listas_da_area: Array.isArray(listas) ? listas : [] }
    : pacote;
}

function listasDaCopia(pacote: unknown): unknown[] {
  const listas = registroDosAprovados(pacote).listas_da_area;
  return Array.isArray(listas) ? listas : [];
}

/* Nota digitada ("87,5" ou "87.5"): número maior ou igual a zero, ou nulo. */
function lerNota(valor: unknown) {
  const bruto = text(valor).replace(",", ".");
  if (!bruto) return null;
  const nota = Number(bruto);
  return Number.isFinite(nota) && nota >= 0 ? nota : null;
}

const ESTADO_INICIAL: Readonly<SnapshotDosAprovados> = Object.freeze({
  candidatos: Object.freeze([]),
  /** candidato_id → anexos (PDF) dele. */
  anexos: new Map(),
  /**
   * candidato_id → { data, cartas, ultimaCarta }: a data da convocação e as
   * cartas emitidas (listar_convocacoes_aprovados), para a tabela e o CSV.
   */
  convocacoes: new Map(),
  listas: Object.freeze([]),
  carregado: false,
  /** Quando a última carga chegou (ISO), para a data discreta do topo. */
  carregadoEm: "",
  copiaDe: null,
  /** A primeira carga falhou: a página mostra o erro e "Tentar de novo". */
  erroAoCarregar: "",
  /** A ação em curso, `{ tipo, rotulo }`, ou `null`. Uma por vez. */
  acao: null,
  /** modelo_id → modelo normalizado, com `editais` (quantos o usam). */
  modelos: new Map(),
  /** edital_id → { proporcionalidade, modeloId, padraoImediata, vagas }. */
  configs: new Map(),
  perfil: null,
  /*
    O modal aberto, ou `null`. `abertura` muda a cada abertura: o componente
    usa-a como `key`, e reabrir o mesmo modal começa de um rascunho limpo.
      { tipo: "status", candidatoId }
      { tipo: "anexos", candidatoId }
      { tipo: "sub-judice", aba?: "novo" | "aprovado", candidatoId? }
      { tipo: "listas", editalId, rotulo }
      { tipo: "candidato", candidatoId }       a gaveta do candidato
      { tipo: "carta", candidatoIds }          emitir a carta de convocação
      { tipo: "modelos-carta" }                os modelos da carta
      { tipo: "documento", documento, editalId, candidatoIds }
                                               a lista de aprovados ou de
                                               convocados para o SEI
  */
  modal: null,
  /*
    A situação do edital do modal de listas (obter_publicacao_lista_aprovados):
    a origem da lista vigente, o resultado final da Classificação e o
    histórico das publicações. { editalId, carregando, dados }.
  */
  publicacao: null,
});

/* O que a carga junta: listas, candidatos, configuração, anexos e convocações. */
type ResultadosDaCarga = [
  RespostaDosAprovados,
  ResultadoDosCandidatos,
  {
    modelos: SnapshotDosAprovados["modelos"];
    configs: SnapshotDosAprovados["configs"];
  } | null,
  ReadonlyMap<string, readonly AnexoDoAprovado[]> | null,
  ReadonlyMap<string, ConvocacaoDoAprovado> | null,
];

function uuid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function baixarNoNavegador(arquivo: Blob, nome: string) {
  const url = URL.createObjectURL(arquivo);
  const ancora = document.createElement("a");
  ancora.href = url;
  ancora.download = nome;
  ancora.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/*
  A aba abre na hora do clique (depois do `await` o navegador a bloquearia como
  popup) e recebe o endereço assinado quando ele chega.
*/
function abrirEmNovaAba() {
  const janela = window.open("", "_blank");
  return {
    /** false = o navegador bloqueou a aba (quem chamou avisa a pessoa). */
    mostrar(url: string): boolean {
      // Sem `noopener` aqui: com ele o retorno é sempre null e o bloqueio não aparece.
      const destino = janela ?? window.open(url, "_blank");
      if (!destino) return false;
      destino.opener = null;
      if (janela) janela.location.href = url;
      return true;
    },
    fechar: () => janela?.close(),
  };
}

export function criarEstadoDaListaDeAprovados({
  supabase = null,
  toast = (mensagem) => console.info(mensagem),
  getProfile = () => null,
  confirmar = (mensagem) => window.confirm(mensagem),
  baixar = baixarNoNavegador,
  lerPlanilha = readApprovedWorkbook,
  novaAba = abrirEmNovaAba,
  armazenamento = armazenamentoDePayload,
  areaAtual = () => obterDadosDoMonitoramento().areaAtual,
  esperar = (ms: number) =>
    new Promise<void>((pronto) => setTimeout(pronto, ms)),
  agora = () => Date.now(),
  intervaloDoCasamentoMs = INTERVALO_DO_CASAMENTO_MS,
  prazoDoCasamentoMs = PRAZO_DO_CASAMENTO_MS,
  copiar = copiarParaAreaDeTransferencia,
  imprimir = imprimirPagina,
  carregarLogo = logoEmPng,
  cabecalho = () => "",
  hoje = () => hojeEmBrasilia(),
  pendencias = () => null,
  gerarPdf,
  gerarPdfDoResumo,
}: OpcoesDoEstadoDosAprovados & {
  gerarPdf?: GerarPdf;
  gerarPdfDoResumo?: GerarPdfDoResumo;
} = {}) {
  let estado: SnapshotDosAprovados = ESTADO_INICIAL;
  let aberturas = 0;
  let mudancasLocais = 0;
  /* A área dos candidatos na tela e a `versao` do banco para eles. */
  let areaCarregada = "";
  let versaoCarregada: string | null = null;
  const ouvintes = new Set<() => void>();
  const copias = criarCacheDePayload({
    armazenamento,
    versao: VERSAO_DA_COPIA,
    tipo: LISTA_DE_APROVADOS,
  });

  function publicar(mudancas: Partial<SnapshotDosAprovados>) {
    estado = { ...estado, ...mudancas };
    for (const ouvinte of ouvintes) ouvinte();
  }

  const perfil = () => getProfile() || null;
  const candidatoPorId = (id: unknown) =>
    estado.candidatos.find((row) => String(row.candidato_id) === String(id));
  const listaDoEdital = (editalId: string) =>
    estado.listas.find((row) => String(row.edital_id) === String(editalId));

  function avisar(nome: string, detail?: unknown) {
    document.dispatchEvent(new CustomEvent(nome, { detail }));
  }

  /*
    Uma ação por vez. `fazer` recebe `rotular`, para trocar o rótulo no meio
    (a importação valida o XLSX e depois envia). Com outra ação em curso, não
    faz nada: os botões já estão desativados, isto só fecha a porta.
  */
  async function executar<T>(
    tipo: string,
    rotulo: string,
    fazer: (rotular: (novo: string) => void) => Promise<T>,
  ): Promise<T | false> {
    if (estado.acao) return false;
    publicar({ acao: { tipo, rotulo } });
    try {
      return await fazer((novo) => publicar({ acao: { tipo, rotulo: novo } }));
    } finally {
      publicar({ acao: null });
    }
  }

  /*
    Exportar a lista filtrada (botão "Exportar" da aba Aprovados): registra no
    banco e gera o arquivo (exportacao/exportar.ts). Devolve true quando baixou.
  */
  async function exportarLista(
    pedido: PedidoDaExportacao,
    formato: FormatoDaExportacao,
    seguir: () => boolean = () => true,
  ): Promise<boolean> {
    const feito = await executar(
      "exportar",
      `Gerando o ${formato}…`,
      async (rotular) => {
        let ultimo = -1;
        try {
          const resultado = await exportarListaDeAprovados(pedido, formato, {
            supabase,
            baixar,
            carregarLogo,
            cabecalho,
            seguir,
            aoProgresso: (fracao) => {
              const pct = Math.floor(fracao * 100);
              if (pct === ultimo) return;
              ultimo = pct;
              rotular(`Gerando o ${formato}… ${pct}%`);
            },
            ...(gerarPdf ? { gerarPdf } : {}),
          });
          if (!resultado) return false;
          toast(
            `Lista exportada em ${formato}: ${resultado.registros} ${resultado.registros === 1 ? "registro" : "registros"}.`,
            "success",
          );
          return true;
        } catch (erro) {
          toast(mensagemDe(erro), "error");
          return false;
        }
      },
    );
    return feito === true;
  }

  /*
    Exportar o Resumo por cargo e status (cartão de Relatórios,
    src/modulos/paineis-de-dados/resumo-por-cargo.tsx): o mesmo registro no
    banco, com p_conteudo 'RESUMO' (exportacao/exportar-resumo.ts).
  */
  async function exportarResumo(
    pedido: PedidoDaExportacao,
    resumo: ResumoPorCargoEStatus,
    formato: FormatoDaExportacao,
    seguir: () => boolean = () => true,
  ): Promise<boolean> {
    const feito = await executar(
      "exportar",
      `Gerando o ${formato}…`,
      async () => {
        try {
          const resultado = await exportarResumoPorCargo(
            pedido,
            resumo,
            formato,
            {
              supabase,
              baixar,
              carregarLogo,
              cabecalho,
              seguir,
              ...(gerarPdfDoResumo ? { gerarPdf: gerarPdfDoResumo } : {}),
            },
          );
          if (!resultado) return false;
          toast(`Resumo exportado em ${formato}.`, "success");
          return true;
        } catch (erro) {
          toast(mensagemDe(erro), "error");
          return false;
        }
      },
    );
    return feito === true;
  }

  const carta = criarEstadoDaCarta({
    supabase,
    toast,
    perfil,
    areaAtual: () => text(areaAtual()),
    baixar,
    imprimir,
    copiar,
    carregarLogo,
    cabecalho,
    hoje,
    marcarConvocados: (...argumentos) => marcarConvocados(...argumentos),
  });

  /* Os documentos para o SEI e a publicação (documentos/estado.ts). */
  const documentos = criarEstadoDosDocumentos({
    supabase,
    toast,
    perfil,
    areaAtual: () => text(areaAtual()),
    baixar,
    imprimir,
    copiar,
    carregarLogo,
    cabecalho,
    hoje,
  });

  // ── Leitura ────────────────────────────────────────────────────────────

  const contextoDaCopia = (area: string) => ({
    usuarioId: text(registroDosAprovados(perfil()).user_id),
    area,
  });

  /*
    Uma chamada só, da área. `versao` é a dos dados que a tela já tem: se o
    banco disser que continua valendo, volta `{ inalterado: true }` e nada
    trafega. O banco de antes da migration 20260929210000 não conhece
    `p_area` (PGRST202): a função sem argumentos devolve todas as áreas no
    formato 1, e a tela recorta pela área como sempre.
  */
  async function pedirPacote(area: string, versao: string | null) {
    if (!supabase) throw new Error("Sem conexão com o banco.");
    const resposta = await supabase.rpc(
      "listar_candidatos_aprovados_compacto",
      { p_area: area, p_versao: versao },
    );
    if (registroDosAprovados(resposta.error).code !== "PGRST202")
      return resposta;
    return supabase.rpc("listar_candidatos_aprovados_compacto");
  }

  /*
    Os candidatos da área. `usarCopia`: a primeira abertura da área devolve a
    cópia guardada na hora (`guardado`), e quem chama a revalida por trás.
    Fora disso (releitura depois de uma escrita), vai sempre ao banco.
  */
  async function buscarCandidatos(
    area: string,
    { usarCopia }: { usarCopia: boolean },
  ): Promise<ResultadoDosCandidatos> {
    const contexto = contextoDaCopia(area);
    const guardado: unknown = usarCopia ? await copias.ler(contexto) : null;
    if (guardado)
      return {
        data: candidatosDoPacote(guardado),
        error: null,
        versao: versaoDoPacote(guardado),
        guardado,
      };
    const versaoDaTela =
      !usarCopia && area === areaCarregada ? versaoCarregada : null;
    const { data, error } = await pedirPacote(area, versaoDaTela);
    if (error) return { data: null, error };
    if (pacoteInalterado(data)) return { inalterado: true, error: null };
    const candidatos = candidatosDoPacote(data);
    void copias.guardar(contexto, data);
    return {
      data: candidatos,
      error: null,
      versao: versaoDoPacote(data),
    };
  }

  /*
    A cópia já está na tela: pergunta ao banco se ela vale. Mudou, entra a
    nova — a menos que a área tenha mudado ou uma escrita local tenha chegado
    no meio (ela dispara a própria releitura). Sem acesso à área (42501/22023),
    as cópias saem e a lista fica vazia.
  */
  function revalidarCopia(area: string, guardado: unknown) {
    const contexto = contextoDaCopia(area);
    const mudancas = mudancasLocais;
    const aindaVale = () =>
      area === areaCarregada && mudancas === mudancasLocais;
    return revalidarPayload({
      guardado,
      buscar: async () => {
        const { data, error } = await pedirPacote(
          area,
          versaoDoPacote(guardado),
        );
        if (error) throw error;
        return data;
      },
      mudou: (_: unknown, novo: unknown) => !pacoteInalterado(novo),
      guardar: (novo: unknown) =>
        pacoteInalterado(novo) ? null : copias.guardar(contexto, novo),
      aoMudar: (novo: unknown) => {
        if (!aindaVale()) return;
        const candidatos = candidatosDoPacote(novo);
        versaoCarregada = versaoDoPacote(novo);
        publicar({ candidatos });
      },
      aoPerderAcesso: (erro: unknown) => {
        if (area !== areaCarregada) return;
        versaoCarregada = null;
        publicar({ candidatos: [] });
        toast(
          `Erro ao carregar lista de aprovados: ${mensagemDe(erro)}`,
          "error",
        );
      },
      apagarTudo: () => copias.apagarTudo(),
    });
  }

  async function lerConfiguracoes() {
    if (!supabase) return null;
    const [modelos, configs] = await Promise.all([
      supabase.rpc("listar_modelos_convocacao"),
      supabase.rpc("listar_configuracao_convocacao"),
    ]);
    if (modelos.error || configs.error) {
      /*
        Um aviso, não um erro que interrompa: sem configuração a aba mostra tudo
        como cadastro de reserva, e a lista de aprovados — a razão de a tela
        existir — continua inteira.
      */
      console.warn(
        "Configuração de convocação indisponível:",
        modelos.error || configs.error,
      );
      return null;
    }
    try {
      return {
        modelos: lerModelosDoBanco(modelos.data),
        configs: lerConfiguracoesDoBanco(configs.data),
      };
    } catch (erro) {
      toast(mensagemDe(erro), "warn");
      return null;
    }
  }

  /*
    Os anexos, como a configuração, não interrompem a carga: sem eles a lista
    aparece e o botão de anexos fica vazio.
  */
  async function lerAnexos(): Promise<ReadonlyMap<
    string,
    readonly AnexoDoAprovado[]
  > | null> {
    if (!supabase) return null;
    if (!canViewCore(perfil())) return new Map();
    const { data, error } = await supabase.rpc(
      "listar_anexos_candidatos_aprovados",
    );
    if (error) {
      console.warn("Anexos dos candidatos indisponíveis:", error);
      return null;
    }
    return anexosDoEstado(data);
  }

  /*
    A data da convocação e as cartas de cada candidato da área. Como os anexos,
    não interrompe a carga: sem elas, a tabela só não mostra a data.
  */
  async function lerConvocacoes(
    area: string,
  ): Promise<ReadonlyMap<string, ConvocacaoDoAprovado> | null> {
    if (!supabase) return null;
    if (!canViewCore(perfil()) || !area) return new Map();
    const { data, error } = await supabase.rpc("listar_convocacoes_aprovados", {
      p_area: area,
    });
    if (error) {
      console.warn("Convocações dos candidatos indisponíveis:", error);
      return null;
    }
    return convocacoesDoEstado(data);
  }

  /*
    A abertura numa chamada: `abrir_lista_aprovados` (migration
    20261029133000) traz o pacote da área (do instantâneo
    TA_CANDIDATO_APROVADO_AREA, com a versão que a tela ou a cópia guardada já
    tem), as listas da área, a configuração de convocação, os anexos, as
    convocações e as pendências — antes, seis chamadas (mais a revalidação da
    cópia). Cada parte volta com o erro de sempre em `erros.<parte>` e é
    tratada como era: listas e candidatos interrompem; configuração, anexos e
    convocações só avisam. Banco sem a função (PGRST202): null, e a carga
    segue pelas chamadas de antes.
  */
  async function abrirNumaChamada(
    area: string,
    { usarCopia }: { usarCopia: boolean },
  ): Promise<ResultadosDaCarga | null> {
    if (!supabase) return null;
    const comCandidatos = canViewCore(perfil());
    const contexto = contextoDaCopia(area);
    const copia =
      comCandidatos && usarCopia ? await copias.lerComData(contexto) : null;
    const guardado: unknown = copia?.payload ?? null;
    const versao = guardado
      ? versaoDoPacote(guardado)
      : !usarCopia && area === areaCarregada
        ? versaoCarregada
        : null;
    const { data, error } = await supabase.rpc("abrir_lista_aprovados", {
      p_area: area,
      p_versao: versao,
      p_com_candidatos: comCandidatos,
    });
    if (registroDosAprovados(error).code === "PGRST202") return null;
    // Sem rede: a cópia guardada (candidatos e listas da área) no lugar do erro.
    if (error && copia && ehFalhaDeConexao(error))
      return [
        { data: listasDaCopia(guardado), error: null },
        {
          data: candidatosDoPacote(guardado),
          error: null,
          versao: versaoDoPacote(guardado),
          copiaDe: copia.guardadoEm,
        },
        null,
        null,
        null,
      ];
    if (error)
      return [{ data: null, error }, { error: null }, null, null, null];
    const aberto = registroDosAprovados(data);
    const erros = registroDosAprovados(aberto.erros);

    let candidatos: ResultadoDosCandidatos;
    if (!comCandidatos) candidatos = { data: [], error: null, versao: null };
    else if (erros.pacote) {
      // Sem acesso à área (42501/22023): as cópias guardadas não valem mais.
      if (ehErroDeAcesso(erros.pacote)) void copias.apagarTudo();
      candidatos = { data: null, error: erros.pacote };
    } else if (pacoteInalterado(aberto.pacote)) {
      // Confirmada pelo banco agora: a cópia (com as listas de agora) renova a hora.
      if (guardado)
        void copias.guardar(contexto, comListas(guardado, aberto.listas));
      candidatos = guardado
        ? {
            data: candidatosDoPacote(guardado),
            error: null,
            versao: versaoDoPacote(guardado),
          }
        : { inalterado: true, error: null };
    } else {
      void copias.guardar(contexto, comListas(aberto.pacote, aberto.listas));
      candidatos = {
        data: candidatosDoPacote(aberto.pacote),
        error: null,
        versao: versaoDoPacote(aberto.pacote),
      };
    }

    let configuracao: Awaited<ReturnType<typeof lerConfiguracoes>> = null;
    if (erros.configuracao)
      console.warn(
        "Configuração de convocação indisponível:",
        erros.configuracao,
      );
    else
      try {
        configuracao = {
          modelos: lerModelosDoBanco(aberto.modelos),
          configs: lerConfiguracoesDoBanco(aberto.configs),
        };
      } catch (erro) {
        toast(mensagemDe(erro), "warn");
      }

    // Como antes: anexos e convocações ilegíveis não interrompem a carga.
    const ler = <T>(lerParte: () => T): T | null => {
      try {
        return lerParte();
      } catch {
        return null;
      }
    };
    let anexos: Awaited<ReturnType<typeof lerAnexos>> = new Map();
    let convocacoes: Awaited<ReturnType<typeof lerConvocacoes>> = new Map();
    if (comCandidatos) {
      if (erros.anexos) {
        console.warn("Anexos dos candidatos indisponíveis:", erros.anexos);
        anexos = null;
      } else anexos = ler(() => anexosDoEstado(aberto.anexos));
      if (!area) convocacoes = new Map();
      else if (erros.convocacoes) {
        console.warn(
          "Convocações dos candidatos indisponíveis:",
          erros.convocacoes,
        );
        convocacoes = null;
      } else convocacoes = ler(() => convocacoesDoEstado(aberto.convocacoes));
    }

    // O selo da aba Pendências; com erro, a aba lê de novo quando for aberta.
    if (!erros.pendencias && aberto.pendencias)
      pendencias()?.receber(area, aberto.pendencias);

    return [
      erros.listas
        ? { data: null, error: erros.listas }
        : { data: aberto.listas, error: null },
      candidatos,
      configuracao,
      anexos,
      convocacoes,
    ];
  }

  /* As seis chamadas de antes (banco sem abrir_lista_aprovados). */
  async function abrirPelasChamadasDeAntes(
    area: string,
    { usarCopia }: { usarCopia: boolean },
  ): Promise<ResultadosDaCarga> {
    if (area) void pendencias()?.carregar(area);
    return Promise.all([
      Promise.resolve(supabase!.rpc("listar_listas_aprovados")).then((r) =>
        r.error ? r : { ...r, data: listasDoEstado(r.data) },
      ),
      canViewCore(perfil())
        ? buscarCandidatos(area, { usarCopia })
        : Promise.resolve({ data: [], error: null, versao: null }),
      lerConfiguracoes(),
      lerAnexos().catch(() => null),
      lerConvocacoes(area).catch(() => null),
    ]);
  }

  async function carregarConfiguracoes() {
    if (!supabase) return;
    const lidas = await lerConfiguracoes();
    if (lidas) publicar(lidas);
  }

  /** Publica o que o banco acabou de confirmar, sem esperar a releitura. */
  function aplicarLocal(mudancas: Partial<SnapshotDosAprovados>) {
    mudancasLocais += 1;
    publicar(mudancas);
  }

  /*
    `emSegundoPlano`: a releitura depois de uma mudança já aplicada na tela.
    Se outra mudança local chegou enquanto ela corria, os dados dela são mais
    velhos que a tela — e a mudança nova dispara a própria releitura.
  */
  async function carregar({ emSegundoPlano = false } = {}) {
    if (!supabase) return false;
    const versao = mudancasLocais;
    const area = text(areaAtual());
    /*
      Outra área: a tela volta ao skeleton em vez de mostrar os candidatos da
      área anterior (que o recorte por área esconderia, parecendo lista vazia).
      A cópia guardada só serve aqui, e na primeira carga.
    */
    const outraArea = area !== areaCarregada;
    const usarCopia = !emSegundoPlano && (outraArea || !estado.carregado);
    if (outraArea && estado.carregado) publicar({ carregado: false });
    if (estado.erroAoCarregar) publicar({ erroAoCarregar: "" });
    let resultados: ResultadosDaCarga;
    try {
      /*
        A configuração de convocação vai no mesmo lote: ela é lida a cada desenho
        da aba e pedi-la à parte adiaria a primeira ordem de convocação por uma
        ida à rede, com a tabela já na tela a dizer "cadastro de reserva".
      */
      resultados =
        (await abrirNumaChamada(area, { usarCopia })) ??
        (await abrirPelasChamadasDeAntes(area, { usarCopia }));
    } catch (erro) {
      resultados = [
        { data: null, error: erro },
        { error: null },
        null,
        null,
        null,
      ];
    }
    const [listas, candidatos, configuracao, anexos, convocacoes] = resultados;
    if (emSegundoPlano && versao !== mudancasLocais) return false;
    // A área mudou enquanto a carga corria: a carga da área nova é que vale.
    if (text(areaAtual()) !== area) return false;
    const error = listas.error || candidatos.error;
    if (error) {
      // Sem rede, a mensagem de conexão em vez de "TypeError: Failed to fetch".
      const mensagem = ehFalhaDeConexao(error)
        ? mensagemDeFalha(error)
        : mensagemDe(error);
      toast(`Erro ao carregar lista de aprovados: ${mensagem}`, "error");
      // Recarga depois de uma ação: os dados de antes continuam na tela.
      if (!estado.carregado) publicar({ erroAoCarregar: mensagem });
      return false;
    }
    areaCarregada = area;
    // Inalterado: a versão e os candidatos da tela continuam os mesmos.
    if (!candidatos.inalterado) versaoCarregada = candidatos.versao ?? null;
    publicar({
      listas: listasDoEstado(listas.data),
      ...(candidatos.inalterado
        ? {}
        : {
            candidatos: Array.isArray(candidatos.data) ? candidatos.data : [],
          }),
      carregado: true,
      carregadoEm: new Date().toISOString(),
      copiaDe: candidatos.copiaDe ?? null,
      perfil: perfil(),
      ...(configuracao || {}),
      ...(anexos ? { anexos } : {}),
      ...(convocacoes ? { convocacoes } : {}),
    });
    avisar("agsus:listas-aprovados-loaded", { lists: estado.listas });
    if (candidatos.guardado) void revalidarCopia(area, candidatos.guardado);
    return true;
  }

  /*
    Chamada a cada abertura da página. As permissões dependem do perfil, que o
    legado troca sem avisar; republicá-lo aqui redesenha a tela com o de agora.
    Trocar de área no menu abre a página de novo: os candidatos são da área.
  */
  async function garantirCarregado() {
    if (!estado.carregado || text(areaAtual()) !== areaCarregada)
      return carregar();
    publicar({ perfil: perfil() });
    return true;
  }

  // ── Modais ─────────────────────────────────────────────────────────────

  function abrir(modal: ModalDosAprovados) {
    aberturas += 1;
    publicar({ modal: { ...modal, abertura: aberturas }, perfil: perfil() });
  }

  function fecharModal() {
    if (estado.modal) publicar({ modal: null });
  }

  function abrirStatus(candidatoId: string, aoCorrigir?: () => void) {
    const candidato = candidatoPorId(candidatoId);
    if (!candidato || !canEditCandidateStatus(perfil(), candidato)) {
      toast(
        candidato?.lista_ativa === false
          ? "A lista está inativa."
          : candidato && statusTravado(perfil(), candidato)
            ? "O status já foi definido. Só o admin pode alterá-lo."
            : "Sem permissão para alterar o status.",
        "warn",
      );
      return;
    }
    abrir({
      tipo: "status",
      candidatoId: String(candidatoId),
      ...(aoCorrigir ? { aoCorrigir } : {}),
    });
  }

  /* A gaveta do candidato: os dados, o status e as cartas emitidas. */
  function abrirCandidato(candidatoId: string) {
    if (!candidatoPorId(candidatoId)) return;
    abrir({ tipo: "candidato", candidatoId: String(candidatoId) });
    void carta.carregarHistorico(candidatoId);
  }

  /* Emitir a carta para um ou vários candidatos. */
  function abrirCarta(candidatoIds: readonly string[]) {
    if (!carta.podeEmitir()) {
      toast("Sem permissão para emitir a carta de convocação.", "warn");
      return;
    }
    const ids = [...new Set((candidatoIds || []).map(String))].filter((id) =>
      candidatoPorId(id),
    );
    if (!ids.length) {
      toast("Escolha ao menos um candidato.", "warn");
      return;
    }
    abrir({ tipo: "carta", candidatoIds: ids });
    void carta.carregarModelos();
  }

  function abrirModelosDaCarta() {
    abrir({ tipo: "modelos-carta" });
    void carta.carregarModelos();
  }

  /*
    O documento para o SEI e a publicação: a lista de aprovados de um edital
    ou a lista de convocados (os escolhidos na Convocação, ou por período).
    Editor em Aprovados, como a carta. Os modelos da carta dão o prazo da
    data limite.
  */
  function abrirDocumento(
    documento: TipoDoDocumento,
    {
      editalId = "",
      candidatoIds = [],
    }: {
      editalId?: string;
      candidatoIds?: readonly string[];
    } = {},
  ) {
    if (!documentos.podeEmitir()) {
      toast("Sem permissão para gerar o documento.", "warn");
      return;
    }
    abrir({
      tipo: "documento",
      documento,
      editalId: String(editalId || ""),
      candidatoIds: [...new Set((candidatoIds || []).map(String))].filter(
        (id) => candidatoPorId(id),
      ),
    });
    if (documento === "CONVOCADOS") void carta.carregarModelos();
  }

  function abrirAnexos(candidatoId: string) {
    if (!candidatoPorId(candidatoId)) return;
    abrir({ tipo: "anexos", candidatoId: String(candidatoId) });
  }

  function abrirSubJudice() {
    if (
      !canManageSubJudice(perfil()) &&
      !canAlterarPorDecisaoJudicial(perfil())
    ) {
      toast("Sem permissão para incluir sub judice.", "warn");
      return;
    }
    if (!estado.listas.some((item) => item.ativo)) {
      toast("Não há lista ativa para receber sub judice.", "warn");
      return;
    }
    abrir({ tipo: "sub-judice" });
  }

  function abrirAlteracaoJudicial(candidatoId: string) {
    const candidato = candidatoPorId(candidatoId);
    if (!candidato || !canAlterarCandidatoSubJudice(perfil(), candidato)) {
      toast(
        candidato?.lista_ativa === false
          ? "A lista está inativa."
          : "Só o admin altera nota ou modalidade por decisão judicial.",
        "warn",
      );
      return;
    }
    // O mesmo formulário do sub judice, na aba do candidato já aprovado.
    abrir({
      tipo: "sub-judice",
      aba: "aprovado",
      candidatoId: String(candidatoId),
    });
  }

  async function abrirListasDoEdital(editalId: string, rotulo = "") {
    if (!canImportApprovedList(perfil())) {
      toast("Sem permissão para gerir lista de aprovados.", "warn");
      return;
    }
    if (!estado.carregado || text(areaAtual()) !== areaCarregada)
      await carregar();
    abrir({ tipo: "listas", editalId: String(editalId || ""), rotulo });
    void carregarPublicacao(editalId);
  }

  /*
    De onde vem a lista do edital e se a Classificação já tem o resultado
    final (migration 20261005160000). Antes da migration (PGRST202) ou sem
    acesso, o modal segue só com o XLSX.
  */
  async function carregarPublicacao(editalId: string) {
    const id = String(editalId || "");
    if (!supabase || !id) return null;
    publicar({ publicacao: { editalId: id, carregando: true, dados: null } });
    let dados: DadosDaPublicacaoDoEdital | null = null;
    let erroDaPublicacao = "";
    try {
      const resposta = await supabase.rpc("obter_publicacao_lista_aprovados", {
        p_edital: id,
        p_com_candidatos: false,
      });
      if (resposta.error) throw resposta.error;
      dados = publicacaoDoEdital(resposta.data);
    } catch (erro) {
      if (registroDosAprovados(erro).code !== "PGRST202") {
        erroDaPublicacao = mensagemDe(erro);
        console.warn("Origem da lista de aprovados indisponível:", erro);
      }
    }
    if (estado.publicacao?.editalId !== id) return null;
    publicar({
      publicacao: {
        editalId: id,
        carregando: false,
        dados,
        erro: erroDaPublicacao,
      },
    });
    return dados;
  }

  /* "Publicar da Classificação": a tela da Classificação, no edital. */
  function irParaClassificacao(editalId: string, titulo = "") {
    fecharModal();
    const foi = irParaTela({
      view: "classificacao",
      edital: { id: String(editalId || ""), titulo },
    });
    // Edital sem id de monitoramento válido: a tela, sem o edital escolhido.
    if (!foi) window.navigate?.("classificacao");
  }

  // ── Candidatos ─────────────────────────────────────────────────────────

  const anexosDe = (candidatoId: string) =>
    estado.anexos.get(String(candidatoId)) || [];

  function comAnexos(candidatoId: string, anexos: readonly AnexoDoAprovado[]) {
    const mapa = new Map(estado.anexos);
    if (anexos.length) mapa.set(String(candidatoId), anexos);
    else mapa.delete(String(candidatoId));
    return mapa;
  }

  /* A data da convocação na tela, como o banco gravou. */
  function comConvocacao(
    mapaAtual: ReadonlyMap<string, ConvocacaoDoAprovado>,
    candidatoId: string,
    data: unknown,
  ) {
    const mapa = new Map(mapaAtual);
    const id = String(candidatoId);
    const atual = mapa.get(id) || { data: "", cartas: 0, ultimaCarta: "" };
    const nova = { ...atual, data: text(data) };
    if (!nova.data && !nova.cartas) mapa.delete(id);
    else mapa.set(id, nova);
    return mapa;
  }

  const comCandidatos = (atualizados: readonly CandidatoAprovado[]) => {
    const porId = new Map(
      atualizados.map((row) => [String(row.candidato_id), row]),
    );
    return estado.candidatos.map(
      (row) => porId.get(String(row.candidato_id)) ?? row,
    );
  };

  /*
    Um arquivo por vez: o PDF vai em base64 e o banco grava em bytea, na mesma
    chamada que confere o limite de 5 e a lista ativa. Devolve os anexos
    registrados e a mensagem de cada arquivo que não entrou.
  */
  async function enviarAnexos(
    candidato: CandidatoAprovado,
    arquivos: File[],
    rotular: (rotulo: string) => void,
  ) {
    if (!supabase) throw new Error("Sem conexão com o banco.");
    const falhas = [];
    const novos: AnexoDoAprovado[] = [];
    for (const [indice, arquivo] of arquivos.entries()) {
      rotular(`Enviando anexo ${indice + 1} de ${arquivos.length}…`);
      let base64;
      try {
        base64 = await arquivoEmBase64(arquivo);
      } catch (erro) {
        falhas.push(`${arquivo.name}: ${mensagemDe(erro)}`);
        continue;
      }
      const { data, error } = await supabase.rpc(
        "registrar_anexo_candidato_aprovado",
        {
          p_candidato_id: candidato.candidato_id,
          p_arquivo_nome: arquivo.name,
          p_arquivo_base64: base64,
        },
      );
      if (
        error ||
        typeof registroDosAprovados(data).anexo_id !== "string" ||
        !registroDosAprovados(data).anexo_id
      ) {
        falhas.push(`${arquivo.name}: ${mensagemDe(error) || "sem resposta"}`);
        continue;
      }
      novos.push({
        anexo_id: String(registroDosAprovados(data).anexo_id),
        candidato_id: candidato.candidato_id,
        arquivo_nome: arquivo.name,
        tamanho: arquivo.size,
        incluido_em: new Date().toISOString(),
      });
    }
    return { falhas, novos };
  }

  async function lerObservacaoStatus(candidatoId: string): Promise<string> {
    if (!supabase) throw new Error("Sem conexão com o banco.");
    const { data, error } = await supabase.rpc(
      "ler_observacao_status_aprovado",
      { p_candidato_id: candidatoId },
    );
    if (error) throw new Error(mensagemDe(error));
    return typeof data === "string" ? data : "";
  }

  async function salvarStatus(candidatoId: string, campos: CamposDoStatus) {
    if (!supabase) return false;
    const candidato = candidatoPorId(candidatoId);
    if (!candidato || !canEditCandidateStatus(perfil(), candidato))
      return false;
    const status = text(campos.status);
    const processo = text(campos.processo);
    const matricula = text(campos.matricula);
    const observacao = text(campos.observacao);
    if (observacao.length > 2000) {
      toast("A observação deve ter no máximo 2000 caracteres.", "warn");
      return false;
    }
    const dataConvocacao = statusEhConvocado(status)
      ? text(campos.dataConvocacao) || hoje()
      : "";
    if (!status && !podeTirarOStatus(perfil(), candidato)) {
      toast(
        "Só o admin pode deixar sem status um candidato que já tem status.",
        "warn",
      );
      return false;
    }
    if (dataConvocacao && dataConvocacao > hoje()) {
      toast("A data da convocação não pode ser futura.", "warn");
      return false;
    }
    const arquivos = Array.from(campos.anexos ?? []);
    if (arquivos.length && !canEditCandidateAttachments(perfil(), candidato)) {
      toast("Somente admin pode anexar documentos.", "warn");
      return false;
    }
    if (statusNeedsMatricula(status) && !matricula) {
      toast("Informe a matrícula para Contratado ou Migração.", "warn");
      return false;
    }
    const problema = problemaDosAnexos(
      arquivos,
      anexosDe(candidato.candidato_id).length,
    );
    if (problema) {
      toast(problema, "warn");
      return false;
    }
    const salvo = await executar("status", "Salvando…", async (rotular) => {
      const { error } = await supabase.rpc(
        "alterar_status_aprovado_com_observacao",
        {
          p_observacao: observacao || null,
          p_candidato_id: candidato.candidato_id,
          p_status: status || null,
          p_processo_sei: processo || null,
          p_matricula: matricula || null,
          ...(dataConvocacao ? { p_data_convocacao: dataConvocacao } : {}),
        },
      );
      if (error) {
        toast(`Erro ao alterar status: ${mensagemDe(error)}`, "error");
        return false;
      }
      const { falhas, novos } = arquivos.length
        ? await enviarAnexos(candidato, arquivos, rotular)
        : { falhas: [], novos: [] };
      const { marcadas, falhasDasOutras } =
        status === "Contratado"
          ? await marcarEmOutraLista(campos.emOutraLista)
          : { marcadas: [], falhasDasOutras: [] };
      // Como o banco gravou: matrícula só fica para Contratado, Migração e
      // Contratado em outra lista ou em outro edital.
      aplicarLocal({
        candidatos: comCandidatos([
          {
            ...candidato,
            status: status || null,
            processo_sei: processo || null,
            matricula: statusGuardaMatricula(status) ? matricula : null,
          },
          ...marcadas,
        ]),
        anexos: comAnexos(candidato.candidato_id, [
          ...anexosDe(candidato.candidato_id),
          ...novos,
        ]),
        // Como o banco gravou: a data fica depois do Convocado; sem status, some.
        convocacoes: comConvocacao(
          estado.convocacoes,
          candidato.candidato_id,
          dataConvocacao ||
            (status
              ? estado.convocacoes.get(String(candidato.candidato_id))?.data
              : ""),
        ),
      });
      fecharModal();
      if (falhas.length)
        toast(
          `Status atualizado, mas ${falhas.length} anexo(s) não foram enviados. ${falhas.join(" · ")}`,
          "error",
        );
      else if (falhasDasOutras.length)
        toast(
          `Status atualizado, mas a outra linha não ficou "Contratado em outra lista": ${falhasDasOutras.join(" · ")}`,
          "error",
        );
      else if (marcadas.length)
        toast(
          `Status atualizado; ${marcadas.length === 1 ? "a outra linha ficou" : `${marcadas.length} outras linhas ficaram`} "Contratado em outra lista".`,
        );
      else
        toast(
          arquivos.length
            ? `Status atualizado e ${arquivos.length} anexo(s) enviados.`
            : "Status do candidato atualizado.",
        );
      return true;
    });
    if (salvo) void carregar({ emSegundoPlano: true });
    return salvo;
  }

  /*
    A sugestão do modal de status, aceita: as outras linhas Contratado da mesma
    matrícula no edital viram "Contratado em outra lista", uma RPC por linha,
    com a matrícula e o processo que já tinham. Só as que quem edita pode
    mudar e que continuam Contratado.
  */
  async function marcarEmOutraLista(ids: readonly string[] | undefined) {
    const marcadas: CandidatoAprovado[] = [];
    const falhasDasOutras: string[] = [];
    for (const id of ids ?? []) {
      const outra = candidatoPorId(id);
      if (
        !supabase ||
        !outra ||
        text(outra.status) !== "Contratado" ||
        !canEditCandidateStatus(perfil(), outra)
      )
        continue;
      const { error } = await supabase.rpc(
        "alterar_status_candidato_aprovado",
        {
          p_candidato_id: outra.candidato_id,
          p_status: STATUS_CONTRATADO_EM_OUTRA_LISTA,
          p_processo_sei: text(outra.processo_sei) || null,
          p_matricula: text(outra.matricula) || null,
        },
      );
      if (error) falhasDasOutras.push(mensagemDe(error));
      else
        marcadas.push({ ...outra, status: STATUS_CONTRATADO_EM_OUTRA_LISTA });
    }
    return { marcadas, falhasDasOutras };
  }

  /*
    Depois da carta: marca como Convocado, com a data, quem está sem status ou
    já convocado (o banco devolve os demais em "ignorados", com o motivo).
    `cartaId` liga a marcação à carta emitida.
  */
  async function marcarConvocados(
    candidatoIds: readonly (string | number | undefined)[],
    data: string,
    cartaId: string | null = null,
  ) {
    const ids = (candidatoIds || []).map(String).filter(Boolean);
    if (!ids.length || !supabase) return null;
    if (!canChangeCandidateStatus(perfil())) {
      toast("Sem permissão para alterar o status.", "warn");
      return null;
    }
    const dia = text(data) || hoje();
    if (dia > hoje()) {
      toast("A data da convocação não pode ser futura.", "warn");
      return null;
    }
    const resultado = await executar(
      "marcar-convocados",
      "Marcando…",
      async () => {
        const { data: resposta, error } = await supabase.rpc(
          "marcar_candidatos_convocados",
          {
            p_candidatos: ids,
            p_data_convocacao: dia,
            p_carta: cartaId || null,
          },
        );
        if (error) {
          toast(`Erro ao marcar convocados: ${mensagemDe(error)}`, "error");
          return null;
        }
        const confirmado = resultadoDaMarcacao(resposta, ids);
        if (!confirmado) {
          toast(
            "Não foi possível confirmar quais candidatos foram convocados. Atualize a lista antes de tentar novamente.",
            "error",
          );
          return null;
        }
        const { marcados, ignorados } = confirmado;
        const fora = new Set(ignorados.map((i) => String(i.candidato_id)));
        const marcadosAgora = new Set(ids.filter((id) => !fora.has(id)));
        let convocacoes = estado.convocacoes;
        for (const id of marcadosAgora)
          convocacoes = comConvocacao(convocacoes, id, dia);
        aplicarLocal({
          candidatos: estado.candidatos.map((row) =>
            marcadosAgora.has(String(row.candidato_id))
              ? { ...row, status: "Convocado", matricula: null }
              : row,
          ),
          convocacoes,
        });
        toast(
          ignorados.length
            ? `${marcados} marcado(s) como Convocado. Ficaram de fora: ${ignorados
                .map((i) => `${i.nome || "candidato"} (${i.motivo})`)
                .join("; ")}.`
            : `${marcados} marcado(s) como Convocado.`,
          ignorados.length ? "warn" : "success",
        );
        return { marcados, ignorados };
      },
    );
    if (resultado) void carregar({ emSegundoPlano: true });
    return resultado;
  }

  /*
    Status em lote (aba Aprovados, 11/11/2026): Convocado (uma data para todos),
    Desistente, Documentação Rejeitada ou sem status (admin), até 500. O banco
    repete as regras de um candidato, um a um, e devolve os que recusou em
    "ignorados", como na marcação de convocados.
  */
  async function alterarStatusEmLote(
    candidatoIds: readonly (string | number | undefined)[],
    status: string,
    data = "",
  ) {
    const ids = (candidatoIds || []).map(String).filter(Boolean);
    if (!ids.length || !supabase) return null;
    if (!canChangeCandidateStatus(perfil())) {
      toast("Sem permissão para alterar o status.", "warn");
      return null;
    }
    const novo = text(status);
    const dia = statusEhConvocado(novo) ? text(data) || hoje() : "";
    if (dia > hoje()) {
      toast("A data da convocação não pode ser futura.", "warn");
      return null;
    }
    const resultado = await executar(
      "status-em-lote",
      "Salvando…",
      async () => {
        const { data: resposta, error } = await supabase.rpc(
          "alterar_status_candidatos_aprovados",
          {
            p_candidatos: ids,
            p_status: novo || null,
            ...(dia ? { p_data_convocacao: dia } : {}),
          },
        );
        if (error) {
          toast(`Erro ao alterar status: ${mensagemDe(error)}`, "error");
          return null;
        }
        const confirmado = resultadoDaMarcacao(resposta, ids);
        if (!confirmado) {
          toast(
            "Não foi possível confirmar quais candidatos mudaram. Atualize a lista antes de tentar novamente.",
            "error",
          );
          return null;
        }
        const { marcados, ignorados } = confirmado;
        const fora = new Set(ignorados.map((i) => String(i.candidato_id)));
        const mudaram = new Set(ids.filter((id) => !fora.has(id)));
        // Como o banco gravou: a data só no Convocado (sem status, some; nos
        // outros, fica a de antes); a matrícula só fica no Contratado em
        // outro edital.
        let convocacoes = estado.convocacoes;
        for (const id of mudaram)
          convocacoes = comConvocacao(
            convocacoes,
            id,
            dia || (novo ? estado.convocacoes.get(id)?.data : ""),
          );
        aplicarLocal({
          candidatos: estado.candidatos.map((row) =>
            mudaram.has(String(row.candidato_id))
              ? {
                  ...row,
                  status: novo || null,
                  matricula: statusGuardaMatricula(novo) ? row.matricula : null,
                }
              : row,
          ),
          convocacoes,
        });
        const destino = novo || "sem status";
        toast(
          ignorados.length
            ? `${marcados} candidato(s) agora ${novo ? "como " : ""}${destino}. Ficaram de fora ${ignorados.length}: ${ignorados
                .slice(0, 5)
                .map((i) => `${i.nome || "candidato"} (${i.motivo})`)
                .join("; ")}${ignorados.length > 5 ? "…" : "."}`
            : `${marcados} candidato(s) agora ${novo ? "como " : ""}${destino}.`,
          ignorados.length ? "warn" : "success",
        );
        return { marcados, ignorados };
      },
    );
    if (resultado) void carregar({ emSegundoPlano: true });
    return resultado || null;
  }

  /*
    O PDF vem do banco em base64 e abre numa aba nova por um endereço `blob:`,
    que é liberado um minuto depois (a aba já o carregou).
  */
  /* O mesmo anexo já está abrindo: o segundo clique não abre outra aba. */
  const anexosAbrindo = new Set<string>();
  async function abrirAnexo(anexo: AnexoDoAprovado) {
    if (!supabase) return false;
    if (!anexo?.anexo_id) return;
    const id = String(anexo.anexo_id);
    if (anexosAbrindo.has(id)) return;
    anexosAbrindo.add(id);
    const aba = novaAba();
    try {
      const { data, error } = await supabase.rpc(
        "baixar_anexo_candidato_aprovado",
        { p_anexo_id: anexo.anexo_id },
      );
      if (error || !registroDosAprovados(data).arquivo_base64) {
        aba.fechar();
        toast(
          `Erro ao abrir o anexo: ${mensagemDe(error) || "arquivo vazio"}`,
          "error",
        );
        return;
      }
      const url = URL.createObjectURL(
        pdfDoBase64(registroDosAprovados(data).arquivo_base64),
      );
      if (aba.mostrar(url) === false) {
        URL.revokeObjectURL(url);
        toast(
          "O navegador bloqueou a aba do anexo. Permita pop-ups para este site e tente de novo.",
          "error",
        );
        return;
      }
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (erro) {
      // Base64 inválido ou rede: sem aba em branco aberta e com aviso.
      aba.fechar();
      toast(
        `Erro ao abrir o anexo: ${mensagemDe(erro) || "arquivo inválido"}`,
        "error",
      );
    } finally {
      anexosAbrindo.delete(id);
    }
  }

  async function removerAnexo(anexo: AnexoDoAprovado) {
    if (!supabase) return false;
    const candidato = candidatoPorId(anexo?.candidato_id);
    if (!candidato || !canEditCandidateAttachments(perfil(), candidato))
      return false;
    if (!confirmar(`Remover o anexo "${anexo.arquivo_nome}"?`)) return false;
    const removido = await executar(
      `remover-anexo:${anexo.anexo_id}`,
      "Removendo…",
      async () => {
        // O arquivo está na linha: apagá-la apaga o PDF junto.
        const { error } = await supabase.rpc(
          "remover_anexo_candidato_aprovado",
          { p_anexo_id: anexo.anexo_id },
        );
        if (error) {
          toast(`Erro ao remover o anexo: ${mensagemDe(error)}`, "error");
          return false;
        }
        aplicarLocal({
          anexos: comAnexos(
            candidato.candidato_id,
            anexosDe(candidato.candidato_id).filter(
              (item) => item.anexo_id !== anexo.anexo_id,
            ),
          ),
        });
        toast("Anexo removido.");
        return true;
      },
    );
    if (removido) void carregar({ emSegundoPlano: true });
    return removido;
  }

  async function incluirSubJudice(campos: CamposSubJudice) {
    if (!supabase) return false;
    const editalId = text(campos.editalId);
    const cargo = text(campos.cargo);
    const nome = text(campos.nome);
    const nota = lerNota(campos.nota);
    if (!editalId || !cargo || !nome || nota === null) {
      toast("Preencha edital, cargo, nome e uma nota válida.", "warn");
      return false;
    }
    return executar("sub-judice", "Incluindo…", async () => {
      const { error } = await supabase.rpc("incluir_sub_judice", {
        p_edital_id: editalId,
        p_cargo: cargo,
        p_nome: nome,
        p_nota: nota,
        p_modalidade: text(campos.modalidade) || null,
        p_processo: text(campos.processo) || null,
        p_observacao: text(campos.observacao) || null,
      });
      if (error) {
        toast(`Erro ao incluir sub judice: ${mensagemDe(error)}`, "error");
        return false;
      }
      fecharModal();
      toast("Candidato sub judice incluído.");
      await carregar();
      return true;
    });
  }

  async function removerSubJudice(candidatoId: string) {
    if (!supabase) return false;
    const candidato = candidatoPorId(candidatoId);
    if (!candidato || !canEditSubJudice(perfil(), candidato)) return false;
    if (
      !confirmar(
        `Remover ${candidato.nome} da lista como sub judice? O histórico será preservado.`,
      )
    )
      return false;
    return executar(
      `remover-sub-judice:${candidato.candidato_id}`,
      "Removendo…",
      async () => {
        const { error } = await supabase.rpc("remover_sub_judice", {
          p_candidato_id: candidato.candidato_id,
        });
        if (error) {
          toast(`Erro ao remover sub judice: ${mensagemDe(error)}`, "error");
          return false;
        }
        toast("Sub judice removido da lista vigente.");
        await carregar();
        return true;
      },
    );
  }

  /*
    Decisão judicial sobre quem já está na lista: nota e/ou modalidade novas.
    O banco guarda o resultado publicado na primeira alteração, marca sub
    judice e refaz a classificação; a releitura traz as posições novas.
  */
  async function alterarSubJudice(
    candidatoId: string,
    campos: CamposSubJudice,
  ) {
    if (!supabase) return false;
    const candidato = candidatoPorId(candidatoId);
    if (!candidato || !canAlterarCandidatoSubJudice(perfil(), candidato))
      return false;
    const notaDigitada = text(campos.nota);
    const nota = lerNota(notaDigitada);
    if (notaDigitada && nota === null) {
      toast("Informe uma nota válida.", "warn");
      return false;
    }
    const modalidade = text(campos.modalidade);
    const mudouNota = nota !== null && nota !== Number(candidato.nota);
    const mudouModalidade =
      Boolean(modalidade) && modalidade !== text(candidato.modalidade);
    if (!mudouNota && !mudouModalidade) {
      toast("Informe uma nota ou modalidade diferente da atual.", "warn");
      return false;
    }
    return executar("alteracao-judicial", "Salvando…", async () => {
      const { error } = await supabase.rpc("alterar_candidato_sub_judice", {
        p_candidato_id: candidato.candidato_id,
        p_nota: mudouNota ? nota : null,
        p_modalidade: mudouModalidade ? modalidade : null,
        p_processo: text(campos.processo) || null,
        p_observacao: text(campos.observacao) || null,
      });
      if (error) {
        toast(`Erro ao registrar a decisão: ${mensagemDe(error)}`, "error");
        return false;
      }
      fecharModal();
      toast("Decisão judicial registrada e classificação refeita.");
      await carregar();
      return true;
    });
  }

  /* A decisão caiu: volta à nota, modalidade e classificação do resultado publicado. */
  async function desfazerAlteracaoSubJudice(
    candidatoId: string,
    observacao = "",
  ) {
    if (!supabase) return false;
    const candidato = candidatoPorId(candidatoId);
    if (!candidato || !canDesfazerAlteracaoSubJudice(perfil(), candidato))
      return false;
    if (
      !confirmar(
        `Desfazer a alteração judicial de ${candidato.nome}? A nota e a modalidade voltam às do resultado publicado e a classificação é refeita.`,
      )
    )
      return false;
    return executar("desfazer-alteracao-judicial", "Desfazendo…", async () => {
      const { error } = await supabase.rpc("desfazer_alteracao_sub_judice", {
        p_candidato_id: candidato.candidato_id,
        p_observacao: text(observacao) || null,
      });
      if (error) {
        toast(`Erro ao desfazer a alteração: ${mensagemDe(error)}`, "error");
        return false;
      }
      fecharModal();
      toast("Alteração judicial desfeita.");
      await carregar();
      return true;
    });
  }

  // ── Listas (XLSX) ──────────────────────────────────────────────────────

  /*
    Importar ou substituir a lista pelo XLSX (migration 20261030090000): a
    planilha vira um pedido (pedir_casamento_da_lista); com lista vigente, o
    job Python casa as pessoas e a tela mostra a prévia antes de gravar; sem
    lista, o plano sai na hora e a importação segue direto. Ao confirmar, o
    XLSX vai para o bucket e o banco aplica o plano
    (aplicar_casamento_da_lista), levando o estado de quem casou.
  */
  function conferirArquivo(arquivo: File | null): arquivo is File {
    if (!arquivo) {
      toast("Selecione o arquivo XLSX.", "warn");
      return false;
    }
    if (arquivo.size > LIMITE_DO_XLSX) {
      toast("O XLSX deve ter no máximo 10 MB.", "warn");
      return false;
    }
    return true;
  }

  async function lerArquivo(arquivo: File) {
    try {
      return await lerPlanilha(arquivo);
    } catch (erro) {
      toast(`Arquivo inválido: ${mensagemDe(erro)}`, "error");
      return null;
    }
  }

  /* Pede o casamento da planilha e espera o plano; null com o aviso já dado. */
  async function pedirCasamento(
    editalId: string,
    arquivo: File,
    candidatos: readonly Record<string, unknown>[],
    rotular: (rotulo: string) => void,
  ) {
    if (!supabase) return null;
    let pedidoId = "";
    try {
      const resposta = await supabase.rpc("pedir_casamento_da_lista", {
        p_edital: editalId,
        p_origem: "XLSX",
        p_candidatos: candidatos,
        p_arquivo_nome: arquivo.name,
      });
      if (resposta.error) throw resposta.error;
      pedidoId = pedidoLido(resposta.data).pedido_id;
    } catch (erro) {
      toast(`Não foi possível pedir a prévia: ${mensagemDe(erro)}`, "error");
      return null;
    }
    rotular("Casando as pessoas…");
    try {
      const r = await acompanharCasamento({
        pedidoId,
        obter: async (id) => {
          const resposta = await supabase.rpc("obter_casamento_da_lista", {
            p_pedido: id,
          });
          if (resposta.error) throw resposta.error;
          return resposta.data;
        },
        esperar,
        agora,
        intervaloMs: intervaloDoCasamentoMs,
        prazoMs: prazoDoCasamentoMs,
      });
      if ("erro" in r) {
        if (r.erro) toast(r.erro, "warn");
        return null;
      }
      return r.casamento;
    } catch (erro) {
      toast(`Não foi possível ler a prévia: ${mensagemDe(erro)}`, "error");
      return null;
    }
  }

  async function prepararSubstituicao({
    editalId,
    arquivo,
  }: {
    editalId: string;
    arquivo: File | null;
  }): Promise<PreviaDaSubstituicao | null> {
    if (!supabase) return null;
    const atual = listaDoEdital(editalId);
    if (!atual) return null;
    if (!canReplaceApprovedList(perfil())) {
      toast("Sem permissão para substituir uma lista existente.", "warn");
      return null;
    }
    if (!conferirArquivo(arquivo)) return null;
    const previa = await executar(
      "importar",
      "Lendo o XLSX…",
      async (rotular) => {
        const candidatos = await lerArquivo(arquivo);
        if (!candidatos) return null;
        rotular("Pedindo a prévia…");
        const casamento = await pedirCasamento(
          editalId,
          arquivo,
          candidatos,
          rotular,
        );
        if (!casamento) return null;
        return {
          editalId,
          arquivo,
          candidatos,
          listaId: String(atual.lista_id),
          casamento,
        };
      },
    );
    return previa || null;
  }

  async function importarLista({
    editalId,
    arquivo,
    ativo,
    motivo = "",
    previa = null,
  }: {
    editalId: string;
    arquivo: File | null;
    ativo: boolean;
    motivo?: string;
    previa?: PreviaDaSubstituicao | null;
  }) {
    if (!supabase) return false;
    const atual = listaDoEdital(editalId);
    if (atual && !canReplaceApprovedList(perfil())) {
      toast("Sem permissão para substituir uma lista existente.", "warn");
      return false;
    }
    if (atual && (!previa || previa.listaId !== String(atual.lista_id))) {
      toast("Confira a prévia da substituição antes de confirmar.", "warn");
      return false;
    }
    if (previa?.casamento.exige_motivo && !motivoValido(motivo)) {
      toast(
        "Informe o motivo da substituição (3 a 500 caracteres): a lista vigente tem status, matrícula ou sub judice, ou foi publicada da Classificação.",
        "warn",
      );
      return false;
    }
    const escolhido = previa?.arquivo ?? arquivo;
    if (!conferirArquivo(escolhido)) return false;
    return executar("importar", "Validando o XLSX…", async (rotular) => {
      const candidatos = previa?.candidatos ?? (await lerArquivo(escolhido));
      if (!candidatos) return false;
      const casamento =
        previa?.casamento ??
        (await pedirCasamento(editalId, escolhido, candidatos, rotular));
      if (!casamento) return false;
      const caminho = `${editalId}/${Date.now()}-${uuid()}-${nomeDeArquivoSeguro(escolhido.name)}`;
      rotular(`Enviando ${candidatos.length} candidato(s)…`);
      const envio = await supabase.storage
        .from(BUCKET)
        .upload(caminho, escolhido, {
          contentType: TIPO_DO_XLSX,
          upsert: false,
        });
      if (envio.error) {
        toast(`Erro ao anexar XLSX: ${mensagemDe(envio.error)}`, "error");
        return false;
      }
      const { data, error } = await supabase.rpc("aplicar_casamento_da_lista", {
        p_pedido: casamento.pedido_id,
        p_motivo: text(motivo) || null,
        p_ativo: ativo,
        p_arquivo_path: caminho,
      });
      if (error) {
        toast(
          registroDosAprovados(error).code === "PT409"
            ? "A lista do edital mudou depois da prévia. Confira a substituição de novo."
            : `Erro ao importar lista: ${mensagemDe(error)}`,
          "error",
        );
        return false;
      }
      fecharModal();
      const preservados = Number(registroDosAprovados(data).preservados) || 0;
      toast(
        atual
          ? `${candidatos.length} candidato(s) importados; ${preservados} com status, matrícula ou sub judice preservados.`
          : `${candidatos.length} candidato(s) importados com sucesso.`,
      );
      await carregar();
      avisar("agsus:listas-aprovados-changed");
      return true;
    });
  }

  async function definirListaAtiva({
    editalId,
    ativo,
  }: {
    editalId: string;
    ativo: boolean;
  }) {
    if (!supabase) return false;
    const lista = listaDoEdital(editalId);
    if (!lista) return false;
    return executar(
      "lista-ativa",
      ativo ? "Ativando…" : "Inativando…",
      async () => {
        const { error } = await supabase.rpc("definir_lista_aprovados_ativa", {
          p_lista_id: lista.lista_id,
          p_ativo: ativo,
        });
        if (error) {
          toast(`Erro ao alterar a lista: ${mensagemDe(error)}`, "error");
          return false;
        }
        toast(
          ativo
            ? "Lista ativada."
            : "Lista inativada. Os candidatos ficaram bloqueados para alteração.",
        );
        await carregar();
        return true;
      },
    );
  }

  async function removerLista(editalId: string, rotulo = "") {
    if (!supabase) return false;
    const lista = listaDoEdital(editalId);
    if (!lista || !canReplaceApprovedList(perfil())) return false;
    // A confirmação cita o objeto (DESIGN.md, seção 11): o edital e o arquivo.
    const doEdital = rotulo.trim()
      ? `do edital ${rotulo.trim()}`
      : "deste edital";
    const arquivo = lista.arquivo_nome ? ` (${lista.arquivo_nome})` : "";
    if (
      !confirmar(
        `Remover a lista vigente ${doEdital}${arquivo}? Os dados ficam no histórico e os contratados do edital voltam a zero.`,
      )
    )
      return false;
    return executar("remover-lista", "Arquivando…", async () => {
      const { error } = await supabase.rpc("remover_lista_aprovados", {
        p_lista_id: lista.lista_id,
      });
      if (error) {
        toast(`Erro ao remover lista: ${mensagemDe(error)}`, "error");
        return false;
      }
      toast("Lista removida da visão vigente. O histórico foi preservado.");
      await carregar();
      avisar("agsus:listas-aprovados-changed");
      return true;
    });
  }

  async function baixarArquivoAtual(editalId: string) {
    if (!supabase) return false;
    const lista = listaDoEdital(editalId);
    if (!lista?.arquivo_path) return;
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .download(lista.arquivo_path);
    if (error) {
      toast(`Erro ao baixar XLSX: ${mensagemDe(error)}`, "error");
      return;
    }
    if (!data) return;
    baixar(data, lista.arquivo_nome || "lista-aprovados.xlsx");
  }

  // ── Convocação ─────────────────────────────────────────────────────────

  /*
    O quadro oficial do edital, para a etapa 5 conferir o que foi digitado. Como
    os anexos, só completa a tela: sem ele (ou sem acesso, 42501: a RPC é de
    Editais, Cronograma ou Entrevistas) o formulário segue sem a conferência.
  */
  async function lerQuadroDoEdital(editalId: string) {
    if (!supabase || !editalId) return null;
    try {
      const { data, error } = await supabase.rpc("obter_quadro_de_vagas", {
        p_edital: editalId,
      });
      if (error) throw error;
      return lerQuadroOficial(data);
    } catch (erro) {
      if (registroDosAprovados(erro).code !== "42501")
        console.warn("Quadro de vagas do edital indisponível:", erro);
      return null;
    }
  }

  /** Devolve o id do modelo salvo, ou `null` se não salvou. */
  async function salvarModelo(modelo: ModeloDaConvocacao) {
    if (!supabase) return null;
    if (!text(modelo.nome)) {
      toast("Dê um nome ao modelo.", "warn");
      return null;
    }
    const pronto = fixarIdsNovos(modelo);
    const soma = somaDasReservas(pronto);
    if (soma > 100) {
      toast(
        `Os percentuais de reserva somam ${formatarTaxa(soma)}. A soma não pode passar de 100%.`,
        "warn",
      );
      return null;
    }
    const salvo = await executar("salvar-modelo", "Salvando…", async () => {
      const { data, error } = await supabase.rpc("salvar_modelo_convocacao", {
        p_modelo: modeloParaSalvar(pronto),
      });
      if (error) {
        toast(`Erro ao salvar o modelo: ${mensagemDe(error)}`, "error");
        return null;
      }
      await carregarConfiguracoes();
      toast("Modelo salvo.");
      return String(registroDosAprovados(data).modelo_id || pronto.id || "");
    });
    return salvo || null;
  }

  async function removerModelo(modelo: ModeloDaConvocacao, editais = 0) {
    if (!modelo?.id || !supabase) return false;
    const aviso =
      editais > 0
        ? `Remover "${modelo.nome}"? ${editais} edital(is) ficarão sem regra de convocação.`
        : `Remover "${modelo.nome}"?`;
    if (!confirmar(aviso)) return false;
    return executar("remover-modelo", "Removendo…", async () => {
      const { error } = await supabase.rpc("remover_modelo_convocacao", {
        p_modelo_id: modelo.id,
      });
      if (error) {
        toast(`Erro ao remover o modelo: ${mensagemDe(error)}`, "error");
        return false;
      }
      await carregarConfiguracoes();
      toast("Modelo removido.");
      return true;
    });
  }

  async function salvarConfiguracao(formulario: FormularioDaConvocacao) {
    if (!formulario || !supabase) return false;
    if (!canConfigureCallList(perfil())) {
      toast("Sem permissão para configurar a convocação.", "warn");
      return false;
    }
    return executar("salvar-configuracao", "Salvando…", async () => {
      const { error } = await supabase.rpc(
        "salvar_configuracao_convocacao",
        argumentosDaConfiguracao(formulario),
      );
      if (error) {
        toast(`Erro ao salvar a convocação: ${mensagemDe(error)}`, "error");
        return false;
      }
      toast("Convocação salva.");
      // Recarrega tudo: a ordem de convocação da página depende destas vagas.
      await carregar();
      return true;
    });
  }

  return {
    assinar(ouvinte: () => void) {
      ouvintes.add(ouvinte);
      return () => ouvintes.delete(ouvinte);
    },
    obter: () => estado,
    /* O aviso do app, para o que a tela diz sem passar pelo banco. */
    toast,
    carregar,
    carregarConfiguracoes,
    garantirCarregado,
    abrirStatus,
    abrirAnexos,
    abrirSubJudice,
    abrirAlteracaoJudicial,
    abrirListasDoEdital,
    carregarPublicacao,
    irParaClassificacao,
    fecharModal,
    salvarStatus,
    lerObservacaoStatus,
    abrirAnexo,
    removerAnexo,
    incluirSubJudice,
    removerSubJudice,
    alterarSubJudice,
    desfazerAlteracaoSubJudice,
    prepararSubstituicao,
    importarLista,
    definirListaAtiva,
    removerLista,
    baixarArquivoAtual,
    lerQuadroDoEdital,
    salvarModelo,
    removerModelo,
    salvarConfiguracao,
    abrirCandidato,
    abrirCarta,
    abrirModelosDaCarta,
    abrirDocumento,
    marcarConvocados,
    alterarStatusEmLote,
    carta,
    documentos,
    /* Baixa um arquivo gerado na tela (o CSV da ordem de convocação). */
    baixarArquivo: (arquivo: Blob, nome: string) => baixar(arquivo, nome),
    exportarLista,
    exportarResumo,
  };
}
