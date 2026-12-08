import { ALTURA, LARGURA } from "../../lib/jogo-da-aya/regras.ts";
import { MAQUETE, faixasDaMaquete } from "../../lib/jogo-da-aya/maquete.ts";

/*
  O acabamento de diorama do Arquivo Sem Fim. A cena chega pronta (a sala
  em escala inteira: 4× na qualidade alta, 2× na leve) e vai para o canvas
  da tela, que tem a resolução real do aparelho:

  1. a cena vira maquete sobre a mesa, inclinada (as faixas de
     src/lib/jogo-da-aya/maquete.ts), com a borda da frente e a sombra;
  2. foco de miniatura: o alto (a parede do fundo) e a borda da frente
     desfocados, o meio nítido;
  3. brilho só no que já é claro (a cena elevada à quarta, somada);
  4. luz quente de cima e cantos frios.

  Na qualidade leve fica só 1 (e a vinheta): o resto custa preenchimento de
  tela inteira, caro em celular. Sem `filter` do canvas: o desfoque é a cena
  reduzida e ampliada de novo; o que é fixo fica pronto em camadas.
*/

export type Qualidade = "alta" | "leve";

/** Escala inteira da cena (a sala tem 320×180): sem costura entre os pixels. */
export const escalaDaCena = (q: Qualidade) => (q === "alta" ? 4 : 2);
/** O teto da largura do canvas da tela, em pixels reais. */
export const tetoDaTela = (q: Qualidade) => (q === "alta" ? 1600 : 960);

type Contexto = CanvasRenderingContext2D;
type Faixas = ReturnType<typeof faixasDaMaquete>;

const FAIXAS = { alta: faixasDaMaquete(72), leve: faixasDaMaquete(48) };
const FAIXAS_DO_BORRAO = faixasDaMaquete(24);

function camada(doc: Document, w: number, h: number) {
  const c = doc.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const x = c.getContext("2d");
  return x ? { c, x } : null;
}

/* Põe `origem` (a sala reta) em `d` (W×H) como maquete, faixa por faixa. */
function inclinar(
  d: Contexto,
  W: number,
  H: number,
  origem: CanvasImageSource,
  ow: number,
  oh: number,
  faixas: Faixas,
) {
  for (const f of faixas) {
    d.drawImage(
      origem,
      0,
      f.de * oh,
      ow,
      (f.ate - f.de) * oh,
      f.x * W,
      f.y * H,
      f.largura * W,
      f.altura * H + 1,
    );
  }
}

function desenharMesa(x: Contexto, W: number, H: number) {
  const { fundo, frente, topo, base, espessura } = MAQUETE;
  const xTras = ((1 - fundo) / 2) * W;
  const xFrente = ((1 - frente) / 2) * W;
  const yTopo = topo * H;
  const yBase = base * H;
  const yBorda = (base + espessura) * H;
  const u = W / 1280;
  const luz = x.createRadialGradient(
    W / 2,
    H * 0.55,
    H * 0.1,
    W / 2,
    H * 0.55,
    W * 0.7,
  );
  luz.addColorStop(0, "#1c2233");
  luz.addColorStop(0.6, "#0b0e17");
  luz.addColorStop(1, "#030408");
  x.fillStyle = luz;
  x.fillRect(0, 0, W, H);
  /* a sombra da maquete no tampo da mesa, para a frente */
  x.fillStyle = "#000000";
  x.globalAlpha = 0.09;
  for (let k = 6; k >= 1; k -= 1) {
    const e = k * 7 * u;
    x.beginPath();
    x.moveTo(xTras - e, yTopo + 20 * u);
    x.lineTo(W - xTras + e, yTopo + 20 * u);
    x.lineTo(W - xFrente + e * 1.4, yBorda + e * 0.9);
    x.lineTo(xFrente - e * 1.4, yBorda + e * 0.9);
    x.closePath();
    x.fill();
  }
  x.globalAlpha = 1;
  /* a borda da frente: a espessura da maquete, cortada */
  const borda = x.createLinearGradient(0, yBase, 0, yBorda);
  borda.addColorStop(0, "#3a2f22");
  borda.addColorStop(0.15, "#5a4a36");
  borda.addColorStop(1, "#1d1710");
  x.fillStyle = borda;
  x.fillRect(xFrente, yBase - 1, W - 2 * xFrente, yBorda - yBase + 1);
  x.fillStyle = "rgba(255,240,210,.18)";
  x.fillRect(xFrente, yBase - 1, W - 2 * xFrente, 2 * u);
}

function desenharMascara(x: Contexto, W: number, H: number) {
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "rgba(0,0,0,.95)");
  g.addColorStop(0.14, "rgba(0,0,0,.6)");
  g.addColorStop(0.3, "rgba(0,0,0,0)");
  g.addColorStop(0.72, "rgba(0,0,0,0)");
  g.addColorStop(0.9, "rgba(0,0,0,.45)");
  g.addColorStop(1, "rgba(0,0,0,.7)");
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
}

function desenharLuzQuente(x: Contexto, W: number, H: number) {
  const quente = x.createRadialGradient(
    W * 0.42,
    H * 0.1,
    0,
    W * 0.42,
    H * 0.1,
    W * 0.75,
  );
  quente.addColorStop(0, "rgba(255,214,150,.55)");
  quente.addColorStop(0.5, "rgba(255,200,140,.12)");
  quente.addColorStop(1, "rgba(40,70,140,.45)");
  x.fillStyle = quente;
  x.fillRect(0, 0, W, H);
}

function desenharVinheta(x: Contexto, W: number, H: number) {
  const v = x.createRadialGradient(
    W / 2,
    H * 0.52,
    H * 0.35,
    W / 2,
    H * 0.52,
    W * 0.62,
  );
  v.addColorStop(0, "rgba(0,0,10,0)");
  v.addColorStop(1, "rgba(0,0,10,.5)");
  x.fillStyle = v;
  x.fillRect(0, 0, W, H);
}

export function criarDiorama(doc: Document) {
  let W = 0;
  let H = 0;
  let mesa: ReturnType<typeof camada> = null;
  let vinheta: ReturnType<typeof camada> = null;
  let mascara: ReturnType<typeof camada> = null;
  let borrao: ReturnType<typeof camada> = null;
  let quente: ReturnType<typeof camada> = null;
  const media = camada(doc, LARGURA, ALTURA);
  const pequena = camada(doc, LARGURA / 2, ALTURA / 2);
  const brilho = camada(doc, LARGURA / 2, ALTURA / 2);

  return {
    /** Refaz as camadas fixas para o tamanho do canvas da tela. */
    ajustar(largura: number, altura: number) {
      if (largura === W && altura === H) return;
      W = largura;
      H = altura;
      mesa = camada(doc, W, H);
      if (mesa) desenharMesa(mesa.x, W, H);
      vinheta = camada(doc, W, H);
      if (vinheta) desenharVinheta(vinheta.x, W, H);
      quente = camada(doc, W, H);
      if (quente) desenharLuzQuente(quente.x, W, H);
      /* o borrão e a máscara pela metade: é borrão, não precisa de mais */
      mascara = camada(doc, W / 2, H / 2);
      if (mascara) desenharMascara(mascara.x, W / 2, H / 2);
      borrao = camada(doc, W / 2, H / 2);
    },

    /** Compõe a `cena` (a sala em escala inteira) no canvas da tela. */
    compor(d: Contexto, cena: HTMLCanvasElement, qualidade: Qualidade) {
      d.setTransform(1, 0, 0, 1, 0, 0);
      d.imageSmoothingEnabled = true;
      d.globalAlpha = 1;
      d.globalCompositeOperation = "source-over";
      if (mesa) d.drawImage(mesa.c, 0, 0);
      inclinar(d, W, H, cena, cena.width, cena.height, FAIXAS[qualidade]);
      if (qualidade === "alta" && media && pequena) {
        /* a cena reduzida duas vezes: a base do desfoque e do brilho */
        media.x.imageSmoothingEnabled = true;
        media.x.drawImage(cena, 0, 0, LARGURA, ALTURA);
        pequena.x.imageSmoothingEnabled = true;
        pequena.x.drawImage(media.c, 0, 0, LARGURA / 2, ALTURA / 2);

        /* brilho: só o claro sobrevive a ser multiplicado por si mesmo */
        if (brilho) {
          const b = brilho.x;
          b.globalCompositeOperation = "copy";
          b.drawImage(pequena.c, 0, 0);
          b.globalCompositeOperation = "multiply";
          b.drawImage(pequena.c, 0, 0);
          b.drawImage(brilho.c, 0, 0);
          b.globalCompositeOperation = "source-over";
          d.globalCompositeOperation = "lighter";
          d.globalAlpha = 0.55;
          inclinar(
            d,
            W,
            H,
            brilho.c,
            LARGURA / 2,
            ALTURA / 2,
            FAIXAS_DO_BORRAO,
          );
          d.globalAlpha = 1;
          d.globalCompositeOperation = "source-over";
        }

        /* foco de miniatura: o borrão só onde a máscara deixa */
        if (borrao && mascara) {
          const b = borrao.x;
          const bw = borrao.c.width;
          const bh = borrao.c.height;
          b.globalCompositeOperation = "source-over";
          b.imageSmoothingEnabled = true;
          b.clearRect(0, 0, bw, bh);
          inclinar(
            b,
            bw,
            bh,
            pequena.c,
            LARGURA / 2,
            ALTURA / 2,
            FAIXAS_DO_BORRAO,
          );
          b.globalCompositeOperation = "destination-in";
          b.drawImage(mascara.c, 0, 0);
          b.globalCompositeOperation = "source-over";
          d.drawImage(borrao.c, 0, 0, W, H);
        }

        if (quente) {
          d.globalCompositeOperation = "soft-light";
          d.drawImage(quente.c, 0, 0);
          d.globalCompositeOperation = "source-over";
        }
      }
      if (vinheta) d.drawImage(vinheta.c, 0, 0);
    },
  };
}

export type Diorama = ReturnType<typeof criarDiorama>;
