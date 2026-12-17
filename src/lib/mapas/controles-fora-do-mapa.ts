/*
  OS BOTÕES DO MAPA FORA DO DESENHO

  "Mapa | Satélite | Mapa DSEIs" e "Terras Indígenas" são controles do Leaflet
  e ficavam por cima do mapa, tapando o Norte (pedido de 16/12/2026: nada de
  nome nem legenda sobre o desenho). O Leaflet põe cada controle num canto
  (`_controlCorners`); aqui ele ganha um canto a mais, dentro da faixa que a
  tela desenha acima do mapa (`.mapa-si-faixa`), passada na opção
  `faixaDosControles`. O `remove()` do mapa limpa esse canto como os outros.
  Sem faixa, o controle fica no canto de sempre.
*/
export const CANTO_DE_FORA = "fora";

interface MapaComCantos {
  options?: { faixaDosControles?: unknown };
  _controlCorners?: Record<string, HTMLElement | undefined>;
}

/** O canto onde o controle entra: o de fora, se a tela deu a faixa. */
export function cantoDoControle(mapa: object, padrao: string): string {
  const { options, _controlCorners: cantos } = mapa as MapaComCantos;
  const faixa = options?.faixaDosControles;
  if (!cantos || !(faixa instanceof HTMLElement)) return padrao;
  if (!cantos[CANTO_DE_FORA]) {
    const canto = document.createElement("div");
    canto.className = "mapa-si-faixa__canto";
    faixa.append(canto);
    cantos[CANTO_DE_FORA] = canto;
  }
  return CANTO_DE_FORA;
}

/** A faixa que a tela desenhou logo acima deste mapa, se houver. */
export function faixaAcimaDoMapa(elemento: HTMLElement): HTMLElement | null {
  const anterior = elemento.previousElementSibling;
  return anterior instanceof HTMLElement &&
    anterior.classList.contains("mapa-si-faixa")
    ? anterior
    : null;
}
