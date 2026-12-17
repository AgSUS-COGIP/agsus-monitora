import {
  ALTURA,
  ATRIBUTOS_INICIAIS,
  INIMIGOS,
  LARGURA,
  PILARES,
  SALA,
  chanceDeElite,
  ehAndarDeChefe,
  faseDoChefe,
  lugarLivre,
  montarLevas,
  relogio,
  saiuPelaPorta,
  sortearBencaos,
  velocidadeDoAndar,
  vidaDoChefe,
  vidaDoInimigo,
} from "../../lib/jogo-da-aya/regras.ts";
import type {
  Atributos,
  Bencao,
  Retangulo,
  TipoDeInimigo,
} from "../../lib/jogo-da-aya/regras.ts";
import type { Partida } from "../../lib/jogo-da-aya/progresso.ts";
import {
  AVISO_DO_PERIGO,
  CICLO_DO_VENTO,
  FORCA_DO_VENTO,
  GOLPES_DA_GAVETA,
  INTERVALO_DAS_BRASAS,
  RAIO_DA_BRASA,
  aderencia,
  brasasPorVez,
  faseDaBrasa,
  gavetaSecreta,
  perigoDoAndar,
  recompensaDaGaveta,
  vento,
} from "../../lib/jogo-da-aya/perigos.ts";
import type { Perigo } from "../../lib/jogo-da-aya/perigos.ts";
import { temaDoAndar } from "../../lib/jogo-da-aya/musica.ts";
import {
  ATORDOADO,
  CHAVES,
  FOCO_QUE_ATORDOA,
  LADOS,
  FOLEGO,
  LANTERNA,
  OPOSTO,
  PASSAGEM,
  PILHA_ACHADA,
  PILHA_CHEIA,
  PROCURA,
  VISTA_DO_VIVO,
  alcanceComPilha,
  batidaDoCoracao,
  caminho,
  distancias,
  entradaPela,
  esconderijoPerto,
  furiaDoVivo,
  gerarMapa,
  interferencia,
  livreNoEscuro,
  naLuz,
  ouve,
  panoramica,
  pilhaDepois,
  proximaSalaDoVivo,
  saiuPor,
  volumeDosPassos,
} from "../../lib/jogo-da-aya/escuro.ts";
import type { Lado, Mapa, Ruido } from "../../lib/jogo-da-aya/escuro.ts";
import { criarTocador } from "./musica.ts";
import {
  AYA,
  AYA_ANDANDO,
  AYA_NO_DASH,
  COR,
  CORACAO,
  CORES_DA_AYA,
  ESTILHACOS,
  paletaDoAndar,
} from "./desenhos.ts";
import type { Paleta } from "./desenhos.ts";
import { tocar } from "./som.ts";
import { criarTela, escalaDaCena, tetoDaTela } from "./tela.ts";
import type { Qualidade } from "./tela.ts";
import {
  enquadrar,
  marcaNaBorda,
  seguir,
  zoomDoAndar,
} from "../../lib/jogo-da-aya/camera.ts";
import type { Quadro } from "../../lib/jogo-da-aya/camera.ts";
import { controleLigado, vibrar } from "./controle.ts";
import {
  acoesDoControle,
  botoesApertados,
} from "../../lib/jogo-da-aya/controle.ts";
import type { AcaoDoJogo } from "../../lib/jogo-da-aya/controle.ts";
import { TORCHAS, desenharPilar, desenharSala } from "./sala.ts";
import type { Efeito, Posicao } from "./som.ts";

/*
  O motor do Arquivo Sem Fim: o laço de 60 quadros por segundo, a física, os
  inimigos, o chefe e o desenho no canvas (320×180, pixel art). As regras
  (curva, bênçãos, colisão) vêm de src/lib/jogo-da-aya/regras.ts; as telas
  por cima do canvas (menu, escolha, derrota) são do React, avisadas por
  `aoMudarTela`.

  Sem canvas (o teste, no jsdom), o jogo roda igual e só não desenha.
  Com movimento reduzido, a tela não treme nem pisca.
*/

export type Acao = AcaoDoJogo;

export type TelaDoJogo =
  | { tipo: "menu" }
  | {
      tipo: "titulo";
      andar: number;
      nome: string;
      chefe: boolean;
      maisRapido: number;
      /** O perigo do ambiente ("" quando não tem). */
      perigo: string;
      /** O modo no escuro (não tem andar). */
      escuro?: boolean;
    }
  | { tipo: "jogo" }
  | {
      tipo: "escolha";
      andar: number;
      tempo: string;
      opcoes: readonly Pick<Bencao, "id" | "nome" | "descricao">[];
    }
  | { tipo: "pausa"; andar: number; tempo: string; escuro?: boolean }
  | ({ tipo: "morte"; tempo: string } & Partida)
  | { tipo: "fimDoEscuro"; venceu: boolean; tempo: string; chaves: number };

export interface OpcoesDoMotor {
  aoMudarTela: (tela: TelaDoJogo) => void;
  aoTerminarPartida: (partida: Partida) => void;
  aoMudarPlacar?: (texto: string) => void;
  movimentoReduzido?: boolean;
  aleatorio?: () => number;
  /** Alta: a cena em 4×; leve: em 2×, com a tela menor (celular fraco). */
  qualidade?: Qualidade;
  /** A qualidade caiu sozinha para leve (abaixo de 50 quadros por segundo). */
  aoCairAQualidade?: () => void;
  /** Um botão do controle acabou de ser apertado (o React decide o que é). */
  aoBotaoDoControle?: (botao: number) => void;
  /** Um controle foi ligado (`id`) ou desligado (null). */
  aoMudarControle?: (id: string | null) => void;
}

type Estado =
  "menu" | "titulo" | "jogo" | "limpo" | "escolha" | "caindo" | "morte";

interface Inimigo {
  tipo: TipoDeInimigo;
  x: number;
  y: number;
  r: number;
  vida: number;
  max: number;
  vx: number;
  vy: number;
  kx: number;
  ky: number;
  fase: "" | "pula" | "mira";
  espera: number;
  flash: number;
  elite: boolean;
  vel: number;
  ultimoGolpe: number;
  ultimoDash: number;
  angulo: number;
  anim: number;
  recuo: number;
  morto: boolean;
  /** Quadros desde que surgiu (a entrada animada). */
  idade: number;
}

interface Chefe {
  x: number;
  y: number;
  r: number;
  vida: number;
  max: number;
  t: number;
  fase: 1 | 2 | 3;
  flash: number;
  intocavel: number;
  vel: number;
  ultimoGolpe: number;
}

/*
  O Arquivo-Vivo do modo no escuro: vaga por outras salas; na sala da Aya,
  caça; o foco da lanterna o deixa tonto e então ele foge por uma porta.
*/
interface Vivo {
  sala: number;
  x: number;
  y: number;
  fase: "vaga" | "caca" | "procura" | "tonto" | "foge";
  /** Vagando: quadros até mudar de sala; caçando: até começar a andar; tonto: até fugir. */
  espera: number;
  /** Quadros seguidos no foco da lanterna. */
  foco: number;
  t: number;
  /** Vem atrás da Aya pela porta por onde ela fugiu. */
  seguindo: boolean;
  saida: Lado | null;
  /** A sala de onde veio um barulho (ele vai até lá), ou -1. */
  alvo: number;
  /** Viu a Aya entrar no arquivo: vai abrir. */
  viu: boolean;
  /** O ponto para onde anda enquanto procura. */
  px: number;
  py: number;
}

const novoVivo = (sala: number): Vivo => ({
  sala,
  x: 160,
  y: 60,
  fase: "vaga",
  espera: PASSAGEM * 2,
  foco: 0,
  t: 0,
  seguindo: false,
  saida: null,
  alvo: -1,
  viu: false,
  px: 160,
  py: 93,
});

/** O alçapão da saída, no meio da sala mais longe. */
const ALCAPAO = { x: 160, y: 93 } as const;
const FECHADAS: Readonly<Record<Lado, boolean>> = {
  cima: false,
  baixo: false,
  esquerda: false,
  direita: false,
};

interface Tiro {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  cor: string;
  inimigo: boolean;
  dano: number;
  fura: boolean;
  acertou: Set<object>;
  vida: number;
  morto: boolean;
}

interface Particula {
  x: number;
  y: number;
  vx: number;
  vy: number;
  v: number;
  queda: number;
  cor: string;
  tam: number;
  gravidade: number;
  brilho: boolean;
}

interface Onda {
  x: number;
  y: number;
  r: number;
  max: number;
  v: number;
  cor: string;
}

interface Anel {
  x: number;
  y: number;
  r: number;
  max: number;
  vel: number;
}

interface Surgimento {
  tipo: TipoDeInimigo;
  x: number;
  y: number;
  espera: number;
  elite: boolean;
  feito?: boolean;
}

interface PontoDeAmbiente {
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  v: number;
  f: number;
}

interface Aya {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kx: number;
  ky: number;
  fx: number;
  fy: number;
  olha: number;
  intocavel: number;
  bicada: number;
  esperaBicada: number;
  esperaPena: number;
  dash: number;
  esperaDash: number;
  dx: number;
  dy: number;
  golpe: number;
  dashId: number;
  rastro: { x: number; y: number; v: number; o: number }[];
}

const TAU = Math.PI * 2;
/** Quantos quadros dura a queda de um inimigo derrotado. */
const QUEDA = 16;
/** O alcance da bicada, em pixels da sala (antes 17: o golpe errava de perto). */
const ALCANCE_DA_BICADA = 20;
const ACOES: readonly Acao[] = [
  "cima",
  "baixo",
  "esquerda",
  "direita",
  "bicar",
  "pena",
  "dash",
];

function novaAya(): Aya {
  return {
    x: 160,
    y: 150,
    vx: 0,
    vy: 0,
    kx: 0,
    ky: 0,
    fx: 0,
    fy: -1,
    olha: 1,
    intocavel: 0,
    bicada: 0,
    esperaBicada: 0,
    esperaPena: 0,
    dash: 0,
    esperaDash: 0,
    dx: 0,
    dy: 0,
    golpe: 0,
    dashId: 0,
    rastro: [],
  };
}

type Contexto = CanvasRenderingContext2D;

/* O granulado do escuro: ruído cinza miúdo, sorteado uma vez. */
function criarGranulado(doc: Document) {
  const c = doc.createElement("canvas");
  c.width = 320;
  c.height = 180;
  const x = c.getContext("2d");
  if (x) {
    const img = x.createImageData(320, 180);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.floor(Math.random() * 255);
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = Math.random() < 0.35 ? 255 : 0;
    }
    x.putImageData(img, 0, 0);
  }
  return c;
}

function criarCamada(doc: Document, w: number, h: number) {
  const c = doc.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

export function criarMotor(canvas: HTMLCanvasElement, opcoes: OpcoesDoMotor) {
  const aleatorio = opcoes.aleatorio ?? Math.random;
  const calmo = Boolean(opcoes.movimentoReduzido);
  const doc = canvas.ownerDocument;
  const janela = doc.defaultView;
  const g = canvas.getContext("2d");

  /*
    As camadas: a cena em escala inteira (4× na qualidade alta, 2× na leve;
    o canvas da tela, na resolução real do aparelho, recebe o pedaço que a
    câmera enquadra), a sala fixa do andar, a escuridão e o furo de luz.
  */
  let qualidade: Qualidade = opcoes.qualidade ?? "alta";
  let esc = escalaDaCena(qualidade);
  let cena = g ? criarCamada(doc, LARGURA * esc, ALTURA * esc) : null;
  let cg = cena?.getContext("2d") ?? null;
  let fundo = g ? criarCamada(doc, LARGURA * esc, ALTURA * esc) : null;
  let fg = fundo?.getContext("2d") ?? null;
  const luz = g ? criarCamada(doc, LARGURA, ALTURA) : null;
  const lg = luz?.getContext("2d") ?? null;
  const furo = g ? criarCamada(doc, 64, 64) : null;
  const vista = g ? criarTela(doc) : null;
  const brilhos = new Map<string, HTMLCanvasElement>();
  const sombraMacia = g ? criarCamada(doc, 32, 16) : null;
  if (g) {
    const fx = furo?.getContext("2d");
    if (fx) {
      const gr = fx.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, "rgba(0,0,0,1)");
      gr.addColorStop(0.5, "rgba(0,0,0,.75)");
      gr.addColorStop(1, "rgba(0,0,0,0)");
      fx.fillStyle = gr;
      fx.fillRect(0, 0, 64, 64);
    }
    const sx = sombraMacia?.getContext("2d");
    if (sx) {
      sx.setTransform(1, 0, 0, 0.5, 0, 0);
      const gr = sx.createRadialGradient(16, 16, 0, 16, 16, 16);
      gr.addColorStop(0, "rgba(4,6,16,.7)");
      gr.addColorStop(0.55, "rgba(4,6,16,.4)");
      gr.addColorStop(1, "rgba(4,6,16,0)");
      sx.fillStyle = gr;
      sx.fillRect(0, 0, 32, 32);
    }
  }
  function brilho(cor: string) {
    const pronto = brilhos.get(cor);
    if (pronto) return pronto;
    const c = criarCamada(doc, 32, 32);
    const x = c.getContext("2d");
    if (x) {
      const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
      gr.addColorStop(0, cor);
      gr.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = gr;
      x.fillRect(0, 0, 32, 32);
    }
    brilhos.set(cor, c);
    return c;
  }

  const teclas = new Set<Acao>();
  /*
    O toque guardado: bicar, pena e dash apertados valem por 8 quadros, mesmo
    se a tecla foi solta antes do quadro seguinte ou se o golpe ainda está na
    recarga (antes, o toque rápido entre dois quadros se perdia).
  */
  const guardados = new Map<Acao, number>();
  const GUARDA = 8;
  function segurar(acao: Acao, ligado: boolean) {
    if (ligado && !teclas.has(acao)) guardados.set(acao, GUARDA);
    if (ligado) teclas.add(acao);
    else teclas.delete(acao);
  }
  let estado: Estado = "menu";
  let t = 0;
  let pausa = 0;
  let tremor = 0;
  let lento = 0;
  let clarao: { cor: string; v: number } | null = null;
  let espera = 0;
  let andar = 1;
  let paleta: Paleta = paletaDoAndar(1, false);
  let pilares: readonly Retangulo[] = PILARES[1] ?? [];
  let porta = false;
  let chefe: Chefe | null = null;
  let chefeVencidoNoAndar = 0;
  let velocidade = 1;
  /* O centro da câmera, que segue a Aya com atraso. */
  let camX = 160;
  let camY = 90;
  let levas: TipoDeInimigo[][] = [];
  let pausaEntreLevas = 0;
  let tempo = 0;
  let derrotados = 0;
  let chefesVencidos = 0;
  let somLigado = false;
  let opcoesDaEscolha: Bencao[] = [];
  let aya = novaAya();
  let atr: Atributos = { ...ATRIBUTOS_INICIAIS };
  let inimigos: Inimigo[] = [];
  let tiros: Tiro[] = [];
  let particulas: Particula[] = [];
  let ondas: Onda[] = [];
  let aneis: Anel[] = [];
  let surgimentos: Surgimento[] = [];
  let ambiente: PontoDeAmbiente[] = [];
  /* O perigo do ambiente, as brasas acesas e os quadros no andar. */
  let perigo: Perigo = "nenhum";
  let tAndar = 0;
  let brasas: { x: number; y: number; idade: number }[] = [];
  /* O segredo do andar: a gaveta num pilar e o coração que ela solta. */
  let gaveta: {
    pilar: number;
    golpes: number;
    aberta: boolean;
    flash: number;
    ultimoGolpe: number;
  } | null = null;
  let premio: { x: number; y: number } | null = null;
  let segredos = 0;
  /* Os inimigos derrotados, ainda caindo (a queda animada). */
  let restos: { e: Inimigo; t: number }[] = [];
  /*
    O modo no escuro (src/lib/jogo-da-aya/escuro.ts): o mapa de salas, a sala
    da Aya, as chaves, a lanterna, o Arquivo-Vivo e o coração.
  */
  let modo: "andares" | "escuro" = "andares";
  let mapa: Mapa | null = null;
  let sala = 0;
  let abertas: Readonly<Record<Lado, boolean>> = FECHADAS;
  let visitadas = new Set<number>();
  let chavesPegas = new Set<number>();
  let lugaresDasChaves = new Map<number, { x: number; y: number }>();
  let chave: { x: number; y: number } | null = null;
  let pilha = PILHA_CHEIA;
  let focando = false;
  let batida = 0;
  let segundaBatida = 0;
  let pulso = 0;
  let pertoDoAlcapao = false;
  let fuga: "" | "venceu" = "";
  let vivo = novoVivo(0);
  /* o arquivo em que a Aya está escondida (-1: fora) e o fôlego dela */
  let escondida = -1;
  let folego = FOLEGO;
  /* as pilhas achadas e a desta sala */
  let pilhasPegas = new Set<number>();
  let lugaresDasPilhas = new Map<number, { x: number; y: number }>();
  let pilhaNoChao: { x: number; y: number } | null = null;
  /* os passos dele, o barulho longe e o aviso na tela */
  let passos = 0;
  let barulhoLonge = 1500;
  let aviso: { texto: string; t: number } | null = null;
  const granulados = g ? [criarGranulado(doc), criarGranulado(doc)] : [];
  const trilha = criarTocador(janela);
  /* A música do andar, só com o som ligado e a partida rodando. */
  function tocarMusica() {
    const rodando =
      somLigado &&
      !pausado &&
      (estado === "titulo" || estado === "jogo" || estado === "limpo");
    if (!rodando) trilha.parar();
    else if (modo === "escuro") trilha.tocar("escuro");
    else trilha.tocar(temaDoAndar(andar, ehAndarDeChefe(andar)));
  }

  const som = (efeito: Efeito, posicao?: Posicao) => {
    if (somLigado) tocar(efeito, posicao);
  };
  const tremer = (n: number) => {
    if (n >= 2.5) vibrar(janela, pad, Math.min(1, n / 10), 30 + n * 15);
    if (!calmo) tremor = Math.max(tremor, n);
  };
  const piscar = (cor: string, v: number) => {
    if (!calmo) clarao = { cor, v };
  };

  function mudarTela(tela: TelaDoJogo) {
    opcoes.aoMudarTela(tela);
  }

  function desenharFundo() {
    if (!fg) return;
    fg.setTransform(esc, 0, 0, esc, 0, 0);
    desenharSala(
      fg,
      paleta,
      pilares,
      modo === "escuro" ? sala + 1 : andar,
      ehAndarDeChefe(andar),
      modo === "escuro" ? abertas : undefined,
    );
    fg.setTransform(1, 0, 0, 1, 0, 0);
  }

  const livre = (x: number, y: number, r: number, jogadora = false) =>
    modo === "escuro"
      ? livreNoEscuro(x, y, r, pilares, jogadora ? abertas : FECHADAS)
      : lugarLivre(x, y, r, pilares, jogadora && porta);

  function mover(
    o: { x: number; y: number },
    dx: number,
    dy: number,
    r: number,
    jogadora = false,
  ) {
    let bateu = false;
    if (livre(o.x + dx, o.y, r, jogadora)) o.x += dx;
    else bateu = true;
    if (livre(o.x, o.y + dy, r, jogadora)) o.y += dy;
    else bateu = true;
    return bateu;
  }

  function soltarParticulas(
    x: number,
    y: number,
    n: number,
    cores: readonly string[],
    vel: number,
    gravidade = 0,
    tam = 0,
    comBrilho = false,
  ) {
    for (let i = 0; i < n && particulas.length < 500; i += 1) {
      const a = aleatorio() * TAU;
      const s = aleatorio() * vel;
      particulas.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - (gravidade ? 1 : 0),
        v: 1,
        queda: 0.02 + aleatorio() * 0.03,
        cor: cores[i % cores.length] ?? COR.branco,
        tam: tam || 1 + Math.floor(aleatorio() * 2),
        gravidade,
        brilho: comBrilho,
      });
    }
  }

  const onda = (x: number, y: number, max: number, cor: string) =>
    ondas.push({ x, y, r: 2, max, v: 1, cor });

  function placar() {
    opcoes.aoMudarPlacar?.(
      estado === "menu"
        ? ""
        : modo === "escuro"
          ? `No escuro · ${relogio(tempo)}`
          : `Andar ${andar} · ${relogio(tempo)}`,
    );
  }

  function proximoAndar() {
    andar += 1;
    const deChefe = ehAndarDeChefe(andar);
    paleta = paletaDoAndar(andar, deChefe);
    pilares = deChefe ? [] : (PILARES[(andar - 1) % PILARES.length] ?? []);
    desenharFundo();
    inimigos = [];
    tiros = [];
    aneis = [];
    surgimentos = [];
    ondas = [];
    ambiente = [];
    porta = false;
    chefe = null;
    Object.assign(aya, { x: 160, y: 150, dash: 0, kx: 0, ky: 0, rastro: [] });
    camX = aya.x;
    camY = aya.y;
    perigo = perigoDoAndar(andar, deChefe);
    tAndar = 0;
    brasas = [];
    restos = [];
    premio = null;
    const g = gavetaSecreta(andar, deChefe, pilares.length, aleatorio);
    gaveta =
      g >= 0
        ? { pilar: g, golpes: 0, aberta: false, flash: 0, ultimoGolpe: -1 }
        : null;
    velocidade = velocidadeDoAndar(andar);
    levas = montarLevas(andar, aleatorio);
    pausaEntreLevas = 0;
    estado = "titulo";
    espera = 100;
    mudarTela({
      tipo: "titulo",
      andar,
      nome: deChefe ? "O Arquivo-Vivo" : paleta.nome,
      chefe: deChefe,
      /* quanto mais rápidos que no andar 1 */
      maisRapido: Math.round((velocidade / velocidadeDoAndar(1) - 1) * 100),
      perigo: AVISO_DO_PERIGO[perigo],
    });
    tocarMusica();
  }

  function lancarLeva() {
    const leva = levas.shift() ?? [];
    const chance = chanceDeElite(andar);
    for (const tipo of leva) {
      let x = 160;
      let y = 80;
      for (let k = 0; k < 40; k += 1) {
        x = SALA.x0 + 20 + aleatorio() * (SALA.x1 - SALA.x0 - 40);
        y = SALA.y0 + 16 + aleatorio() * (SALA.y1 - SALA.y0 - 46);
        if (Math.hypot(x - aya.x, y - aya.y) > 80 && livre(x, y, 9)) break;
      }
      surgimentos.push({ tipo, x, y, espera: 50, elite: aleatorio() < chance });
    }
    som("surge");
  }

  function criarInimigo(s: Surgimento) {
    const vida = vidaDoInimigo(s.tipo, andar, s.elite);
    inimigos.push({
      tipo: s.tipo,
      x: s.x,
      y: s.y,
      r: INIMIGOS[s.tipo].raio,
      vida,
      max: vida,
      vx: 0,
      vy: 0,
      kx: 0,
      ky: 0,
      fase: "",
      espera: 30 + aleatorio() * 50,
      flash: 0,
      elite: s.elite,
      vel: velocidade * (s.elite ? 1.15 : 1),
      ultimoGolpe: -1,
      ultimoDash: -1,
      angulo: aleatorio() * TAU,
      anim: aleatorio() * 10,
      recuo: 0,
      morto: false,
      idade: 0,
    });
    soltarParticulas(s.x, s.y, 10, [COR.branco, paleta.borda], 1.5, 0, 1, true);
  }

  function criarChefe() {
    const vida = vidaDoChefe(andar);
    chefe = {
      x: 160,
      y: 58,
      r: 15,
      vida,
      max: vida,
      t: 0,
      fase: 1,
      flash: 0,
      intocavel: 80,
      vel: velocidade,
      ultimoGolpe: -1,
    };
    som("chefe");
    tremer(6);
    onda(160, 58, 70, COR.ouro);
  }

  function ferir(x: number, y: number) {
    if (
      aya.intocavel > 0 ||
      aya.dash > 0 ||
      (estado !== "jogo" && estado !== "limpo")
    )
      return false;
    atr = { ...atr, vida: atr.vida - 1 };
    aya.intocavel = 100;
    pausa = 10;
    tremer(6);
    piscar("255,90,74", 0.38);
    const d = Math.hypot(aya.x - x, aya.y - y) || 1;
    aya.kx = ((aya.x - x) / d) * 3;
    aya.ky = ((aya.y - y) / d) * 3;
    soltarParticulas(
      aya.x,
      aya.y,
      18,
      [COR.azul, COR.branco, COR.azulEscuro],
      2.6,
      0,
      2,
      true,
    );
    som("dano");
    if (atr.vida <= 0) {
      estado = "caindo";
      trilha.parar();
      espera = 80;
      lento = 80;
      soltarParticulas(
        aya.x,
        aya.y,
        40,
        [COR.azul, COR.ouro, COR.branco],
        3.5,
        0.05,
        2,
        true,
      );
    }
    return true;
  }

  /* O acerto se vê: o inimigo pisca branco, é jogado para trás, o jogo
     para um instante e sai uma faísca no ponto do golpe. */
  function bater(e: Inimigo, dano: number, fx: number, fy: number) {
    if (e.morto) return;
    e.vida -= dano;
    e.flash = 10;
    e.kx = fx * 3.8;
    e.ky = fy * 3.8;
    pausa = Math.max(pausa, 4);
    tremer(2);
    onda(e.x, e.y, 12, COR.branco);
    soltarParticulas(e.x, e.y, 12, [COR.branco, COR.ouro], 2.6, 0, 1, true);
    som("acerto");
    if (e.vida <= 0) {
      e.morto = true;
      derrotados += 1;
      restos.push({ e: { ...e, flash: 8 }, t: 0 });
      pausa = 5;
      tremer(3);
      onda(e.x, e.y, 22, COR.branco);
      som("queda");
      soltarParticulas(
        e.x,
        e.y,
        e.elite ? 34 : 22,
        ESTILHACOS[e.tipo] ?? [COR.branco],
        3.2,
        0.04,
        2,
        true,
      );
    }
  }

  function baterNoChefe(dano: number, x: number, y: number) {
    const c = chefe;
    if (!c) return;
    if (c.intocavel > 0) {
      soltarParticulas(x, y, 4, ["#c7d0dc"], 1.5, 0, 1);
      return;
    }
    c.vida -= dano;
    c.flash = 5;
    pausa = Math.max(pausa, 2);
    tremer(1.2);
    soltarParticulas(x, y, 6, [COR.ouro, COR.branco], 2, 0, 1, true);
    som("acerto");
    const fase = faseDoChefe(c.vida, c.max);
    if (fase !== c.fase && c.vida > 0) {
      c.fase = fase;
      c.intocavel = 60;
      tiros = tiros.filter((tr) => !tr.inimigo);
      tremer(7);
      piscar("255,215,94", 0.4);
      onda(c.x, c.y, 90, COR.ouro);
      som("chefe");
    }
    if (c.vida <= 0) {
      derrotados += 1;
      chefesVencidos += 1;
      chefe = null;
      tiros = [];
      lento = 70;
      tremer(9);
      piscar("255,255,255", 0.7);
      for (let k = 0; k < 4; k += 1)
        onda(c.x, c.y, 40 + k * 30, k % 2 ? COR.ouro : COR.branco);
      soltarParticulas(
        c.x,
        c.y,
        160,
        [COR.ouro, COR.brasa, COR.branco, "#7a5f1c"],
        5,
        0.03,
        2,
        true,
      );
      som("queda");
      som("chefe");
    }
  }

  function atirar(
    x: number,
    y: number,
    a: number,
    v: number,
    r: number,
    cor: string,
    inimigo: boolean,
    dano = 1,
  ) {
    tiros.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      r,
      cor,
      inimigo,
      dano,
      fura: false,
      acertou: new Set(),
      vida: 400,
      morto: false,
    });
  }

  function abrirPorta() {
    porta = true;
    estado = "limpo";
    onda(160, 8, 80, paleta.borda);
    tremer(3);
    som("porta");
    soltarParticulas(160, 14, 30, [paleta.borda, COR.branco], 2.5, 0, 1, true);
  }

  function passoDosInimigos() {
    for (const e of inimigos) {
      if (e.morto) continue;
      e.anim += 1;
      e.idade += 1;
      if (e.flash > 0) e.flash -= 1;
      const dx = aya.x - e.x;
      const dy = aya.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      const m = e.vel;
      if (e.tipo === "traca") {
        let tx: number;
        let ty: number;
        if (d < 140) {
          tx = (dx / d) * 0.62 * m;
          ty = (dy / d) * 0.62 * m;
        } else {
          e.espera -= 1;
          if (e.espera <= 0) {
            e.angulo = aleatorio() * TAU;
            e.espera = 50 + aleatorio() * 50;
          }
          tx = Math.cos(e.angulo) * 0.4;
          ty = Math.sin(e.angulo) * 0.4;
        }
        e.vx += (tx - e.vx) * 0.08;
        e.vy += (ty - e.vy) * 0.08;
      } else if (e.tipo === "clipe") {
        if (e.fase !== "pula") {
          e.vx *= 0.8;
          e.vy *= 0.8;
          e.espera -= 1;
          if (e.espera <= 0) {
            e.fase = "pula";
            e.espera = 15;
            const a = Math.atan2(dy + aya.vy * 8, dx + aya.vx * 8);
            e.vx = Math.cos(a) * 2.7 * m;
            e.vy = Math.sin(a) * 2.7 * m;
          }
        } else {
          e.espera -= 1;
          if (e.espera <= 0) {
            e.fase = "";
            e.espera = 48 / m;
          }
        }
      } else if (e.tipo === "carimbo") {
        if (e.fase === "") {
          e.vx += ((dx / d) * 0.32 * m - e.vx) * 0.1;
          e.vy += ((dy / d) * 0.32 * m - e.vy) * 0.1;
          e.espera -= 1;
          if (e.espera <= 0) {
            e.fase = "mira";
            e.espera = 32;
          }
        } else {
          e.vx *= 0.7;
          e.vy *= 0.7;
          e.espera -= 1;
          if (e.espera <= 0) {
            e.fase = "";
            e.espera = (110 + aleatorio() * 40) / m;
            aneis.push({ x: e.x, y: e.y, r: 5, max: 54, vel: 1.55 * m });
            tremer(2.5);
            soltarParticulas(
              e.x,
              e.y + 4,
              12,
              [COR.vermelho, COR.ouro],
              2,
              0,
              1,
              true,
            );
            som("dano");
          }
        }
      } else {
        const s = d < 70 ? -0.55 : d > 105 ? 0.55 : 0;
        const px = -dy / d;
        const py = dx / d;
        const lado = Math.sin(e.anim * 0.02) > 0 ? 1 : -1;
        e.vx += (((dx / d) * s + px * 0.32 * lado) * m - e.vx) * 0.08;
        e.vy += (((dy / d) * s + py * 0.32 * lado) * m - e.vy) * 0.08;
        e.espera -= 1;
        if (e.espera <= 0) {
          const a = Math.atan2(dy, dx);
          for (let k = -1; k <= 1; k += 1)
            atirar(e.x, e.y, a + k * 0.26, 1.85 * m, 2, COR.vermelho, true);
          e.espera = (95 + aleatorio() * 30) / m;
          e.recuo = 6;
          som("pena");
        }
        if (e.recuo > 0) e.recuo -= 1;
      }
      for (const o of inimigos) {
        if (o === e || o.morto) continue;
        const ax = e.x - o.x;
        const ay = e.y - o.y;
        const ad = Math.hypot(ax, ay);
        if (ad < e.r + o.r && ad > 0) {
          e.x += (ax / ad) * 0.4;
          e.y += (ay / ad) * 0.4;
        }
      }
      const bateu = mover(e, e.vx + e.kx, e.vy + e.ky, e.r);
      e.kx *= 0.82;
      e.ky *= 0.82;
      if (bateu) {
        if (e.tipo === "clipe") {
          e.vx *= -0.6;
          e.vy *= -0.6;
        }
        if (e.tipo === "traca") e.espera = 0;
      }
      /* quem encosta e fere é jogado para trás: não fica colado na Aya */
      if (d < e.r + 4 && ferir(e.x, e.y)) {
        e.kx = (-dx / d) * 4;
        e.ky = (-dy / d) * 4;
        e.espera = Math.max(e.espera, 30);
      }
    }
    inimigos = inimigos.filter((e) => !e.morto);
  }

  function passoDoChefe(c: Chefe) {
    c.t += 1;
    if (c.flash > 0) c.flash -= 1;
    if (c.intocavel > 0) c.intocavel -= 1;
    const m = c.vel;
    const tc = c.t;
    c.x = 160 + Math.sin(tc * 0.011) * (c.fase === 3 ? 100 : 80);
    c.y = 58 + Math.sin(tc * 0.023) * 12;
    if (c.intocavel > 0) return;
    const mira = () => Math.atan2(aya.y - c.y, aya.x - c.x);
    if (c.fase === 1) {
      if (tc % 7 === 0) {
        const a = tc * 0.12;
        atirar(c.x, c.y, a, 1.35 * m, 2.5, COR.ouro, true);
        atirar(c.x, c.y, a + Math.PI, 1.35 * m, 2.5, COR.ouro, true);
      }
      if (tc % 140 === 0)
        for (let k = -2; k <= 2; k += 1)
          atirar(c.x, c.y, mira() + k * 0.18, 2 * m, 3, COR.brasa, true);
    } else if (c.fase === 2) {
      if (tc % 8 === 0) {
        const a = -tc * 0.1;
        for (let k = 0; k < 3; k += 1)
          atirar(c.x, c.y, a + (k * TAU) / 3, 1.55 * m, 2.5, COR.ouro, true);
      }
      if (tc % 110 === 0)
        for (let k = -1; k <= 1; k += 1)
          atirar(c.x, c.y + 8, mira() + k * 0.3, 1.1 * m, 5, COR.brasa, true);
      if (tc % 200 === 0 && inimigos.length < 4)
        for (let k = 0; k < 2; k += 1)
          surgimentos.push({
            tipo: "traca",
            x: c.x + (k ? -30 : 30),
            y: c.y + 20,
            espera: 40,
            elite: false,
          });
    } else {
      if (tc % 6 === 0) {
        const a = tc * 0.15;
        atirar(c.x, c.y, a, 1.9 * m, 2.5, COR.ouro, true);
        atirar(c.x, c.y, a + Math.PI, 1.9 * m, 2.5, COR.ouro, true);
      }
      if (tc % 55 === 0) {
        const o = aleatorio() * TAU;
        for (let k = 0; k < 18; k += 1)
          atirar(c.x, c.y, o + (k * TAU) / 18, 1.25 * m, 3, COR.vermelho, true);
        tremer(1.5);
      }
    }
    if (Math.hypot(aya.x - c.x, aya.y - c.y) < c.r + 4) ferir(c.x, c.y);
  }

  const apertou = (acao: Acao) => guardados.has(acao);

  function passo() {
    let bicou = apertou("bicar");
    const atirou = apertou("pena");
    const disparou = apertou("dash");
    if (pausa > 0) {
      pausa -= 1;
      return;
    }
    if (lento > 0) {
      lento -= 1;
      if (lento % 2) return;
    }
    if (estado === "caindo") {
      espera -= 1;
      if (espera <= 0) terminar();
      return;
    }
    if (estado === "titulo") {
      espera -= 1;
      if (espera <= 0) {
        estado = "jogo";
        mudarTela({ tipo: "jogo" });
        if (modo === "escuro") {
          /* no escuro não há leva: quem houver surge ao entrar na sala */
        } else if (ehAndarDeChefe(andar)) criarChefe();
        else lancarLeva();
      }
    }
    if (estado !== "jogo" && estado !== "limpo") return;
    tempo += 1;
    tAndar += 1;
    if (modo === "escuro") {
      /* bicar perto da gaveta de um arquivo: entra (ou sai) */
      if (bicou && aya.esperaBicada === 0 && alternarEsconderijo()) {
        bicou = false;
        guardados.delete("bicar");
        aya.esperaBicada = 19;
      }
      if (escondida >= 0) {
        passoEscondida();
        return;
      }
      folego = Math.min(FOLEGO, folego + 2);
    }
    passoDosPerigos();
    if (premio && Math.hypot(aya.x - premio.x, aya.y - premio.y) < 10)
      pegarPremio();

    let ix = (teclas.has("direita") ? 1 : 0) - (teclas.has("esquerda") ? 1 : 0);
    let iy = (teclas.has("baixo") ? 1 : 0) - (teclas.has("cima") ? 1 : 0);
    const il = Math.hypot(ix, iy);
    if (il) {
      ix /= il;
      iy /= il;
      aya.fx = ix;
      aya.fy = iy;
      if (ix) aya.olha = Math.sign(ix);
    }
    if (disparou && aya.esperaDash === 0) {
      guardados.delete("dash");
      aya.dash = 11;
      aya.esperaDash = atr.recargaDoDash;
      aya.dx = aya.fx;
      aya.dy = aya.fy;
      aya.dashId += 1;
      aya.intocavel = Math.max(aya.intocavel, 14);
      som("dash");
      fazerBarulho("dash");
      soltarParticulas(
        aya.x,
        aya.y,
        10,
        [COR.azul, COR.branco],
        1.6,
        0,
        1,
        true,
      );
    }
    if (aya.dash > 0) {
      aya.dash -= 1;
      mover(aya, aya.dx * 4.1, aya.dy * 4.1, 4, true);
      aya.rastro.push({ x: aya.x, y: aya.y, v: 1, o: aya.olha });
      if (atr.dashCorta)
        for (const e of inimigos)
          if (
            e.ultimoDash !== aya.dashId &&
            Math.hypot(e.x - aya.x, e.y - aya.y) < e.r + 6
          ) {
            e.ultimoDash = aya.dashId;
            bater(e, 2, aya.dx, aya.dy);
          }
    } else {
      const v = atr.velocidade * (aya.bicada > 0 ? 0.55 : 1);
      const ade = aderencia(perigo);
      aya.vx += (ix * v - aya.vx) * ade;
      aya.vy += (iy * v - aya.vy) * ade;
      mover(aya, aya.vx + aya.kx, aya.vy + aya.ky, 4, true);
      aya.kx *= 0.8;
      aya.ky *= 0.8;
    }
    for (const r of aya.rastro) r.v -= 0.08;
    aya.rastro = aya.rastro.filter((r) => r.v > 0);
    if (aya.intocavel > 0) aya.intocavel -= 1;
    if (aya.esperaBicada > 0) aya.esperaBicada -= 1;
    if (aya.esperaPena > 0) aya.esperaPena -= 1;
    if (aya.esperaDash > 0) aya.esperaDash -= 1;

    if (bicou && aya.esperaBicada === 0) {
      guardados.delete("bicar");
      aya.bicada = 11;
      aya.esperaBicada = 19;
      aya.golpe += 1;
      som("bica");
      fazerBarulho("bicada");
    }
    if (aya.bicada > 0) {
      aya.bicada -= 1;
      if (aya.bicada >= 5 && aya.bicada <= 9) golpear();
    }
    if (modo === "andares" && atirou && aya.esperaPena === 0) {
      guardados.delete("pena");
      aya.esperaPena = 30;
      const a = Math.atan2(aya.fy, aya.fx);
      const n = atr.penas;
      for (let k = 0; k < n; k += 1) {
        atirar(
          aya.x + aya.fx * 6,
          aya.y + aya.fy * 6,
          a + (k - (n - 1) / 2) * 0.16,
          3.4,
          2,
          COR.azul,
          false,
          1,
        );
        const ultimo = tiros[tiros.length - 1];
        if (ultimo) ultimo.fura = atr.penaFura;
      }
      som("pena");
    }

    for (const s of surgimentos) {
      s.espera -= 1;
      if (s.espera <= 0) {
        criarInimigo(s);
        s.feito = true;
      }
    }
    surgimentos = surgimentos.filter((s) => !s.feito);
    passoDosInimigos();
    if (chefe) passoDoChefe(chefe);
    passoDosTiros();
    for (const a of aneis) {
      a.r += a.vel;
      if (Math.abs(Math.hypot(aya.x - a.x, aya.y - a.y) - a.r) < 3.5)
        ferir(a.x, a.y);
    }
    aneis = aneis.filter((a) => a.r < a.max);

    if (modo === "escuro") passoDoEscuro();
    else if (
      estado === "jogo" &&
      !chefe &&
      !inimigos.length &&
      !surgimentos.length
    ) {
      if (levas.length) {
        pausaEntreLevas += 1;
        if (pausaEntreLevas > 40) {
          pausaEntreLevas = 0;
          lancarLeva();
        }
      } else if (!ehAndarDeChefe(andar) || chefeVencidoNoAndar !== andar) {
        chefeVencidoNoAndar = andar;
        abrirPorta();
      }
    }
    if (estado === "limpo" && saiuPelaPorta(aya.x, aya.y)) abrirEscolha();
  }

  /* O perigo do ambiente: o vento empurra, as brasas acendem e queimam. */
  function passoDosPerigos() {
    if (perigo === "vento") {
      const v = vento(tAndar);
      if (tAndar % CICLO_DO_VENTO === CICLO_DO_VENTO - 120) som("surge");
      if (v.fase === "sopra") {
        if (aya.dash === 0)
          mover(aya, FORCA_DO_VENTO.aya * v.direcao, 0, 4, true);
        for (const e of inimigos)
          mover(e, FORCA_DO_VENTO.inimigo * v.direcao, 0, e.r);
      }
    } else if (perigo === "brasas") {
      if (tAndar % INTERVALO_DAS_BRASAS === 60) acenderBrasas();
      for (const b of brasas) b.idade += 1;
      brasas = brasas.filter((b) => faseDaBrasa(b.idade) !== null);
      for (const b of brasas)
        if (
          faseDaBrasa(b.idade) === "queima" &&
          Math.hypot(aya.x - b.x, aya.y - b.y) < RAIO_DA_BRASA
        )
          ferir(b.x, b.y);
    }
  }

  /* Uma brasa onde a Aya está (para ela sair) e as outras soltas pela sala. */
  function acenderBrasas() {
    const n = brasasPorVez(andar);
    for (let i = 0; i < n; i += 1) {
      let x = aya.x;
      let y = aya.y;
      if (i > 0)
        for (let k = 0; k < 20; k += 1) {
          x = SALA.x0 + 16 + aleatorio() * (SALA.x1 - SALA.x0 - 32);
          y = SALA.y0 + 14 + aleatorio() * (SALA.y1 - SALA.y0 - 28);
          if (livre(x, y, RAIO_DA_BRASA)) break;
        }
      brasas.push({ x, y, idade: 0 });
    }
    som("surge");
  }

  /* A bicada na gaveta secreta: três abrem, e o coração cai na frente. */
  function bicarGaveta(alcance: number) {
    const gv = gaveta;
    const p = gv ? pilares[gv.pilar] : undefined;
    if (!gv || !p || gv.aberta || gv.ultimoGolpe === aya.golpe) return;
    const [px, py, w, h] = p;
    const nx = Math.max(px, Math.min(aya.x, px + w));
    const ny = Math.max(py, Math.min(aya.y, py + h));
    const dx = nx - aya.x;
    const dy = ny - aya.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > alcance + 2 || (dx * aya.fx + dy * aya.fy) / d < -0.1) return;
    gv.ultimoGolpe = aya.golpe;
    gv.golpes += 1;
    gv.flash = 8;
    tremer(1.5);
    som("acerto");
    soltarParticulas(nx, ny, 8, [COR.ouro, paleta.borda], 1.8, 0.05, 1, true);
    if (gv.golpes < GOLPES_DA_GAVETA) return;
    gv.aberta = true;
    premio = { x: px + w / 2, y: py + h + 7 };
    onda(px + w / 2, py + h / 2, 40, COR.ouro);
    piscar("255,215,94", 0.25);
    som("porta");
    soltarParticulas(
      px + w / 2,
      py + h,
      26,
      [COR.ouro, COR.branco],
      2.6,
      0.04,
      2,
      true,
    );
  }

  function pegarPremio() {
    const p = premio;
    if (!p) return;
    premio = null;
    segredos += 1;
    atr = recompensaDaGaveta(atr).atributos;
    onda(p.x, p.y, 30, COR.vermelho);
    soltarParticulas(p.x, p.y, 20, [COR.vermelho, COR.branco], 2.2, 0, 1, true);
    som("porta");
  }

  /* A bicada: um arco à frente da Aya que fere, e desfaz (ou devolve) tiros. */
  function golpear() {
    const alcance = ALCANCE_DA_BICADA * atr.alcance;
    bicarGaveta(alcance);
    for (const e of inimigos) {
      if (e.ultimoGolpe === aya.golpe || e.morto) continue;
      const dx = e.x - aya.x;
      const dy = e.y - aya.y;
      const d = Math.hypot(dx, dy) || 1;
      /* meia-volta à frente: quem encosta de lado também leva */
      if (d < alcance + e.r && (dx * aya.fx + dy * aya.fy) / d > -0.1) {
        e.ultimoGolpe = aya.golpe;
        bater(e, atr.dano, aya.fx, aya.fy);
      }
    }
    const c = chefe;
    if (c && c.ultimoGolpe !== aya.golpe) {
      const dx = c.x - aya.x;
      const dy = c.y - aya.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < alcance + c.r && (dx * aya.fx + dy * aya.fy) / d > 0.1) {
        c.ultimoGolpe = aya.golpe;
        baterNoChefe(atr.dano, aya.x + aya.fx * 12, aya.y + aya.fy * 12);
      }
    }
    for (const tr of tiros) {
      if (!tr.inimigo) continue;
      const dx = tr.x - aya.x;
      const dy = tr.y - aya.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < alcance + tr.r && (dx * aya.fx + dy * aya.fy) / d > 0.1) {
        if (atr.reflete) {
          tr.inimigo = false;
          const v = Math.hypot(tr.vx, tr.vy) * 1.4;
          tr.vx = aya.fx * v;
          tr.vy = aya.fy * v;
          tr.cor = COR.azul;
          tr.dano = 2;
        } else tr.morto = true;
        soltarParticulas(
          tr.x,
          tr.y,
          5,
          [COR.branco, COR.azul],
          1.8,
          0,
          1,
          true,
        );
        som("rebate");
      }
    }
  }

  function passoDosTiros() {
    for (const tr of tiros) {
      if (tr.morto) continue;
      tr.x += tr.vx;
      tr.y += tr.vy;
      tr.vida -= 1;
      if (tr.vida <= 0 || !livre(tr.x, tr.y, 1)) {
        tr.morto = true;
        soltarParticulas(tr.x, tr.y, 3, [tr.cor], 1, 0, 1, true);
        continue;
      }
      if (tr.inimigo) {
        if (Math.hypot(tr.x - aya.x, tr.y - aya.y) < tr.r + 3) {
          tr.morto = true;
          ferir(tr.x, tr.y);
        }
        continue;
      }
      for (const e of inimigos) {
        if (e.morto || tr.acertou.has(e)) continue;
        if (Math.hypot(tr.x - e.x, tr.y - e.y) < tr.r + e.r) {
          tr.acertou.add(e);
          bater(e, tr.dano, tr.vx / 3.4, tr.vy / 3.4);
          if (!tr.fura) {
            tr.morto = true;
            break;
          }
        }
      }
      const c = chefe;
      if (
        c &&
        !tr.morto &&
        !tr.acertou.has(c) &&
        Math.hypot(tr.x - c.x, tr.y - c.y) < tr.r + c.r
      ) {
        tr.acertou.add(c);
        baterNoChefe(tr.dano, tr.x, tr.y);
        if (!tr.fura) tr.morto = true;
      }
    }
    tiros = tiros.filter((tr) => !tr.morto);
  }

  function abrirEscolha() {
    estado = "escolha";
    opcoesDaEscolha = sortearBencaos(atr, aleatorio);
    mudarTela({
      tipo: "escolha",
      andar,
      tempo: relogio(tempo),
      opcoes: opcoesDaEscolha.map(({ id, nome, descricao }) => ({
        id,
        nome,
        descricao,
      })),
    });
  }

  /* ---------- o modo no escuro ---------- */

  function entrarNaSala(s: number, pela: Lado | null) {
    if (!mapa) return;
    const primeira = !visitadas.has(s);
    sala = s;
    visitadas.add(s);
    const portas = mapa.portas[s];
    abertas = {
      cima: (portas?.cima ?? -1) >= 0,
      baixo: (portas?.baixo ?? -1) >= 0,
      esquerda: (portas?.esquerda ?? -1) >= 0,
      direita: (portas?.direita ?? -1) >= 0,
    };
    /* cada sala com um dos quatro ambientes: ajuda a saber onde se está */
    paleta = paletaDoAndar((s % 4) + 1, false);
    pilares =
      s === mapa.saida ? (PILARES[1] ?? []) : (PILARES[1 + (s % 5)] ?? []);
    desenharFundo();
    inimigos = [];
    tiros = [];
    surgimentos = [];
    ondas = [];
    ambiente = [];
    restos = [];
    const lugar = pela ? entradaPela(pela) : { x: 160, y: 130 };
    Object.assign(aya, {
      x: lugar.x,
      y: lugar.y,
      dash: 0,
      kx: 0,
      ky: 0,
      rastro: [],
    });
    camX = aya.x;
    camY = aya.y;
    escondida = -1;
    pilhaNoChao = null;
    if (mapa.pilhas.includes(s) && !pilhasPegas.has(s)) {
      let ponto = lugaresDasPilhas.get(s);
      if (!ponto) {
        ponto = { x: 100, y: 60 };
        for (let k = 0; k < 60; k += 1) {
          const x = SALA.x0 + 26 + aleatorio() * (SALA.x1 - SALA.x0 - 52);
          const y = SALA.y0 + 20 + aleatorio() * (SALA.y1 - SALA.y0 - 40);
          if (livre(x, y, 7) && Math.hypot(x - aya.x, y - aya.y) > 50) {
            ponto = { x, y };
            break;
          }
        }
        lugaresDasPilhas.set(s, ponto);
      }
      pilhaNoChao = { ...ponto };
    }
    chave = null;
    if (mapa.chaves.includes(s) && !chavesPegas.has(s)) {
      let ponto = lugaresDasChaves.get(s);
      if (!ponto) {
        ponto = { x: 160, y: 60 };
        for (let k = 0; k < 60; k += 1) {
          const x = SALA.x0 + 30 + aleatorio() * (SALA.x1 - SALA.x0 - 60);
          const y = SALA.y0 + 24 + aleatorio() * (SALA.y1 - SALA.y0 - 48);
          if (livre(x, y, 8) && Math.hypot(x - aya.x, y - aya.y) > 70) {
            ponto = { x, y };
            break;
          }
        }
        lugaresDasChaves.set(s, ponto);
      }
      chave = { ...ponto };
    }
    /* na primeira visita, às vezes uma traça no escuro */
    if (primeira && s !== mapa.inicio && aleatorio() < 0.4) {
      let x = 160;
      let y = 60;
      for (let k = 0; k < 40; k += 1) {
        x = SALA.x0 + 20 + aleatorio() * (SALA.x1 - SALA.x0 - 40);
        y = SALA.y0 + 16 + aleatorio() * (SALA.y1 - SALA.y0 - 32);
        if (Math.hypot(x - aya.x, y - aya.y) > 90 && livre(x, y, 9)) break;
      }
      surgimentos.push({ tipo: "traca", x, y, espera: 60, elite: false });
    }
    if (vivo.sala === s) {
      /* entrou na sala dele: ele está do outro lado e demora a reagir */
      vivo.fase = "caca";
      vivo.espera = 50;
      vivo.foco = 0;
      vivo.viu = false;
      vivo.alvo = -1;
      vivo.x = aya.x < 160 ? SALA.x1 - 30 : SALA.x0 + 30;
      vivo.y = aya.y < 93 ? SALA.y1 - 30 : SALA.y0 + 30;
      som("vivo");
    }
  }

  function trocarDeSala(destino: number, pela: Lado) {
    const deOnde = sala;
    const cacava = vivo.sala === deOnde && vivo.fase === "caca";
    entrarNaSala(destino, pela);
    if (vivo.sala === deOnde) {
      /* se caçava, vem atrás pela mesma porta, logo depois */
      vivo.fase = "vaga";
      vivo.seguindo = cacava;
      vivo.alvo = -1;
      vivo.espera = cacava ? 110 : furiaDoVivo(chavesPegas.size).passagem;
    }
  }

  /* O Arquivo-Vivo entra na sala da Aya pela porta que vem de `de`. */
  function entrarOVivo(de: number) {
    const lado = LADOS.find((l) => mapa?.portas[sala]?.[l] === de) ?? "cima";
    const p = entradaPela(lado);
    Object.assign(vivo, {
      x: p.x,
      y: p.y,
      fase: escondida >= 0 ? "procura" : "caca",
      espera: escondida >= 0 ? PROCURA : 24,
      foco: 0,
      viu: false,
      alvo: -1,
    });
    if (escondida >= 0) novoPontoDeProcura();
    som("rangido");
    som("vivo");
  }

  /*
    Barulho: o dash e a bicada se ouvem de longe (andar não). Se ele ouve,
    vem até a sala do barulho, sem demorar.
  */
  function fazerBarulho(ruido: Ruido) {
    if (modo !== "escuro" || !mapa) return;
    if (vivo.sala === sala) {
      if (vivo.fase === "procura") vivo.fase = "caca";
      return;
    }
    const d = distancias(mapa.portas, vivo.sala)[sala] ?? -1;
    if (!ouve(d, ruido)) return;
    vivo.alvo = sala;
    vivo.espera = Math.min(vivo.espera, 45);
  }

  /* Bicar de frente para a gaveta de um arquivo: a Aya entra; de novo, sai. */
  function alternarEsconderijo() {
    if (escondida >= 0) {
      sairDoEsconderijo();
      return true;
    }
    const i = esconderijoPerto(aya.x, aya.y, pilares);
    const p = pilares[i];
    if (i < 0 || !p || aya.dash > 0) return false;
    escondida = i;
    focando = false;
    aya.x = p[0] + p[2] / 2;
    aya.y = p[1] + p[3] + 5;
    aya.vx = 0;
    aya.vy = 0;
    som("rangido");
    if (vivo.sala === sala && vivo.fase !== "foge" && vivo.fase !== "tonto") {
      /* perto, ele viu: vai abrir; longe, procura pela sala */
      const d = Math.hypot(vivo.x - aya.x, vivo.y - aya.y);
      vivo.viu = d < VISTA_DO_VIVO;
      if (!vivo.viu) {
        vivo.fase = "procura";
        vivo.espera = PROCURA;
        novoPontoDeProcura();
      } else vivo.fase = "caca";
    }
    return true;
  }

  function sairDoEsconderijo() {
    escondida = -1;
    aya.y += 4;
    som("rangido");
    if (vivo.sala === sala) vivo.viu = false;
  }

  /* Escondida: a lanterna apagada, o fôlego acabando; sem ar, ela arfa. */
  function passoEscondida() {
    folego -= 1;
    if (aya.esperaBicada > 0) aya.esperaBicada -= 1;
    pilha = pilhaDepois(pilha, false);
    if (folego <= 0) {
      folego = Math.round(FOLEGO * 0.4);
      sairDoEsconderijo();
      som("folego");
      fazerBarulho("folego");
      if (vivo.sala === sala && vivo.fase === "procura") vivo.fase = "caca";
    }
    passoDoVivo();
    passoDoCoracao();
    passoDoSomLonge();
  }

  function novoPontoDeProcura() {
    for (let k = 0; k < 20; k += 1) {
      const x = SALA.x0 + 24 + aleatorio() * (SALA.x1 - SALA.x0 - 48);
      const y = SALA.y0 + 20 + aleatorio() * (SALA.y1 - SALA.y0 - 40);
      if (livre(x, y, 9)) {
        vivo.px = x;
        vivo.py = y;
        return;
      }
    }
  }

  function atordoar(quadros: number) {
    vivo.fase = "tonto";
    vivo.espera = quadros;
    vivo.foco = 0;
    som("acerto");
    soltarParticulas(
      vivo.x,
      vivo.y - 8,
      12,
      [COR.ouro, COR.branco],
      1.6,
      0,
      1,
      true,
    );
  }

  /* A porta da sala mais longe da Aya (por onde ele foge). */
  function portaMaisLonge(): Lado | null {
    let melhor: Lado | null = null;
    let maior = -1;
    for (const l of LADOS) {
      if (!abertas[l]) continue;
      const p = entradaPela(l);
      const d = Math.hypot(p.x - aya.x, p.y - aya.y);
      if (d > maior) {
        maior = d;
        melhor = l;
      }
    }
    return melhor;
  }

  /* Os passos dele, da esquerda ou da direita, abafados atrás da porta. */
  function passoDoVivoSoa(salas: number, cada: number) {
    passos += 1;
    if (passos < cada) return;
    passos = 0;
    const px = Math.hypot(vivo.x - aya.x, vivo.y - aya.y);
    const { volume, abafado } = volumeDosPassos(salas, px);
    if (volume <= 0) return;
    som("passo", {
      volume,
      abafado,
      pan: salas === 0 ? panoramica(vivo.x - aya.x) : 0,
    });
  }

  function passoDoVivo() {
    if (!mapa) return;
    const v = vivo;
    const furia = furiaDoVivo(chavesPegas.size);
    v.t += 1;
    if (v.sala !== sala) {
      const salas = distancias(mapa.portas, sala)[v.sala] ?? 9;
      if (salas === 1) passoDoVivoSoa(1, 50);
      v.espera -= 1;
      if (v.espera > 0) return;
      const vizinha = LADOS.some((l) => mapa?.portas[v.sala]?.[l] === sala);
      const de = v.sala;
      if (v.alvo >= 0 && v.alvo !== v.sala) {
        /* vai atrás do barulho, porta a porta */
        const l = caminho(mapa.portas, v.sala, v.alvo);
        v.sala = l ? (mapa.portas[v.sala]?.[l] ?? v.sala) : v.sala;
        if (v.sala === v.alvo) v.alvo = -1;
      } else if (v.seguindo && vizinha) v.sala = sala;
      else
        v.sala = proximaSalaDoVivo(
          mapa,
          v.sala,
          sala,
          aleatorio,
          furia.vemAtras,
        );
      v.seguindo = false;
      v.espera = furia.passagem;
      if (v.sala === sala) entrarOVivo(de);
      return;
    }
    const lanterna = { x: aya.x, y: aya.y, fx: aya.fx, fy: aya.fy };
    const naLanterna =
      escondida < 0 && focando && naLuz(lanterna, v.x, v.y - 6, true);
    const distancia = Math.hypot(aya.x - v.x, aya.y - v.y);
    if (v.fase === "caca") {
      if (v.espera > 0) {
        v.espera -= 1;
        return;
      }
      if (escondida >= 0 && !v.viu) {
        v.fase = "procura";
        v.espera = PROCURA;
        novoPontoDeProcura();
        return;
      }
      v.foco = naLanterna ? v.foco + 1 : Math.max(0, v.foco - 2);
      if (v.foco >= FOCO_QUE_ATORDOA) {
        atordoar(ATORDOADO);
        return;
      }
      passoDoVivoSoa(0, 22);
      const dx = aya.x - v.x;
      const dy = aya.y - v.y;
      const d = distancia || 1;
      const vel = furia.velocidade * (naLanterna ? 0.35 : 1);
      mover(v, (dx / d) * vel, (dy / d) * vel, 9);
      if (d < 13) {
        /* viu onde ela se escondeu: abre a gaveta */
        if (escondida >= 0) sairDoEsconderijo();
        if (ferir(v.x, v.y)) atordoar(70);
      }
    } else if (v.fase === "procura") {
      passoDoVivoSoa(0, 34);
      v.espera -= 1;
      /* ela saiu do arquivo perto dele: ele vê */
      if (escondida < 0 && distancia < VISTA_DO_VIVO + 30) {
        v.fase = "caca";
        return;
      }
      const dx = v.px - v.x;
      const dy = v.py - v.y;
      const d = Math.hypot(dx, dy);
      if (d < 4) novoPontoDeProcura();
      else if (mover(v, (dx / d) * 0.6, (dy / d) * 0.6, 9))
        novoPontoDeProcura();
      if (v.espera <= 0) {
        v.fase = "foge";
        v.saida = portaMaisLonge();
      }
    } else if (v.fase === "tonto") {
      v.espera -= 1;
      if (v.espera <= 0) {
        v.fase = "foge";
        v.saida = portaMaisLonge();
      }
    } else if (v.fase === "foge") {
      const lado = v.saida;
      const destino = lado ? (mapa.portas[sala]?.[lado] ?? -1) : -1;
      if (!lado || destino < 0) {
        v.fase = "caca";
        return;
      }
      passoDoVivoSoa(0, 26);
      const alvo = entradaPela(lado);
      const fora = {
        x: alvo.x + (lado === "esquerda" ? -24 : lado === "direita" ? 24 : 0),
        y: alvo.y + (lado === "cima" ? -24 : lado === "baixo" ? 24 : 0),
      };
      const dx = fora.x - v.x;
      const dy = fora.y - v.y;
      const d = Math.hypot(dx, dy);
      if (d < 3) {
        v.sala = destino;
        v.fase = "vaga";
        v.viu = false;
        v.espera = Math.round(furia.passagem * 1.5);
        som("rangido");
        return;
      }
      v.x += (dx / d) * 1.4;
      v.y += (dy / d) * 1.4;
    }
  }

  /* O coração da Aya: bate mais rápido quanto mais perto ele está. */
  function passoDoCoracao() {
    if (!mapa) return;
    const salas =
      vivo.sala === sala ? 0 : (distancias(mapa.portas, sala)[vivo.sala] ?? 9);
    const intervalo = batidaDoCoracao(
      salas,
      Math.hypot(vivo.x - aya.x, vivo.y - aya.y),
    );
    if (segundaBatida > 0) {
      segundaBatida -= 1;
      if (segundaBatida === 0) som("coracao");
    }
    if (!intervalo) {
      batida = 0;
      return;
    }
    batida += 1;
    if (batida >= intervalo) {
      batida = 0;
      segundaBatida = 9;
      pulso = salas === 0 ? 1 : 0.5;
      som("coracao");
    }
  }

  /* De vez em quando, longe: uma porta que bate, algo que se arrasta. */
  function passoDoSomLonge() {
    barulhoLonge -= 1;
    if (barulhoLonge > 0) return;
    barulhoLonge = 1200 + Math.round(aleatorio() * 1500);
    som(aleatorio() < 0.5 ? "portaLonge" : "arrasto", {
      volume: 0.7,
      abafado: true,
      pan: aleatorio() * 2 - 1,
    });
  }

  function passoDoEscuro() {
    if (!mapa) return;
    const lado = saiuPor(aya.x, aya.y);
    const destino = lado ? (mapa.portas[sala]?.[lado] ?? -1) : -1;
    if (lado && destino >= 0) {
      trocarDeSala(destino, OPOSTO[lado]);
      return;
    }
    const ch = chave;
    if (ch && Math.hypot(aya.x - ch.x, aya.y - ch.y) < 11) {
      chavesPegas.add(sala);
      chave = null;
      som("chave");
      onda(ch.x, ch.y, 26, COR.ouro);
      soltarParticulas(ch.x, ch.y, 16, [COR.ouro, COR.branco], 1.8, 0, 1, true);
      /* cada chave o deixa pior; com a última, ele sabe onde ela está */
      if (chavesPegas.size >= CHAVES) {
        aviso = { texto: "Ele sabe onde você está", t: 150 };
        if (vivo.sala !== sala) {
          vivo.alvo = sala;
          vivo.espera = Math.min(vivo.espera, 90);
        }
        som("vivo");
      } else
        aviso = {
          texto:
            chavesPegas.size === 1 ? "Algo acordou" : "Ele está mais rápido",
          t: 120,
        };
    }
    const pc = pilhaNoChao;
    if (pc && Math.hypot(aya.x - pc.x, aya.y - pc.y) < 10) {
      pilhasPegas.add(sala);
      pilhaNoChao = null;
      pilha = Math.min(PILHA_CHEIA, pilha + PILHA_ACHADA);
      som("chave", { volume: 0.5 });
      soltarParticulas(pc.x, pc.y, 8, [COR.branco], 1.2, 0, 1, true);
    }
    if (sala === mapa.saida) {
      const perto = Math.hypot(aya.x - ALCAPAO.x, aya.y - ALCAPAO.y) < 12;
      if (perto && chavesPegas.size >= CHAVES) {
        vencer();
        return;
      }
      if (perto && !pertoDoAlcapao) som("trancado");
      pertoDoAlcapao = perto;
    }
    focando = teclas.has("pena") && (focando ? pilha > 0 : pilha > 10);
    pilha = pilhaDepois(pilha, focando);
    passoDoVivo();
    passoDoCoracao();
    passoDoSomLonge();
  }

  function vencer() {
    fuga = "venceu";
    estado = "caindo";
    trilha.parar();
    espera = 50;
    som("porta");
    soltarParticulas(aya.x, aya.y, 30, [COR.ouro, COR.branco], 2.5, 0, 1, true);
  }

  function terminar() {
    estado = "morte";
    trilha.parar();
    if (modo === "escuro") {
      mudarTela({
        tipo: "fimDoEscuro",
        venceu: fuga === "venceu",
        tempo: relogio(tempo),
        chaves: chavesPegas.size,
      });
      return;
    }
    const partida: Partida = { andar, derrotados, chefesVencidos };
    opcoes.aoTerminarPartida(partida);
    mudarTela({ tipo: "morte", tempo: relogio(tempo), ...partida });
  }

  function passoDoAmbiente() {
    /* no escuro, a poeira que brilha entregaria a sala */
    if (modo === "escuro") return;
    const tipo = paleta.ambiente;
    if (ambiente.length < 34 && aleatorio() < 0.5) {
      ambiente.push({
        x: SALA.x0 + aleatorio() * (SALA.x1 - SALA.x0),
        y:
          tipo === "brasa"
            ? SALA.y1
            : tipo === "neve"
              ? SALA.y0
              : SALA.y0 + aleatorio() * (SALA.y1 - SALA.y0),
        vx: (aleatorio() - 0.5) * 0.2,
        vy:
          tipo === "brasa"
            ? -0.25 - aleatorio() * 0.3
            : tipo === "neve"
              ? 0.2 + aleatorio() * 0.2
              : (aleatorio() - 0.5) * 0.15,
        a: 0,
        v: 200 + aleatorio() * 200,
        f: aleatorio() * TAU,
      });
    }
    for (const a of ambiente) {
      a.x += a.vx + (tipo === "vagalume" ? Math.sin(t * 0.03 + a.f) * 0.2 : 0);
      a.y += a.vy;
      a.v -= 1;
      a.a =
        Math.min(1, a.v / 60, (400 - a.v) / 60) *
        (tipo === "vagalume" ? 0.5 + 0.5 * Math.sin(t * 0.08 + a.f) : 0.6);
    }
    ambiente = ambiente.filter(
      (a) => a.v > 0 && a.y > SALA.y0 - 4 && a.y < SALA.y1 + 4,
    );
  }

  function quadro() {
    t += 1;
    passo();
    passoDoAmbiente();
    for (const p of particulas) {
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.93;
      p.vy = p.vy * 0.93 + p.gravidade;
      p.v -= p.queda;
    }
    particulas = particulas.filter((p) => p.v > 0);
    for (const o of ondas) {
      o.r += (o.max - o.r) * 0.12;
      o.v -= 0.04;
    }
    ondas = ondas.filter((o) => o.v > 0);
    for (const r of restos) {
      r.t += 1;
      r.e.x += r.e.kx;
      r.e.y += r.e.ky;
      r.e.kx *= 0.85;
      r.e.ky *= 0.85;
      if (r.e.flash > 0) r.e.flash -= 1;
    }
    restos = restos.filter((r) => r.t < QUEDA);
    if (gaveta && gaveta.flash > 0) gaveta.flash -= 1;
    /* a gaveta ainda fechada brilha de vez em quando: quem repara, acha */
    const gp = gaveta && !gaveta.aberta ? pilares[gaveta.pilar] : undefined;
    if (gp && t % 70 === 0)
      soltarParticulas(
        gp[0] + 2 + aleatorio() * (gp[2] - 4),
        gp[1] + gp[3] - 4,
        1,
        [COR.ouro],
        0.4,
        -0.01,
        1,
        true,
      );
    tremor *= 0.86;
    if (tremor < 0.3) tremor = 0;
    pulso *= 0.9;
    if (aviso) {
      aviso.t -= 1;
      if (aviso.t <= 0) aviso = null;
    }
    if (clarao) {
      clarao.v -= 0.03;
      if (clarao.v <= 0) clarao = null;
    }
    if (t % 10 === 0) placar();
    camX = seguir(camX, aya.x, 0.12);
    camY = seguir(camY, aya.y, 0.12);
    for (const [acao, n] of guardados)
      if (n <= 1) guardados.delete(acao);
      else guardados.set(acao, n - 1);
  }

  /* ---------- desenho ---------- */

  function sprite(
    c: Contexto,
    grade: readonly string[],
    x: number,
    y: number,
    espelhar: boolean,
    cores: Readonly<Record<string, string>>,
    cor?: string,
  ) {
    const w = grade[0]?.length ?? 0;
    grade.forEach((linha, j) => {
      for (let i = 0; i < w; i += 1) {
        const ch = linha[i];
        if (!ch || ch === ".") continue;
        c.fillStyle = cor ?? cores[ch] ?? COR.branco;
        c.fillRect(x + (espelhar ? w - 1 - i : i), y + j, 1, 1);
      }
    });
  }

  /* A sombra de contato, macia e oval, de quem está no chão. */
  function sombra(c: Contexto, x: number, y: number, w: number) {
    if (!sombraMacia) return;
    const antes = c.shadowColor;
    c.shadowColor = "transparent";
    const largura = w * 1.5;
    c.drawImage(
      sombraMacia,
      x - largura / 2 + 0.75,
      y - largura / 5,
      largura,
      largura / 2.5,
    );
    c.shadowColor = antes;
  }

  function somar(c: Contexto, desenho: () => void) {
    const antes = c.shadowColor;
    c.shadowColor = "transparent";
    c.globalCompositeOperation = "lighter";
    desenho();
    c.globalCompositeOperation = "source-over";
    c.shadowColor = antes;
  }

  /* Desenha com o corpo esticado ou amassado em volta do ponto (x, base). */
  function comCorpo(
    c: Contexto,
    x: number,
    base: number,
    sx: number,
    sy: number,
    giro: number,
    desenho: () => void,
  ) {
    c.save();
    c.translate(x, base);
    if (giro) c.rotate(giro);
    c.scale(sx, sy);
    c.translate(-x, -base);
    desenho();
    c.restore();
  }

  /* O inimigo vivo: surge crescendo, balança ao andar e amassa no golpe. */
  function desenharInimigoVivo(c: Contexto, e: Inimigo) {
    const nasce =
      e.idade < 12
        ? (e.idade / 12) * (1 + 0.35 * Math.sin((e.idade / 12) * Math.PI))
        : 1;
    const v = Math.hypot(e.vx, e.vy);
    const anda = Math.sin(e.anim * 0.35) * Math.min(0.12, v * 0.14);
    const golpe = e.flash > 0 ? (e.flash / 10) * 0.35 : 0;
    comCorpo(
      c,
      e.x,
      e.y + 5,
      nasce * (1 + anda + golpe),
      nasce * (1 - anda - golpe),
      0,
      () => desenharInimigo(c, e),
    );
  }

  /* O derrotado: pisca, gira, encolhe e some. */
  function desenharResto(c: Contexto, r: { e: Inimigo; t: number }) {
    const p = r.t / QUEDA;
    c.globalAlpha = 1 - p * p;
    comCorpo(
      c,
      r.e.x,
      r.e.y,
      (1 - p) * (1 + p * 0.6),
      1 - p,
      p * 1.4 * (r.e.kx >= 0 ? 1 : -1),
      () => desenharInimigo(c, r.e),
    );
    c.globalAlpha = 1;
  }

  /* A gaveta secreta na frente do pilar: um friso dourado que racha a cada bicada. */
  function desenharGaveta(c: Contexto) {
    const gv = gaveta;
    const p = gv ? pilares[gv.pilar] : undefined;
    if (!gv || !p) return;
    const [x, y, w, h] = p;
    const frente = y + h - 9;
    if (gv.aberta) {
      c.fillStyle = COR.pupila;
      c.fillRect(x + 2, frente + 3, w - 4, 5);
      c.fillStyle = COR.ouro;
      c.fillRect(x + 2, frente + 8, w - 4, 1);
      return;
    }
    c.fillStyle = gv.flash > 0 && gv.flash % 2 === 0 ? COR.branco : COR.ouro;
    c.globalAlpha = 0.55 + 0.25 * Math.sin(t * 0.08);
    c.fillRect(x + 3, frente + 5, w - 6, 1);
    c.globalAlpha = 1;
    c.fillStyle = COR.pupila;
    for (let k = 0; k < gv.golpes; k += 1) {
      const cx = x + 4 + ((k * 5) % (w - 6));
      c.fillRect(cx, frente + 2, 1, 3);
      c.fillRect(cx + 1, frente + 4, 1, 3);
    }
  }

  function desenharInimigo(c: Contexto, e: Inimigo) {
    const x = Math.round(e.x);
    const y = Math.round(e.y);
    const fl = e.flash > 0 && e.flash % 2 === 0;
    const cor = (normal: string) => (fl ? COR.branco : normal);
    if (e.elite)
      somar(c, () =>
        c.drawImage(brilho(COR.vermelhoVivo), x - 14, y - 14, 28, 28),
      );
    if (e.tipo === "traca") {
      sombra(c, x, y + 6, 8);
      const a = (e.anim >> 3) % 2;
      c.fillStyle = cor("#c9b8a0");
      c.fillRect(x - 6, y - 3 - a, 4, 4 + a);
      c.fillRect(x + 2, y - 3 - a, 4, 4 + a);
      c.fillStyle = cor("#8a7a60");
      c.fillRect(x - 5, y - 1, 2, 2);
      c.fillRect(x + 3, y - 1, 2, 2);
      c.fillStyle = cor("#6b4520");
      c.fillRect(x - 1, y - 3, 3, 7);
      c.fillStyle = COR.branco;
      c.fillRect(x - 1, y - 3, 1, 1);
      c.fillRect(x + 1, y - 3, 1, 1);
      c.fillStyle = cor("#6b4520");
      c.fillRect(x - 2, y - 5, 1, 2);
      c.fillRect(x + 2, y - 5, 1, 2);
    } else if (e.tipo === "clipe") {
      sombra(c, x, y + 6, 8);
      const encolhe = e.fase !== "pula" && e.espera < 14 ? 1 : 0;
      c.fillStyle = cor(encolhe && e.espera % 4 < 2 ? COR.ouro : "#c7d0dc");
      const h = 10 - encolhe * 3;
      const yy = y - 5 + encolhe * 3;
      c.fillRect(x - 3, yy, 1, h);
      c.fillRect(x + 2, yy, 1, h - 2);
      c.fillRect(x - 3, yy, 6, 1);
      c.fillRect(x - 1, yy + 2, 1, h - 3);
      c.fillRect(x - 1, yy + h - 1, 4, 1);
      c.fillStyle = COR.pupila;
      c.fillRect(x - 1, yy + 3, 1, 1);
      c.fillRect(x + 1, yy + 3, 1, 1);
    } else if (e.tipo === "carimbo") {
      sombra(c, x, y + 7, 12);
      if (e.fase === "mira") {
        const r = Math.round(((32 - e.espera) / 32) * 10) + 2;
        c.fillStyle =
          e.espera % 6 < 3 ? "rgba(255,90,74,.7)" : "rgba(255,90,74,.3)";
        c.fillRect(x - r, y + 6, r * 2, 1);
        c.fillRect(x - 1, y + 6 - r / 3, 2, ((r * 2) / 3) | 0);
      }
      const sobe = e.fase === "mira" ? -(((32 - e.espera) / 8) | 0) : 0;
      c.fillStyle = cor("#854f0b");
      c.fillRect(x - 2, y - 9 + sobe, 4, 6);
      c.fillStyle = cor("#633806");
      c.fillRect(x - 4, y - 11 + sobe, 8, 3);
      c.fillStyle = cor("#a32d2d");
      c.fillRect(x - 6, y - 3 + sobe, 12, 7);
      c.fillStyle = cor("#791f1f");
      c.fillRect(x - 6, y + 3 + sobe, 12, 2);
      c.fillStyle = COR.ouro;
      c.fillRect(x - 3, y - 1 + sobe, 2, 2);
      c.fillRect(x + 1, y - 1 + sobe, 2, 2);
    } else {
      sombra(c, x, y + 5, 12);
      const o = e.recuo > 0 ? -(Math.sign(aya.x - x) || 1) : 0;
      c.fillStyle = cor("#2c3038");
      c.fillRect(x - 6 + o, y - 1, 12, 5);
      c.fillStyle = cor("#6b7685");
      c.fillRect(x - 6 + o, y - 4, 11, 3);
      c.fillStyle = cor("#8a94a6");
      c.fillRect(x - 6 + o, y - 4, 11, 1);
      c.fillStyle =
        e.espera < 14 && e.espera % 4 < 2 ? COR.branco : COR.vermelho;
      c.fillRect(x + 3 + o, y - 3, 2, 1);
      c.fillRect(x - 4 + o, y + 1, 8, 1);
    }
    if (e.max > 3 && e.vida < e.max) {
      c.fillStyle = "#000000";
      c.fillRect(x - 5, y - 13, 10, 2);
      c.fillStyle = e.elite ? COR.vermelho : COR.ouro;
      c.fillRect(x - 5, y - 13, Math.ceil((10 * e.vida) / e.max), 2);
    }
  }

  function desenharChefe(c: Contexto, ch: Chefe) {
    const x = Math.round(ch.x);
    const y = Math.round(ch.y);
    const fl = ch.flash > 0 && ch.flash % 2 === 0;
    const cor = (normal: string) => (fl ? COR.branco : normal);
    sombra(c, x, y + 24, 30);
    somar(c, () =>
      c.drawImage(
        brilho(ch.fase === 3 ? COR.vermelhoVivo : COR.ouro),
        x - 40,
        y - 40,
        80,
        80,
      ),
    );
    const treme = ch.intocavel > 0 ? ((ch.t >> 1) % 2 ? 1 : -1) : 0;
    c.fillStyle = cor("#2a2108");
    c.fillRect(x - 17 + treme, y - 22, 34, 46);
    c.fillStyle = cor("#463710");
    c.fillRect(x - 16 + treme, y - 21, 32, 44);
    for (let k = 0; k < 4; k += 1) {
      const yy = y - 19 + k * 11;
      const aberta = ch.fase >= 2 && ((ch.t >> 4) + k) % 3 === 0 ? 2 : 0;
      c.fillStyle = cor("#7a5f1c");
      c.fillRect(x - 14 + treme, yy + aberta, 28, 9);
      c.fillStyle = cor("#5a4512");
      c.fillRect(x - 14 + treme, yy + 8 + aberta, 28, 1);
      c.fillStyle = "#fac775";
      c.fillRect(x - 3 + treme, yy + 3 + aberta, 6, 2);
    }
    const olho =
      ch.fase === 3 ? COR.vermelhoVivo : ch.fase === 2 ? COR.brasa : COR.ouro;
    c.fillStyle = COR.pupila;
    c.fillRect(x - 11 + treme, y - 18, 22, 5);
    c.fillStyle = olho;
    const ol = Math.round((aya.x - ch.x) / 60);
    c.fillRect(x - 8 + treme + ol, y - 17, 3, 3);
    c.fillRect(x + 5 + treme + ol, y - 17, 3, 3);
    somar(c, () => {
      c.drawImage(brilho(olho), x - 14 + ol, y - 22, 12, 12);
      c.drawImage(brilho(olho), x - 1 + ol, y - 22, 12, 12);
    });
  }

  function desenharAya(c: Contexto) {
    const x = Math.round(aya.x);
    const y = Math.round(aya.y);
    sombra(c, x, y + 3, 9);
    for (const r of aya.rastro) {
      c.globalAlpha = r.v * 0.5;
      sprite(
        c,
        AYA_NO_DASH,
        Math.round(r.x) - 6,
        Math.round(r.y) - 9,
        r.o < 0,
        CORES_DA_AYA,
        COR.azul,
      );
    }
    c.globalAlpha = 1;
    if (aya.intocavel > 0 && aya.dash === 0 && (aya.intocavel >> 2) % 2)
      c.globalAlpha = 0.35;
    const anda = Math.hypot(aya.vx, aya.vy) > 0.3 && (t >> 3) % 2 === 1;
    const grade = aya.dash > 0 ? AYA_NO_DASH : anda ? AYA_ANDANDO : AYA;
    const movendo = Math.hypot(aya.vx, aya.vy);
    const balanca = movendo > 0.3 ? Math.sin(t * 0.45) * 0.07 : 0;
    const estica = aya.bicada > 6 ? 0.14 : aya.dash > 0 ? 0.18 : 0;
    const amassa = aya.intocavel > 88 ? 0.2 : 0;
    const lado = aya.olha < 0 ? -1 : 1;
    const avanca = aya.bicada > 5 ? 2 : 0;
    comCorpo(
      c,
      x + aya.fx * avanca,
      y + 3,
      1 + estica + amassa - balanca,
      1 - estica * 0.6 - amassa + balanca,
      Math.max(-0.18, Math.min(0.18, aya.vx * 0.07)) * (movendo > 0.3 ? 1 : 0) +
        (aya.dash > 0 ? 0.12 * lado : 0),
      () => {
        const ox = aya.fx * avanca;
        const oy = aya.fy * avanca;
        /* a espessura da figura: a mesma silhueta, escura, um pixel abaixo */
        sprite(
          c,
          grade,
          x - 5.5 + ox,
          y - 8 - (anda ? 1 : 0) + oy,
          aya.olha < 0,
          CORES_DA_AYA,
          "rgba(6,8,20,.55)",
        );
        sprite(
          c,
          grade,
          x - 6 + ox,
          y - 9 - (anda ? 1 : 0) + oy,
          aya.olha < 0,
          CORES_DA_AYA,
        );
      },
    );
    c.globalAlpha = 1;
    /* a bicada: um arco largo e claro que varre a frente da Aya */
    if (aya.bicada > 2) {
      const a = Math.atan2(aya.fy, aya.fx);
      const alcance = ALCANCE_DA_BICADA * atr.alcance;
      const pr = (11 - aya.bicada) / 8;
      const abre = 1.5;
      c.lineCap = "round";
      c.globalAlpha = Math.min(1, aya.bicada / 6);
      c.strokeStyle = "#bfe0ff";
      c.lineWidth = 5;
      c.beginPath();
      c.arc(x, y - 2, alcance - 3, a - abre, a - abre + 2 * abre * pr);
      c.stroke();
      c.strokeStyle = COR.branco;
      c.lineWidth = 2.5;
      c.beginPath();
      c.arc(x, y - 2, alcance - 3, a - abre, a - abre + 2 * abre * pr);
      c.stroke();
      c.globalAlpha = 1;
    }
  }

  /* O quadro: a cena, o pedaço que a câmera enquadra e o painel por cima. */
  function desenhar() {
    if (!g || !cg || !cena) return;
    if (medirDeNovo) medir();
    desenharCena(cg);
    const q = enquadrar(camX, camY, zoomDoAndar(ehAndarDeChefe(andar)));
    vista?.compor(g, cena, q);
    const k = canvas.width / LARGURA;
    g.setTransform(k, 0, 0, k, 0, 0);
    if (clarao) {
      g.fillStyle = `rgba(${clarao.cor},${clarao.v})`;
      g.fillRect(0, 0, LARGURA, ALTURA);
    }
    if (modo === "escuro") {
      desenharPulso(g);
      desenharGranulado(g);
    } else if (estado === "jogo" || estado === "limpo") desenharMarcas(g, q);
    if (estado !== "menu") desenharPainel(g);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  /* Quem está fora da tela: uma seta na borda, vermelha (inimigo) ou do
     tom da porta (a saída aberta). */
  function desenharMarcas(c: Contexto, q: Quadro) {
    const seta = (px: number, py: number, cor: string) => {
      const m = marcaNaBorda(px, py, q);
      if (!m) return;
      c.save();
      c.translate(m.x, m.y);
      c.rotate(m.angulo);
      c.fillStyle = "rgba(6,8,20,.6)";
      c.beginPath();
      c.moveTo(6, 0);
      c.lineTo(-4, -5);
      c.lineTo(-4, 5);
      c.closePath();
      c.fill();
      c.fillStyle = cor;
      c.beginPath();
      c.moveTo(4.5, 0);
      c.lineTo(-3, -3.5);
      c.lineTo(-3, 3.5);
      c.closePath();
      c.fill();
      c.restore();
    };
    for (const e of inimigos) seta(e.x, e.y, COR.vermelho);
    for (const s of surgimentos) seta(s.x, s.y, COR.branco);
    if (chefe) seta(chefe.x, chefe.y, COR.ouro);
    if (porta) seta(160, 6, paleta.borda);
  }

  /* As brasas (aviso pulsando, depois o fogo) e as rajadas de vento. */
  /*
    O coração na borda da tela: um vermelho que pulsa com a batida (com
    movimento reduzido, fica parado, mais forte quanto mais perto).
  */
  function desenharPulso(c: Contexto) {
    if (!mapa || (estado !== "jogo" && estado !== "titulo")) return;
    const salas =
      vivo.sala === sala ? 0 : (distancias(mapa.portas, sala)[vivo.sala] ?? 9);
    const forca = calmo ? (salas === 0 ? 0.6 : salas === 1 ? 0.3 : 0) : pulso;
    if (forca < 0.03) return;
    const gr = c.createRadialGradient(160, 90, 70, 160, 90, 190);
    gr.addColorStop(0, "rgba(120,10,16,0)");
    gr.addColorStop(1, `rgba(120,10,16,${(forca * 0.45).toFixed(3)})`);
    c.fillStyle = gr;
    c.fillRect(0, 0, LARGURA, ALTURA);
  }

  /* O granulado de filme por cima do escuro (parado com movimento reduzido). */
  function desenharGranulado(c: Contexto) {
    const gr = granulados[calmo ? 0 : (t >> 2) % granulados.length];
    if (!gr || estado === "menu") return;
    const dx = calmo ? 0 : ((t * 37) % 7) - 3;
    const dy = calmo ? 0 : ((t * 53) % 5) - 2;
    c.globalAlpha = 0.035;
    c.drawImage(gr, dx - 4, dy - 4, LARGURA + 8, ALTURA + 8);
    c.globalAlpha = 1;
  }

  /* A pilha da lanterna, no chão. */
  function desenharPilha(c: Contexto, p: { x: number; y: number }) {
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    sombra(c, x, y + 4, 5);
    c.fillStyle = "#3a3f4a";
    c.fillRect(x - 2, y - 4, 5, 8);
    c.fillStyle = COR.ouro;
    c.fillRect(x - 2, y - 4, 5, 2);
    c.fillRect(x - 1, y - 5, 3, 1);
    c.fillStyle = COR.branco;
    c.fillRect(x - 2, y - 1, 1, 3);
  }

  /* Na gaveta do arquivo, os olhos da Aya pela fresta. */
  function desenharEscondida(c: Contexto) {
    const p = pilares[escondida];
    if (!p) return;
    const x = Math.round(p[0] + p[2] / 2);
    const y = Math.round(p[1] + p[3] - 5);
    c.fillStyle = COR.pupila;
    c.fillRect(x - 5, y, 10, 2);
    if ((t >> 5) % 7 !== 0) {
      c.fillStyle = COR.ouro;
      c.fillRect(x - 3, y, 1, 1);
      c.fillRect(x + 2, y, 1, 1);
    }
  }

  /* A chave, dourada, com o brilho que a denuncia no escuro. */
  function desenharChave(c: Contexto, ch: { x: number; y: number }) {
    const x = Math.round(ch.x);
    const y = Math.round(ch.y + Math.sin(t * 0.1) * 1.5);
    sombra(c, x, y + 5, 6);
    c.fillStyle = COR.ouro;
    c.fillRect(x - 5, y - 2, 4, 4);
    c.fillRect(x - 1, y - 1, 7, 2);
    c.fillRect(x + 3, y + 1, 1, 2);
    c.fillRect(x + 5, y + 1, 1, 3);
    c.fillStyle = COR.pupila;
    c.fillRect(x - 4, y - 1, 2, 2);
    c.fillStyle = COR.branco;
    c.fillRect(x - 5, y - 2, 1, 1);
  }

  /* O alçapão da saída: trancado (tábuas e cadeado) ou aberto (a escada). */
  function desenharAlcapao(c: Contexto) {
    const { x, y } = ALCAPAO;
    const aberto = chavesPegas.size >= CHAVES;
    c.fillStyle = COR.pupila;
    c.fillRect(x - 12, y - 8, 24, 16);
    c.fillStyle = paleta.borda;
    c.fillRect(x - 13, y - 9, 26, 1);
    c.fillRect(x - 13, y + 8, 26, 1);
    c.fillRect(x - 13, y - 9, 1, 18);
    c.fillRect(x + 12, y - 9, 1, 18);
    if (aberto) {
      for (let k = 0; k < 4; k += 1) {
        c.fillStyle = paleta.topo;
        c.globalAlpha = 0.9 - k * 0.2;
        c.fillRect(x - 10 + k, y - 6 + k * 4, 20 - k * 2, 2);
      }
      c.globalAlpha = 1;
      somar(c, () => c.drawImage(brilho(COR.ouro), x - 20, y - 20, 40, 40));
    } else {
      c.fillStyle = paleta.topo;
      c.fillRect(x - 11, y - 7, 22, 6);
      c.fillRect(x - 11, y + 1, 22, 6);
      c.fillStyle = COR.ouro;
      c.fillRect(x - 2, y - 2, 4, 4);
      c.fillStyle = COR.pupila;
      c.fillRect(x - 1, y - 1, 2, 2);
    }
  }

  /* O Arquivo-Vivo, menor que o chefe, com o mesmo corpo de arquivo. */
  function desenharVivo(c: Contexto) {
    const v = vivo;
    const falso: Chefe = {
      x: v.x,
      y: v.y,
      r: 9,
      vida: 1,
      max: 1,
      t: v.t,
      fase: v.fase === "caca" ? 3 : 1,
      flash: v.fase === "tonto" ? v.t % 6 : 0,
      intocavel: v.fase === "tonto" ? 1 : 0,
      vel: 0,
      ultimoGolpe: -1,
    };
    c.save();
    c.translate(v.x, v.y);
    c.scale(0.6, 0.6);
    c.translate(-v.x, -v.y);
    desenharChefe(c, falso);
    c.restore();
  }

  /* Os olhos dele aparecem por cima do escuro: nada chega sem se ver. */
  function desenharOlhos(c: Contexto) {
    if (vivo.sala !== sala) return;
    const x = Math.round(vivo.x);
    const y = Math.round(vivo.y);
    const ol = Math.round((aya.x - vivo.x) / 100);
    c.globalAlpha = vivo.fase === "tonto" ? 0.35 : 1;
    c.fillStyle = COR.vermelhoVivo;
    c.fillRect(x - 5 + ol, y - 11, 2, 2);
    c.fillRect(x + 3 + ol, y - 11, 2, 2);
    somar(c, () => {
      c.drawImage(brilho(COR.vermelhoVivo), x - 9 + ol, y - 15, 10, 10);
      c.drawImage(brilho(COR.vermelhoVivo), x - 1 + ol, y - 15, 10, 10);
    });
    c.globalAlpha = 1;
  }

  /*
    A luz do escuro: quase tudo preto; a aura fraca em volta da Aya, o cone
    da lanterna para onde ela olha (o foco estreita e alonga), um pouco nas
    portas, o brilho da chave e o alçapão aberto.
  */
  function luzDoEscuro(
    lg: Contexto,
    furar: (x: number, y: number, r: number, a: number) => void,
    ayaVisivel: boolean,
  ) {
    const pe = pilares[escondida];
    if (pe) {
      /* escondida: só a fresta da gaveta deixa ver um pouco da sala */
      furar(pe[0] + pe[2] / 2, pe[1] + pe[3] + 8, 26, 0.35);
      return;
    }
    if (!ayaVisivel) return;
    furar(aya.x, aya.y, LANTERNA.aura * 1.3, 0.8);
    const base = focando ? LANTERNA.foco : LANTERNA.aberta;
    const cone = {
      meiaAbertura: base.meiaAbertura,
      alcance: alcanceComPilha(base.alcance, pilha),
    };
    /* perto dele a lanterna falha (com movimento reduzido, só enfraquece) */
    const perto =
      vivo.sala === sala
        ? interferencia(Math.hypot(vivo.x - aya.x, vivo.y - aya.y))
        : 0;
    const falha = calmo
      ? 1 - 0.5 * perto
      : aleatorio() < perto * 0.45
        ? 0.12
        : 1;
    const piscaDaPilha = pilha < 15 && !calmo && (t >> 2) % 3 === 0 ? 0.55 : 1;
    const forca = Math.min(falha, piscaDaPilha);
    const a = Math.atan2(aya.fy, aya.fx);
    const gr = lg.createRadialGradient(
      aya.x,
      aya.y,
      4,
      aya.x,
      aya.y,
      cone.alcance,
    );
    gr.addColorStop(0, "rgba(0,0,0,1)");
    gr.addColorStop(0.7, "rgba(0,0,0,.85)");
    gr.addColorStop(1, "rgba(0,0,0,0)");
    lg.globalAlpha = forca;
    lg.fillStyle = gr;
    lg.beginPath();
    lg.moveTo(aya.x, aya.y);
    lg.arc(
      aya.x,
      aya.y,
      cone.alcance,
      a - cone.meiaAbertura,
      a + cone.meiaAbertura,
    );
    lg.closePath();
    lg.fill();
    for (const l of LADOS) {
      if (!abertas[l]) continue;
      const p = entradaPela(l);
      furar(p.x, p.y, 18, 0.3);
    }
    if (pilhaNoChao)
      furar(
        pilhaNoChao.x,
        pilhaNoChao.y,
        7,
        calmo ? 0.3 : 0.18 + 0.12 * Math.sin(t * 0.09),
      );
    if (chave)
      furar(chave.x, chave.y, 9, calmo ? 0.4 : 0.25 + 0.2 * Math.sin(t * 0.08));
    if (mapa && sala === mapa.saida)
      furar(ALCAPAO.x, ALCAPAO.y, 30, chavesPegas.size >= CHAVES ? 0.7 : 0.2);
  }

  function desenharPerigos(c: Contexto) {
    for (const b of brasas) {
      const fase = faseDaBrasa(b.idade);
      if (fase === "aviso") {
        const pulsa = (b.idade >> 2) % 2;
        c.strokeStyle = pulsa ? COR.brasa : COR.vermelho;
        c.globalAlpha = 0.35 + (b.idade / 70) * 0.5;
        c.lineWidth = 1;
        c.beginPath();
        c.arc(b.x, b.y, RAIO_DA_BRASA * (0.5 + (b.idade / 70) * 0.5), 0, TAU);
        c.stroke();
        c.globalAlpha = 1;
      } else if (fase === "queima") {
        for (let k = 0; k < 7; k += 1) {
          const a = (k / 7) * TAU + t * 0.05;
          const r = ((k * 3 + t) % 7) + 1;
          c.fillStyle = k % 2 ? COR.ouro : COR.brasa;
          c.fillRect(
            Math.round(b.x + Math.cos(a) * r),
            Math.round(b.y + Math.sin(a) * r * 0.6 - ((t + k) % 5)),
            2,
            2,
          );
        }
      }
    }
    if (perigo === "gelo") {
      /* reflexos fixos em diagonal e uma faixa de brilho que passa devagar */
      const { x0, x1, y0, y1 } = SALA;
      c.save();
      c.beginPath();
      c.rect(x0, y0, x1 - x0, y1 - y0);
      c.clip();
      c.fillStyle = COR.branco;
      c.globalAlpha = 0.07;
      for (let k = 0; k < 9; k += 1) {
        const bx = x0 + ((k * 71) % (x1 - x0));
        const by = y0 + ((k * 43) % (y1 - y0 - 10));
        for (let d = 0; d < 7; d += 1) c.fillRect(bx + d, by + 6 - d, 2, 1);
      }
      const faixa = (calmo ? 200 : t * 0.6) % 520;
      c.globalAlpha = 0.05;
      for (let d = 0; d < 160; d += 1)
        c.fillRect(faixa - 100 + d, y0 + d, 14, 1);
      c.restore();
      c.globalAlpha = 1;
    }
    if (perigo === "vento") {
      const v = vento(tAndar);
      if (v.fase === "calmo") return;
      const forte = v.fase === "sopra";
      c.fillStyle = paleta.corDoAmbiente;
      for (let k = 0; k < 16; k += 1) {
        const yy = SALA.y0 + 6 + ((k * 37) % (SALA.y1 - SALA.y0 - 12));
        const passo = (t * (forte ? 4 : 1.5) + k * 53) % 340;
        const xx = v.direcao > 0 ? passo - 10 : 330 - passo;
        c.globalAlpha = forte ? 0.45 : (t >> 3) % 2 ? 0.3 : 0.12;
        c.fillRect(Math.round(xx), yy, forte ? 18 : 8, 1);
      }
      c.globalAlpha = 1;
    }
  }

  function desenharCena(c: Contexto) {
    const { portaX0, portaX1, y0 } = SALA;
    c.setTransform(esc, 0, 0, esc, 0, 0);
    c.imageSmoothingEnabled = true;
    c.fillStyle = COR.fundo;
    c.fillRect(0, 0, LARGURA, ALTURA);
    c.translate(
      Math.round((aleatorio() - 0.5) * tremor * 2),
      Math.round((aleatorio() - 0.5) * tremor * 2),
    );
    if (fundo) c.drawImage(fundo, 0, 0, LARGURA, ALTURA);
    if (porta) {
      c.fillStyle = COR.fundo;
      c.fillRect(portaX0, 0, portaX1 - portaX0, y0);
      c.fillStyle = paleta.borda;
      c.fillRect(portaX0 - 1, 0, 1, y0);
      c.fillRect(portaX1, 0, 1, y0);
      for (let k = 0; k < 4; k += 1) {
        c.globalAlpha = 0.12 + 0.06 * Math.sin(t * 0.1 + k);
        c.fillRect(portaX0 + 2 + k * 6, 2, 3, y0);
      }
      c.globalAlpha = 1;
    } else {
      c.fillStyle = COR.pupila;
      c.fillRect(portaX0, 1, portaX1 - portaX0, y0 - 1);
      c.fillStyle = "#3a3f4a";
      for (let k = 0; k < 6; k += 1)
        c.fillRect(portaX0 + 2 + k * 4, 1, 2, y0 - 1);
      c.fillStyle = "#5a6070";
      c.fillRect(portaX0, y0 - 3, portaX1 - portaX0, 2);
    }
    for (const tx of TORCHAS) {
      c.fillStyle = "#3a2a12";
      c.fillRect(tx - 2, 8, 5, 3);
      const f = (t >> 2) % 3;
      c.fillStyle = COR.brasa;
      c.fillRect(tx - 1, 4 - (f % 2), 3, 4);
      c.fillStyle = COR.ouro;
      c.fillRect(tx, 5, 1, 3 - (f % 2));
    }
    for (const s of surgimentos) {
      const r = Math.max(1, Math.round((s.espera / 50) * 12));
      c.fillStyle =
        s.espera % 6 < 3 ? (s.elite ? COR.vermelho : COR.branco) : paleta.borda;
      c.fillRect(Math.round(s.x) - r, Math.round(s.y), r * 2, 1);
      c.fillRect(Math.round(s.x), Math.round(s.y) - r, 1, r * 2);
    }
    for (const a of aneis) {
      c.strokeStyle = `rgba(255,90,74,${1 - a.r / a.max})`;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(a.x, a.y, a.r, 0, TAU);
      c.stroke();
    }
    desenharPerigos(c);
    if (modo === "escuro" && mapa && sala === mapa.saida) desenharAlcapao(c);
    /* Profundidade: pilares, inimigos, chefe e Aya pela linha do chão. */
    const ayaVisivel =
      estado !== "caindo" &&
      estado !== "menu" &&
      estado !== "morte" &&
      escondida < 0;
    const pecas: { y: number; desenhar: () => void }[] = [];
    pilares.forEach((p, i) =>
      pecas.push({
        y: p[1] + p[3],
        desenhar: () => {
          desenharPilar(c, p, paleta);
          if (gaveta?.pilar === i) desenharGaveta(c);
        },
      }),
    );
    for (const e of inimigos)
      pecas.push({ y: e.y + 6, desenhar: () => desenharInimigoVivo(c, e) });
    for (const r of restos)
      pecas.push({ y: r.e.y + 6, desenhar: () => desenharResto(c, r) });
    const pr = premio;
    if (pr)
      pecas.push({
        y: pr.y + 4,
        desenhar: () => {
          const sobe = Math.round(Math.sin(t * 0.12) * 2);
          sombra(c, pr.x, pr.y + 4, 6);
          sprite(
            c,
            CORACAO,
            Math.round(pr.x) - 3,
            Math.round(pr.y) - 6 + sobe,
            false,
            {
              x: COR.vermelho,
            },
          );
        },
      });
    const ch = chefe;
    if (ch) pecas.push({ y: ch.y + 24, desenhar: () => desenharChefe(c, ch) });
    const ck = chave;
    if (modo === "escuro" && ck)
      pecas.push({ y: ck.y + 5, desenhar: () => desenharChave(c, ck) });
    const pn = pilhaNoChao;
    if (modo === "escuro" && pn)
      pecas.push({ y: pn.y + 4, desenhar: () => desenharPilha(c, pn) });
    const pe = pilares[escondida];
    if (modo === "escuro" && pe)
      pecas.push({
        y: pe[1] + pe[3] + 0.5,
        desenhar: () => desenharEscondida(c),
      });
    if (modo === "escuro" && vivo.sala === sala)
      pecas.push({ y: vivo.y + 14, desenhar: () => desenharVivo(c) });
    if (ayaVisivel)
      pecas.push({ y: aya.y + 3, desenhar: () => desenharAya(c) });
    pecas.sort((a, b) => a.y - b.y);
    for (const p of pecas) p.desenhar();
    for (const tr of tiros) {
      if (tr.inimigo) {
        const lado = Math.ceil(tr.r);
        c.fillStyle = COR.fundo;
        c.fillRect(
          Math.round(tr.x - tr.r / 2) - 1,
          Math.round(tr.y - tr.r / 2) - 1,
          lado + 2,
          lado + 2,
        );
        c.fillStyle = tr.cor;
        c.fillRect(
          Math.round(tr.x - tr.r / 2),
          Math.round(tr.y - tr.r / 2),
          lado,
          lado,
        );
        c.fillStyle = COR.branco;
        c.fillRect(Math.round(tr.x), Math.round(tr.y), 1, 1);
      } else {
        c.fillStyle = COR.branco;
        c.fillRect(Math.round(tr.x), Math.round(tr.y), 2, 2);
        c.fillStyle = tr.cor;
        c.fillRect(Math.round(tr.x - tr.vx), Math.round(tr.y - tr.vy), 2, 2);
        c.fillRect(
          Math.round(tr.x - tr.vx * 1.6),
          Math.round(tr.y - tr.vy * 1.6),
          1,
          1,
        );
      }
    }
    for (const p of particulas) {
      c.globalAlpha = Math.max(0, p.v);
      c.fillStyle = p.cor;
      c.fillRect(Math.round(p.x), Math.round(p.y), p.tam, p.tam);
    }
    for (const a of ambiente) {
      c.globalAlpha = a.a;
      c.fillStyle = paleta.corDoAmbiente;
      c.fillRect(Math.round(a.x), Math.round(a.y), 1, 1);
    }
    c.globalAlpha = 1;
    for (const o of ondas) {
      c.strokeStyle = o.cor;
      c.globalAlpha = Math.max(0, o.v);
      c.lineWidth = 1;
      c.beginPath();
      c.arc(o.x, o.y, o.r, 0, TAU);
      c.stroke();
    }
    c.globalAlpha = 1;

    /* A escuridão, com furos de luz na Aya, nas tochas, na porta e nos tiros. */
    if (lg && luz && furo) {
      lg.globalCompositeOperation = "source-over";
      lg.clearRect(0, 0, LARGURA, ALTURA);
      lg.fillStyle =
        modo === "escuro"
          ? "rgba(2,3,8,.985)"
          : `rgba(8,12,30,${paleta.escuro * 0.28})`;
      lg.fillRect(0, 0, LARGURA, ALTURA);
      lg.globalCompositeOperation = "destination-out";
      const furar = (x: number, y: number, r: number, a: number) => {
        lg.globalAlpha = a;
        lg.drawImage(furo, x - r, y - r, r * 2, r * 2);
      };
      if (modo === "escuro") luzDoEscuro(lg, furar, ayaVisivel);
      else if (ayaVisivel) furar(aya.x, aya.y, 92, 1);
      if (modo === "andares")
        for (const tx of TORCHAS)
          furar(tx, 8, 40 + Math.sin(t * 0.3 + tx) * 3, 0.8);
      if (porta) furar(160, 10, 64, 0.9);
      if (chefe) furar(chefe.x, chefe.y, 60, 0.6);
      for (const tr of tiros) furar(tr.x, tr.y, 10, 0.5);
      for (const e of inimigos) furar(e.x, e.y, 16, 0.35);
      for (const s of surgimentos) furar(s.x, s.y, 20, 0.6);
      lg.globalAlpha = 1;
      lg.globalCompositeOperation = "source-over";
      c.drawImage(luz, 0, 0);
    }
    if (modo === "escuro") {
      desenharOlhos(c);
      if (aviso) {
        c.globalAlpha = Math.min(1, aviso.t / 30);
        c.font = "bold 6px sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillStyle = COR.vermelho;
        c.fillText(aviso.texto, camX, camY - 40);
        c.globalAlpha = 1;
      }
      if (mapa && sala === mapa.saida && pertoDoAlcapao) {
        const faltam = CHAVES - chavesPegas.size;
        if (faltam > 0) {
          c.font = "bold 5px sans-serif";
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillStyle = COR.ouro;
          c.fillText(
            faltam === 1 ? "Falta 1 chave" : `Faltam ${faltam} chaves`,
            ALCAPAO.x,
            ALCAPAO.y - 16,
          );
        }
      }
    }
    somar(c, () => {
      for (const tr of tiros)
        c.drawImage(
          brilho(tr.cor),
          Math.round(tr.x) - 7,
          Math.round(tr.y) - 7,
          14,
          14,
        );
      for (const p of particulas) {
        if (!p.brilho) continue;
        c.globalAlpha = Math.max(0, p.v) * 0.6;
        c.drawImage(
          brilho(p.cor),
          Math.round(p.x) - 4,
          Math.round(p.y) - 4,
          8,
          8,
        );
      }
      for (const a of ambiente) {
        c.globalAlpha = a.a * 0.7;
        c.drawImage(
          brilho(paleta.corDoAmbiente),
          Math.round(a.x) - 3,
          Math.round(a.y) - 3,
          6,
          6,
        );
      }
      c.globalAlpha = 1;
      for (const tx of TORCHAS)
        c.drawImage(brilho(COR.brasa), tx - 10, -4, 21, 21);
      if (porta) c.drawImage(brilho(paleta.borda), 136, -20, 48, 48);
    });
    c.setTransform(1, 0, 0, 1, 0, 0);
  }

  /* Corações, recarga da pena (azul) e do dash (ouro) e a vida do chefe. */
  function desenharPainel(c: Contexto) {
    for (let i = 0; i < atr.vidaMaxima; i += 1) {
      const cheio = i < atr.vida;
      sprite(c, CORACAO, 15 + i * 9, 5, false, {
        x: cheio ? COR.vermelho : "#3a2226",
      });
      if (cheio) {
        c.fillStyle = "#ffb3aa";
        c.fillRect(16 + i * 9, 6, 1, 1);
      }
    }
    const bx = 16 + atr.vidaMaxima * 9 + 6;
    c.fillStyle = "#1b1f29";
    c.fillRect(bx, 6, 16, 2);
    c.fillRect(bx, 10, 16, 2);
    c.fillStyle = modo === "escuro" ? COR.branco : COR.azul;
    c.fillRect(
      bx,
      6,
      Math.round(
        16 *
          (modo === "escuro" ? pilha / PILHA_CHEIA : 1 - aya.esperaPena / 30),
      ),
      2,
    );
    c.fillStyle = COR.ouro;
    c.fillRect(
      bx,
      10,
      Math.round(16 * (1 - aya.esperaDash / atr.recargaDoDash)),
      2,
    );
    if (modo === "escuro" && mapa) desenharPainelDoEscuro(c, bx + 22);
    if (modo === "escuro" && escondida >= 0) {
      c.fillStyle = "#1b1f29";
      c.fillRect(140, 170, 40, 2);
      c.fillStyle = folego < FOLEGO * 0.25 ? COR.vermelho : COR.azul;
      c.fillRect(140, 170, Math.round((40 * folego) / FOLEGO), 2);
    }
    if (chefe) {
      c.fillStyle = "#000000";
      c.fillRect(100, 172, 120, 5);
      c.fillStyle = "#7a1d16";
      c.fillRect(101, 173, 118, 3);
      c.fillStyle = chefe.fase === 3 ? COR.vermelhoVivo : COR.ouro;
      c.fillRect(
        101,
        173,
        Math.ceil((118 * Math.max(0, chefe.vida)) / chefe.max),
        3,
      );
    }
  }

  /* As chaves pegas e o mapa das salas já vistas (a de agora, mais clara). */
  function desenharPainelDoEscuro(c: Contexto, x: number) {
    if (!mapa) return;
    for (let k = 0; k < CHAVES; k += 1) {
      c.fillStyle = k < chavesPegas.size ? COR.ouro : "#3a3f4a";
      c.fillRect(x + k * 9, 6, 3, 3);
      c.fillRect(x + k * 9 + 3, 7, 4, 1);
      c.fillRect(x + k * 9 + 5, 8, 1, 2);
    }
    const mx = 15;
    const my = 16;
    for (const s of visitadas) {
      const cx = mx + (s % 3) * 7;
      const cy = my + Math.floor(s / 3) * 6;
      c.fillStyle = s === sala ? paleta.borda : "#2a2f3a";
      c.fillRect(cx, cy, 5, 4);
      const p = mapa.portas[s];
      c.fillStyle = "#4a5060";
      if ((p?.direita ?? -1) >= 0) c.fillRect(cx + 5, cy + 1, 2, 2);
      if ((p?.baixo ?? -1) >= 0) c.fillRect(cx + 2, cy + 4, 1, 2);
      if (s === mapa.saida) {
        c.fillStyle = COR.ouro;
        c.fillRect(cx + 2, cy + 1, 1, 2);
      }
    }
  }

  /* ---------- laço ---------- */

  /* ---------- tela, qualidade e controle ---------- */

  let medirDeNovo = true;
  let pixelsReais = 0;
  /* O canvas da tela na resolução real (devicePixelRatio), até o teto da qualidade. */
  function medir() {
    medirDeNovo = false;
    const css = canvas.clientWidth || LARGURA * 4;
    const real =
      pixelsReais || Math.round(css * (janela?.devicePixelRatio || 1));
    const w = Math.max(LARGURA * 2, Math.min(tetoDaTela(qualidade), real));
    const h = Math.round((w * ALTURA) / LARGURA);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    vista?.ajustar(w, h);
  }
  const Observador = g ? janela?.ResizeObserver : undefined;
  const observador = Observador
    ? new Observador((entradas) => {
        const e = entradas[entradas.length - 1];
        if (!e) return;
        const d = e.devicePixelContentBoxSize?.[0];
        pixelsReais = d
          ? Math.round(d.inlineSize)
          : Math.round(e.contentRect.width * (janela?.devicePixelRatio || 1));
        medirDeNovo = true;
      })
    : null;
  try {
    observador?.observe(canvas, { box: "device-pixel-content-box" });
  } catch {
    observador?.observe(canvas);
  }

  function mudarQualidade(q: Qualidade) {
    if (q === qualidade) return;
    qualidade = q;
    esc = escalaDaCena(q);
    if (g) {
      cena = criarCamada(doc, LARGURA * esc, ALTURA * esc);
      cg = cena.getContext("2d");
      fundo = criarCamada(doc, LARGURA * esc, ALTURA * esc);
      fg = fundo.getContext("2d");
      desenharFundo();
    }
    medirDeNovo = true;
    ruins = 0;
    somaDt = 0;
    quadrosFps = 0;
  }

  /* Abaixo de 50 quadros por segundo duas vezes seguidas (2 s cada), cai para leve. */
  let somaDt = 0;
  let quadrosFps = 0;
  let ruins = 0;
  let qualidadeAutomatica = true;
  function medirFps(dt: number) {
    if (!g || doc.hidden || pausado || !emPartida()) return;
    somaDt += dt;
    quadrosFps += 1;
    if (somaDt < 2000) return;
    const fps = (1000 * quadrosFps) / somaDt;
    somaDt = 0;
    quadrosFps = 0;
    if (qualidade !== "alta" || !qualidadeAutomatica) return;
    if (fps >= 50) {
      ruins = 0;
      return;
    }
    ruins += 1;
    if (ruins < 2) return;
    mudarQualidade("leve");
    opcoes.aoCairAQualidade?.();
  }

  let pad: Gamepad | null = null;
  let padId: string | null = null;
  let botoesAntes: boolean[] = [];
  let acoesDoPad = new Set<Acao>();
  /* O controle vira teclas: soma ao teclado o que está segurado e avisa os botões novos. */
  function lerControle() {
    pad = controleLigado(janela);
    const id = pad?.id ?? null;
    if (id !== padId) {
      padId = id;
      opcoes.aoMudarControle?.(id);
    }
    const botoes = pad ? Array.from(pad.buttons, (b) => b.pressed) : [];
    const agora =
      pad && !pausado
        ? acoesDoControle({ eixos: pad.axes, botoes })
        : new Set<Acao>();
    for (const a of acoesDoPad) if (!agora.has(a)) segurar(a, false);
    for (const a of agora) if (!acoesDoPad.has(a)) segurar(a, true);
    acoesDoPad = agora;
    for (const b of botoesApertados(botoesAntes, botoes))
      opcoes.aoBotaoDoControle?.(b);
    botoesAntes = botoes;
  }

  const emPartida = () =>
    estado === "jogo" ||
    estado === "limpo" ||
    estado === "titulo" ||
    estado === "caindo";

  /* ---------- laço ---------- */

  let pedido = 0;
  let acumulado = 0;
  let ultimo = 0;
  let parado = true;
  let pausado = false;
  /* Passos fixos de 1/60 s; desenha uma vez por quadro do navegador, só se algo andou. */
  function laco(agora: number) {
    const dt = agora - ultimo;
    ultimo = agora;
    lerControle();
    medirFps(dt);
    let rodou = false;
    if (pausado) acumulado = 0;
    else {
      acumulado += Math.min(100, dt);
      while (acumulado >= 1000 / 60) {
        quadro();
        rodou = true;
        acumulado -= 1000 / 60;
      }
    }
    if (rodou || medirDeNovo) desenhar();
    if (!parado) pedido = janela?.requestAnimationFrame(laco) ?? 0;
  }

  desenharFundo();
  desenhar();

  return {
    /** Liga o laço (o canvas já está na tela). */
    ligar() {
      if (!parado || !janela) return;
      parado = false;
      ultimo = janela.performance.now();
      pedido = janela.requestAnimationFrame(laco);
    },
    /** Nova partida, do andar 1. */
    comecar() {
      if (estado !== "menu" && estado !== "morte") return;
      modo = "andares";
      mapa = null;
      aya = novaAya();
      atr = { ...ATRIBUTOS_INICIAIS };
      andar = 0;
      tempo = 0;
      derrotados = 0;
      chefesVencidos = 0;
      chefeVencidoNoAndar = 0;
      particulas = [];
      proximoAndar();
    },
    /**
      O Arquivo no Escuro: um mapa novo de salas, três corações, a lanterna e
      o Arquivo-Vivo solto (começa longe e demora a sair).
    */
    comecarNoEscuro() {
      if (estado !== "menu" && estado !== "morte") return;
      modo = "escuro";
      aya = novaAya();
      atr = { ...ATRIBUTOS_INICIAIS, vida: 3, vidaMaxima: 3 };
      andar = 1;
      tempo = 0;
      tAndar = 0;
      derrotados = 0;
      chefesVencidos = 0;
      particulas = [];
      levas = [];
      chefe = null;
      porta = false;
      perigo = "nenhum";
      brasas = [];
      gaveta = null;
      premio = null;
      velocidade = velocidadeDoAndar(1);
      mapa = gerarMapa(aleatorio);
      visitadas = new Set();
      chavesPegas = new Set();
      lugaresDasChaves = new Map();
      pilha = PILHA_CHEIA;
      focando = false;
      batida = 0;
      segundaBatida = 0;
      pulso = 0;
      pertoDoAlcapao = false;
      fuga = "";
      escondida = -1;
      folego = FOLEGO;
      pilhasPegas = new Set();
      lugaresDasPilhas = new Map();
      pilhaNoChao = null;
      passos = 0;
      barulhoLonge = 1500;
      aviso = null;
      vivo = novoVivo(mapa.saida);
      entrarNaSala(mapa.inicio, null);
      estado = "titulo";
      espera = 100;
      mudarTela({
        tipo: "titulo",
        andar: 1,
        nome: "O Arquivo no Escuro",
        chefe: false,
        maisRapido: 0,
        perigo: "Ache as 3 chaves e a saída. Ele está solto.",
        escuro: true,
      });
      tocarMusica();
    },
    /** Pausa a partida (devolve se pausou). */
    pausar() {
      if (pausado || !emPartida()) return false;
      pausado = true;
      teclas.clear();
      guardados.clear();
      tocarMusica();
      acoesDoPad = new Set();
      mudarTela({
        tipo: "pausa",
        andar,
        tempo: relogio(tempo),
        escuro: modo === "escuro",
      });
      return true;
    },
    continuar() {
      if (!pausado) return;
      pausado = false;
      acumulado = 0;
      guardados.clear();
      tocarMusica();
      mudarTela({ tipo: "jogo" });
    },
    pausado: () => pausado,
    /** Troca a qualidade à mão (e ela para de cair sozinha nesta abertura). */
    definirQualidade(q: Qualidade) {
      qualidadeAutomatica = false;
      mudarQualidade(q);
    },
    qualidade: () => qualidade,
    /** Escolhe a bênção `i` (0 a 2) e desce ao próximo andar. */
    escolher(i: number) {
      const bencao = opcoesDaEscolha[i];
      if (estado !== "escolha" || !bencao) return;
      atr = bencao.aplicar(atr);
      som("porta");
      proximoAndar();
    },
    apertar(acao: Acao, ligado: boolean) {
      segurar(acao, ligado);
    },
    soltarTudo() {
      teclas.clear();
      guardados.clear();
    },
    definirSom(ligado: boolean) {
      somLigado = ligado;
      tocarMusica();
    },
    /** Se uma tecla do jogo deve ser tomada do navegador agora. */
    jogando: () => emPartida() && !pausado,
    /** Avança quadros sem esperar o navegador (testes). */
    avancar(quadros: number) {
      if (pausado) return;
      for (let i = 0; i < quadros; i += 1) quadro();
      desenhar();
    },
    /** O que os testes conferem. */
    retrato: () => ({
      estado,
      andar,
      vida: atr.vida,
      inimigos: inimigos.length,
      surgimentos: surgimentos.length,
      levas: levas.length,
      chefe: chefe
        ? { vida: chefe.vida, max: chefe.max, fase: chefe.fase }
        : null,
      porta,
      derrotados,
      aya: { x: aya.x, y: aya.y },
      bicando: aya.bicada > 0,
      vidaMaxima: atr.vidaMaxima,
      perigo,
      brasas: brasas.length,
      gaveta: gaveta
        ? gaveta.aberta
          ? premio
            ? "aberta"
            : "pega"
          : "fechada"
        : null,
      premio: premio ? { ...premio } : null,
      segredos,
      escuro:
        modo === "escuro" && mapa
          ? {
              sala,
              inicio: mapa.inicio,
              saida: mapa.saida,
              chaves: [...mapa.chaves],
              pegas: chavesPegas.size,
              chave: chave ? { ...chave } : null,
              portas: mapa.portas.map((p) => ({ ...p })),
              pilha,
              focando,
              vivo: {
                sala: vivo.sala,
                fase: vivo.fase,
                x: vivo.x,
                y: vivo.y,
                alvo: vivo.alvo,
              },
              escondida,
              folego,
              pilhas: [...mapa.pilhas],
              pilhaNoChao: pilhaNoChao ? { ...pilhaNoChao } : null,
              pilares: pilares.map((p) => [...p]),
              venceu: fuga === "venceu",
            }
          : null,
    }),
    /** Atalhos dos testes: matar todos, ferir a Aya, pôr a Aya num lugar. */
    paraTeste: {
      derrotarTodos() {
        for (const e of inimigos) bater(e, 999, 0, 0);
        surgimentos = [];
        levas = [];
        if (chefe) {
          chefe.intocavel = 0;
          baterNoChefe(chefe.vida, chefe.x, chefe.y);
        }
      },
      ferirAya() {
        aya.intocavel = 0;
        aya.dash = 0;
        ferir(aya.x + 5, aya.y);
      },
      levarAya(x: number, y: number) {
        aya.x = x;
        aya.y = y;
      },
      irAoAndar(n: number) {
        andar = n - 1;
        proximoAndar();
      },
      /** No escuro: leva a Aya a uma sala (entra pelo meio). */
      irParaSala(s: number) {
        entrarNaSala(s, null);
      },
      /** No escuro: põe o Arquivo-Vivo numa sala (e, se for a da Aya, num lugar). */
      porOVivo(s: number, x = 160, y = 40, espera = 0) {
        Object.assign(vivo, {
          sala: s,
          x,
          y,
          espera,
          foco: 0,
          alvo: -1,
          viu: false,
        });
        vivo.fase = s === sala ? "caca" : "vaga";
      },
    },
    destruir() {
      parado = true;
      if (pedido) janela?.cancelAnimationFrame(pedido);
      observador?.disconnect();
      trilha.parar();
      teclas.clear();
    },
  };
}

export type Motor = ReturnType<typeof criarMotor>;
export { ACOES };
