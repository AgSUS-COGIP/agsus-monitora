import type {
  DocumentoOficial,
  LogoDoDocumento,
  MarcaDaPrevia,
} from "../../../lib/classificacao/tipos-dos-documentos.ts";
import type {
  AjustesDoDocumento,
  DocumentoSalvo,
  TipoDoDocumento,
} from "../../../lib/aprovados/documentos/documentos-para-publicacao.ts";
import type { ClienteDosAprovados } from "../tipos-do-estado.ts";
/*
  Os documentos da Lista de aprovados para o SEI e a publicação (lista de
  aprovados e lista de convocados), fora do React: cada saída — Copiar para o
  SEI, DOCX ou PDF — é registrada antes no banco (registrar_documento_aprovados:
  permissão de Editor em Aprovados, área, edital com lista vigente e os
  candidatos dela), e só com o registro confirmado o documento sai. O banco
  diz se o edital é de treinamento: o documento leva a marca "sem valor
  oficial". O documento é o da Classificação (htmlParaSei, textoParaSei,
  paginaDaPrevia, gerarDocxOficial). Criado pelo estado da Lista de aprovados
  (`estado.documentos`). Este arquivo não importa React.

  "Salvar no edital": os ajustes (campos, textos e colunas) ficam na regra de
  classificação do edital, como versão nova (obter_documento_aprovados ao
  abrir ou trocar de edital; salvar_documento_aprovados). Quem pode gerar,
  pode salvar (Editor em Aprovados).
*/
import { canChangeCandidateStatus } from "../../../lib/acessos/access-roles.ts";
import {
  CABECALHO_PADRAO,
  LOGO_DOS_DOCUMENTOS,
} from "../../../lib/base/cabecalho-dos-documentos.ts";
import {
  htmlParaSei,
  paginaDaPrevia,
  textoParaSei,
} from "../../../lib/classificacao/documento-sei.ts";
import { gerarDocxOficial } from "../../../lib/classificacao/documento-docx.ts";
import { MIME_DOCX } from "../../../lib/recursos/documento-da-resposta.ts";
import { nomeDeArquivo } from "../../../lib/aprovados/carta-de-convocacao/carta-de-convocacao-documento.ts";
import { registroDosAprovados } from "../../../lib/aprovados/dados-do-estado-de-aprovados.ts";
import { hojeEmBrasilia } from "../../../lib/aprovados/carta-de-convocacao/carta-de-convocacao.ts";
import {
  lerDocumentoSalvo,
  pedidoParaSalvar,
} from "../../../lib/aprovados/documentos/documentos-para-publicacao.ts";

export type SaidaDoDocumento = "SEI" | "DOCX" | "PDF";

export interface PedidoDoDocumento {
  tipo: TipoDoDocumento;
  editalId: string;
  candidatoIds: readonly string[];
  saida: SaidaDoDocumento;
  /** Monta o documento; `treinamento` vem do registro (edital de treinamento). */
  montar: (treinamento: boolean) => DocumentoOficial;
}

export interface RegistroDoDocumento {
  exportacaoId: string;
  emitidaEm: string;
  treinamento: boolean;
}

export interface OpcoesDoEstadoDosDocumentos {
  supabase?: Pick<ClienteDosAprovados, "rpc"> | null;
  toast?: (mensagem: string, tipo?: string) => void;
  perfil?: () => unknown;
  areaAtual?: () => string;
  baixar?: (arquivo: Blob, nome: string) => unknown;
  imprimir?: (html: string) => unknown;
  copiar?: (conteudo: {
    html: string;
    texto: string;
  }) => string | Promise<string>;
  carregarLogo?: () => LogoDoDocumento | null | Promise<LogoDoDocumento | null>;
  cabecalho?: () => unknown;
  enderecoDoLogo?: string;
  hoje?: () => string;
}

const texto = (valor: unknown) => String(valor ?? "").trim();

/** A mensagem que a tela mostra para cada recusa do banco. */
export function mensagemDoErroDoDocumento(erro: unknown): string {
  const e = registroDosAprovados(erro);
  const codigo = texto(e.code);
  const mensagem = texto(e.message ?? erro);
  if (codigo === "PGRST202")
    return "O documento ainda não está disponível neste banco (falta a função registrar_documento_aprovados).";
  if (codigo === "42501")
    return mensagem || "Sem permissão para gerar este documento.";
  return mensagem || "Não foi possível registrar o documento.";
}

/** A resposta do registro, conferida: sem identificador, nada sai. */
export function registroDoDocumento(valor: unknown): RegistroDoDocumento {
  const r = registroDosAprovados(valor);
  const exportacaoId = texto(r.exportacao_id);
  if (!/^[0-9a-f-]{36}$/i.test(exportacaoId))
    throw new Error(
      "O banco não confirmou o registro do documento. Tente de novo.",
    );
  return {
    exportacaoId,
    emitidaEm: texto(r.emitida_em),
    treinamento: r.treinamento === true,
  };
}

interface SnapshotDosDocumentos {
  acao: { tipo: string; rotulo: string } | null;
  /** Os ajustes salvos do edital aberto (null enquanto carrega ou sem resposta). */
  salvo: {
    editalId: string;
    dados: DocumentoSalvo;
    /** Outra pessoa salvou e a leitura do novo falhou: nada sai até recarregar. */
    desatualizado?: boolean;
  } | null;
}

/** A mensagem de uma recusa ao salvar no edital. */
export function mensagemDoErroAoSalvar(erro: unknown): string {
  const e = registroDosAprovados(erro);
  const codigo = texto(e.code);
  if (codigo === "PGRST202")
    return "Salvar no edital ainda não está disponível neste banco.";
  return texto(e.message ?? erro) || "Não foi possível salvar no edital.";
}

export function criarEstadoDosDocumentos({
  supabase = null,
  toast = (mensagem) => console.info(mensagem),
  perfil = () => null,
  areaAtual = () => "",
  baixar = () => {},
  imprimir = () => {},
  copiar = async () => "",
  carregarLogo = async () => null,
  cabecalho = () => CABECALHO_PADRAO,
  enderecoDoLogo = LOGO_DOS_DOCUMENTOS,
  hoje = () => hojeEmBrasilia(),
}: OpcoesDoEstadoDosDocumentos = {}) {
  let estado: SnapshotDosDocumentos = { acao: null, salvo: null };
  let pedidoDoSalvo = 0;
  const ouvintes = new Set<() => void>();
  const publicar = (mudancas: Partial<SnapshotDosDocumentos>) => {
    estado = { ...estado, ...mudancas };
    for (const ouvinte of ouvintes) ouvinte();
  };

  /* O cabeçalho de Configurações › Marca (ou o padrão) e o logo da AgSUS. */
  function marca(): MarcaDaPrevia & { cabecalho: string } {
    let valor = "";
    try {
      valor = texto(cabecalho());
    } catch {
      valor = "";
    }
    return { cabecalho: valor || CABECALHO_PADRAO, logo: enderecoDoLogo };
  }

  const podeEmitir = () => canChangeCandidateStatus(perfil());

  async function registrar(
    pedido: PedidoDoDocumento,
  ): Promise<RegistroDoDocumento> {
    if (!supabase) throw new Error("Conexão indisponível.");
    const { data, error } = await supabase.rpc(
      "registrar_documento_aprovados",
      {
        p_area: texto(areaAtual()),
        p_edital: pedido.editalId,
        p_conteudo: pedido.tipo,
        p_formato: pedido.saida,
        p_candidatos: [...new Set(pedido.candidatoIds.map(String))],
      },
    );
    if (error) throw new Error(mensagemDoErroDoDocumento(error));
    return registroDoDocumento(data);
  }

  /**
   * Registra e entrega o documento. Devolve o registro, ou null quando não
   * saiu (sem permissão, sem candidato, recusa do banco).
   */
  async function emitir(
    pedido: PedidoDoDocumento,
  ): Promise<RegistroDoDocumento | null> {
    if (!podeEmitir()) {
      toast("Sem permissão para gerar o documento.", "warn");
      return null;
    }
    if (!pedido.candidatoIds.length) {
      toast("Nenhum candidato no documento.", "warn");
      return null;
    }
    if (estado.acao) return null;
    if (
      estado.salvo?.desatualizado &&
      estado.salvo.editalId === pedido.editalId
    ) {
      toast("Recarregue os dados salvos do edital antes de gerar.", "warn");
      return null;
    }
    publicar({
      acao: { tipo: `documento-${pedido.saida}`, rotulo: "Gerando…" },
    });
    try {
      let registro: RegistroDoDocumento;
      try {
        registro = await registrar(pedido);
      } catch (erro) {
        toast(
          `Erro ao registrar o documento: ${erro instanceof Error ? erro.message : texto(erro)}`,
          "error",
        );
        return null;
      }
      const doc = pedido.montar(registro.treinamento);
      if (pedido.saida === "SEI") {
        const resultado = await copiar({
          html: htmlParaSei(doc),
          texto: textoParaSei(doc),
        });
        if (resultado === "html")
          toast(
            "Copiado. No SEI, cole no editor do documento (Ctrl+V).",
            "success",
          );
        else if (resultado === "texto")
          toast(
            "Copiado só como texto: o navegador não liberou a formatação. Use o DOCX.",
            "warn",
          );
        else
          toast(
            "Não foi possível copiar. Libere a área de transferência ou use o DOCX.",
            "error",
          );
      } else if (pedido.saida === "DOCX") {
        const logo = await Promise.resolve()
          .then(() => carregarLogo())
          .catch(() => null);
        baixar(
          new Blob(
            [gerarDocxOficial(doc, { cabecalho: marca().cabecalho, logo })],
            {
              type: MIME_DOCX,
            },
          ),
          `${nomeDeArquivo(doc.nome)}.docx`,
        );
      } else imprimir(paginaDaPrevia(doc, marca()));
      return registro;
    } finally {
      publicar({ acao: null });
    }
  }

  /* Lê os ajustes salvos do edital (ao abrir a janela e ao trocar de edital). */
  async function carregarSalvo(editalId: string) {
    const meu = ++pedidoDoSalvo;
    if (estado.salvo?.editalId !== editalId) publicar({ salvo: null });
    if (!supabase || !editalId) return null;
    const { data, error } = await supabase.rpc("obter_documento_aprovados", {
      p_edital: editalId,
    });
    if (meu !== pedidoDoSalvo) return null;
    if (error) {
      // Sem os salvos, a janela segue com o que tinha (ou com o padrão).
      return null;
    }
    const dados = lerDocumentoSalvo(data);
    publicar({ salvo: { editalId, dados } });
    return dados;
  }

  /* Grava os ajustes de um documento no edital (versão nova da regra). */
  async function salvar(
    tipo: TipoDoDocumento,
    editalId: string,
    ajustes: AjustesDoDocumento,
  ): Promise<boolean> {
    if (!podeEmitir()) {
      toast("Sem permissão para salvar no edital.", "warn");
      return false;
    }
    const salvo = estado.salvo?.editalId === editalId ? estado.salvo : null;
    if (!supabase || !salvo || estado.acao) return false;
    publicar({ acao: { tipo: "salvar-documento", rotulo: "Salvando…" } });
    try {
      const { data, error } = await supabase.rpc("salvar_documento_aprovados", {
        p_edital: editalId,
        ...pedidoParaSalvar(tipo, ajustes),
        p_versao_atual: salvo.dados.versao,
      });
      if (error) {
        if (texto(registroDosAprovados(error).code) !== "PT409") {
          toast(
            `Erro ao salvar no edital: ${mensagemDoErroAoSalvar(error)}`,
            "error",
          );
          return false;
        }
        // Enquanto o novo não chega, a ação segue aberta: nada sai do antigo.
        if (estado.salvo?.editalId !== editalId) return false;
        const novo = await carregarSalvo(editalId);
        if (estado.salvo?.editalId !== editalId) return false;
        if (novo)
          toast(
            "Não salvou: outra pessoa mudou a regra do edital. As mudanças dela entraram na janela, junto com as suas. Confira e salve de novo.",
            "warn",
          );
        else {
          publicar({ salvo: { ...estado.salvo, desatualizado: true } });
          toast(
            "Não salvou: outra pessoa mudou a regra do edital, e não foi possível ler a versão nova.",
            "error",
          );
        }
        return false;
      }
      // Trocou de edital enquanto salvava: o salvo na tela já é o do outro.
      if (estado.salvo?.editalId === editalId) {
        pedidoDoSalvo++;
        publicar({ salvo: { editalId, dados: lerDocumentoSalvo(data) } });
      }
      toast("Salvo no edital.", "success");
      return true;
    } finally {
      publicar({ acao: null });
    }
  }

  return {
    assinar(ouvinte: () => void) {
      ouvintes.add(ouvinte);
      return () => {
        ouvintes.delete(ouvinte);
      };
    },
    obter: () => estado,
    podeEmitir,
    marca,
    hoje,
    emitir,
    carregarSalvo,
    salvar,
  };
}

export type EstadoDosDocumentos = ReturnType<typeof criarEstadoDosDocumentos>;
