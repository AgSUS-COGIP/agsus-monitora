import { LARGURA } from "../../lib/jogo-da-aya/regras.ts";
import type { Quadro } from "../../lib/jogo-da-aya/camera.ts";

/*
  A cena do Arquivo Sem Fim na tela: a sala chega pronta em escala inteira
  (4× na qualidade alta, 2× na leve) e o canvas da tela, na resolução real do
  aparelho, recebe só o pedaço que a câmera enquadra (src/lib/jogo-da-aya/camera.ts),
  nítido, sem desfoque nem inclinação, com uma vinheta leve nos cantos.
*/

export type Qualidade = "alta" | "leve";

/** Escala inteira da cena (a sala tem 320×180): sem costura entre os pixels. */
export const escalaDaCena = (q: Qualidade) => (q === "alta" ? 4 : 2);
/** O teto da largura do canvas da tela, em pixels reais. */
export const tetoDaTela = (q: Qualidade) => (q === "alta" ? 1600 : 960);

export function criarTela(doc: Document) {
  let W = 0;
  let H = 0;
  let vinheta: HTMLCanvasElement | null = null;

  return {
    /** Refaz a vinheta para o tamanho do canvas da tela. */
    ajustar(largura: number, altura: number) {
      if (largura === W && altura === H) return;
      W = largura;
      H = altura;
      vinheta = doc.createElement("canvas");
      vinheta.width = Math.max(1, W);
      vinheta.height = Math.max(1, H);
      const x = vinheta.getContext("2d");
      if (!x) return;
      const v = x.createRadialGradient(
        W / 2,
        H / 2,
        H * 0.45,
        W / 2,
        H / 2,
        W * 0.62,
      );
      v.addColorStop(0, "rgba(0,0,10,0)");
      v.addColorStop(1, "rgba(0,0,10,.28)");
      x.fillStyle = v;
      x.fillRect(0, 0, W, H);
    },

    /** Põe na tela o pedaço `q` da `cena` (a sala em escala inteira). */
    compor(d: CanvasRenderingContext2D, cena: HTMLCanvasElement, q: Quadro) {
      const k = cena.width / LARGURA;
      d.setTransform(1, 0, 0, 1, 0, 0);
      d.globalAlpha = 1;
      d.globalCompositeOperation = "source-over";
      /* pixel art: ampliar sem suavizar, para não borrar */
      d.imageSmoothingEnabled = false;
      d.drawImage(cena, q.x * k, q.y * k, q.w * k, q.h * k, 0, 0, W, H);
      if (vinheta) d.drawImage(vinheta, 0, 0);
    },
  };
}
