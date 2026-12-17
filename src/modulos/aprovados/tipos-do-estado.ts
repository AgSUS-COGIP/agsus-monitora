import type { DadosDaPublicacaoDoEdital } from "../../lib/aprovados/tipos-do-estado-de-aprovados.ts";
import type { OpcoesDoEstadoDaCarta } from "../../lib/aprovados/carta-de-convocacao/tipos-da-carta.ts";
import type { CasamentoDaLista } from "../../lib/aprovados/casamento-da-lista.ts";
import type {
  ConfiguracoesDaConvocacao,
  ModelosDaConvocacao,
} from "../../lib/aprovados/carta-de-convocacao/tipos-da-configuracao-de-convocacao.ts";

export type {
  CandidatoAprovado,
  ListaDeAprovados,
  AnexoDoAprovado,
  ConvocacaoDoAprovado,
} from "../../lib/aprovados/tipos-do-estado-de-aprovados.ts";
import type {
  CandidatoAprovado,
  ListaDeAprovados,
  AnexoDoAprovado,
  ConvocacaoDoAprovado,
} from "../../lib/aprovados/tipos-do-estado-de-aprovados.ts";
import type { TipoDoDocumento } from "../../lib/aprovados/documentos/documentos-para-publicacao.ts";
export type ModalDosAprovados =
  | { tipo: "status"; candidatoId: string; aoCorrigir?: () => void }
  | { tipo: "anexos" | "candidato"; candidatoId: string }
  | { tipo: "sub-judice"; aba?: "novo" | "aprovado"; candidatoId?: string }
  | { tipo: "carta"; candidatoIds: string[] }
  | { tipo: "modelos-carta" }
  | {
      tipo: "documento";
      documento: TipoDoDocumento;
      editalId: string;
      candidatoIds: string[];
    }
  | { tipo: "listas"; editalId: string; rotulo: string };
export interface SnapshotDosAprovados {
  candidatos: readonly CandidatoAprovado[];
  listas: readonly ListaDeAprovados[];
  anexos: ReadonlyMap<string, readonly AnexoDoAprovado[]>;
  convocacoes: ReadonlyMap<string, ConvocacaoDoAprovado>;
  modelos: ModelosDaConvocacao;
  configs: ConfiguracoesDaConvocacao;
  carregado: boolean;
  carregadoEm: string;
  /** Hora da cópia na tela quando o banco não pôde ser lido (sem rede); senão `null`. */
  copiaDe: number | null;
  erroAoCarregar: string;
  acao: { tipo: string; rotulo: string } | null;
  perfil: unknown;
  modal: (ModalDosAprovados & { abertura: number }) | null;
  publicacao: {
    editalId: string;
    carregando: boolean;
    dados: DadosDaPublicacaoDoEdital | null;
    erro?: string;
  } | null;
}
/** A prévia de "Substituir XLSX": a planilha lida e o casamento do job Python (20261030090000). */
export interface PreviaDaSubstituicao {
  editalId: string;
  arquivo: File;
  candidatos: readonly Record<string, unknown>[];
  /** A lista vigente quando a prévia foi pedida. */
  listaId: string;
  casamento: CasamentoDaLista;
}
export interface RespostaDosAprovados {
  data: unknown;
  error: unknown;
}
export interface ClienteDosAprovados {
  rpc: (
    nome: string,
    argumentos?: Record<string, unknown>,
  ) => PromiseLike<RespostaDosAprovados>;
  storage: {
    from: (bucket: string) => {
      upload: (
        caminho: string,
        arquivo: File,
        opcoes: { contentType: string; upsert: boolean },
      ) => PromiseLike<RespostaDosAprovados>;
      download: (
        caminho: string,
      ) => PromiseLike<{ data: Blob | null; error: unknown }>;
    };
  };
}
export interface OpcoesDoEstadoDosAprovados extends Pick<
  OpcoesDoEstadoDaCarta,
  | "toast"
  | "baixar"
  | "copiar"
  | "imprimir"
  | "carregarLogo"
  | "cabecalho"
  | "hoje"
> {
  supabase?: ClienteDosAprovados | null;
  getProfile?: () => unknown;
  confirmar?: (mensagem: string) => boolean;
  lerPlanilha?: (arquivo: File) => Promise<readonly Record<string, unknown>[]>;
  novaAba?: () => {
    /** false = o navegador bloqueou a aba. */
    mostrar: (url: string) => boolean | void;
    fechar: () => void;
  };
  armazenamento?: {
    ler: (chave: string) => Promise<unknown>;
    guardar: (chave: string, valor: unknown) => Promise<unknown>;
    apagarTudo: () => Promise<unknown>;
  };
  areaAtual?: () => unknown;
  /**
   * As pendências da área que vieram na abertura (abrir_lista_aprovados), para
   * o selo da aba sem outra chamada; `carregar` é o caminho de antes (banco
   * sem a função).
   */
  pendencias?: () => {
    receber: (area: string, dados: unknown) => void;
    carregar: (area: string) => unknown;
  } | null;
  /* A espera do job do casamento (os testes passam uma que não espera). */
  esperar?: (ms: number) => Promise<void>;
  agora?: () => number;
  intervaloDoCasamentoMs?: number;
  prazoDoCasamentoMs?: number;
}
export interface CamposDoStatus {
  status?: unknown;
  processo?: unknown;
  observacao?: unknown;
  matricula?: unknown;
  dataConvocacao?: unknown;
  anexos?: ArrayLike<File> | Iterable<File>;
  /** Outras linhas (mesma matrícula, mesmo edital) a marcar como "Contratado em outra lista". */
  emOutraLista?: readonly string[];
}
export interface CamposSubJudice {
  editalId?: unknown;
  cargo?: unknown;
  nome?: unknown;
  nota?: unknown;
  modalidade?: unknown;
  processo?: unknown;
  observacao?: unknown;
}
export interface ResultadoDosCandidatos {
  data?: readonly CandidatoAprovado[] | null;
  error: unknown;
  versao?: string | null;
  guardado?: unknown;
  inalterado?: boolean;
  /** Sem rede: a hora da cópia guardada que veio no lugar da resposta. */
  copiaDe?: number;
}
export type EstadoDosAprovados = ReturnType<
  typeof import("./estado.ts").criarEstadoDaListaDeAprovados
>;
export interface OpcoesDaTelaDosAprovados extends OpcoesDoEstadoDosAprovados {}
