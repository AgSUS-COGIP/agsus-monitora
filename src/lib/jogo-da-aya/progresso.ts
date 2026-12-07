/*
  O progresso de cada pessoa no Arquivo Sem Fim, guardado no perfil (RPCs
  `obter_meu_progresso_no_jogo` e `registrar_minha_partida_no_jogo`). Aqui só
  a leitura da resposta e a conta de uma partida, iguais às do banco, para a
  tela mostrar o resultado na hora e para quando a RPC não responde (aí o
  progresso fica só neste navegador).
*/

export interface ProgressoDoJogo {
  melhorAndar: number;
  partidas: number;
  derrotados: number;
  chefesVencidos: number;
}

export interface Partida {
  /** O andar em que a Aya caiu. */
  andar: number;
  derrotados: number;
  chefesVencidos: number;
}

export const PROGRESSO_VAZIO: Readonly<ProgressoDoJogo> = Object.freeze({
  melhorAndar: 0,
  partidas: 0,
  derrotados: 0,
  chefesVencidos: 0,
});

function inteiro(valor: unknown, maximo: number): number {
  const n = typeof valor === "string" ? Number(valor) : valor;
  if (typeof n !== "number" || !Number.isFinite(n)) return 0;
  return Math.min(maximo, Math.max(0, Math.trunc(n)));
}

/** Lê a resposta da RPC (ou o que estava guardado); o que não serve vira 0. */
export function lerProgresso(dado: unknown): ProgressoDoJogo {
  const linha = Array.isArray(dado) ? dado[0] : dado;
  if (!linha || typeof linha !== "object") return { ...PROGRESSO_VAZIO };
  const o = linha as Record<string, unknown>;
  return {
    melhorAndar: inteiro(o.melhor_andar ?? o.melhorAndar, 999),
    partidas: inteiro(o.partidas, 1_000_000),
    derrotados: inteiro(o.derrotados, 100_000_000),
    chefesVencidos: inteiro(o.chefes_vencidos ?? o.chefesVencidos, 1_000_000),
  };
}

/** Os limites de uma partida, os mesmos que o banco confere. */
export function partidaValida(p: Partida): boolean {
  return (
    Number.isInteger(p.andar) &&
    p.andar >= 1 &&
    p.andar <= 999 &&
    Number.isInteger(p.derrotados) &&
    p.derrotados >= 0 &&
    p.derrotados <= 100_000 &&
    Number.isInteger(p.chefesVencidos) &&
    p.chefesVencidos >= 0 &&
    p.chefesVencidos <= 200
  );
}

/** O progresso depois de mais uma partida. */
export function somarPartida(
  progresso: Readonly<ProgressoDoJogo>,
  partida: Partida,
): ProgressoDoJogo {
  if (!partidaValida(partida)) return { ...progresso };
  return {
    melhorAndar: Math.max(progresso.melhorAndar, partida.andar),
    partidas: progresso.partidas + 1,
    derrotados: progresso.derrotados + partida.derrotados,
    chefesVencidos: progresso.chefesVencidos + partida.chefesVencidos,
  };
}
