/*
  O que o Arquivo Sem Fim desenha, só dados: as paletas de cada ambiente, os
  sprites da Aya em pixel art e as cores dos inimigos. São cores do canvas
  (pixel art), não da interface: por isso ficam aqui e não nos tokens.
*/

export type Ambiente = "vagalume" | "poeira" | "brasa" | "neve";

export interface Paleta {
  nome: string;
  chao: readonly [string, string];
  linha: string;
  parede: string;
  topo: string;
  borda: string;
  ambiente: Ambiente;
  /** Quanto a sala é escura fora da luz (0 a 1). */
  escuro: number;
  corDoAmbiente: string;
}

export const PALETAS: readonly Paleta[] = [
  {
    nome: "Corredor da Triagem",
    chao: ["#10302a", "#143831"],
    linha: "#0a211d",
    parede: "#1b453c",
    topo: "#2f7a68",
    borda: "#69bdb1",
    ambiente: "vagalume",
    escuro: 0.62,
    corDoAmbiente: "#c6f26b",
  },
  {
    nome: "Sala dos Documentos",
    chao: ["#1f1936", "#251e42"],
    linha: "#151027",
    parede: "#352b5e",
    topo: "#5a4aa0",
    borda: "#a99cf0",
    ambiente: "poeira",
    escuro: 0.66,
    corDoAmbiente: "#cecbf6",
  },
  {
    nome: "Cartório dos Recursos",
    chao: ["#2a1411", "#321915"],
    linha: "#1a0c0a",
    parede: "#55211a",
    topo: "#8a3a2a",
    borda: "#f0997b",
    ambiente: "brasa",
    escuro: 0.68,
    corDoAmbiente: "#ff8a4a",
  },
  {
    nome: "Galeria das Entrevistas",
    chao: ["#0e1b2b", "#122335"],
    linha: "#09131f",
    parede: "#1c3350",
    topo: "#2f5a8a",
    borda: "#85b7eb",
    ambiente: "neve",
    escuro: 0.64,
    corDoAmbiente: "#e6f1fb",
  },
];

export const PALETA_DO_CHEFE: Paleta = {
  nome: "Cofre do Arquivo-Vivo",
  chao: ["#1e190b", "#262010"],
  linha: "#131006",
  parede: "#463710",
  topo: "#7a5f1c",
  borda: "#fac775",
  ambiente: "poeira",
  escuro: 0.72,
  corDoAmbiente: "#6b5f3a",
};

export const paletaDoAndar = (andar: number, chefe: boolean): Paleta =>
  chefe
    ? PALETA_DO_CHEFE
    : (PALETAS[(andar - 1) % PALETAS.length] ?? PALETA_DO_CHEFE);

/* A Aya, 12×12: B asa escura, b azul, l azul claro, y amarelo do olho e do bico, k pupila, g bico e pés. */
export const AYA: readonly string[] = [
  "......bbb...",
  ".....bllbb..",
  ".....bwykg..",
  ".....bllyggg",
  "....bbbblgg.",
  "...bbBbbbb..",
  "..BbbBBbbb..",
  ".BBbbbbbb...",
  "BBB.bbbbb...",
  "BB...bbb....",
  "B....g..g...",
  "............",
];

export const AYA_ANDANDO: readonly string[] = [
  ...AYA.slice(0, 10),
  "B.....gg....",
  "............",
];

export const AYA_NO_DASH: readonly string[] = [
  "......bbb...",
  ".BB..bllbb..",
  "BBBB.bwykg..",
  ".BBBBbllyggg",
  "..BBbbbblgg.",
  "...bbbbbbb..",
  "..BbbbBbbb..",
  ".BBbbbbbb...",
  "BBB.bbbbb...",
  "BB...bbb....",
  "B...........",
  "............",
];

export const CORES_DA_AYA: Readonly<Record<string, string>> = {
  B: "#1b3a8c",
  b: "#2f6fe0",
  l: "#7cc0ff",
  y: "#ffd75e",
  k: "#0b0c0f",
  g: "#3a3f4a",
  w: "#ffd75e",
};

export const CORACAO: readonly string[] = [
  ".xx.xx.",
  "xxxxxxx",
  "xxxxxxx",
  ".xxxxx.",
  "..xxx..",
  "...x...",
];

/** Os estilhaços de cada inimigo quando cai. */
export const ESTILHACOS: Readonly<Record<string, readonly string[]>> = {
  traca: ["#8a5a2b", "#c9b8a0", "#ffffff"],
  clipe: ["#c7d0dc", "#8a94a6", "#ffffff"],
  carimbo: ["#a32d2d", "#ff5a4a", "#ffd75e"],
  grampo: ["#6b7685", "#ff5a4a", "#ffffff"],
};

export const COR = Object.freeze({
  fundo: "#05070c",
  branco: "#ffffff",
  azul: "#7cc0ff",
  azulEscuro: "#2f6fe0",
  ouro: "#ffd75e",
  brasa: "#ff8a4a",
  vermelho: "#ff5a4a",
  vermelhoVivo: "#ff3b30",
  pupila: "#0b0c0f",
});
