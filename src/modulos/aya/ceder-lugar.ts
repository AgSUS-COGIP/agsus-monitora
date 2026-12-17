import { useEffect, useState } from "react";
import type { RefObject } from "react";
import {
  cobreOControle,
  pontosDaArara,
  recuoDaAya,
} from "../../lib/aya/lugar-da-aya.ts";
import type { Recuo, Retangulo } from "../../lib/aya/lugar-da-aya.ts";

/*
  A arara sai de cima dos botões da tela. Ela recua assim que a rolagem para
  e volta só na conferência seguinte, com o lugar livre, para não ficar indo e
  vindo. A conferência periódica vê o que mudou sem rolagem (lista que
  carregou, outra tela) e para com a página fora de vista.
*/

const DEPOIS_DA_ROLAGEM_MS = 150;
const CONFERENCIA_MS = 1000;

const CONTROLES =
  "a[href], button, input, select, textarea, summary, [role='button'], [role='switch'], [role='tab']";

/* Onde ela descansa: offset* não conta o deslocamento de quem recuou. */
function lugarDeDescanso(arara: HTMLElement): Retangulo {
  return {
    left: arara.offsetLeft,
    top: arara.offsetTop,
    width: arara.offsetWidth,
    height: arara.offsetHeight,
  };
}

function temControleEmbaixo(documento: Document, lugar: Retangulo): boolean {
  const vistos = new Set<Element>();
  for (const [x, y] of pontosDaArara(lugar))
    for (const elemento of documento.elementsFromPoint(x, y)) {
      const controle = elemento.closest(CONTROLES);
      if (!controle || vistos.has(controle) || controle.closest(".aya"))
        continue;
      vistos.add(controle);
      if (cobreOControle(lugar, controle.getBoundingClientRect())) return true;
    }
  return false;
}

const mesmoRecuo = (a: Recuo | null, b: Recuo | null) =>
  a?.lado === b?.lado && a?.dx === b?.dx;

/** O recuo de agora, ou null com ela no lugar. `ativo`: fechada, solta e fora da borda. */
export function usarLugarDaAya(
  janela: Window,
  refArara: RefObject<HTMLElement | null>,
  ativo: boolean,
): Recuo | null {
  const [recuo, setRecuo] = useState<Recuo | null>(null);
  useEffect(() => {
    const documento = janela.document;
    if (!ativo || typeof documento?.elementsFromPoint !== "function") {
      setRecuo(null);
      return undefined;
    }
    const conferir = (podeVoltar: boolean) => {
      const arara = refArara.current;
      if (!arara || documento.hidden) return;
      const lugar = lugarDeDescanso(arara);
      const novo = temControleEmbaixo(documento, lugar)
        ? recuoDaAya(lugar, documento.documentElement.clientWidth)
        : null;
      setRecuo((atual) =>
        mesmoRecuo(atual, novo) || (!novo && !podeVoltar) ? atual : novo,
      );
    };
    let espera: number | undefined;
    const aoMexer = () => {
      janela.clearTimeout(espera);
      espera = janela.setTimeout(() => conferir(false), DEPOIS_DA_ROLAGEM_MS);
    };
    aoMexer();
    const periodica = janela.setInterval(() => conferir(true), CONFERENCIA_MS);
    janela.addEventListener("scroll", aoMexer, {
      capture: true,
      passive: true,
    });
    janela.addEventListener("resize", aoMexer);
    return () => {
      janela.clearTimeout(espera);
      janela.clearInterval(periodica);
      janela.removeEventListener("scroll", aoMexer, { capture: true });
      janela.removeEventListener("resize", aoMexer);
    };
  }, [janela, refArara, ativo]);
  return ativo ? recuo : null;
}
