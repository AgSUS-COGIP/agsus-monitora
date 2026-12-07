/*
  As leituras da Visão geral que guardam a última resposta (01/12/2026), fora do
  pacote de entrada (estado.ts as importa sob demanda; orçamento de bundle).

  - O acompanhamento (`listar_acompanhamento_da_visao_geral_se_mudou`): a cópia
    no navegador dá a versão para a primeira leitura depois de recarregar a
    página, que recebe só `inalterado` quando nada mudou.
  - Os cargos das vagas reabertas (`listar_vagas_por_cargo_da_visao_geral_se_mudou`,
    migration 20261201160000): leitura por versão, com a cópia. ~1,4 MB na
    Saúde Indígena, 1,2 a 2 s por abertura, viram só `inalterado`. Banco sem a
    RPC nova (PGRST202): a de sempre.

  As cópias são as de src/app/copias-por-versao.ts (de um usuário só, por
  48 h); sem cliente com sessão (testes), fica só a memória.
*/
import {
  criarLeituraPorVersao,
  type ChamadaDeRpc,
  type CopiasPorChave,
  type LeituraPorVersao,
} from "../../lib/avaliacao-documental/leitura-por-versao.ts";
import { versaoDoPacote } from "../../lib/carga/versao-do-pacote";
import { assinaturaDoTexto } from "../../lib/sessao/copia-da-sessao.ts";
import { criarCopiasPorVersao } from "../../app/copias-por-versao.ts";

export const RPC_ACOMPANHAMENTO_GUARDADO =
  "listar_acompanhamento_da_visao_geral_se_mudou";
export const RPC_CARGOS = "listar_vagas_por_cargo_da_visao_geral";
export const RPC_CARGOS_SE_MUDOU =
  "listar_vagas_por_cargo_da_visao_geral_se_mudou";

/* A leitura por versão dos cargos de cada área (o último pacote fica na memória dela). */
const leiturasDosCargos = new Map<string, LeituraPorVersao>();

/** Troca de usuário: nada da memória de quem saiu passa adiante (as cópias têm dono). */
export function esquecerLeiturasGuardadas() {
  leiturasDosCargos.clear();
}

export interface LeiturasGuardadas {
  /** A cópia do acompanhamento da área (com versão), ou null. */
  acompanhamentoGuardado(area: string): Promise<unknown>;
  guardarAcompanhamento(area: string, pacote: unknown): void;
  /** Os cargos dos editais pedidos (a chave da cópia é a área e os editais, em ordem). */
  lerCargos(area: string, editais: readonly string[]): Promise<unknown>;
  /** Os últimos cargos guardados desses editais, sem ir à rede (ou null). */
  cargosGuardados(area: string, editais: readonly string[]): Promise<unknown>;
}

function leituraDosCargos(area: string, copias: CopiasPorChave | null) {
  let leitura = leiturasDosCargos.get(area);
  if (!leitura) {
    leitura = criarLeituraPorVersao({
      nova: RPC_CARGOS_SE_MUDOU,
      antiga: RPC_CARGOS,
      copias,
    });
    leiturasDosCargos.set(area, leitura);
  }
  return leitura;
}

const chaveDosCargos = (area: string, pedidos: readonly string[]) =>
  `${area}:${pedidos.length}:${assinaturaDoTexto([...pedidos].sort().join(","))}`;

export function ligarLeiturasGuardadas(
  supabase: unknown,
  chamar: ChamadaDeRpc,
): LeiturasGuardadas {
  const copiasDoAcompanhamento = criarCopiasPorVersao(
    supabase,
    RPC_ACOMPANHAMENTO_GUARDADO,
    // O acompanhamento não traz schema_version.
    { esquemaQuandoFalta: 1 },
  );
  const copiasDosCargos = criarCopiasPorVersao(supabase, RPC_CARGOS_SE_MUDOU);
  return {
    async acompanhamentoGuardado(area) {
      if (!copiasDoAcompanhamento) return null;
      try {
        const copia = await copiasDoAcompanhamento.ler(area);
        return versaoDoPacote(copia) ? copia : null;
      } catch {
        return null;
      }
    },
    guardarAcompanhamento(area, pacote) {
      if (copiasDoAcompanhamento && versaoDoPacote(pacote))
        void copiasDoAcompanhamento.guardar(area, pacote).catch(() => null);
    },
    lerCargos(area, editais) {
      const pedidos = editais.slice(0, 1000);
      return leituraDosCargos(area, copiasDosCargos).ler(
        chamar,
        { p_area: area, p_editais: pedidos },
        chaveDosCargos(area, pedidos),
      );
    },
    async cargosGuardados(area, editais) {
      try {
        return await leituraDosCargos(area, copiasDosCargos).guardado(
          chaveDosCargos(area, editais.slice(0, 1000)),
        );
      } catch {
        return null;
      }
    },
  };
}
