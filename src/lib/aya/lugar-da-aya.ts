/*
  A Aya cede o lugar, sem DOM: com um botão da tela embaixo dela, a arara
  recua para a lateral e fica só espiando, até o lugar ficar livre. Aqui fica
  onde olhar, quando um controle conta como coberto e quanto ela recua; a
  leitura da página é de src/modulos/aya/ceder-lugar.ts.
*/

export interface Retangulo {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Recuo {
  lado: "esquerda" | "direita";
  /** O quanto ela anda de lado (px): positivo para a direita. */
  dx: number;
}

/* O que fica à vista quando ela recua: cabe na margem da página mais a do cartão. */
export const A_VISTA_PX = 28;

/* Mais longe da lateral do que isto, ela foi posta ali pela pessoa: não se mexe. */
const PERTO_DA_LATERAL_PX = 48;

/* Controle largo (linha, cartão) continua fácil de clicar com um canto coberto. */
const PARTE_COBERTA = 0.2;

const PONTOS_POR_LADO = 4;
const FOLGA_DO_PONTO_PX = 4;

/** Os pontos da tela embaixo da arara (uma grade de 4 × 4). */
export function pontosDaArara(arara: Retangulo): Array<[number, number]> {
  const passo = (tamanho: number, i: number) =>
    FOLGA_DO_PONTO_PX +
    ((tamanho - 2 * FOLGA_DO_PONTO_PX) * i) / (PONTOS_POR_LADO - 1);
  const pontos: Array<[number, number]> = [];
  for (let linha = 0; linha < PONTOS_POR_LADO; linha += 1)
    for (let coluna = 0; coluna < PONTOS_POR_LADO; coluna += 1)
      pontos.push([
        arara.left + passo(arara.width, coluna),
        arara.top + passo(arara.height, linha),
      ]);
  return pontos;
}

/** A arara cobre uma parte do controle que faz falta para clicar? */
export function cobreOControle(arara: Retangulo, controle: Retangulo): boolean {
  const area = controle.width * controle.height;
  if (!(area > 0)) return false;
  const largura =
    Math.min(arara.left + arara.width, controle.left + controle.width) -
    Math.max(arara.left, controle.left);
  const altura =
    Math.min(arara.top + arara.height, controle.top + controle.height) -
    Math.max(arara.top, controle.top);
  if (largura <= 0 || altura <= 0) return false;
  return (largura * altura) / area >= PARTE_COBERTA;
}

/** Para que lado e quanto ela recua; null se não está junto de uma lateral. */
export function recuoDaAya(
  arara: Retangulo,
  larguraDaJanela: number,
): Recuo | null {
  const aEsquerda = arara.left;
  const aDireita = larguraDaJanela - arara.left - arara.width;
  if (Math.min(aEsquerda, aDireita) > PERTO_DA_LATERAL_PX) return null;
  const ateABorda = arara.width - A_VISTA_PX;
  return aDireita <= aEsquerda
    ? { lado: "direita", dx: Math.round(aDireita + ateABorda) }
    : { lado: "esquerda", dx: -Math.round(aEsquerda + ateABorda) };
}
