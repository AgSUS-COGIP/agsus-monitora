/*
  A maquete do Arquivo Sem Fim: a sala é desenhada reta (320×180) e depois
  posta sobre a mesa inclinada, como um diorama visto de cima e de frente. A
  borda de trás fica mais estreita que a da frente, e as linhas de trás ficam
  mais baixas na tela, na mesma proporção da largura (perspectiva de chão).
  Aqui só a conta, em frações da tela (0 a 1); o desenho é de
  src/modulos/jogo-da-aya/diorama.ts.
*/

export const MAQUETE = Object.freeze({
  /** Largura da borda de trás e da frente, em fração da largura da tela. */
  fundo: 0.8,
  frente: 0.96,
  /** Onde a sala começa e termina na altura da tela. */
  topo: 0.025,
  base: 0.935,
  /** A espessura da borda da frente (o "corte" da maquete). */
  espessura: 0.035,
});

/** Largura da linha `v` da sala (0 = fundo, 1 = frente), em fração da tela. */
export function larguraNaMaquete(v: number): number {
  const { fundo, frente } = MAQUETE;
  return fundo + (frente - fundo) * Math.min(1, Math.max(0, v));
}

/* A integral da largura: a altura da sala até a linha `v`, sem normalizar. */
function acumulado(v: number) {
  const { fundo, frente } = MAQUETE;
  return fundo * v + ((frente - fundo) * v * v) / 2;
}

/** Altura na tela (fração) da linha `v` da sala. */
export function alturaNaMaquete(v: number): number {
  const { topo, base } = MAQUETE;
  const c = Math.min(1, Math.max(0, v));
  return topo + ((base - topo) * acumulado(c)) / acumulado(1);
}

export interface FaixaDaMaquete {
  /** Faixa da sala reta, em fração da altura (de, até). */
  de: number;
  ate: number;
  /** Onde ela cai na tela, em fração: canto esquerdo, topo, largura e altura. */
  x: number;
  y: number;
  largura: number;
  altura: number;
}

/** A sala cortada em `n` faixas horizontais, cada uma com seu lugar na tela. */
export function faixasDaMaquete(n: number): FaixaDaMaquete[] {
  const faixas: FaixaDaMaquete[] = [];
  for (let i = 0; i < n; i += 1) {
    const de = i / n;
    const ate = (i + 1) / n;
    const y = alturaNaMaquete(de);
    const largura = larguraNaMaquete((de + ate) / 2);
    faixas.push({
      de,
      ate,
      x: (1 - largura) / 2,
      y,
      largura,
      altura: alturaNaMaquete(ate) - y,
    });
  }
  return faixas;
}
