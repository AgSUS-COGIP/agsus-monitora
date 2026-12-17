/*
  Estado da página "Editais" (Equipe Núcleo), fora do React: o resumo dos
  cronogramas, o filtro do painel operacional, qual modal está aberto e as
  ações que vão ao banco. As linhas e o catálogo de unidades não moram aqui:
  são do legado (`dados-do-monitoramento.ts`). Este arquivo não importa React.

  O resumo alimenta duas coisas — os indicadores e a lista de "copiar
  cronograma" — com UMA carga (`resumo.ts`). Trocar de usuário na mesma aba
  apaga tudo o que era da sessão anterior, inclusive a resposta que ainda
  estiver a caminho.
*/

import {
  canImportApprovedList,
  canMoveEditalBetweenAreas,
  canManageEditais,
  isAdminGlobal,
} from "../../lib/acessos/access-roles.ts";
import { aprovadosPorEdital } from "../../lib/editais/aprovados-por-edital.ts";
import { ehEditalDeTreinamento } from "../../lib/editais/edital-de-treinamento.ts";
import { exigirSessao } from "../../lib/sessao/sessao";
import {
  analisarCronograma,
  cronogramaParaSalvar,
} from "../../lib/cronograma/cronograma-do-edital.ts";
import { lerAnexoNoServidor } from "../../lib/editais/anexos-do-edital.ts";
import type {
  DadosDaReativacao,
  LinhaParaReativar,
} from "../../lib/editais/reativar-edital.ts";
import { lerRetificacaoNoServidor } from "../../lib/cronograma/retificacao-do-cronograma.ts";
import { carregarResumoDoNucleo, createNucleoSummaryStore } from "./resumo.ts";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ClienteDoResumo } from "./resumo.ts";
import type {
  CronogramaNoBanco,
  EtapaDoCronograma,
} from "../../lib/cronograma/cronograma-do-edital.ts";
import type { QuadroParaSalvar } from "../../lib/editais/anexos-do-edital.ts";
import type { QuadroRetificado } from "../../lib/editais/retificar-quadro.ts";
import type {
  ItemDoResumo,
  UnidadeComArea,
  editalParaSalvar,
} from "../../lib/editais/editais-do-nucleo.ts";

/** O cliente Supabase no que a página usa (o do app ou um falso nos testes). */
export interface ClienteDoNucleo extends ClienteDoResumo {
  auth?: Partial<
    Pick<SupabaseClient["auth"], "getSession" | "onAuthStateChange">
  > | null;
}

/**
 * O modal aberto: o formulário do edital (id vazio = novo), a linha do
 * tempo (id do monitoramento), a reativação ou o cancelamento (id do edital).
 */
export interface ModalDoNucleo {
  tipo: "edital" | "linha-do-tempo" | "reativar" | "cancelar";
  id: string;
  /** Muda a cada abertura: é a `key` do componente. */
  abertura: number;
}

/** "idle" (nada pedido), "loading", "ready" ou "error". */
export type StatusDoResumo = "idle" | "loading" | "ready" | "error";

/** O estado da página "Editais" (o que `obter()` devolve). */
export interface EstadoDoNucleo {
  perfil: unknown;
  resumo: readonly ItemDoResumo[];
  statusDoResumo: StatusDoResumo;
  atualizandoResumo: boolean;
  carregadoEm: string;
  filtro: string;
  modal: ModalDoNucleo | null;
  salvando: boolean;
  geracao: number;
  /**
   * edital_id → candidatos da lista vigente (`listar_listas_aprovados`);
   * `null` enquanto não chegou (ou sem permissão/erro): nada é marcado.
   */
  aprovados: ReadonlyMap<string, number> | null;
}

/** A resposta de `get_monitoramento_cronograma`, com o que a linha do tempo lê. */
export interface CronogramaLido extends CronogramaNoBanco {
  monitoramento?:
    | (NonNullable<CronogramaNoBanco["monitoramento"]> & {
        edital?: string | null;
        unidade?: string | null;
      })
    | null;
  estado?: {
    status?: string | null;
    etapa?: string | null;
    proxima_atividade?: string | null;
    percentual?: number | string | null;
  } | null;
}

/** O payload do edital (`editalParaSalvar`). */
export type EditalParaSalvar = ReturnType<typeof editalParaSalvar>;

/** O que `salvarEdital` recebe do formulário. */
export interface DadosParaSalvarEdital {
  edital: EditalParaSalvar;
  etapas: readonly EtapaDoCronograma[];
  motivo: unknown;
  errata: unknown;
  quadro?: QuadroParaSalvar | null;
}

/** O que `moverEdital` recebe: o destino, o motivo e os textos da confirmação. */
export interface DadosParaMoverEdital {
  id: string;
  area: string;
  motivo: string;
  rotulo: string;
  de: string;
  para: string;
}

/** O que `reativarEdital` recebe do modal: a linha, a área e o que foi preenchido. */
export interface DadosParaReativarEdital extends DadosDaReativacao {
  linha: LinhaParaReativar;
  area: string;
  agora?: Date;
}

/** O que `cancelarEdital` recebe do modal. */
export interface DadosParaCancelarEdital {
  id: string;
  edital: string;
  dataDecisao: string;
  motivo: string;
  documento: string;
}

/** O que `desfazerCancelamento` recebe do modal. */
export interface DadosParaDesfazerCancelamento {
  id: string;
  edital: string;
  motivo: string;
}

/** O aviso da tela (toast do app). */
export type AvisoDoNucleo = (mensagem: string, tom?: string) => void;

/** O carregador do app (o overlay de "Salvando…"). */
export type CarregadorDoNucleo = (
  ativo: boolean,
  titulo?: string,
  mensagem?: string,
  progresso?: number,
) => void;

export interface OpcoesDoEstadoDoNucleo {
  supabase?: ClienteDoNucleo | null;
  toast?: AvisoDoNucleo;
  loader?: CarregadorDoNucleo;
  getProfile?: () => unknown;
  confirmar?: (mensagem: string) => boolean;
  aoSalvar?: () => unknown;
}

/** A linha que `reiniciarTreinamento` recebe (a do monitoramento). */
interface LinhaParaReiniciar {
  readonly id?: unknown;
}

/** A resposta de `salvar_monitoramento_com_cronograma_v2` e de `mover_edital_de_area`. */
type ConfirmacaoDoBanco = {
  ok?: boolean;
  registro?: { id?: string } | null;
} | null;

/** O erro no que a página lê (PostgrestError, Error e afins). */
type ErroLido = { message?: string } | null | undefined;

const RPC_CRONOGRAMA = "get_monitoramento_cronograma";
const RPC_SALVAR = "salvar_monitoramento_com_cronograma_v2";
const RPC_UNIDADES_POR_AREA = "listar_unidades_por_area";
const RPC_MOVER_DE_AREA = "mover_edital_de_area";
const RPC_QUADRO = "obter_quadro_de_vagas";
const RPC_SALVAR_QUADRO = "salvar_quadro_de_vagas";
const RPC_CARGOS = "listar_cargos";
const RPC_CADASTRAR_CARGO = "cadastrar_cargo";
const RPC_GRAVAR_VINCULO = "gravar_vinculo_do_quadro";
const RPC_ATUALIZAR_VINCULOS = "atualizar_vinculos_do_quadro";
const RPC_REINICIAR_TREINAMENTO = "reiniciar_edital_treinamento";
const RPC_LISTAS_APROVADOS = "listar_listas_aprovados";
const RPC_ATIVAR_LISTA = "definir_lista_aprovados_ativa";
const RPC_LER_CANCELAMENTO = "obter_cancelamento_do_edital";
const RPC_CANCELAR = "cancelar_edital";
const RPC_DESFAZER_CANCELAMENTO = "desfazer_cancelamento_edital";
export const EVENTO_CRONOGRAMA_SALVO = "agsus:nucleo-cronograma-saved";

const txt = (valor: unknown) => String(valor ?? "").trim();

const ESTADO_INICIAL: EstadoDoNucleo = Object.freeze({
  perfil: null,
  resumo: Object.freeze([]),
  /** "idle" (nada pedido), "loading", "ready" ou "error". */
  statusDoResumo: "idle" as StatusDoResumo,
  atualizandoResumo: false,
  /** Quando o último resumo chegou (ISO), para a data discreta do topo. */
  carregadoEm: "",
  filtro: "todos",
  /*
    O modal aberto, ou `null`. `abertura` muda a cada abertura, e o componente
    a usa como `key`: reabrir começa de um formulário limpo.
      { tipo: "edital", id }          id vazio = edital novo
      { tipo: "linha-do-tempo", id }
  */
  modal: null,
  salvando: false,
  /** Muda quando a sessão troca de usuário: o que foi pedido antes não vale. */
  geracao: 0,
  aprovados: null,
});

/* Depois de salvar: o legado recarrega tudo (mapa incluído) e reabre a página. */
async function recarregarPeloLegado() {
  await window.refreshData?.();
  window.navigate?.("nucleo");
}

export function criarEstadoDoNucleo({
  supabase = null,
  toast = (mensagem) => console.info(mensagem),
  loader = () => {},
  getProfile = () => null,
  confirmar = (mensagem) => window.confirm(mensagem),
  aoSalvar = recarregarPeloLegado,
}: OpcoesDoEstadoDoNucleo = {}) {
  let estado = ESTADO_INICIAL;
  let aberturas = 0;
  const ouvintes = new Set<() => void>();
  const resumo = createNucleoSummaryStore({
    loader: () => carregarResumoDoNucleo(supabase),
  });
  let pedido: {
    fonte: Promise<ItemDoResumo[]> | null;
    pendente: Promise<ItemDoResumo[]> | null;
    token: number;
  } = { fonte: null, pendente: null, token: 0 };
  /* Unidades com área (TA_UNIDADE_AREA): uma carga por sessão, refeita depois de salvar. */
  let unidadesPorArea: Promise<UnidadeComArea[]> | null = null;
  let identidade: string | null | undefined;

  function publicar(mudancas: Partial<EstadoDoNucleo>) {
    estado = { ...estado, ...mudancas };
    for (const ouvinte of ouvintes) ouvinte();
  }

  const perfil = () => getProfile() || null;

  // ── Resumo ─────────────────────────────────────────────────────────────

  function carregarResumo({
    force = false,
    invalidate = false,
  }: { force?: boolean; invalidate?: boolean } = {}): Promise<ItemDoResumo[]> {
    if (invalidate) resumo.invalidate();
    const fonte = resumo.get({ force });
    // Duas chamadas seguidas partilham a mesma carga.
    if (pedido.fonte === fonte) return pedido.pendente!;
    const token = pedido.token + 1;
    pedido = { fonte, pendente: null, token };
    publicar({
      atualizandoResumo: true,
      ...(estado.statusDoResumo === "ready"
        ? {}
        : { statusDoResumo: "loading" }),
    });
    const pendente = fonte
      .then((linhas) => {
        if (token !== pedido.token) return linhas;
        publicar({
          resumo: Array.isArray(linhas) ? linhas : [],
          statusDoResumo: "ready",
          carregadoEm: new Date().toISOString(),
        });
        return linhas;
      })
      .catch((erro) => {
        if (token !== pedido.token) throw erro;
        // O detalhe técnico fica no console; a tela oferece "Tentar de novo".
        console.error("Erro ao carregar resumo da Equipe Núcleo:", erro);
        publicar({ statusDoResumo: "error" });
        throw erro;
      })
      .finally(() => {
        if (token !== pedido.token) return;
        pedido = { fonte: null, pendente: null, token };
        publicar({ atualizandoResumo: false });
      });
    pedido.pendente = pendente;
    return pendente;
  }

  /*
    Quantos aprovados cada edital tem (para marcar o botão "Lista de
    aprovados" do edital sem nenhum). Só para quem abre as listas; erro deixa
    `null` (nada marcado) e fica no console. Resposta de outra sessão é
    descartada pela geração.
  */
  async function carregarAprovados(): Promise<void> {
    if (!supabase || !canImportApprovedList(perfil())) return;
    const geracao = estado.geracao;
    try {
      await exigirSessao(supabase);
      const { data, error } = await supabase.rpc(RPC_LISTAS_APROVADOS);
      if (error) throw error;
      if (geracao !== estado.geracao) return;
      publicar({ aprovados: aprovadosPorEdital(data) });
    } catch (erro) {
      console.warn("Não foi possível ler as listas de aprovados:", erro);
    }
  }

  /** O mesmo resumo, para a lista de "copiar cronograma de outro edital". */
  function editaisParaCopiar() {
    return resumo.get();
  }

  /*
    Sessão de outro usuário na mesma aba: o que era da anterior sai. Nada de
    chamar o `auth` aqui dentro — é o callback do próprio `auth`.
  */
  function reiniciarSessao() {
    resumo.invalidate();
    unidadesPorArea = null;
    pedido = { fonte: null, pendente: null, token: pedido.token + 1 };
    publicar({
      resumo: [],
      statusDoResumo: "idle",
      atualizandoResumo: false,
      carregadoEm: "",
      filtro: "todos",
      geracao: estado.geracao + 1,
      aprovados: null,
    });
  }

  const assinaturaDoAuth = supabase?.auth?.onAuthStateChange?.(
    (_evento, sessao) => {
      const atual = sessao?.user?.id || null;
      if (atual === identidade) return;
      // O primeiro SIGNED_IN da página só registra quem é; não há o que limpar.
      if (identidade !== undefined || !atual) reiniciarSessao();
      identidade = atual;
    },
  );

  // Um cronograma salvo (daqui ou de outra tela) deixa o resumo velho.
  const invalidarResumo = () => resumo.invalidate();
  document.addEventListener(EVENTO_CRONOGRAMA_SALVO, invalidarResumo);

  // ── Cronograma ─────────────────────────────────────────────────────────

  async function lerCronograma(id: unknown): Promise<CronogramaLido> {
    if (!supabase) throw new Error("Supabase indisponível.");
    await exigirSessao(supabase);
    const { data, error } = await supabase.rpc(RPC_CRONOGRAMA, {
      p_monitoramento_id: id,
    });
    if (error) throw error;
    // A fronteira com o banco: a resposta da RPC.
    return (data || {}) as CronogramaLido;
  }

  // ── Anexos (PDF) e quadro de vagas ─────────────────────────────────────

  /** Lê os PDFs de anexos na função Python, um por vez. */
  async function lerAnexos(arquivos: readonly File[] | null | undefined) {
    if (!supabase) throw new Error("Supabase indisponível.");
    const sessao = await exigirSessao(supabase);
    const resultados: Awaited<ReturnType<typeof lerAnexoNoServidor>>[] = [];
    for (const arquivo of arquivos || [])
      resultados.push(
        // `exigirSessao` só volta com a sessão ativa; sem ela, lança.
        await lerAnexoNoServidor(arquivo, { token: sessao!.access_token }),
      );
    return resultados;
  }

  /** Lê o PDF da retificação do cronograma na função Python. Não grava nada. */
  async function lerRetificacao(arquivo: File) {
    if (!supabase) throw new Error("Supabase indisponível.");
    const sessao = await exigirSessao(supabase);
    return lerRetificacaoNoServidor(arquivo, { token: sessao!.access_token });
  }

  async function lerQuadroDeVagas(id: unknown): Promise<unknown> {
    if (!supabase) throw new Error("Supabase indisponível.");
    await exigirSessao(supabase);
    const { data, error } = await supabase.rpc(RPC_QUADRO, { p_edital: id });
    if (error) throw error;
    return data || {};
  }

  /*
    Os cargos oficiais da área, para o campo Cargo do quadro (`listar_cargos`): lidos uma vez por
    área enquanto a tela vive; a falha não fica guardada (a próxima abertura tenta de novo). Vai a
    resposta crua: quem a filtra é o quadro (`cargosParaEscolher`), que carrega sob demanda; o
    import aqui levaria a lógica do quadro para a carga da entrada.
  */
  const cargosPorArea = new Map<string, Promise<unknown>>();
  function listarCargos(area: string): Promise<unknown> {
    const guardado = cargosPorArea.get(area);
    if (guardado) return guardado;
    const lendo = (async () => {
      if (!supabase) throw new Error("Supabase indisponível.");
      await exigirSessao(supabase);
      const { data, error } = await supabase.rpc(RPC_CARGOS, { p_area: area });
      if (error) throw error;
      return data;
    })();
    cargosPorArea.set(area, lendo);
    lendo.catch(() => cargosPorArea.delete(area));
    return lendo;
  }

  /* Põe o cargo no catálogo da área; a lista guardada da área é lida de novo na próxima vez. */
  async function cadastrarCargo(area: string, nome: string): Promise<unknown> {
    if (!supabase) throw new Error("Supabase indisponível.");
    await exigirSessao(supabase);
    const { data, error } = await supabase.rpc(RPC_CADASTRAR_CARGO, {
      p_area: area,
      p_nome: nome,
    });
    if (error) throw error;
    cargosPorArea.delete(area);
    return data;
  }

  /** Grava o quadro de vagas de um edital já cadastrado, sem esperar o Salvar do edital. */
  async function salvarQuadroDeVagas(
    id: unknown,
    quadro: QuadroParaSalvar | QuadroRetificado,
  ): Promise<unknown> {
    if (!supabase) throw new Error("Supabase indisponível.");
    await exigirSessao(supabase);
    const { data, error } = await supabase.rpc(RPC_SALVAR_QUADRO, {
      p_edital: id,
      p_dados: quadro,
    });
    if (error) throw error;
    return data || {};
  }

  /**
   * A equipe decide o vínculo de uma vaga com o quadro: CONFIRMAR uma linha, SEM_LINHA ou
   * AUTOMATICO (volta à regra). Devolve o quadro com os vínculos (`obter_quadro_de_vagas`).
   */
  async function gravarVinculoDoQuadro(
    id: unknown,
    vaga: string,
    acao: "CONFIRMAR" | "SEM_LINHA" | "AUTOMATICO",
    quadro: string | null = null,
  ): Promise<unknown> {
    if (!supabase) throw new Error("Supabase indisponível.");
    await exigirSessao(supabase);
    const { data, error } = await supabase.rpc(RPC_GRAVAR_VINCULO, {
      p_edital: id,
      p_vaga: vaga,
      p_acao: acao,
      p_quadro: quadro,
    });
    if (error) throw error;
    return data || {};
  }

  /** Refaz os vínculos automáticos (vagas novas entram). Devolve o quadro com os vínculos. */
  async function atualizarVinculosDoQuadro(id: unknown): Promise<unknown> {
    if (!supabase) throw new Error("Supabase indisponível.");
    await exigirSessao(supabase);
    const { data, error } = await supabase.rpc(RPC_ATUALIZAR_VINCULOS, {
      p_edital: id,
    });
    if (error) throw error;
    return data || {};
  }

  /*
    As unidades com área definida, para o formulário oferecer só as da área.
    Falhar aqui não impede de editar: o formulário cai na área gravada nos
    editais, e o banco confere a unidade ao salvar.
  */
  function lerUnidadesPorArea(): Promise<UnidadeComArea[]> {
    if (!supabase) return Promise.resolve([]);
    if (!unidadesPorArea)
      unidadesPorArea = exigirSessao(supabase)
        .then(() => supabase.rpc(RPC_UNIDADES_POR_AREA))
        .then(({ data, error }) => {
          if (error) throw error;
          return Array.isArray(data) ? (data as UnidadeComArea[]) : [];
        })
        .catch((erro: unknown) => {
          console.warn(
            "Unidades por área indisponíveis:",
            (erro as ErroLido)?.message || erro,
          );
          unidadesPorArea = null;
          return [];
        });
    return unidadesPorArea;
  }

  /**
   * Salva o edital e o cronograma numa só RPC, com o motivo no histórico.
   * Erro de validação não chega ao banco; aviso pede confirmação.
   */
  async function salvarEdital({
    edital,
    etapas,
    motivo,
    errata,
    quadro = null,
  }: DadosParaSalvarEdital): Promise<boolean> {
    if (estado.salvando) return false;
    if (!canManageEditais(perfil())) {
      toast("Sem permissão para salvar editais.", "warn");
      return false;
    }
    // Edital novo não tem cronograma anterior a justificar (o banco registra "Cadastro do edital").
    const base = analisarCronograma(edital, etapas, motivo, {
      exigirMotivo: Boolean(edital.id),
    });
    // A regra de sequência (só avisos) baixa ao salvar, fora do pacote de entrada; sem ela, salva igual.
    const analise =
      await import("../../lib/cronograma/sequencia-do-cronograma.ts").then(
        (modulo) => modulo.comSequencia(base, etapas),
        () => base,
      );
    if (analise.erros.length) {
      toast(analise.erros[0]!, "warn");
      return false;
    }
    if (
      analise.avisos.length &&
      !confirmar(
        `Foram encontrados ${analise.avisos.length} ponto(s) para revisão. Deseja salvar mesmo assim?`,
      )
    )
      return false;

    publicar({ salvando: true });
    loader(true, "Editais", "Salvando edital e cronograma…", 70);
    try {
      await exigirSessao(supabase);
      const cronograma = cronogramaParaSalvar(etapas);
      // Sem Supabase, `exigirSessao` já lançou (o erro vira o aviso abaixo).
      const { data, error } = await supabase!.rpc(RPC_SALVAR, {
        p_payload: edital,
        p_cronograma: cronograma,
        p_motivo: txt(motivo),
        p_numero_errata: txt(errata) || null,
      });
      if (error) throw error;
      if (!(data as ConfirmacaoDoBanco)?.ok)
        throw new Error("O Supabase não confirmou o salvamento.");
      // Uma unidade nova pode ter sido registrada na área.
      unidadesPorArea = null;

      /*
        O quadro de vagas importado do PDF vai depois do edital (o edital novo
        só tem id agora). Falhar aqui não desfaz o edital salvo: avisa.
      */
      let avisoDoQuadro = "";
      const idSalvo = (data as ConfirmacaoDoBanco)?.registro?.id || edital.id;
      if (quadro?.linhas?.length && idSalvo) {
        const gravou = await supabase!.rpc(RPC_SALVAR_QUADRO, {
          p_edital: idSalvo,
          p_dados: quadro,
        });
        avisoDoQuadro = gravou.error
          ? ` O quadro de vagas não foi salvo: ${gravou.error.message}`
          : ` Quadro de vagas: ${quadro.linhas.length} linha(s).`;
      }

      /*
        O aviso sai antes de reabrir a página: ele invalida o resumo (aqui e no
        calendário), e a página reaberta já pede o novo.
      */
      publicar({ modal: null });
      document.dispatchEvent(
        new CustomEvent(EVENTO_CRONOGRAMA_SALVO, {
          detail: { id: (data as ConfirmacaoDoBanco)?.registro?.id, data },
        }),
      );
      await aoSalvar();
      const mensagem = `${edital.edital} salvo. ${cronograma.length} etapa(s) registradas e histórico atualizado.${avisoDoQuadro}`;
      if (avisoDoQuadro.includes("não foi salvo")) toast(mensagem, "warn");
      else toast(mensagem);
      return true;
    } catch (erro) {
      toast(
        `Erro ao salvar edital: ${(erro as ErroLido)?.message || erro}`,
        "error",
      );
      return false;
    } finally {
      loader(false);
      publicar({ salvando: false });
    }
  }

  /**
   * Só admin: muda o edital de área, com motivo (auditado no banco). Pede
   * confirmação citando o edital e as duas áreas.
   */
  async function moverEdital({
    id,
    area,
    motivo,
    rotulo,
    de,
    para,
  }: DadosParaMoverEdital): Promise<boolean> {
    if (estado.salvando) return false;
    if (!canMoveEditalBetweenAreas(perfil())) {
      toast("Só administradores podem mover editais de área.", "warn");
      return false;
    }
    if (!txt(area)) {
      toast("Escolha a área de destino.", "warn");
      return false;
    }
    if (!txt(motivo)) {
      toast("Informe o motivo da mudança de área.", "warn");
      return false;
    }
    if (!confirmar(`Mover o edital ${rotulo} de ${de} para ${para}?`))
      return false;

    publicar({ salvando: true });
    loader(true, "Editais", "Movendo edital de área…", 70);
    try {
      await exigirSessao(supabase);
      const { data, error } = await supabase!.rpc(RPC_MOVER_DE_AREA, {
        p_id: id,
        p_area: area,
        p_motivo: txt(motivo),
      });
      if (error) throw error;
      if (!(data as ConfirmacaoDoBanco)?.ok)
        throw new Error("O Supabase não confirmou a mudança.");
      publicar({ modal: null });
      document.dispatchEvent(
        new CustomEvent(EVENTO_CRONOGRAMA_SALVO, { detail: { id, data } }),
      );
      await aoSalvar();
      toast(`${rotulo} movido para ${para}.`);
      return true;
    } catch (erro) {
      toast(
        `Erro ao mover edital: ${(erro as ErroLido)?.message || erro}`,
        "error",
      );
      return false;
    } finally {
      loader(false);
      publicar({ salvando: false });
    }
  }

  /**
   * Só admin global, só o edital de treinamento: volta os dados fictícios ao
   * início (o banco recusa edital real). A confirmação é na própria página
   * (LinhaDoEdital), por isso aqui não pergunta de novo.
   */
  async function reiniciarTreinamento(
    linha: LinhaParaReiniciar,
  ): Promise<boolean> {
    if (estado.salvando) return false;
    if (!isAdminGlobal(perfil())) {
      toast("Só o administrador global reinicia o treinamento.", "warn");
      return false;
    }
    if (!ehEditalDeTreinamento(linha)) {
      toast("Só o edital de treinamento pode ser reiniciado.", "warn");
      return false;
    }
    publicar({ salvando: true });
    loader(true, "Editais", "Reiniciando o treinamento…", 70);
    try {
      await exigirSessao(supabase);
      const { error } = await supabase!.rpc(RPC_REINICIAR_TREINAMENTO, {
        p_edital: linha.id,
      });
      if (error) throw error;
      document.dispatchEvent(
        new CustomEvent(EVENTO_CRONOGRAMA_SALVO, { detail: { id: linha.id } }),
      );
      await aoSalvar();
      toast("Treinamento reiniciado.");
      return true;
    } catch (erro) {
      toast(
        `Erro ao reiniciar o treinamento: ${(erro as ErroLido)?.message || erro}`,
        "error",
      );
      return false;
    } finally {
      loader(false);
      publicar({ salvando: false });
    }
  }

  /** As listas de aprovados vigentes (`listar_listas_aprovados`), sem tratar a forma. */
  async function lerListasAprovados(): Promise<unknown> {
    if (!supabase) throw new Error("Supabase indisponível.");
    await exigirSessao(supabase);
    const { data, error } = await supabase.rpc(RPC_LISTAS_APROVADOS);
    if (error) throw error;
    return data;
  }

  /*
    Depois de reativar: a lista vigente inativa do edital volta a ficar
    ativa. Devolve o complemento do aviso ("" sem lista inativa).
  */
  async function ativarListaInativa(
    editalId: unknown,
    vigente: (
      linhas: unknown,
      id: unknown,
    ) => { id: string; ativa: boolean } | null,
  ): Promise<string> {
    try {
      const lista = vigente(await lerListasAprovados(), editalId);
      if (!lista || lista.ativa) return "";
      const { error } = await supabase!.rpc(RPC_ATIVAR_LISTA, {
        p_lista_id: lista.id,
        p_ativo: true,
      });
      if (error) throw error;
      return " A lista de aprovados voltou a ficar ativa.";
    } catch (erro) {
      return ` A lista de aprovados não foi ativada: ${(erro as ErroLido)?.message || erro}. Ative a lista em Listas do edital.`;
    }
  }

  /**
   * Reativa o edital concluído pelo cronograma: relê o cronograma (o que
   * estiver gravado agora), acrescenta a etapa de hoje até a data de fim e
   * grava pela mesma RPC do formulário, com o motivo no histórico. Os avisos
   * do cronograma (data fora do ano do edital, por exemplo) não perguntam: a
   * pessoa já confirmou no modal. Erro de validação não chega ao banco.
   *
   * Gravado o cronograma, a lista de aprovados vigente que estiver inativa
   * (a validade a inativou) volta a ficar ativa, para quem edita a
   * Importação: `definir_lista_aprovados_ativa`, a mesma do "Aplicar
   * situação" das Listas do edital, que confere a nova validade. Falhar aí
   * não desfaz a reativação: avisa.
   */
  async function reativarEdital({
    linha,
    area,
    motivo,
    dataFim,
    atividade,
    agora = new Date(),
  }: DadosParaReativarEdital): Promise<boolean> {
    if (estado.salvando) return false;
    if (!canManageEditais(perfil())) {
      toast("Sem permissão para reativar editais.", "warn");
      return false;
    }
    publicar({ salvando: true });
    loader(true, "Editais", "Reativando o edital…", 70);
    try {
      // A regra baixa só aqui (o modal já a trouxe): fora do pacote de entrada.
      const {
        bloqueioDaReativacao,
        cronogramaDaReativacao,
        editalParaReativar,
        errosDaReativacao,
        etapasComReativacao,
        listaVigenteDoEdital,
        motivoDaReativacao,
        semErros,
      } = await import("../../lib/editais/reativar-edital.ts");
      const cronograma = cronogramaDaReativacao(await lerCronograma(linha.id));
      const bloqueio = bloqueioDaReativacao(cronograma, agora);
      if (bloqueio) {
        toast(bloqueio.texto, "warn");
        return false;
      }
      const dados = { motivo, dataFim, atividade };
      const erros = errosDaReativacao(dados, cronograma.etapas, agora);
      if (!semErros(erros)) {
        toast(Object.values(erros).find(Boolean)!, "warn");
        return false;
      }
      const etapas = etapasComReativacao(cronograma.etapas, dados, agora);
      const edital = editalParaReativar(linha, cronograma, etapas, area, agora);
      const historico = motivoDaReativacao(motivo);
      const analise = analisarCronograma(edital, etapas, historico);
      if (analise.erros.length) {
        toast(analise.erros[0]!, "warn");
        return false;
      }
      const { data, error } = await supabase!.rpc(RPC_SALVAR, {
        p_payload: edital,
        p_cronograma: cronogramaParaSalvar(etapas),
        p_motivo: historico,
        p_numero_errata: null,
      });
      if (error) throw error;
      if (!(data as ConfirmacaoDoBanco)?.ok)
        throw new Error("O Supabase não confirmou a reativação.");
      const avisoDaLista = canImportApprovedList(perfil())
        ? await ativarListaInativa(linha.id, listaVigenteDoEdital)
        : "";
      publicar({ modal: null });
      document.dispatchEvent(
        new CustomEvent(EVENTO_CRONOGRAMA_SALVO, {
          detail: { id: linha.id, data },
        }),
      );
      await aoSalvar();
      const mensagem = `${txt(linha.edital) || "Edital"} reativado: em andamento até ${dataFim.split("-").reverse().join("/")}.${avisoDaLista}`;
      if (avisoDaLista.includes("não foi ativada")) toast(mensagem, "warn");
      else toast(mensagem);
      if (avisoDaLista) void carregarAprovados();
      return true;
    } catch (erro) {
      toast(
        `Erro ao reativar o edital: ${(erro as ErroLido)?.message || erro}`,
        "error",
      );
      return false;
    } finally {
      loader(false);
      publicar({ salvando: false });
    }
  }

  /** O cancelamento do edital (`obter_cancelamento_do_edital`), sem tratar a forma. */
  async function lerCancelamento(id: unknown): Promise<unknown> {
    if (!supabase) throw new Error("Supabase indisponível.");
    await exigirSessao(supabase);
    const { data, error } = await supabase.rpc(RPC_LER_CANCELAMENTO, {
      p_edital: txt(id),
    });
    if (error) throw error;
    return data;
  }

  /*
    Depois de cancelar ou desfazer: o modal fecha, a tabela relê as linhas
    (o status mudou) e o aviso do botão de listas relê as listas vigentes.
  */
  async function depoisDoCancelamento(id: string, mensagem: string) {
    publicar({ modal: null });
    document.dispatchEvent(
      new CustomEvent(EVENTO_CRONOGRAMA_SALVO, { detail: { id } }),
    );
    await aoSalvar();
    void carregarAprovados();
    toast(mensagem);
  }

  /**
   * Cancela o edital (`cancelar_edital`): o banco registra a decisão, põe o
   * status "Cancelado" e retira a lista de aprovados vigente. A validação é a
   * mesma do banco (`errosDoCancelamento`); o banco confere de novo a
   * permissão e a lista.
   */
  async function cancelarEdital({
    id,
    edital,
    dataDecisao,
    motivo,
    documento,
  }: DadosParaCancelarEdital): Promise<boolean> {
    if (estado.salvando) return false;
    if (!canManageEditais(perfil())) {
      toast("Sem permissão para cancelar editais.", "warn");
      return false;
    }
    publicar({ salvando: true });
    loader(true, "Editais", "Cancelando o edital…", 70);
    try {
      const { mensagemDoCancelamento } =
        await import("../../lib/editais/cancelar-edital.ts");
      await exigirSessao(supabase);
      const { data, error } = await supabase!.rpc(RPC_CANCELAR, {
        p_edital: id,
        p_data_decisao: dataDecisao,
        p_motivo: motivo.trim(),
        p_documento: documento.trim() || null,
      });
      if (error) throw error;
      await depoisDoCancelamento(id, mensagemDoCancelamento(edital, data));
      return true;
    } catch (erro) {
      toast(
        `Erro ao cancelar o edital: ${(erro as ErroLido)?.message || erro}`,
        "error",
      );
      return false;
    } finally {
      loader(false);
      publicar({ salvando: false });
    }
  }

  /** Desfaz o cancelamento (`desfazer_cancelamento_edital`), com o motivo. */
  async function desfazerCancelamento({
    id,
    edital,
    motivo,
  }: DadosParaDesfazerCancelamento): Promise<boolean> {
    if (estado.salvando) return false;
    if (!canManageEditais(perfil())) {
      toast("Sem permissão para desfazer o cancelamento.", "warn");
      return false;
    }
    publicar({ salvando: true });
    loader(true, "Editais", "Desfazendo o cancelamento…", 70);
    try {
      const { mensagemDoDesfazer } =
        await import("../../lib/editais/cancelar-edital.ts");
      await exigirSessao(supabase);
      const { data, error } = await supabase!.rpc(RPC_DESFAZER_CANCELAMENTO, {
        p_edital: id,
        p_motivo: motivo.trim(),
      });
      if (error) throw error;
      await depoisDoCancelamento(id, mensagemDoDesfazer(edital, data));
      return true;
    } catch (erro) {
      toast(
        `Erro ao desfazer o cancelamento: ${(erro as ErroLido)?.message || erro}`,
        "error",
      );
      return false;
    } finally {
      loader(false);
      publicar({ salvando: false });
    }
  }

  // ── Modais ─────────────────────────────────────────────────────────────

  function abrir(modal: Omit<ModalDoNucleo, "abertura">) {
    aberturas += 1;
    publicar({ modal: { ...modal, abertura: aberturas }, perfil: perfil() });
  }

  function abrirEdital(id: unknown = "") {
    if (!canManageEditais(perfil())) {
      toast(
        "Seu perfil pode consultar Editais, mas não editar editais.",
        "warn",
      );
      return;
    }
    abrir({ tipo: "edital", id: txt(id) });
  }

  return {
    assinar(ouvinte: () => void) {
      ouvintes.add(ouvinte);
      return () => ouvintes.delete(ouvinte);
    },
    obter: () => estado,
    toast,
    confirmar,
    /* O perfil muda sem aviso do legado: a página relê a cada abertura. */
    sincronizarPerfil: () => publicar({ perfil: perfil() }),
    carregarResumo,
    carregarAprovados,
    editaisParaCopiar,
    filtrarPor: (filtro: string | null | undefined) =>
      publicar({ filtro: filtro || "todos" }),
    abrirEdital,
    abrirLinhaDoTempo: (id: unknown) =>
      abrir({ tipo: "linha-do-tempo", id: txt(id) }),
    /* Reativar edital (Histórico): só quem edita editais, como o formulário. */
    abrirReativacao(id: unknown) {
      if (!canManageEditais(perfil())) {
        toast(
          "Seu perfil pode consultar Editais, mas não reativar editais.",
          "warn",
        );
        return;
      }
      abrir({ tipo: "reativar", id: txt(id) });
    },
    /* Cancelar edital ou desfazer o cancelamento: só quem edita editais. */
    abrirCancelamento(id: unknown) {
      if (!canManageEditais(perfil())) {
        toast(
          "Seu perfil pode consultar Editais, mas não cancelar editais.",
          "warn",
        );
        return;
      }
      abrir({ tipo: "cancelar", id: txt(id) });
    },
    /*
      O cliente das RPCs das Regras do edital (as etapas chamam direto). A
      página abre pela navegação, com o edital e a etapa no endereço
      (src/app/navegacao.ts, `abrirRegrasDoEdital`).
    */
    clienteDasRegras: () => supabase,
    fecharModal: () => estado.modal && publicar({ modal: null }),
    lerCronograma,
    lerUnidadesPorArea,
    lerAnexos,
    lerRetificacao,
    lerQuadroDeVagas,
    salvarQuadroDeVagas,
    listarCargos,
    cadastrarCargo,
    gravarVinculoDoQuadro,
    atualizarVinculosDoQuadro,
    salvarEdital,
    moverEdital,
    reiniciarTreinamento,
    reativarEdital,
    lerListasAprovados,
    lerCancelamento,
    cancelarEdital,
    desfazerCancelamento,
    desligar() {
      assinaturaDoAuth?.data?.subscription?.unsubscribe?.();
      document.removeEventListener(EVENTO_CRONOGRAMA_SALVO, invalidarResumo);
    },
  };
}
