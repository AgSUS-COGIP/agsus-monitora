import type { ModeloDaConvocacao } from "./carta-de-convocacao/tipos-da-configuracao-de-convocacao.ts";
export interface CandidatoDaConvocacao {
  candidato_id?: unknown;
  nome?: unknown;
  nota?: unknown;
  classificacao?: unknown;
  modalidade?: unknown;
  status?: unknown;
  matricula?: unknown;
  codigo_vaga?: unknown;
  cargo?: unknown;
  edital_id?: unknown;
  edital?: unknown;
  unidade?: unknown;
  lista_ativa?: unknown;
  /** OUTRA_LISTA: o job dá a linha como "Contratado em outra lista" (não ocupa vaga). */
  contratacao_situacao?: unknown;
}
export interface LinhaDaConvocacao<
  T extends CandidatoDaConvocacao = CandidatoDaConvocacao,
> {
  candidato: T;
  posicao: number | null;
  categoria: string | null;
  categoriaReservada: string | null;
  imediata: boolean;
  reservas: string[];
  reservasEfetivas: string[];
  /** Saiu da fila (Desistente, Documentação Rejeitada, repetido no edital): fica no lugar, sem vaga. */
  saiu?: boolean;
  /** "Contratado em outra lista" sem outra linha contratada no edital: é de outro edital e continua na fila. */
  contratadoEmOutroEdital?: boolean;
  /** A vaga imediata que a linha herdou de quem saiu. */
  noLugarDe?: { nome: string; posicao: number } | null;
}
export interface ResultadoDaConvocacao<
  T extends CandidatoDaConvocacao = CandidatoDaConvocacao,
> {
  /** Todos, na ordem original da convocação; quem saiu fica no lugar, com `saiu`. */
  linhas: LinhaDaConvocacao<T>[];
  totalImediatas: number;
  ciclo: string[];
}
export interface EntradaDaConvocacao<T extends CandidatoDaConvocacao> {
  candidatos?: readonly T[] | null;
  quadro?: Record<string, unknown> | null;
  modelo?: ModeloDaConvocacao | null;
  proporcionalidade?: boolean;
  repetidos?: ReadonlySet<string>;
}
export interface ConfiguracaoDaVagaParaChamada {
  proporcionalidade?: boolean;
  /** Código da vaga principal quando esta entra na fila dela (lista dividida por modalidade). */
  fila?: string;
  quadro?: Record<string, unknown> | null;
  modelo?: ModeloDaConvocacao | null;
}
export interface BaseDoGrupoDaConvocacao<T extends CandidatoDaConvocacao> {
  chave: string;
  editalId: string;
  edital: string;
  unidade: string;
  cargo: string;
  codigoVaga: string;
  listaAtiva: boolean;
  candidatos: T[];
}
export interface GrupoDaConvocacao<
  T extends CandidatoDaConvocacao = CandidatoDaConvocacao,
>
  extends BaseDoGrupoDaConvocacao<T>, ResultadoDaConvocacao<T> {
  quadro: Record<string, number>;
  modelo: ModeloDaConvocacao;
  proporcionalidade: boolean;
}
export interface ItemDaFilaDaConvocacao<T extends CandidatoDaConvocacao> {
  candidato: T;
  declaradas: string[];
  efetivas: string[];
}
export interface OpcoesDoCsvDaConvocacao<
  T extends CandidatoDaConvocacao = CandidatoDaConvocacao,
> {
  convocacoes?: ReadonlyMap<string, { data?: unknown }>;
  rotulo?: (grupo: GrupoDaConvocacao<T>, categoria: string) => string;
}
