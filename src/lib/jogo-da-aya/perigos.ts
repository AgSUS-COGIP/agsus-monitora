/*
  O que cada ambiente do Arquivo Sem Fim tem de próprio, e o segredo dos
  andares. Só números e decisões; o motor (src/modulos/jogo-da-aya/motor.ts)
  desenha e aplica.

  - Corredor da Triagem: nada (é onde se aprende).
  - Sala dos Documentos: rajadas de vento de lado, com aviso de 1 s.
  - Cartório dos Recursos: brasas no chão que acendem (aviso) e queimam.
  - Galeria das Entrevistas: chão de gelo, a Aya escorrega.
  - Segredo: do andar 2 em diante, metade dos andares com pilares esconde
    uma gaveta num deles; três bicadas abrem e sai um coração.
*/
import type { Atributos } from "./regras.ts";

export type Perigo = "nenhum" | "vento" | "brasas" | "gelo";

const PERIGOS: readonly Perigo[] = ["nenhum", "vento", "brasas", "gelo"];

/** O perigo do andar (gira com o ambiente; o andar do chefe não tem). */
export const perigoDoAndar = (andar: number, deChefe: boolean): Perigo =>
  deChefe ? "nenhum" : (PERIGOS[(andar - 1) % PERIGOS.length] ?? "nenhum");

/* ---------- vento ---------- */

export const CICLO_DO_VENTO = 420;
const AVISO_DO_VENTO = 300;
const SOPRO_DO_VENTO = 360;
/** Quanto o vento empurra por quadro: a Aya (anda a 1,45) consegue vencer. */
export const FORCA_DO_VENTO = { aya: 0.55, inimigo: 0.3 } as const;

/** A fase do vento no quadro `t` do andar e o lado para onde sopra. */
export function vento(t: number): {
  fase: "calmo" | "aviso" | "sopra";
  direcao: 1 | -1;
} {
  const noCiclo = t % CICLO_DO_VENTO;
  const direcao = Math.floor(t / CICLO_DO_VENTO) % 2 ? -1 : 1;
  if (noCiclo >= SOPRO_DO_VENTO) return { fase: "sopra", direcao };
  if (noCiclo >= AVISO_DO_VENTO) return { fase: "aviso", direcao };
  return { fase: "calmo", direcao };
}

/* ---------- brasas ---------- */

export const RAIO_DA_BRASA = 10;
/** De quanto em quanto tempo acendem brasas novas. */
export const INTERVALO_DAS_BRASAS = 160;
const AVISO_DA_BRASA = 70;
const FIM_DA_BRASA = 120;

/** A fase de uma brasa pela idade (em quadros); null quando já apagou. */
export function faseDaBrasa(idade: number): "aviso" | "queima" | null {
  if (idade < AVISO_DA_BRASA) return "aviso";
  if (idade < FIM_DA_BRASA) return "queima";
  return null;
}

/** Quantas brasas acendem de cada vez (uma delas sempre perto da Aya). */
export const brasasPorVez = (andar: number) =>
  Math.min(5, 2 + Math.floor(andar / 8));

/* ---------- gelo ---------- */

/** Quanto a Aya responde ao direcional por quadro (o gelo escorrega). */
export const aderencia = (perigo: Perigo) => (perigo === "gelo" ? 0.07 : 0.35);

/* ---------- segredo ---------- */

export const GOLPES_DA_GAVETA = 3;

/**
  Em qual pilar fica a gaveta secreta do andar, ou -1. `aleatorio` devolve
  [0, 1) (Math.random no jogo; sequência fixa no teste).
*/
export function gavetaSecreta(
  andar: number,
  deChefe: boolean,
  pilares: number,
  aleatorio: () => number,
): number {
  if (andar < 2 || deChefe || pilares < 1) return -1;
  if (aleatorio() >= 0.5) return -1;
  return Math.min(pilares - 1, Math.floor(aleatorio() * pilares));
}

/**
  O que a gaveta dá: cura 1 coração; com a vida cheia, +1 coração máximo
  (até 6); com tudo cheio, nada muda.
*/
export function recompensaDaGaveta(a: Readonly<Atributos>): {
  atributos: Atributos;
  tipo: "cura" | "coracao" | "nada";
} {
  if (a.vida < a.vidaMaxima)
    return { atributos: { ...a, vida: a.vida + 1 }, tipo: "cura" };
  if (a.vidaMaxima < 6)
    return {
      atributos: { ...a, vidaMaxima: a.vidaMaxima + 1, vida: a.vida + 1 },
      tipo: "coracao",
    };
  return { atributos: { ...a }, tipo: "nada" };
}

/** A frase do título do andar sobre o perigo dele. */
export const AVISO_DO_PERIGO: Readonly<Record<Perigo, string>> = {
  nenhum: "",
  vento: "Cuidado: rajadas de vento",
  brasas: "Cuidado: brasas no chão",
  gelo: "Cuidado: chão de gelo",
};
