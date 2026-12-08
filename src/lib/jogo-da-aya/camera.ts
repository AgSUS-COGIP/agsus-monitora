/*
  A câmera do Arquivo Sem Fim: a sala inteira (320×180) é desenhada reta e a
  tela mostra só o pedaço em volta da Aya, aproximado. Assim a Aya e os
  inimigos ficam grandes o bastante para se ver o golpe (antes, a sala toda
  na tela deixava a Aya com 1/32 da largura). O que fica fora do quadro ganha
  uma marca na borda, para nada atacar sem aviso.
*/
import { ALTURA, LARGURA } from "./regras.ts";

export interface Quadro {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Quanto a câmera aproxima: no andar do chefe, menos (o salão precisa caber). */
export const zoomDoAndar = (deChefe: boolean) => (deChefe ? 1.25 : 1.5);

/** O pedaço da sala que a tela mostra, centrado em (cx, cy) e sem sair da sala. */
export function enquadrar(cx: number, cy: number, zoom: number): Quadro {
  const w = LARGURA / zoom;
  const h = ALTURA / zoom;
  return {
    x: Math.min(LARGURA - w, Math.max(0, cx - w / 2)),
    y: Math.min(ALTURA - h, Math.max(0, cy - h / 2)),
    w,
    h,
  };
}

/** Um passo da câmera em direção ao alvo (fator de 0 a 1 por quadro). */
export const seguir = (atual: number, alvo: number, fator: number) =>
  atual + (alvo - atual) * fator;

/**
  Onde marcar, na borda da tela (coordenadas 320×180), o que está fora do
  quadro; null se aparece na tela. O ângulo aponta para onde ele está. Em
  cima, a margem é maior: ali ficam os corações e as recargas.
*/
export function marcaNaBorda(
  px: number,
  py: number,
  q: Quadro,
  margem = 7,
  margemDeCima = 20,
): { x: number; y: number; angulo: number } | null {
  if (px >= q.x && px <= q.x + q.w && py >= q.y && py <= q.y + q.h) return null;
  const cx = LARGURA / 2;
  const cy = ALTURA / 2;
  const dx = (px - q.x) * (LARGURA / q.w) - cx;
  const dy = (py - q.y) * (ALTURA / q.h) - cy;
  const k = Math.min(
    dx ? (cx - margem) / Math.abs(dx) : Infinity,
    dy ? (cy - (dy < 0 ? margemDeCima : margem)) / Math.abs(dy) : Infinity,
  );
  return { x: cx + dx * k, y: cy + dy * k, angulo: Math.atan2(dy, dx) };
}
