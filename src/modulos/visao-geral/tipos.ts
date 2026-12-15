import type { SupabaseClient } from "@supabase/supabase-js";
import type { ReactNode } from "react";
import type { ReaberturaDaLinha } from "../../lib/visao-geral/vagas-reabertas.ts";

/** Contratos existentes de integração com o app, consumidos por esta tela. */
declare global {
  interface Window {
    getMonitoraProfile?: () => Perfil | null;
    refreshData?: () => unknown;
  }
}

export type CampoDoFiltro =
  "unidade" | "edital" | "status" | "fase" | "uf" | "ciclo";
export type ColunaDaTabela =
  | "unidade"
  | "edital"
  | "ciclo"
  | "data_inicio"
  | "data_fim"
  | "duracao"
  | "vagas_total"
  | "inscritos"
  | "aprovados"
  | "contratados"
  | "primeira_admissao"
  | "ultima_admissao"
  | "cadastro_reserva"
  | "vagas_ociosas"
  | "status"
  | "fase"
  | "atencao"
  | "observacoes";
export type FiltrosDaVisaoGeral = Record<CampoDoFiltro, readonly string[]>;
export type Ordenacao = {
  campo: ColunaDaTabela | "";
  direcao: "asc" | "desc" | "";
};
export type Pendencia =
  "sem_lista" | "sem_status" | "lista_curta" | "poucos_aptos";
/** Um cargo com menos aprovados na lista que vagas imediatas (src/lib/visao-geral/lista-curta.ts). */
export type CargoDaListaCurta = {
  cargo: string;
  vagas: number;
  aprovados: number;
  faltam: number;
};
/** Um cargo, ainda sem lista, com menos de 2 aptos por vaga imediata. */
export type CargoComPoucosAptos = {
  cargo: string;
  vagas: number;
  aptos: number;
};
export type ListaCurtaDoEdital = {
  /** Vagas imediatas sem aprovado para chamar (soma dos cargos). */
  faltam: number;
  cargos: CargoDaListaCurta[];
  poucosAptos: CargoComPoucosAptos[];
};
export type Atalho = "" | "criticos" | `pos:${Pendencia}`;
export type Motivo = { codigo: string; rotulo: string; tom: string };
export type LinhaDoMonitoramento = {
  [campo: string]: unknown;
  id?: string | number;
  unidade?: string;
  edital?: string;
  status?: string;
  fase?: string;
  uf?: string;
  processo?: string;
  ciclo?: string;
  etapa?: string;
  responsavel?: string;
  cargos?: string;
  observacoes?: string;
  observacoes_internas?: string;
  link_edital?: string;
  risco?: string;
  CO_AREA?: string;
  data_inicio?: string;
  data_fim?: string;
  vagas_total?: number | string;
  contratados?: number | string;
  /** Nulo quando a fonte do funil não tem o número (aparece "—"). */
  inscritos?: number | string | null;
  /** De onde vem o funil (AVALIACAO_DOCUMENTAL, SELECAO, ANALISES) e de quando. */
  TP_FONTE_FUNIL?: string | null;
  DT_FONTE_FUNIL?: string | null;
  vagas_ociosas?: number | string;
  cronograma_percentual?: number | string;
  cronograma_dias_para_proxima?: number | string | null;
  cronograma_automatico?: boolean;
  cronograma_atividade_atual?: string;
  cronograma_proxima_atividade?: string;
  cronograma_proxima_data?: string;
  atencao?: Motivo[];
  pos_resultado?: Pendencia[];
  desistentes?: number;
  /** Pessoas na lista de aprovados vigente; nulo sem lista. */
  aprovados?: number | null;
  /** Aprovados da lista vigente ainda sem status (não chamados); nulo sem lista. */
  cadastro_reserva?: number | null;
  /** A 1ª e a última admissão conciliadas com o RH ("AAAA-MM-DD"); nulas sem admissão. */
  primeira_admissao?: string | null;
  ultima_admissao?: string | null;
  /** Quantas admissões conciliadas o edital tem. */
  admissoes?: number;
  /** Vagas sem contratação reabertas depois em edital mais novo (src/lib/visao-geral/vagas-reabertas.ts). */
  vagas_reabertas?: number;
  /** "N vagas reabertas no edital X", "Reabre N vagas do edital Y" (gaveta). */
  textos_da_reabertura?: readonly string[];
  /** Lista curta e poucos aptos do edital, quando pedem ação (o Pede ação mostra os cargos). */
  lista_curta?: ListaCurtaDoEdital | null;
};
export type LinhaDaVisaoGeral = LinhaDoMonitoramento & {
  fase: string;
  atencao: Motivo[];
  pos_resultado: Pendencia[];
  desistentes: number;
  aprovados: number | null;
  cadastro_reserva: number | null;
  primeira_admissao: string | null;
  ultima_admissao: string | null;
  admissoes: number;
};
export type EtapaDoAcompanhamento = {
  monitoramento_id: string | number;
  data_inicio?: string;
  data_fim?: string;
  atividade?: string;
  ordem?: number;
};
export type ListaDoAcompanhamento = {
  monitoramento_id: string | number;
  aprovados?: number | string;
  com_status?: number | string;
  desistentes?: number | string;
};
/** As admissões conciliadas com o RH de um edital (`admissoes` da RPC). */
export type AdmissoesDoEdital = {
  primeira: string;
  ultima: string;
  quantidade: number;
};
export type Acompanhamento = {
  etapasPorEdital: Map<string, EtapaDoAcompanhamento[]>;
  /**
   * A conta das vagas reabertas (`reaberturasDosCargos`, src/lib/visao-geral/vagas-reabertas.ts,
   * carregado sob demanda); ausente = cargos não carregados.
   */
  reaberturas?: (
    linhas: readonly LinhaDoMonitoramento[],
  ) => ReadonlyMap<string, ReaberturaDaLinha>;
  listasPorEdital: Map<string, ListaDoAcompanhamento>;
  /**
   * Lista curta e poucos aptos por edital (`listasCurtasDosCargos`,
   * src/lib/visao-geral/lista-curta.ts, sob demanda); ausente = cargos não carregados.
   */
  listasCurtas?: ReadonlyMap<string, ListaCurtaDoEdital>;
  /** A 1ª e a última admissão por edital; ausente = não carregada. */
  admissoesPorEdital?: Map<string, AdmissoesDoEdital>;
  /** A marcação manual de crítico por edital (`criticos_manuais`); ausente = não carregada. */
  criticosPorEdital?: Map<
    string,
    { motivo: string; quem?: string | null; quando?: string | null }
  >;
};
export type Indicadores = {
  processos: number;
  vagas: number;
  /** Vagas reabertas em edital mais novo, fora da soma de `vagas`. */
  reabertas: number;
  contratadas: number;
  emSelecao: number;
  ociosas: number;
  alemDasVagas: number;
  criticos: number;
  inscritos: number;
  /** Editais do recorte sem os cancelados: a base da cobertura. */
  editais: number;
  /** Desses, quantos têm o número de inscritos (o resto é "—", não zero). */
  inscritosInformados: number;
  /** Editais com resultado (as vagas sem contratação deles são Ociosas). */
  editaisComResultado: number;
  /** Editais sem resultado (as vagas sem contratação deles estão Em seleção). */
  editaisSemResultado: number;
};
export type ChaveDoIndicador =
  | "kpi_vagas_label"
  | "kpi_contratadas_label"
  | "kpi_em_selecao_label"
  | "kpi_ociosas_label"
  | "kpi_alem_das_vagas_label"
  | "kpi_criticos_label"
  | "kpi_inscritos_label";
export type TextosDaVisaoGeral = {
  filtros: string;
  filtrosSubtitulo: string;
  mostrarFiltros: string;
  ocultarFiltros: string;
  indicadores: string;
  rotulos: Record<ChaveDoIndicador, string>;
  tabela: string;
  busca: string;
  colunas: string;
  colunasTitulo: string;
};
export type Armazenamento = Pick<Storage, "getItem" | "setItem">;
export type DadosDoMonitoramento = {
  obter: () => {
    linhas: readonly unknown[];
    areaAtual: string;
    carregado: boolean;
    /** A leitura das linhas falhou (texto para a tela); ausente ou vazio = sem falha. */
    erro?: string;
  };
  assinar: (ouvinte: () => void) => () => void;
};
export type BuscaDoAcompanhamento = (
  area: string,
  /** Os editais da área (para os cargos das vagas reabertas). */
  editais?: readonly string[],
  /**
   * Chamada antes da rede com o que já está guardado (a cópia do navegador),
   * para a tela mostrar na hora; a resposta da busca vem depois e vale mais.
   */
  aoPrevia?: (guardado: unknown) => void,
) => unknown | PromiseLike<unknown>;
export type ClienteDoAcompanhamento = {
  rpc: {
    (
      nome: "listar_acompanhamento_da_visao_geral_se_mudou",
      parametros: { p_area: string; p_versao: string | null },
    ): PromiseLike<{ data: unknown; error: unknown }>;
    (
      nome: "listar_editais_criticos_manuais",
      parametros: { p_area: string },
    ): PromiseLike<{ data: unknown; error: unknown }>;
    (
      nome: "listar_vagas_por_cargo_da_visao_geral",
      parametros: { p_area: string; p_editais: string[] },
    ): PromiseLike<{ data: unknown; error: unknown }>;
    (
      nome: "listar_vagas_por_cargo_da_visao_geral_se_mudou",
      parametros: {
        p_area: string;
        p_editais: string[];
        p_versao: string | null;
      },
    ): PromiseLike<{ data: unknown; error: unknown }>;
  };
};
export type ClienteDosMarcos = {
  rpc: (
    nome: "obter_marcos_da_area",
    parametros: { p_area: string },
  ) => PromiseLike<{ data: unknown; error: unknown }>;
};
export type MarcoDoAno = { ano: number; concluidas_no_ano: number };
export type EstadoProprio = {
  filtros: FiltrosDaVisaoGeral;
  busca: string;
  atalho: Atalho;
  mapa: { lmap: unknown };
  ordenacao: Ordenacao;
  colunas: readonly ColunaDaTabela[];
  acompanhamento: {
    area: string;
    linhas: readonly unknown[];
    dados: Acompanhamento | null;
  } | null;
  destaque: { id: string; vez: number } | null;
  carregadoEm: number;
  /** A página está aberta (a navegação diz); fechada, não pede o acompanhamento. */
  aberta: boolean;
  /** Já foi aberta nesta visita: até lá a tela não monta mapas nem marcos. */
  visitada: boolean;
};
export type SnapshotDaVisaoGeral = Readonly<
  Omit<EstadoProprio, "filtros" | "colunas"> & {
    filtros: Readonly<FiltrosDaVisaoGeral>;
    colunas: readonly ColunaDaTabela[];
    area: string;
    carregado: boolean;
    erro: string;
    hoje: string;
    linhasDaArea: readonly LinhaDaVisaoGeral[];
    etapasPorEdital: Map<string, EtapaDoAcompanhamento[]> | null;
    comListas: boolean;
    /** O acompanhamento desta carga deu erro: a tela pode estar com a cópia guardada. */
    acompanhamentoFalhou: boolean;
    opcoes: FiltrosDaVisaoGeral;
    filtradas: readonly LinhaDaVisaoGeral[];
    temRecorte: boolean;
    quantosFiltros: number;
    criticosAtivo: boolean;
    indicadores: Indicadores;
    /**
     * As vagas ainda esperam o acompanhamento (com o desconto das reabertas):
     * a tela mostra o esqueleto em vez de um número que vai mudar.
     */
    aguardandoVagas: boolean;
    /**
     * O acompanhamento falhou, passou do tempo ou veio sem os cargos: as
     * vagas aparecem como cada edital publicou, sem o desconto das reabertas.
     */
    semDescontoDasReabertas: boolean;
  }
>;
export type EstadoDaVisaoGeral = {
  obter: () => SnapshotDaVisaoGeral;
  assinar: (ouvinte: () => void) => () => void;
  definirAviso: (funcao?: ((mensagem: string) => void) | null) => void;
  definirBuscaDoAcompanhamento: (funcao: BuscaDoAcompanhamento | null) => void;
  definirAberta: (aberta: boolean) => void;
  /** O Mapa (Saúde Indígena) está aberto e lê as linhas daqui. */
  definirLidaPeloMapa: (lida: boolean) => void;
  definirFiltro: (campo: CampoDoFiltro, valores: readonly string[]) => void;
  alternarFiltroUnico: (
    campo: CampoDoFiltro,
    valor: string,
    rotulo: string,
  ) => void;
  alternarAtalho: (atalho: Atalho) => void;
  alternarCriticos: () => void;
  tirarAtalho: () => void;
  limparTudo: () => void;
  /** A pessoa saiu: o recorte volta ao vazio, sem aviso. */
  esquecer: () => void;
  localizar: (linha: LinhaDoMonitoramento | null) => void;
  destacar: (id: string | number | undefined) => void;
  /** Um número levou a outra tela: ao voltar, esta linha se destaca. */
  sairPelaLinha: (id: string | number | undefined) => void;
  definirBusca: (busca: string) => void;
  definirDadosDoMapa: (dados?: { lmap?: unknown }) => void;
  ordenarPor: (campo: ColunaDaTabela) => void;
  alternarColuna: (campo: ColunaDaTabela, visivel: boolean) => void;
  /** Gestão, Prazos ou Contratação (src/lib/visao-geral/presets-de-colunas.ts). */
  aplicarPresetDeColunas: (id: string) => void;
  /** O Exportar: a tabela como está, em Excel ou PDF. */
  exportar: (formato: "excel" | "pdf") => Promise<void>;
};
export type OpcoesDoEstado = {
  dados?: DadosDoMonitoramento;
  armazenamento?: Armazenamento | null;
  agora?: () => number;
  baixar?: (conteudo: Uint8Array, nome: string, tipo: string) => void;
  /** Começa aberta? A instância do app começa fechada (a navegação abre). */
  aberta?: boolean;
};
export type Perfil = {
  nome?: string;
  email?: string;
  user_id?: string;
  id?: string;
  [campo: string]: unknown;
};
export type Configuracoes = {
  assinar: (ouvinte: () => void) => () => void;
  obter: () => { valores?: ReadonlyMap<string, unknown> };
};
export type PropsDoPainel = {
  e: SnapshotDaVisaoGeral;
  estado: EstadoDaVisaoGeral;
};
export type PropsComTextos = PropsDoPainel & { textos: TextosDaVisaoGeral };
export type PropsDasBoasVindas = {
  obterPerfil: () => Perfil | null;
  agora: () => Date;
};
export type PropsDosMarcos = Omit<PropsDasBoasVindas, "agora"> & {
  supabase: ClienteDosMarcos | null;
  comemoracoesLigadas: () => boolean;
  armazenamento?: Armazenamento;
};
export type PropsDoBloco = {
  id: string;
  titulo: string;
  className: string;
  children?: ReactNode;
};
export type CarregadorDeMunicipios = ReturnType<
  typeof import("../mapa-de-projetos/carregador.ts").criarCarregadorDeMunicipios
>;
export type PropsDaTela = {
  estado: EstadoDaVisaoGeral;
  configuracoes: Configuracoes;
  carregadorDeMunicipios: CarregadorDeMunicipios;
  obterPerfil: () => Perfil | null;
  supabase: SupabaseClient | null;
  comemoracoesLigadas: () => boolean;
  agora: () => Date;
};
export type OpcoesDaTela = Partial<PropsDaTela> & {
  toast?: (mensagem: string) => void;
};
