import type { ReactNode } from "react";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  ALTURA_DA_PAGINA,
  escalaParaLargura,
  LARGURA_DA_FOLHA,
  limitarEscala,
  proximoZoom,
  rotuloDoZoom,
  tamanhoEscalado,
} from "../../lib/classificacao/escala-da-previa.ts";
import { classes, FecharModal, Modal } from "../../ui/index.ts";
import "./documento.css";

/*
  A janela "Como fica no SEI" de um documento oficial: quase a tela toda (ou a
  tela inteira, no botão de tela cheia; Esc fecha) e a PRÉVIA no centro: a
  folha A4 inteira (iframe sem script, as classes do SEI imitadas), em escala
  que cabe na largura ("Ajustar") ou no zoom − / +. À esquerda, o painel
  recolhível com o que se ajusta antes de copiar (`painel`); no rodapé, as
  ações (`acoesDoPainel` à esquerda, `saidas` à direita). No celular, uma
  coluna: o painel em cima e a prévia embaixo.

  Usada pelo documento da Classificação (documento.tsx) e pelos documentos da
  Lista de aprovados (aprovados/documentos/).
*/

/* A largura da "mesa" da prévia, para o "Ajustar" (ResizeObserver). */
function usarLargura<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [largura, setLargura] = useState(0);
  useLayoutEffect(() => {
    const elemento = ref.current;
    if (!elemento) return undefined;
    setLargura(elemento.clientWidth);
    if (typeof ResizeObserver === "undefined") return undefined;
    const observador = new ResizeObserver(([entrada]) => {
      if (entrada) setLargura(entrada.contentRect.width);
    });
    observador.observe(elemento);
    return () => observador.disconnect();
  }, []);
  return [ref, largura] as const;
}

/* A folha A4 da prévia, com zoom (− / + / Ajustar) e a altura medida. */
export function FolhaDaPrevia({
  pagina,
  nome,
}: {
  pagina: string;
  nome: string;
}) {
  const [mesa, largura] = usarLargura<HTMLDivElement>();
  const [ajustar, setAjustar] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [altura, setAltura] = useState(ALTURA_DA_PAGINA);
  const quadro = useRef<HTMLIFrameElement | null>(null);
  const escala = ajustar ? escalaParaLargura(largura) : limitarEscala(zoom);
  const area = tamanhoEscalado(altura, escala);

  /* A altura do documento: o iframe não roda script; o mesmo origem deixa medir. */
  const medir = useCallback(() => {
    const h = quadro.current?.contentDocument?.documentElement?.scrollHeight;
    if (h && h > 0) setAltura(h);
  }, []);
  useEffect(() => {
    medir();
  }, [pagina, medir]);

  const mudarZoom = (sentido: 1 | -1) => {
    setZoom(proximoZoom(escala, sentido));
    setAjustar(false);
  };

  return (
    <section
      className="classificacao-documento-previa-area"
      aria-label="Prévia do documento"
    >
      <div
        className="classificacao-documento-zoom"
        role="toolbar"
        aria-label="Zoom da prévia"
      >
        <button
          type="button"
          className="btn secondary small"
          data-acao="zoom-menos"
          aria-label="Diminuir"
          onClick={() => mudarZoom(-1)}
        >
          <i className="fa-solid fa-minus" aria-hidden="true" />
        </button>
        <span className="classificacao-documento-escala" aria-live="polite">
          {rotuloDoZoom(escala)}
        </span>
        <button
          type="button"
          className="btn secondary small"
          data-acao="zoom-mais"
          aria-label="Aumentar"
          onClick={() => mudarZoom(1)}
        >
          <i className="fa-solid fa-plus" aria-hidden="true" />
        </button>
        <button
          type="button"
          className={classes("btn secondary small", ajustar && "is-ativo")}
          data-acao="zoom-ajustar"
          aria-pressed={ajustar}
          onClick={() => setAjustar(true)}
        >
          <i className="fa-solid fa-arrows-left-right" aria-hidden="true" />{" "}
          Ajustar
        </button>
      </div>
      <div className="classificacao-documento-mesa" ref={mesa}>
        <div
          className="classificacao-documento-folha"
          style={{ width: area.largura, height: area.altura }}
        >
          <iframe
            ref={quadro}
            className="classificacao-documento-previa"
            title={`Prévia do documento no SEI${nome ? `: ${nome}` : ""}`}
            sandbox="allow-same-origin"
            srcDoc={pagina}
            onLoad={medir}
            style={{
              width: LARGURA_DA_FOLHA,
              height: Math.max(ALTURA_DA_PAGINA, altura),
              transform: `scale(${escala})`,
            }}
          />
        </div>
      </div>
    </section>
  );
}

export function JanelaDoDocumento({
  id,
  rotuloId,
  titulo,
  subtitulo,
  aoFechar,
  alterado = false,
  rotuloDoPainel,
  painel,
  pagina,
  nome,
  acoesDoPainel = null,
  saidas,
}: {
  /** O id do modal (e o do título, `rotuloId`). */
  id: string;
  rotuloId: string;
  titulo: string;
  subtitulo: ReactNode;
  aoFechar: () => void;
  /** Rascunho mudado: fechar pergunta antes. */
  alterado?: boolean;
  /** O nome do painel no botão que o reabre ("Textos e colunas"). */
  rotuloDoPainel: string;
  painel: ReactNode;
  /** A página "Como fica no SEI" (paginaDaPrevia). */
  pagina: string;
  nome: string;
  acoesDoPainel?: ReactNode;
  saidas: ReactNode;
}) {
  const [painelAberto, setPainelAberto] = useState(true);
  const [telaCheia, setTelaCheia] = useState(false);
  const painelId = `${useId()}-painel`;
  return (
    <Modal
      id={id}
      rotuloId={rotuloId}
      aoFechar={aoFechar}
      alterado={alterado}
      className="classificacao-documento-fundo"
      cartaoClassName={classes(
        "classificacao-documento",
        telaCheia && "is-tela-cheia",
      )}
    >
      <header className="classificacao-documento-topo">
        <div className="classificacao-documento-titulo">
          <h2 id={rotuloId}>{titulo}</h2>
          <p className="ui-texto-secundario">{subtitulo}</p>
        </div>
        <div className="classificacao-documento-janela">
          <button
            type="button"
            className="btn secondary small"
            data-acao="alternar-painel"
            aria-expanded={painelAberto}
            aria-controls={painelId}
            onClick={() => setPainelAberto((v) => !v)}
          >
            <i className="fa-solid fa-table-columns" aria-hidden="true" />{" "}
            {painelAberto ? "Ocultar painel" : rotuloDoPainel}
          </button>
          <button
            type="button"
            className="btn secondary small"
            data-acao="tela-cheia"
            aria-pressed={telaCheia}
            aria-label={telaCheia ? "Sair da tela cheia" : "Tela cheia"}
            title={telaCheia ? "Sair da tela cheia" : "Tela cheia"}
            onClick={() => setTelaCheia((v) => !v)}
          >
            <i
              className={`fa-solid ${telaCheia ? "fa-compress" : "fa-expand"}`}
              aria-hidden="true"
            />
          </button>
          <FecharModal
            className="btn secondary small"
            data-acao="fechar"
            aria-label="Fechar"
            title="Fechar (Esc)"
          >
            <i className="fa-solid fa-xmark" aria-hidden="true" />
          </FecharModal>
        </div>
      </header>

      <div
        className={classes(
          "classificacao-documento-corpo",
          !painelAberto && "is-sem-painel",
        )}
      >
        <aside
          id={painelId}
          className="classificacao-documento-painel"
          hidden={!painelAberto}
        >
          {painel}
        </aside>
        <FolhaDaPrevia pagina={pagina} nome={nome} />
      </div>

      <footer className="classificacao-documento-rodape">
        <div className="ui-acoes">{acoesDoPainel}</div>
        <div className="ui-acoes">{saidas}</div>
      </footer>
    </Modal>
  );
}
