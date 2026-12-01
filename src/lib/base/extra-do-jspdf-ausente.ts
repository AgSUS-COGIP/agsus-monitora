/*
  O jsPDF importa sob demanda o html2canvas (para `doc.html()`) e o canvg (para
  `addSvgAsImage`). O Yeendé não usa nenhum dos dois: os PDFs saem de texto,
  tabelas (autotable) e imagens. O vite.config.js troca os dois pacotes por este
  módulo: cerca de 100 KB gzip a menos no total de JavaScript (01/12/2026), sem
  mudar nenhum PDF. Se um dia alguém chamar `doc.html()` ou `addSvgAsImage`,
  falha com esta mensagem, e não em silêncio.
*/
export const MENSAGEM_DO_EXTRA_AUSENTE =
  "Este recurso do jsPDF (html ou SVG) não está no Yeendé: tire a troca no vite.config.js.";

export default function extraDoJspdfAusente(): never {
  throw new Error(MENSAGEM_DO_EXTRA_AUSENTE);
}
