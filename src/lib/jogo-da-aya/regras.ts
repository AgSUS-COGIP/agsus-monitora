/*
  As regras do Arquivo Sem Fim (o jogo escondido da Aya): a sala, a curva de
  dificuldade, os inimigos, o chefe e as bênçãos. Só números e decisões, sem
  canvas nem tempo real: o motor (src/modulos/jogo-da-aya/motor.ts) chama
  estas funções a cada quadro, e os testes as conferem direto.

  A curva: o andar 1 começa calmo (inimigos a 75% da velocidade, a traça cai
  com uma bicada, a Aya tem 4 corações); cada andar soma 7% de velocidade e
  põe mais inimigos (orçamento que cresce mais que linear). Os tipos novos
  entram nos andares
  1 a 4, as levas passam a 2 no andar 3 e a 3 no 7, a elite surge do 6 em
  diante e o chefe volta a cada 5 andares, com mais vida a cada volta.
*/

/** Tamanho interno do quadro (pixel art, escalado pelo CSS). */
export const LARGURA = 320;
export const ALTURA = 180;

/** A sala: o chão útil e a abertura da porta, no alto, no meio. */
export const SALA = Object.freeze({
  x0: 12,
  y0: 16,
  x1: 308,
  y1: 170,
  portaX0: 148,
  portaX1: 172,
});

export type Retangulo = readonly [x: number, y: number, w: number, h: number];

/** Os pilares de cada andar comum (o do chefe é vazio). */
export const PILARES: readonly (readonly Retangulo[])[] = [
  [],
  [
    [88, 62, 16, 16],
    [216, 62, 16, 16],
    [88, 118, 16, 16],
    [216, 118, 16, 16],
  ],
  [[146, 78, 28, 24]],
  [
    [56, 54, 32, 12],
    [232, 54, 32, 12],
    [56, 124, 32, 12],
    [232, 124, 32, 12],
  ],
  [
    [100, 70, 16, 16],
    [204, 70, 16, 16],
    [152, 116, 16, 16],
  ],
  [
    [70, 86, 16, 16],
    [234, 86, 16, 16],
    [152, 52, 16, 16],
  ],
];

export type TipoDeInimigo = "traca" | "clipe" | "carimbo" | "grampo";

export interface FichaDoInimigo {
  /** Quanto custa no orçamento do andar. */
  custo: number;
  vida: number;
  raio: number;
  /** A partir de que andar aparece. */
  desde: number;
}

export const INIMIGOS: Readonly<Record<TipoDeInimigo, FichaDoInimigo>> = {
  traca: { custo: 1, vida: 2, raio: 5, desde: 1 },
  clipe: { custo: 2, vida: 4, raio: 5, desde: 2 },
  carimbo: { custo: 3, vida: 7, raio: 7, desde: 3 },
  grampo: { custo: 3, vida: 4, raio: 6, desde: 4 },
};

const TIPOS = Object.keys(INIMIGOS) as TipoDeInimigo[];

export const ehAndarDeChefe = (andar: number) => andar > 0 && andar % 5 === 0;

/** A velocidade dos inimigos do andar (1 = a de referência; o andar 1 é 0,75). */
export const velocidadeDoAndar = (andar: number) => 0.75 + (andar - 1) * 0.07;

/** O orçamento de inimigos de um andar comum (máximo 36). */
export const orcamentoDoAndar = (andar: number) =>
  Math.min(36, 1 + andar * 2 + Math.floor((andar * andar) / 8));

/** Em quantas levas os inimigos chegam. */
export const levasDoAndar = (andar: number) =>
  andar >= 7 ? 3 : andar >= 3 ? 2 : 1;

/** Chance de cada inimigo nascer elite (do andar 6 em diante; até 45%). */
export const chanceDeElite = (andar: number) =>
  andar > 5 ? Math.min(0.45, (andar - 5) * 0.07) : 0;

export const tiposDoAndar = (andar: number) =>
  TIPOS.filter((tipo) => INIMIGOS[tipo].desde <= andar);

/**
  Os inimigos do andar, já repartidos nas levas. `aleatorio` devolve [0, 1)
  (Math.random no jogo; sequência fixa no teste).
*/
export function montarLevas(
  andar: number,
  aleatorio: () => number = Math.random,
): TipoDeInimigo[][] {
  if (ehAndarDeChefe(andar)) return [];
  const disponiveis = tiposDoAndar(andar);
  const lista: TipoDeInimigo[] = [];
  let resto = orcamentoDoAndar(andar);
  while (resto > 0) {
    const cabem = disponiveis.filter((tipo) => INIMIGOS[tipo].custo <= resto);
    const tipo = cabem[Math.floor(aleatorio() * cabem.length)];
    if (!tipo) break;
    lista.push(tipo);
    resto -= INIMIGOS[tipo].custo;
  }
  const levas: TipoDeInimigo[][] = Array.from(
    { length: levasDoAndar(andar) },
    () => [],
  );
  lista.forEach((tipo, i) => levas[i % levas.length]?.push(tipo));
  return levas;
}

/** A vida de um inimigo: +1 a cada 3 andares; elite tem 70% a mais. */
export function vidaDoInimigo(
  tipo: TipoDeInimigo,
  andar: number,
  elite: boolean,
) {
  const base = INIMIGOS[tipo].vida + Math.floor((andar - 1) / 3);
  return Math.round(base * (elite ? 1.7 : 1));
}

/** A vida do Arquivo-Vivo: 70 na primeira vez, +45 a cada volta. */
export const vidaDoChefe = (andar: number) => 70 + (andar / 5 - 1) * 45;

/** As três fases do chefe, pelos terços da vida. */
export function faseDoChefe(vida: number, maxima: number): 1 | 2 | 3 {
  if (vida > (maxima * 2) / 3) return 1;
  if (vida > maxima / 3) return 2;
  return 3;
}

/** Os atributos da Aya que as bênçãos mudam. */
export interface Atributos {
  dano: number;
  alcance: number;
  penas: number;
  penaFura: boolean;
  dashCorta: boolean;
  recargaDoDash: number;
  velocidade: number;
  reflete: boolean;
  vida: number;
  vidaMaxima: number;
}

export const ATRIBUTOS_INICIAIS: Readonly<Atributos> = Object.freeze({
  dano: 2,
  alcance: 1,
  penas: 1,
  penaFura: false,
  dashCorta: false,
  recargaDoDash: 48,
  velocidade: 1.45,
  reflete: false,
  vida: 4,
  vidaMaxima: 4,
});

export interface Bencao {
  id: string;
  nome: string;
  descricao: string;
  /** Ainda faz diferença (o limite não foi alcançado). */
  cabe: (a: Readonly<Atributos>) => boolean;
  aplicar: (a: Readonly<Atributos>) => Atributos;
}

export const BENCAOS: readonly Bencao[] = [
  {
    id: "aco",
    nome: "Bico de aço",
    descricao: "Bicada causa +1 de dano",
    cabe: (a) => a.dano < 6,
    aplicar: (a) => ({ ...a, dano: a.dano + 1 }),
  },
  {
    id: "larga",
    nome: "Bicada larga",
    descricao: "Alcance da bicada 25% maior",
    cabe: (a) => a.alcance < 1.9,
    aplicar: (a) => ({ ...a, alcance: a.alcance * 1.25 }),
  },
  {
    id: "dupla",
    nome: "Pena dupla",
    descricao: "Atira uma pena a mais",
    cabe: (a) => a.penas < 4,
    aplicar: (a) => ({ ...a, penas: a.penas + 1 }),
  },
  {
    id: "fura",
    nome: "Pena perfurante",
    descricao: "Penas atravessam inimigos",
    cabe: (a) => !a.penaFura,
    aplicar: (a) => ({ ...a, penaFura: true }),
  },
  {
    id: "corta",
    nome: "Dash cortante",
    descricao: "O dash fere quem a Aya atravessa",
    cabe: (a) => !a.dashCorta,
    aplicar: (a) => ({ ...a, dashCorta: true }),
  },
  {
    id: "leve",
    nome: "Asas leves",
    descricao: "Dash recarrega 30% mais rápido",
    cabe: (a) => a.recargaDoDash > 20,
    aplicar: (a) => ({
      ...a,
      recargaDoDash: Math.round(a.recargaDoDash * 0.7),
    }),
  },
  {
    id: "vento",
    nome: "Vento a favor",
    descricao: "Aya 12% mais rápida",
    cabe: (a) => a.velocidade < 2.2,
    aplicar: (a) => ({ ...a, velocidade: a.velocidade * 1.12 }),
  },
  {
    id: "reflexo",
    nome: "Reflexo",
    descricao: "A bicada devolve os tiros, mais fortes",
    cabe: (a) => !a.reflete,
    aplicar: (a) => ({ ...a, reflete: true }),
  },
  {
    id: "coracao",
    nome: "Coração extra",
    descricao: "+1 coração máximo e cura 1",
    cabe: (a) => a.vidaMaxima < 6,
    aplicar: (a) => ({
      ...a,
      vidaMaxima: a.vidaMaxima + 1,
      vida: Math.min(a.vidaMaxima + 1, a.vida + 1),
    }),
  },
  {
    id: "ninho",
    nome: "Ninho",
    descricao: "Recupera 2 corações",
    cabe: (a) => a.vida < a.vidaMaxima,
    aplicar: (a) => ({ ...a, vida: Math.min(a.vidaMaxima, a.vida + 2) }),
  },
];

/** Três bênçãos diferentes que ainda cabem, sorteadas. */
export function sortearBencaos(
  atributos: Readonly<Atributos>,
  aleatorio: () => number = Math.random,
  quantas = 3,
): Bencao[] {
  const cabem = BENCAOS.filter((b) => b.cabe(atributos));
  for (let i = cabem.length - 1; i > 0; i -= 1) {
    const j = Math.floor(aleatorio() * (i + 1));
    const a = cabem[i];
    const b = cabem[j];
    if (a && b) {
      cabem[i] = b;
      cabem[j] = a;
    }
  }
  return cabem.slice(0, quantas);
}

/** Se um círculo cabe no chão da sala (paredes, pilares e a porta aberta). */
export function lugarLivre(
  x: number,
  y: number,
  raio: number,
  pilares: readonly Retangulo[],
  passaPelaPorta = false,
): boolean {
  if (x - raio < SALA.x0 || x + raio > SALA.x1 || y + raio > SALA.y1)
    return false;
  if (y - raio < SALA.y0) {
    const naPorta =
      passaPelaPorta &&
      x - raio >= SALA.portaX0 &&
      x + raio <= SALA.portaX1 &&
      y > -12;
    if (!naPorta) return false;
  }
  for (const [px, py, w, h] of pilares) {
    const nx = Math.max(px, Math.min(x, px + w));
    const ny = Math.max(py, Math.min(y, py + h));
    if ((x - nx) ** 2 + (y - ny) ** 2 < raio * raio) return false;
  }
  return true;
}

/** A Aya passou pela porta aberta (ponto de troca de andar). */
export const saiuPelaPorta = (x: number, y: number) =>
  y < 4 && x > SALA.portaX0 && x < SALA.portaX1;

/** "m:ss" a partir de quadros de 1/60 s. */
export function relogio(quadros: number): string {
  const segundos = Math.floor(quadros / 60);
  return `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, "0")}`;
}
