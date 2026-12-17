import { useContext, useId, useRef, useState } from "react";
import type { ReactNode, Ref } from "react";
import { createPortal } from "react-dom";
import { classes } from "./classes.ts";
import { VagaDosFiltrosNoTopo } from "./tela.tsx";

/*
  Os filtros de uma tela: o botão "Filtros (n)" no topo (`n` = filtros
  ativos), que abre e fecha o painel "Refinar resultados"
  (`.ui-card.ui-filtros`) logo abaixo. Fechado, o painel não ocupa lugar; com
  filtro ativo, o topo mostra também o "Limpar". O botão vai para a vaga do
  topo (Tela + TopoDoPainel); sem ela, fica no lugar do painel.

  `escopo`: o recorte que já vem ligado e não conta como filtro ("Sem as
  concluídas"), discreto ao lado do botão. `podeLimpar` liga o "Limpar tudo"
  do painel quando há o que limpar além dos filtros contados. `ativo={false}`:
  o painel é de uma aba fechada, e o botão sai do topo. `recolhivel={false}`:
  só o painel (a Visão geral tem o botão no cabeçalho dela). `titulo` e
  `subtitulo` trocam os textos.
*/
export interface PropriedadesDoPainelDeFiltros {
  idDoTitulo: string;
  className?: string;
  recolhivel?: boolean;
  ativo?: boolean;
  quantos?: number;
  escopo?: string;
  podeLimpar?: boolean;
  aoLimpar?: () => void;
  aoRecolher?: (recolhido: boolean) => void;
  titulo?: string;
  subtitulo?: string;
  /** O passo do tour: fica no botão, que está sempre à vista. */
  tour?: string;
  children?: ReactNode;
}

export interface PropriedadesDoBotaoDeFiltros {
  quantos: number;
  aberto: boolean;
  aoAlternar: () => void;
  /** O id do painel que ele abre. */
  painel: string;
  tour?: string;
  ref?: Ref<HTMLButtonElement>;
}

/** O botão "Filtros (n)" do topo das telas. */
export function BotaoDeFiltros({
  quantos,
  aberto,
  aoAlternar,
  painel,
  tour,
  ref,
}: PropriedadesDoBotaoDeFiltros) {
  return (
    <button
      ref={ref}
      type="button"
      className="btn secondary"
      data-acao="filtros"
      data-tour={tour}
      aria-expanded={aberto}
      aria-controls={painel}
      onClick={aoAlternar}
    >
      <i className="fa-solid fa-filter" aria-hidden="true" /> Filtros
      {quantos ? ` (${quantos})` : ""}
    </button>
  );
}

export function PainelDeFiltros({
  idDoTitulo,
  className,
  recolhivel = true,
  ativo = true,
  quantos = 0,
  escopo,
  podeLimpar = quantos > 0,
  aoLimpar,
  aoRecolher,
  titulo = "Refinar resultados",
  subtitulo,
  tour,
  children,
}: PropriedadesDoPainelDeFiltros) {
  // Nasce fechado (pedido de 02/10): a tela abre com os dados.
  const [aberto, setAberto] = useState(!recolhivel);
  const vaga = useContext(VagaDosFiltrosNoTopo);
  const botao = useRef<HTMLButtonElement>(null);
  const painel = useId();

  const noTopo =
    recolhivel && ativo ? (
      <>
        {escopo ? <span className="ui-filtros-resumo">{escopo}</span> : null}
        {/* A contagem muda longe do foco (indicador, gráfico): o leitor de tela avisa. */}
        <span className="sr-only" aria-live="polite">
          {quantos
            ? `${quantos} ${quantos === 1 ? "filtro ativo" : "filtros ativos"}`
            : ""}
        </span>
        <BotaoDeFiltros
          ref={botao}
          quantos={quantos}
          aberto={aberto}
          painel={painel}
          tour={tour}
          aoAlternar={() => {
            setAberto(!aberto);
            aoRecolher?.(aberto);
          }}
        />
        {!aberto && quantos ? (
          <button
            type="button"
            className="btn ghost"
            data-acao="limpar-filtros"
            title="Limpar filtros"
            onClick={() => {
              // O botão some ao limpar: o foco fica no "Filtros".
              botao.current?.focus();
              aoLimpar?.();
            }}
          >
            <i className="fa-solid fa-xmark" aria-hidden="true" /> Limpar
          </button>
        ) : null}
      </>
    ) : null;

  return (
    <>
      {vaga?.elemento ? (
        createPortal(noTopo, vaga.elemento)
      ) : noTopo ? (
        <div className="ui-filtros-acoes">{noTopo}</div>
      ) : null}
      <section
        id={painel}
        className={classes("ui-card ui-filtros", className)}
        aria-labelledby={idDoTitulo}
        hidden={!aberto}
      >
        <div className="ui-filtros-topo">
          <div>
            <h2 className="ui-titulo" id={idDoTitulo}>
              {titulo}
            </h2>
            {subtitulo ? (
              <p className="ui-filtros-subtitulo">{subtitulo}</p>
            ) : null}
          </div>
          {recolhivel && aberto ? (
            <button
              type="button"
              className="btn secondary small"
              data-acao="limpar-filtros"
              disabled={!podeLimpar}
              title="Limpar filtros"
              onClick={aoLimpar}
            >
              Limpar tudo
            </button>
          ) : null}
        </div>
        {children}
      </section>
    </>
  );
}

export interface PropriedadesDosChipsDeFiltro {
  children?: ReactNode;
}

/** A faixa de filtros aplicados. */
export function ChipsDeFiltro({ children }: PropriedadesDosChipsDeFiltro) {
  return (
    <div className="ui-chips" aria-label="Filtros aplicados">
      {children}
    </div>
  );
}

export interface PropriedadesDoChipDeFiltro {
  rotulo: string;
  aoTirar: () => void;
  children?: ReactNode;
}

/** Um filtro aplicado: rótulo em negrito, o valor e o "x" que o tira. */
export function ChipDeFiltro({
  rotulo,
  aoTirar,
  children,
}: PropriedadesDoChipDeFiltro) {
  return (
    <button
      type="button"
      className="ui-chip"
      title={`Tirar o filtro ${rotulo}`}
      onClick={aoTirar}
    >
      <b>{rotulo}</b> {children}{" "}
      <i className="fa-solid fa-xmark" aria-hidden="true" />
    </button>
  );
}
