import {
  PROGRESSO_VAZIO,
  lerProgresso,
  partidaValida,
  somarPartida,
} from "../../lib/jogo-da-aya/progresso.ts";
import type {
  Partida,
  ProgressoDoJogo,
} from "../../lib/jogo-da-aya/progresso.ts";
import { getSupabaseClient } from "../../lib/sessao/supabaseClient";

/*
  O progresso da pessoa no Arquivo Sem Fim, fora do React. Fica no perfil
  (RPCs `obter_meu_progresso_no_jogo` e `registrar_minha_partida_no_jogo`):
  vale em qualquer computador. Se o banco não responde (sem rede, ou a RPC
  ainda não existe), o progresso fica neste navegador e a tela diz isso.
*/

type Resposta = PromiseLike<{ data: unknown; error: unknown }>;
export type ClienteDoJogo = {
  rpc: {
    (nome: "obter_meu_progresso_no_jogo"): Resposta;
    (
      nome: "registrar_minha_partida_no_jogo",
      argumentos: {
        p_andar: number;
        p_derrotados: number;
        p_chefes_vencidos: number;
      },
    ): Resposta;
  };
};

export type SnapshotDoJogo = Readonly<{
  progresso: ProgressoDoJogo;
  /** Onde ficou: no perfil, só neste navegador, ou ainda lendo. */
  onde: "perfil" | "navegador" | "lendo";
}>;

export const CHAVE_LOCAL = "agsus_monitora_jogo_da_aya";

export function criarEstadoDoJogo({
  cliente = () => getSupabaseClient() as unknown as ClienteDoJogo | null,
  armazenamento = () => globalThis.localStorage,
}: {
  cliente?: () => ClienteDoJogo | null;
  armazenamento?: () => Storage | null | undefined;
} = {}) {
  let estado: SnapshotDoJogo = Object.freeze({
    progresso: { ...PROGRESSO_VAZIO },
    onde: "lendo",
  });
  const ouvintes = new Set<() => void>();
  const mudar = (parte: Partial<SnapshotDoJogo>) => {
    estado = Object.freeze({ ...estado, ...parte });
    ouvintes.forEach((ouvinte) => ouvinte());
  };

  function lerLocal(): ProgressoDoJogo {
    try {
      const texto = armazenamento()?.getItem(CHAVE_LOCAL);
      return texto ? lerProgresso(JSON.parse(texto)) : { ...PROGRESSO_VAZIO };
    } catch {
      return { ...PROGRESSO_VAZIO };
    }
  }

  function guardarLocal(progresso: ProgressoDoJogo) {
    try {
      armazenamento()?.setItem(CHAVE_LOCAL, JSON.stringify(progresso));
    } catch {
      /* Sem localStorage: vale só até fechar o jogo. */
    }
  }

  return {
    obter: () => estado,
    assinar(ouvinte: () => void) {
      ouvintes.add(ouvinte);
      return () => {
        ouvintes.delete(ouvinte);
      };
    },
    async carregar() {
      try {
        const supabase = cliente();
        if (!supabase?.rpc) throw new Error("sem cliente");
        const { data, error } = await supabase.rpc(
          "obter_meu_progresso_no_jogo",
        );
        if (error) throw error;
        mudar({ progresso: lerProgresso(data), onde: "perfil" });
      } catch {
        mudar({ progresso: lerLocal(), onde: "navegador" });
      }
    },
    /** Guarda a partida; a tela já mostra o resultado antes da resposta. */
    async registrar(partida: Partida) {
      if (!partidaValida(partida)) return;
      const somado = somarPartida(estado.progresso, partida);
      const ondeAntes = estado.onde;
      mudar({ progresso: somado });
      if (ondeAntes !== "perfil") {
        guardarLocal(somado);
        return;
      }
      try {
        const supabase = cliente();
        if (!supabase?.rpc) throw new Error("sem cliente");
        const { data, error } = await supabase.rpc(
          "registrar_minha_partida_no_jogo",
          {
            p_andar: partida.andar,
            p_derrotados: partida.derrotados,
            p_chefes_vencidos: partida.chefesVencidos,
          },
        );
        if (error) throw error;
        mudar({ progresso: lerProgresso(data) });
      } catch {
        guardarLocal(somado);
        mudar({ onde: "navegador" });
      }
    },
  };
}

export type EstadoDoJogo = ReturnType<typeof criarEstadoDoJogo>;
