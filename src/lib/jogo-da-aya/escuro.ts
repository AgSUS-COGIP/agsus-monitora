/*
  O Arquivo no Escuro: o modo de suspense do Arquivo Sem Fim. Só números e
  decisões; o motor (src/modulos/jogo-da-aya/motor.ts) desenha e aplica.

  - Um mapa de 3×3 salas ligadas por portas (sempre dá para chegar em todas).
  - Três chaves espalhadas longe do começo; a saída, na sala mais longe,
    só abre com as três.
  - A Aya só enxerga o que a lanterna alcança (um cone para onde olha e um
    pouco em volta). Segurar o foco estreita e alonga a luz e gasta a pilha,
    que volta devagar.
  - O Arquivo-Vivo anda solto: vaga de sala em sala, cada vez mais perto; na
    mesma sala, persegue. Não morre: o foco da lanterna o atordoa e ele foge.
  - O coração da Aya bate mais rápido quanto mais perto ele está (é o aviso:
    nada aparece sem aviso).
*/

import { SALA, lugarLivre } from "./regras.ts";
import type { Retangulo } from "./regras.ts";

export const COLUNAS = 3;
export const LINHAS = 3;
export const SALAS = COLUNAS * LINHAS;
export const CHAVES = 3;

export type Lado = "cima" | "baixo" | "esquerda" | "direita";

export const LADOS: readonly Lado[] = ["cima", "baixo", "esquerda", "direita"];

export const OPOSTO: Readonly<Record<Lado, Lado>> = {
  cima: "baixo",
  baixo: "cima",
  esquerda: "direita",
  direita: "esquerda",
};

export interface Mapa {
  /** As portas de cada sala: o vizinho de cada lado, ou -1 (parede). */
  portas: readonly Readonly<Record<Lado, number>>[];
  inicio: number;
  saida: number;
  /** As salas com chave (sem repetir, nunca a do começo nem a da saída). */
  chaves: readonly number[];
}

/** O vizinho da sala `s` do lado `l` na grade, ou -1 fora dela. */
export function vizinhoNaGrade(s: number, l: Lado): number {
  const c = s % COLUNAS;
  const r = Math.floor(s / COLUNAS);
  if (l === "cima") return r > 0 ? s - COLUNAS : -1;
  if (l === "baixo") return r < LINHAS - 1 ? s + COLUNAS : -1;
  if (l === "esquerda") return c > 0 ? s - 1 : -1;
  return c < COLUNAS - 1 ? s + 1 : -1;
}

/** Distância em portas de `de` até cada sala (-1: sem caminho). */
export function distancias(portas: Mapa["portas"], de: number): number[] {
  const d = Array.from({ length: portas.length }, () => -1);
  d[de] = 0;
  const fila = [de];
  while (fila.length) {
    const s = fila.shift() as number;
    for (const l of LADOS) {
      const v = portas[s]?.[l] ?? -1;
      if (v >= 0 && d[v] === -1) {
        d[v] = (d[s] ?? 0) + 1;
        fila.push(v);
      }
    }
  }
  return d;
}

/** Por qual porta da sala `de` se vai mais rápido até `para` (null: já está). */
export function caminho(
  portas: Mapa["portas"],
  de: number,
  para: number,
): Lado | null {
  if (de === para) return null;
  const d = distancias(portas, para);
  let melhor: Lado | null = null;
  let menor = Infinity;
  for (const l of LADOS) {
    const v = portas[de]?.[l] ?? -1;
    const dist = v >= 0 ? (d[v] ?? -1) : -1;
    if (dist >= 0 && dist < menor) {
      menor = dist;
      melhor = l;
    }
  }
  return melhor;
}

/**
  Gera o mapa: uma árvore que passa por todas as salas (busca em
  profundidade sorteada) e mais duas portas, para haver voltas e fugas.
*/
export function gerarMapa(aleatorio: () => number): Mapa {
  const portas = Array.from({ length: SALAS }, () => ({
    cima: -1,
    baixo: -1,
    esquerda: -1,
    direita: -1,
  }));
  const ligar = (s: number, l: Lado) => {
    const v = vizinhoNaGrade(s, l);
    if (v < 0) return false;
    (portas[s] as Record<Lado, number>)[l] = v;
    (portas[v] as Record<Lado, number>)[OPOSTO[l]] = s;
    return true;
  };
  const inicio = COLUNAS * (LINHAS - 1) + Math.floor(COLUNAS / 2);
  const visto = new Set([inicio]);
  const pilha = [inicio];
  while (pilha.length) {
    const s = pilha[pilha.length - 1] as number;
    const livres = LADOS.filter((l) => {
      const v = vizinhoNaGrade(s, l);
      return v >= 0 && !visto.has(v);
    });
    if (!livres.length) {
      pilha.pop();
      continue;
    }
    const l = livres[Math.floor(aleatorio() * livres.length)] as Lado;
    ligar(s, l);
    const v = vizinhoNaGrade(s, l);
    visto.add(v);
    pilha.push(v);
  }
  for (
    let extra = 0, tentativas = 0;
    extra < 2 && tentativas < 40;
    tentativas += 1
  ) {
    const s = Math.floor(aleatorio() * SALAS);
    const l = LADOS[Math.floor(aleatorio() * 4)] as Lado;
    if (portas[s]?.[l] === -1 && ligar(s, l)) extra += 1;
  }
  const d = distancias(portas, inicio);
  const maisLonge = Math.max(...d);
  const saida = d.indexOf(maisLonge);
  const candidatas = d
    .map((dist, s) => ({ s, dist, r: aleatorio() }))
    .filter((c) => c.s !== inicio && c.s !== saida)
    .sort((a, b) => b.dist - a.dist || a.r - b.r)
    .slice(0, 5);
  const chaves: number[] = [];
  while (chaves.length < CHAVES && candidatas.length) {
    const i = Math.floor(aleatorio() * candidatas.length);
    chaves.push((candidatas.splice(i, 1)[0] as { s: number }).s);
  }
  return { portas, inicio, saida, chaves };
}

/* ---------- a lanterna ---------- */

export const LANTERNA = {
  /** Meia abertura do cone, em radianos, e o alcance, em pixels da sala. */
  aberta: { meiaAbertura: 0.5, alcance: 104 },
  foco: { meiaAbertura: 0.22, alcance: 150 },
  /** A luz fraca em volta da Aya. */
  aura: 26,
} as const;

/** Se o ponto (x, y) está no cone da lanterna. */
export function naLuz(
  origem: { x: number; y: number; fx: number; fy: number },
  x: number,
  y: number,
  foco: boolean,
): boolean {
  const dx = x - origem.x;
  const dy = y - origem.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= LANTERNA.aura) return true;
  const cone = foco ? LANTERNA.foco : LANTERNA.aberta;
  if (dist > cone.alcance) return false;
  const olhar = Math.hypot(origem.fx, origem.fy) || 1;
  const cos = (dx * origem.fx + dy * origem.fy) / (dist * olhar);
  return cos >= Math.cos(cone.meiaAbertura);
}

export const PILHA_CHEIA = 100;
/** O foco gasta a pilha; solto, ela volta devagar. */
export function pilhaDepois(pilha: number, focando: boolean): number {
  return focando
    ? Math.max(0, pilha - 0.5)
    : Math.min(PILHA_CHEIA, pilha + 0.18);
}

/* ---------- o Arquivo-Vivo ---------- */

/** Quadros que ele fica em cada sala antes de passar para a próxima. */
export const PASSAGEM = 260;
/** Quadros de foco seguidos que o atordoam, e quanto tempo dura. */
export const FOCO_QUE_ATORDOA = 40;
export const ATORDOADO = 150;
/** Velocidade de perseguição (a Aya anda a 1,45; o dash escapa). */
export const VELOCIDADE_DO_VIVO = 1.05;

/**
  Para qual sala o Arquivo-Vivo vai quando sai da sala `onde`: na maior
  parte das vezes, uma porta mais perto da Aya; às vezes, qualquer uma (para
  não ser previsível).
*/
export function proximaSalaDoVivo(
  mapa: Mapa,
  onde: number,
  salaDaAya: number,
  aleatorio: () => number,
): number {
  const portas = mapa.portas[onde];
  if (!portas) return onde;
  const abertas = LADOS.map((l) => portas[l]).filter((v) => v >= 0);
  if (!abertas.length) return onde;
  if (aleatorio() < 0.7) {
    const l = caminho(mapa.portas, onde, salaDaAya);
    if (l) return portas[l];
  }
  return abertas[Math.floor(aleatorio() * abertas.length)] ?? onde;
}

/**
  De quantos em quantos quadros bate o coração: calmo longe, acelerado com o
  Arquivo-Vivo a uma porta e disparado na mesma sala (mais perto, mais
  rápido).
*/
export function batidaDoCoracao(
  salasDeDistancia: number,
  pixelsDeDistancia: number,
): number {
  if (salasDeDistancia >= 2) return 0;
  if (salasDeDistancia === 1) return 52;
  return Math.round(18 + Math.min(1, pixelsDeDistancia / 200) * 22);
}

/* ---------- as portas da sala ---------- */

/** A abertura de cada porta: no meio de cada parede. */
export const VAO = {
  x0: SALA.portaX0,
  x1: SALA.portaX1,
  y0: Math.round((SALA.y0 + SALA.y1) / 2) - 12,
  y1: Math.round((SALA.y0 + SALA.y1) / 2) + 12,
} as const;

/** Quanto se anda além da parede para passar à outra sala. */
const ALEM = 10;

/**
  Se a Aya (raio `r`) cabe em (x, y) numa sala com as portas `abertas`:
  as paredes só deixam passar pelo vão de uma porta que existe.
*/
export function livreNoEscuro(
  x: number,
  y: number,
  r: number,
  pilares: readonly Retangulo[],
  abertas: Readonly<Record<Lado, boolean>>,
): boolean {
  const noVaoX = x - r >= VAO.x0 && x + r <= VAO.x1;
  const noVaoY = y - r >= VAO.y0 && y + r <= VAO.y1;
  if (y - r < SALA.y0 && !(abertas.cima && noVaoX)) return false;
  if (y + r > SALA.y1 && !(abertas.baixo && noVaoX)) return false;
  if (x - r < SALA.x0 && !(abertas.esquerda && noVaoY)) return false;
  if (x + r > SALA.x1 && !(abertas.direita && noVaoY)) return false;
  return lugarLivre(
    Math.min(Math.max(x, SALA.x0 + r), SALA.x1 - r),
    Math.min(Math.max(y, SALA.y0 + r), SALA.y1 - r),
    r,
    pilares,
  );
}

/** Por qual porta a Aya saiu (já passou da parede), ou null. */
export function saiuPor(x: number, y: number): Lado | null {
  if (y < SALA.y0 - ALEM) return "cima";
  if (y > SALA.y1 + ALEM) return "baixo";
  if (x < SALA.x0 - ALEM) return "esquerda";
  if (x > SALA.x1 + ALEM) return "direita";
  return null;
}

/** Onde a Aya aparece ao entrar pela porta `lado` da sala nova. */
export function entradaPela(lado: Lado): { x: number; y: number } {
  const meioX = (SALA.portaX0 + SALA.portaX1) / 2;
  const meioY = (VAO.y0 + VAO.y1) / 2;
  if (lado === "cima") return { x: meioX, y: SALA.y0 + 12 };
  if (lado === "baixo") return { x: meioX, y: SALA.y1 - 12 };
  if (lado === "esquerda") return { x: SALA.x0 + 12, y: meioY };
  return { x: SALA.x1 - 12, y: meioY };
}
