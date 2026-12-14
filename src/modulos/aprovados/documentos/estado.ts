import type {
  DocumentoOficial,
  LogoDoDocumento,
  MarcaDaPrevia,
} from "../../../lib/classificacao/tipos-dos-documentos.ts";
import type { TipoDoDocumento } from "../../../lib/aprovados/documentos/documentos-para-publicacao.ts";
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
  let estado: SnapshotDosDocumentos = { acao: null };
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
  };
}

export type EstadoDosDocumentos = ReturnType<typeof criarEstadoDosDocumentos>;
