import { createContext, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { classes } from "./classes.ts";

/*
  A tela (`.ui-tela`) e a vaga dos filtros no topo dela: o TopoDoPainel guarda
  o lugar e o PainelDeFiltros, mais abaixo, põe ali (por portal) o botão
  "Filtros". Sem esta moldura (peça solta, teste), o botão fica onde o painel
  está.
*/
export interface VagaDosFiltros {
  /** O lugar no topo; `null` enquanto o topo não montou. */
  elemento: HTMLElement | null;
  guardar: (elemento: HTMLElement | null) => void;
}

export const VagaDosFiltrosNoTopo = createContext<VagaDosFiltros | null>(null);

export interface PropriedadesDaTela {
  className?: string;
  tour?: string;
  children?: ReactNode;
}

export function Tela({ className, tour, children }: PropriedadesDaTela) {
  const [elemento, guardar] = useState<HTMLElement | null>(null);
  const vaga = useMemo(() => ({ elemento, guardar }), [elemento]);
  return (
    <VagaDosFiltrosNoTopo value={vaga}>
      <div className={classes("ui-tela", className)} data-tour={tour}>
        {children}
      </div>
    </VagaDosFiltrosNoTopo>
  );
}
