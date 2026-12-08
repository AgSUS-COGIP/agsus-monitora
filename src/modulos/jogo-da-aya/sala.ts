import { SALA } from "../../lib/jogo-da-aya/regras.ts";
import type { Retangulo } from "../../lib/jogo-da-aya/regras.ts";
import type { Paleta } from "./desenhos.ts";
import { VAO } from "../../lib/jogo-da-aya/escuro.ts";
import type { Lado } from "../../lib/jogo-da-aya/escuro.ts";

/*
  A sala do Arquivo Sem Fim: piso de ladrilhos com
  relevo, papéis caídos, parede do fundo com estantes de pastas coloridas,
  paredes com tampo claro, a borda da frente cortada com a plaquinha do andar
  e os pilares como arquivos de aço com gavetas. A luz vem de cima e de trás
  à esquerda: sombra para a frente e para a direita, e um escuro suave
  (oclusão) onde o piso encontra a parede.

  Desenha em coordenadas da sala (320×180); quem chama põe a escala.
*/

type Contexto = CanvasRenderingContext2D;

export const TORCHAS = [56, 264] as const;

/** Quanto o pilar sobe acima da sua base (a parte que cobre quem está atrás). */
export const ALTURA_DO_PILAR = 9;

/* As lombadas das pastas nas estantes (cores de papelaria). */
const PASTAS = [
  "#d9c9a3",
  "#c25a3c",
  "#3f6f9a",
  "#c9a227",
  "#5d8a4e",
  "#8a5aa8",
  "#e8e2d0",
] as const;

/* Sorteio fixo por andar: a sala é a mesma sempre que se desenha. */
function sorteio(semente: number) {
  let s = semente;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function degrade(
  c: Contexto,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  paradas: readonly (readonly [number, string])[],
) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  for (const [p, cor] of paradas) g.addColorStop(p, cor);
  return g;
}

function piso(c: Contexto, paleta: Paleta, r: () => number) {
  const { x0, y0, x1, y1 } = SALA;
  for (let y = y0; y < y1; y += 16)
    for (let x = x0; x < x1; x += 16) {
      const w = Math.min(16, x1 - x);
      const h = Math.min(16, y1 - y);
      c.fillStyle = paleta.chao[((x >> 4) + (y >> 4)) % 2] ?? paleta.chao[0];
      c.fillRect(x, y, w, h);
      /* cada ladrilho um pouco diferente, como peça pintada à mão */
      c.fillStyle = r() < 0.5 ? "rgba(255,255,255,.025)" : "rgba(0,0,0,.06)";
      c.fillRect(x, y, w, h);
      /* relevo: luz no alto e à esquerda, sombra embaixo e à direita */
      c.fillStyle = "rgba(255,255,255,.11)";
      c.fillRect(x + 0.5, y + 0.5, w - 1, 0.5);
      c.fillRect(x + 0.5, y + 0.5, 0.5, h - 1);
      c.fillStyle = "rgba(0,0,0,.3)";
      c.fillRect(x + 0.5, y + h - 1, w - 1, 0.5);
      c.fillRect(x + w - 1, y + 0.5, 0.5, h - 1);
      c.fillStyle = paleta.linha;
      c.fillRect(x, y, w, 0.5);
      c.fillRect(x, y, 0.5, h);
    }
  /* a poça de luz do meio da sala */
  const luz = c.createRadialGradient(160, 96, 10, 160, 96, 170);
  luz.addColorStop(0, "rgba(255,236,200,.16)");
  luz.addColorStop(1, "rgba(255,236,200,0)");
  c.fillStyle = luz;
  c.fillRect(x0, y0, x1 - x0, y1 - y0);
}

/* Folhas soltas no chão, cada uma com a sua sombra e a dobra. */
function papeis(c: Contexto, r: () => number) {
  const { x0, y0, x1, y1 } = SALA;
  for (let i = 0; i < 9; i += 1) {
    const x = x0 + 10 + r() * (x1 - x0 - 20);
    const y = y0 + 14 + r() * (y1 - y0 - 24);
    c.save();
    c.translate(x, y);
    c.rotate((r() - 0.5) * 1.2);
    c.fillStyle = "rgba(0,0,0,.28)";
    c.fillRect(-2.5, -1.5, 6, 4.5);
    c.fillStyle = "#e9e3d2";
    c.fillRect(-3, -2, 6, 4.5);
    c.fillStyle = "rgba(60,50,30,.35)";
    c.fillRect(-2, -1, 4, 0.4);
    c.fillRect(-2, 0.2, 3, 0.4);
    c.fillRect(-2, 1.4, 3.5, 0.4);
    c.fillStyle = "#cfc6ae";
    c.fillRect(2, -2, 1, 1);
    c.restore();
  }
}

/* A parede do fundo: estantes com pastas, tábuas claras e o tampo. */
function paredeDoFundo(c: Contexto, paleta: Paleta, r: () => number) {
  const { x0, y0, x1, portaX0, portaX1 } = SALA;
  c.fillStyle = degrade(c, 0, 0, 0, y0, [
    [0, paleta.topo],
    [0.2, paleta.parede],
    [1, paleta.parede],
  ]);
  c.fillRect(0, 0, 320, y0);
  const livre = (x: number) =>
    x > portaX0 - 3 && x < portaX1 + 3
      ? false
      : !TORCHAS.some((tx) => Math.abs(x - tx) < 7);
  for (const [topo, base] of [
    [2.5, 8.5],
    [9.5, 15],
  ] as const) {
    c.fillStyle = "rgba(0,0,0,.35)";
    c.fillRect(x0 - 2, topo, x1 - x0 + 4, base - topo);
    let x = x0;
    while (x < x1) {
      const w = 1.5 + Math.floor(r() * 3) * 0.75;
      if (livre(x) && livre(x + w)) {
        const alta = base - topo - 0.5 - r() * 1.6;
        const cor = PASTAS[Math.floor(r() * PASTAS.length)] ?? PASTAS[0];
        c.fillStyle = cor;
        c.fillRect(x, base - alta, w - 0.25, alta);
        c.fillStyle = "rgba(255,255,255,.22)";
        c.fillRect(x, base - alta, 0.4, alta);
        c.fillStyle = "rgba(0,0,0,.25)";
        c.fillRect(x + w - 0.75, base - alta, 0.5, alta);
        if (r() < 0.35) {
          c.fillStyle = "rgba(255,255,255,.55)";
          c.fillRect(x + 0.3, base - alta * 0.55, w - 0.85, 0.8);
        }
      }
      x += w;
    }
    /* a tábua da prateleira */
    c.fillStyle = paleta.topo;
    c.fillRect(x0 - 2, base, x1 - x0 + 4, 0.75);
    c.fillStyle = "rgba(255,255,255,.18)";
    c.fillRect(x0 - 2, base, x1 - x0 + 4, 0.25);
  }
  c.fillStyle = degrade(c, 0, 0, 0, 2, [
    [0, "rgba(255,255,255,.25)"],
    [1, "rgba(255,255,255,0)"],
  ]);
  c.fillRect(0, 0, 320, 2);
}

/* As paredes dos lados e a borda da frente. */
function bordas(c: Contexto, paleta: Paleta, andar: number, chefe: boolean) {
  const { x0, y0, x1, y1 } = SALA;
  c.fillStyle = degrade(c, 0, 0, x0, 0, [
    [0, paleta.parede],
    [0.55, paleta.topo],
    [1, paleta.parede],
  ]);
  c.fillRect(0, y0, x0, y1 - y0);
  c.fillStyle = degrade(c, x1, 0, 320, 0, [
    [0, paleta.parede],
    [0.45, paleta.topo],
    [1, paleta.parede],
  ]);
  c.fillRect(x1, y0, 320 - x1, y1 - y0);
  /* tampo da frente e a face cortada */
  c.fillStyle = paleta.topo;
  c.fillRect(0, y1, 320, 3);
  c.fillStyle = "rgba(255,255,255,.2)";
  c.fillRect(0, y1, 320, 0.5);
  c.fillStyle = degrade(c, 0, y1 + 3, 0, 180, [
    [0, paleta.parede],
    [1, "#05070c"],
  ]);
  c.fillRect(0, y1 + 3, 320, 180 - y1 - 3);
  if (!chefe) {
    /* a plaquinha do andar, como as de museu */
    c.fillStyle = "rgba(0,0,0,.4)";
    c.fillRect(141, y1 + 4.5, 40, 5.5);
    c.fillStyle = "#c9a85a";
    c.fillRect(140, y1 + 4, 40, 5.5);
    c.fillStyle = "#e9d28e";
    c.fillRect(140, y1 + 4, 40, 0.5);
    c.fillStyle = "#2a2108";
    c.font = "bold 4px sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(`ANDAR ${andar}`, 160, y1 + 6.9);
  }
  /* oclusão: escurece o piso onde encosta na parede */
  c.fillStyle = degrade(c, 0, y0, 0, y0 + 12, [
    [0, "rgba(0,0,0,.55)"],
    [1, "rgba(0,0,0,0)"],
  ]);
  c.fillRect(x0, y0, x1 - x0, 12);
  c.fillStyle = degrade(c, x0, 0, x0 + 9, 0, [
    [0, "rgba(0,0,0,.45)"],
    [1, "rgba(0,0,0,0)"],
  ]);
  c.fillRect(x0, y0, 9, y1 - y0);
  c.fillStyle = degrade(c, x1, 0, x1 - 9, 0, [
    [0, "rgba(0,0,0,.35)"],
    [1, "rgba(0,0,0,0)"],
  ]);
  c.fillRect(x1 - 9, y0, 9, y1 - y0);
  c.fillStyle = degrade(c, 0, y1, 0, y1 - 6, [
    [0, "rgba(0,0,0,.3)"],
    [1, "rgba(0,0,0,0)"],
  ]);
  c.fillRect(x0, y1 - 6, x1 - x0, 6);
}

/* A sombra que cada pilar joga no chão, para a frente e para a direita. */
function sombrasDosPilares(c: Contexto, pilares: readonly Retangulo[]) {
  for (const [x, y, w, h] of pilares) {
    c.fillStyle = "rgba(0,0,0,.18)";
    c.fillRect(x - 1.5, y - 1, w + 7, h + 6);
    c.fillStyle = "rgba(0,0,0,.25)";
    c.fillRect(x, y, w + 4.5, h + 3.5);
    c.fillStyle = "rgba(0,0,0,.2)";
    c.fillRect(x + 1, y + 1, w + 2.5, h + 1.5);
  }
}

/*
  As portas do modo no escuro: um vão escuro no meio de cada parede que tem
  porta, com o batente na cor da borda (a plaquinha do andar não entra).
*/
function vaos(
  c: Contexto,
  paleta: Paleta,
  portas: Readonly<Record<Lado, boolean>>,
) {
  const { x0, y0, x1, y1 } = SALA;
  const vao = (
    x: number,
    y: number,
    w: number,
    h: number,
    deitado: boolean,
  ) => {
    c.fillStyle = "#05070c";
    c.fillRect(x, y, w, h);
    c.fillStyle = paleta.borda;
    if (deitado) {
      c.fillRect(x - 1, y, 1, h);
      c.fillRect(x + w, y, 1, h);
    } else {
      c.fillRect(x, y - 1, w, 1);
      c.fillRect(x, y + h, w, 1);
    }
  };
  const w = VAO.x1 - VAO.x0;
  const h = VAO.y1 - VAO.y0;
  if (portas.cima) vao(VAO.x0, 0, w, y0, true);
  if (portas.baixo) vao(VAO.x0, y1, w, 180 - y1, true);
  if (portas.esquerda) vao(0, VAO.y0, x0, h, false);
  if (portas.direita) vao(x1, VAO.y0, 320 - x1, h, false);
}

/**
 * A sala inteira de um andar, sem os pilares (que entram na ordem de
 * profundidade). Com `portas` (o modo no escuro), abre os vãos das portas.
 */
export function desenharSala(
  c: Contexto,
  paleta: Paleta,
  pilares: readonly Retangulo[],
  andar: number,
  chefe: boolean,
  portas?: Readonly<Record<Lado, boolean>>,
) {
  const r = sorteio(andar * 97 + 13);
  c.fillStyle = "#05070c";
  c.fillRect(0, 0, 320, 180);
  piso(c, paleta, r);
  papeis(c, r);
  sombrasDosPilares(c, pilares);
  paredeDoFundo(c, paleta, r);
  bordas(c, paleta, andar, chefe || Boolean(portas));
  if (portas) vaos(c, paleta, portas);
}

/**
 * Um pilar como arquivo de aço: tampo claro (a base subida de
 * ALTURA_DO_PILAR) e a frente com gavetas e puxadores. Entra na ordem de
 * profundidade pela linha de baixo (`y + h`).
 */
export function desenharPilar(c: Contexto, pilar: Retangulo, paleta: Paleta) {
  const [x, y, w, h] = pilar;
  const a = ALTURA_DO_PILAR;
  const frente = y + h - a;
  /* tampo */
  c.fillStyle = degrade(c, x, y - a, x + w, y + h - a, [
    [0, paleta.borda],
    [0.35, paleta.topo],
    [1, paleta.topo],
  ]);
  c.fillRect(x, y - a, w, h);
  c.fillStyle = "rgba(255,255,255,.35)";
  c.fillRect(x, y - a, w, 0.5);
  c.fillRect(x, y - a, 0.5, h);
  c.fillStyle = "rgba(0,0,0,.2)";
  c.fillRect(x + w - 0.5, y - a, 0.5, h);
  /* frente, mais escura, com as gavetas */
  c.fillStyle = degrade(c, 0, frente, 0, y + h, [
    [0, paleta.parede],
    [1, "#0b0d14"],
  ]);
  c.fillRect(x, frente, w, a);
  c.fillStyle = "rgba(0,0,0,.35)";
  c.fillRect(x, frente, w, 0.5);
  const gavetas = w >= 24 ? 3 : 2;
  const largura = (w - 2) / gavetas;
  for (let k = 0; k < gavetas; k += 1) {
    const gx = x + 1 + k * largura;
    c.fillStyle = "rgba(255,255,255,.12)";
    c.fillRect(gx + 0.25, frente + 1, largura - 0.5, a - 2.25);
    c.fillStyle = "rgba(0,0,0,.3)";
    c.fillRect(gx + 0.25, frente + a - 1.5, largura - 0.5, 0.4);
    c.fillStyle = "#c9a85a";
    c.fillRect(gx + largura / 2 - 1, frente + 2.4, 2, 0.8);
    c.fillStyle = "#f4e2a6";
    c.fillRect(gx + largura / 2 - 1, frente + 2.4, 2, 0.3);
  }
}
