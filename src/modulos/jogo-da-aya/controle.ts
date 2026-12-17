/*
  O que o Arquivo Sem Fim pede ao navegador além do canvas: a tela cheia
  (Fullscreen API, deitando o celular quando ele deixa), a vibração (no
  controle e no celular) e a leitura do controle. A conta das ações fica em
  src/lib/jogo-da-aya/controle.ts. Tudo protegido: sem suporte, o jogo segue.
*/

type ElementoCheio = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};
type DocumentoCheio = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type Orientacao = ScreenOrientation & {
  lock?: (orientacao: string) => Promise<void>;
};
type Atuador = {
  playEffect?: (tipo: string, p: Record<string, number>) => Promise<unknown>;
};

export function elementoEmTelaCheia(doc: Document): Element | null {
  const d = doc as DocumentoCheio;
  return d.fullscreenElement ?? d.webkitFullscreenElement ?? null;
}

/**
 * Pede a tela cheia de verdade. Devolve false quando o navegador não deixa
 * (iPhone, por exemplo): aí o jogo ocupa a janela inteira por CSS.
 */
export async function pedirTelaCheia(el: HTMLElement): Promise<boolean> {
  const e = el as ElementoCheio;
  try {
    if (e.requestFullscreen)
      await e.requestFullscreen({ navigationUI: "hide" });
    else if (e.webkitRequestFullscreen) await e.webkitRequestFullscreen();
    else return false;
  } catch {
    return false;
  }
  try {
    const orientacao = el.ownerDocument.defaultView?.screen.orientation as
      Orientacao | undefined;
    await orientacao?.lock?.("landscape");
  } catch {
    /* sem suporte a deitar a tela */
  }
  return elementoEmTelaCheia(el.ownerDocument) === el;
}

export function sairDaTelaCheia(doc: Document) {
  try {
    doc.defaultView?.screen.orientation?.unlock?.();
  } catch {
    /* sem suporte */
  }
  const d = doc as DocumentoCheio;
  try {
    if (!elementoEmTelaCheia(doc)) return;
    if (d.exitFullscreen) void d.exitFullscreen().catch(() => undefined);
    else void d.webkitExitFullscreen?.();
  } catch {
    /* já saiu */
  }
}

/** O primeiro controle ligado, se houver. */
export function controleLigado(janela: Window | null): Gamepad | null {
  try {
    const lista = janela?.navigator.getGamepads?.() ?? [];
    for (const pad of lista) if (pad?.connected) return pad;
  } catch {
    /* sem Gamepad API (ou bloqueada pela política da página) */
  }
  return null;
}

/** Vibra o controle; sem controle, o celular (só com toque na tela). */
export function vibrar(
  janela: Window | null,
  pad: Gamepad | null,
  forca: number,
  ms: number,
) {
  try {
    const atuador = (pad as (Gamepad & { vibrationActuator?: Atuador }) | null)
      ?.vibrationActuator;
    if (atuador?.playEffect) {
      void atuador
        .playEffect("dual-rumble", {
          duration: ms,
          startDelay: 0,
          strongMagnitude: Math.min(1, forca),
          weakMagnitude: Math.min(1, forca * 0.7),
        })
        .catch(() => undefined);
      return;
    }
    const toque = janela?.matchMedia?.("(pointer: coarse)").matches;
    if (toque && typeof janela?.navigator.vibrate === "function")
      janela.navigator.vibrate(Math.round(ms * Math.min(1, 0.4 + forca * 0.6)));
  } catch {
    /* sem vibração */
  }
}
