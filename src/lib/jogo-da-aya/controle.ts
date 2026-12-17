/*
  O controle (Gamepad API) no Arquivo Sem Fim, só a conta: dos eixos e
  botões lidos em um quadro saem as ações do jogo e os botões recém-apertados.
  Mapa padrão do navegador ("standard"): 0 embaixo, 1 à direita, 2 à
  esquerda, 3 em cima, 4/5 ombros, 6/7 gatilhos, 9 start, 12 a 15 direcional.
  A leitura do navegador e a vibração ficam em src/modulos/jogo-da-aya/controle.ts.
*/

export type AcaoDoJogo =
  "cima" | "baixo" | "esquerda" | "direita" | "bicar" | "pena" | "dash";

export interface LeituraDoControle {
  eixos: readonly number[];
  botoes: readonly boolean[];
}

/** O quanto a alavanca precisa sair do centro para contar. */
export const ZONA_MORTA = 0.35;

export const BOTAO = Object.freeze({
  embaixo: 0,
  direita: 1,
  esquerda: 2,
  cima: 3,
  ombroEsquerdo: 4,
  ombroDireito: 5,
  gatilhoEsquerdo: 6,
  gatilhoDireito: 7,
  start: 9,
  direcionalCima: 12,
  direcionalBaixo: 13,
  direcionalEsquerda: 14,
  direcionalDireita: 15,
});

/** As ações seguradas neste quadro. */
export function acoesDoControle(c: LeituraDoControle): Set<AcaoDoJogo> {
  const b = (i: number) => c.botoes[i] === true;
  const x = c.eixos[0] ?? 0;
  const y = c.eixos[1] ?? 0;
  const acoes = new Set<AcaoDoJogo>();
  if (b(BOTAO.direcionalCima) || y < -ZONA_MORTA) acoes.add("cima");
  if (b(BOTAO.direcionalBaixo) || y > ZONA_MORTA) acoes.add("baixo");
  if (b(BOTAO.direcionalEsquerda) || x < -ZONA_MORTA) acoes.add("esquerda");
  if (b(BOTAO.direcionalDireita) || x > ZONA_MORTA) acoes.add("direita");
  if (b(BOTAO.embaixo)) acoes.add("bicar");
  if (b(BOTAO.esquerda) || b(BOTAO.ombroEsquerdo)) acoes.add("pena");
  if (b(BOTAO.direita) || b(BOTAO.ombroDireito) || b(BOTAO.gatilhoDireito))
    acoes.add("dash");
  return acoes;
}

/** Os botões que estavam soltos no quadro anterior e agora estão apertados. */
export function botoesApertados(
  antes: readonly boolean[],
  agora: readonly boolean[],
): number[] {
  const novos: number[] = [];
  agora.forEach((apertado, i) => {
    if (apertado && !antes[i]) novos.push(i);
  });
  return novos;
}

export type FamiliaDoControle = "letras" | "formas" | "nintendo";

/** Pela identificação do aparelho: formas (✕ ○ □ △), Nintendo (B embaixo) ou letras (A embaixo). */
export function familiaDoControle(id: string): FamiliaDoControle {
  /* o Xbox também se chama "Wireless Controller": vem antes */
  if (/xbox|045e|xinput/i.test(id)) return "letras";
  if (/054c|dualsense|dualshock|wireless controller/i.test(id)) return "formas";
  if (/057e|pro controller|joy-?con|nintendo/i.test(id)) return "nintendo";
  return "letras";
}

const ROTULOS: Readonly<Record<FamiliaDoControle, readonly string[]>> = {
  letras: ["A", "B", "X", "Y"],
  nintendo: ["B", "A", "Y", "X"],
  formas: ["✕", "○", "□", "△"],
};

/** O nome do botão 0 a 3 (embaixo, direita, esquerda, cima) na família do controle. */
export function rotuloDoBotao(familia: FamiliaDoControle, botao: number) {
  return ROTULOS[familia][botao] ?? "";
}

/**
 * Na escolha da bênção, os três botões de face na ordem da tela:
 * esquerda escolhe a 1ª, embaixo a 2ª, direita a 3ª.
 */
export function bencaoDoBotao(botao: number): number | null {
  if (botao === BOTAO.esquerda) return 0;
  if (botao === BOTAO.embaixo) return 1;
  if (botao === BOTAO.direita) return 2;
  return null;
}
