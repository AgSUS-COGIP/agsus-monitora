/*
  Como o jogo escondido abre, sem botão: três cliques rápidos no pássaro do
  Yeendé (a marca da barra lateral ou do cabeçalho) ou a sequência
  ↑ ↑ ↓ ↓ ← → ← → B A no teclado. Só a contagem, sem DOM: quem escuta os
  eventos é src/app/casca/gatilho-do-jogo.ts.
*/

export const SEQUENCIA_SECRETA: readonly string[] = [
  "arrowup",
  "arrowup",
  "arrowdown",
  "arrowdown",
  "arrowleft",
  "arrowright",
  "arrowleft",
  "arrowright",
  "b",
  "a",
];

/** Devolve uma função que recebe cada tecla e diz quando a sequência fechou. */
export function criarLeitorDeSequencia(
  sequencia: readonly string[] = SEQUENCIA_SECRETA,
) {
  // As últimas teclas: um ↑ a mais no começo não estraga a sequência.
  let ultimas: string[] = [];
  return (tecla: string): boolean => {
    ultimas = [...ultimas, tecla.toLowerCase()].slice(-sequencia.length);
    if (ultimas.length < sequencia.length) return false;
    if (!ultimas.every((t, i) => t === sequencia[i])) return false;
    ultimas = [];
    return true;
  };
}

/**
  Devolve uma função que recebe o instante de cada clique (ms) e diz quando
  houve `vezes` cliques seguidos, cada um até `intervaloMs` depois do outro.
*/
export function criarContadorDeCliques(vezes = 3, intervaloMs = 450) {
  let seguidos = 0;
  let ultimo = Number.NEGATIVE_INFINITY;
  return (agoraMs: number): boolean => {
    seguidos = agoraMs - ultimo <= intervaloMs ? seguidos + 1 : 1;
    ultimo = agoraMs;
    if (seguidos < vezes) return false;
    seguidos = 0;
    ultimo = Number.NEGATIVE_INFINITY;
    return true;
  };
}
