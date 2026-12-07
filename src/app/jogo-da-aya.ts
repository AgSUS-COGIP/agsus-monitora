/*
  Se o jogo escondido da Aya (o Arquivo Sem Fim) está aberto, fora do React e
  no pacote principal. Quem abre: três cliques rápidos na Aya do painel
  (src/modulos/aya/aya.tsx) ou a sequência ↑↑↓↓←→←→BA
  (src/app/casca/pecas.tsx). A casca só baixa o jogo
  (src/modulos/jogo-da-aya/, ~30 kB) quando ele abre.
*/

let aberto = false;
const ouvintes = new Set<() => void>();

function publicar(valor: boolean) {
  if (aberto === valor) return;
  aberto = valor;
  ouvintes.forEach((ouvinte) => ouvinte());
}

export const jogoDaAya = Object.freeze({
  obter: (): boolean => aberto,
  assinar(ouvinte: () => void): () => void {
    ouvintes.add(ouvinte);
    return () => {
      ouvintes.delete(ouvinte);
    };
  },
  abrir: () => publicar(true),
  fechar: () => publicar(false),
});
