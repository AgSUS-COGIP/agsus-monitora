import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { PointerEvent as EventoDoPonteiro } from "react";
import { FecharModal, Modal } from "../../ui/modal.tsx";
import { Icone } from "../../componentes/icone.tsx";
import { ALTURA, LARGURA } from "../../lib/jogo-da-aya/regras.ts";
import { criarMotor } from "./motor.ts";
import type { Acao, Motor, TelaDoJogo } from "./motor.ts";
import { criarEstadoDoJogo } from "./estado.ts";
import type { EstadoDoJogo } from "./estado.ts";
import { fecharSom } from "./som.ts";
import "./jogo-da-aya.css";

/*
  O Arquivo Sem Fim, o jogo escondido da Aya: um modal escuro com o canvas
  (o motor desenha) e, por cima, as telas em React (menu, título do andar,
  escolha da bênção, derrota). Abre por três cliques na Aya do painel ou por
  ↑↑↓↓←→←→BA (src/app/jogo-da-aya.ts); Esc fecha.

  O progresso (melhor andar, partidas, derrotados, chefes) fica no perfil;
  sem o banco, neste navegador (estado.ts).
*/

const TECLAS: Readonly<Record<string, Acao>> = {
  ArrowUp: "cima",
  KeyW: "cima",
  ArrowDown: "baixo",
  KeyS: "baixo",
  ArrowLeft: "esquerda",
  KeyA: "esquerda",
  ArrowRight: "direita",
  KeyD: "direita",
  Space: "bicar",
  KeyZ: "bicar",
  KeyJ: "bicar",
  KeyX: "pena",
  KeyK: "pena",
  ShiftLeft: "dash",
  ShiftRight: "dash",
  KeyC: "dash",
  KeyL: "dash",
};

let estadoCompartilhado: EstadoDoJogo | null = null;
/* Um só por página: abrir de novo não lê o progresso outra vez do zero. */
function estadoDoJogo() {
  estadoCompartilhado ??= criarEstadoDoJogo();
  return estadoCompartilhado;
}

const formatar = (n: number) => n.toLocaleString("pt-BR");

export function JogoDaAya({
  aoFechar,
  estado = estadoDoJogo(),
}: {
  aoFechar: () => void;
  estado?: EstadoDoJogo;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const placar = useRef<HTMLSpanElement>(null);
  const motor = useRef<Motor | null>(null);
  const [tela, definirTela] = useState<TelaDoJogo>({ tipo: "menu" });
  const [som, definirSom] = useState(false);
  const [recordeAntes, definirRecordeAntes] = useState(0);
  const { progresso, onde } = useSyncExternalStore(
    estado.assinar,
    estado.obter,
    estado.obter,
  );

  useEffect(() => {
    void estado.carregar();
  }, [estado]);

  useEffect(() => {
    const quadro = canvas.current;
    if (!quadro) return undefined;
    const janela = quadro.ownerDocument.defaultView;
    const novo = criarMotor(quadro, {
      aoMudarTela: definirTela,
      aoTerminarPartida: (partida) => void estado.registrar(partida),
      aoMudarPlacar: (texto) => {
        if (placar.current) placar.current.textContent = texto;
      },
      movimentoReduzido: Boolean(
        janela?.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
      ),
    });
    motor.current = novo;
    novo.ligar();
    return () => {
      novo.destruir();
      motor.current = null;
      fecharSom();
    };
  }, [estado]);

  useEffect(() => {
    motor.current?.definirSom(som);
  }, [som]);

  /* O teclado do jogo: a tecla vai ao motor e não rola a página nem clica. */
  useEffect(() => {
    const doc = canvas.current?.ownerDocument;
    if (!doc) return undefined;
    const aoApertar = (evento: KeyboardEvent) => {
      const m = motor.current;
      if (!m) return;
      if (evento.code === "KeyM") {
        definirSom((ligado) => !ligado);
        return;
      }
      const numero = /^Digit([1-3])$/.exec(evento.code)?.[1];
      if (numero) {
        m.escolher(Number(numero) - 1);
        return;
      }
      const acao = TECLAS[evento.code];
      if (!acao || evento.ctrlKey || evento.metaKey || evento.altKey) return;
      if (m.jogando()) evento.preventDefault();
      m.apertar(acao, true);
    };
    const aoSoltar = (evento: KeyboardEvent) => {
      const acao = TECLAS[evento.code];
      if (acao) motor.current?.apertar(acao, false);
    };
    const aoSair = () => motor.current?.soltarTudo();
    doc.addEventListener("keydown", aoApertar);
    doc.addEventListener("keyup", aoSoltar);
    doc.defaultView?.addEventListener("blur", aoSair);
    return () => {
      doc.removeEventListener("keydown", aoApertar);
      doc.removeEventListener("keyup", aoSoltar);
      doc.defaultView?.removeEventListener("blur", aoSair);
    };
  }, []);

  function comecar() {
    definirRecordeAntes(progresso.melhorAndar);
    motor.current?.comecar();
    canvas.current?.focus();
  }

  function escolher(i: number) {
    motor.current?.escolher(i);
    canvas.current?.focus();
  }

  return (
    <Modal
      rotulo="Arquivo Sem Fim, o jogo da Aya"
      aoFechar={aoFechar}
      className="jogo-aya"
      cartaoClassName="jogo-aya__cartao"
    >
      <div className="jogo-aya__palco">
        <canvas
          ref={canvas}
          className="jogo-aya__canvas"
          width={LARGURA}
          height={ALTURA}
          tabIndex={0}
          role="img"
          aria-label="A Aya numa sala do Arquivo Sem Fim"
        />
        <span ref={placar} className="jogo-aya__placar" aria-hidden="true" />
        <Sobreposicao
          tela={tela}
          progresso={progresso}
          onde={onde}
          recordeAntes={recordeAntes}
          aoComecar={comecar}
          aoEscolher={escolher}
        />
        <div className="jogo-aya__cantos">
          <button
            type="button"
            className="jogo-aya__icone"
            aria-pressed={som}
            aria-label={som ? "Desligar o som" : "Ligar o som"}
            title={som ? "Som ligado (M)" : "Som desligado (M)"}
            onClick={() => definirSom((ligado) => !ligado)}
          >
            <Icone nome={som ? "volume-2" : "volume-x"} tamanho={16} />
          </button>
          <FecharModal
            className="jogo-aya__icone"
            aria-label="Fechar o jogo"
            title="Fechar (Esc)"
          >
            <Icone nome="x" tamanho={16} />
          </FecharModal>
        </div>
      </div>
      <ControlesDeToque motor={motor} />
    </Modal>
  );
}

function Sobreposicao({
  tela,
  progresso,
  onde,
  recordeAntes,
  aoComecar,
  aoEscolher,
}: {
  tela: TelaDoJogo;
  progresso: ReturnType<EstadoDoJogo["obter"]>["progresso"];
  onde: ReturnType<EstadoDoJogo["obter"]>["onde"];
  recordeAntes: number;
  aoComecar: () => void;
  aoEscolher: (i: number) => void;
}) {
  if (tela.tipo === "jogo") return null;
  if (tela.tipo === "titulo")
    return (
      <div
        className="jogo-aya__sobre jogo-aya__sobre--livre"
        aria-live="polite"
      >
        <div className="jogo-aya__titulo" key={tela.andar}>
          <p
            className={
              tela.chefe
                ? "jogo-aya__rotulo jogo-aya__rotulo--ouro"
                : "jogo-aya__rotulo"
            }
          >
            {tela.chefe ? `Andar ${tela.andar} · Chefe` : `Andar ${tela.andar}`}
          </p>
          <p className="jogo-aya__nome-do-andar">{tela.nome}</p>
          {tela.andar > 1 && !tela.chefe ? (
            <p className="jogo-aya__nota">
              Inimigos {tela.maisRapido}% mais rápidos
            </p>
          ) : null}
        </div>
      </div>
    );
  if (tela.tipo === "escolha")
    return (
      <div className="jogo-aya__sobre">
        <div>
          <p className="jogo-aya__rotulo">
            Andar {tela.andar} vencido em {tela.tempo}
          </p>
          <h3 className="jogo-aya__chamada">Escolha uma bênção</h3>
          <div className="jogo-aya__bencaos">
            {tela.opcoes.map((b, i) => (
              <button
                key={b.id}
                type="button"
                className="jogo-aya__bencao"
                onClick={() => aoEscolher(i)}
              >
                <span className="jogo-aya__tecla">{i + 1}</span>
                <span className="jogo-aya__bencao-nome">{b.nome}</span>
                <span className="jogo-aya__bencao-texto">{b.descricao}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  if (tela.tipo === "morte") {
    const recorde = tela.andar > recordeAntes;
    return (
      <div className="jogo-aya__sobre" aria-live="polite">
        <div>
          <p className="jogo-aya__rotulo jogo-aya__rotulo--perigo">
            A Aya caiu
          </p>
          <h3 className="jogo-aya__chamada jogo-aya__chamada--grande">
            Andar {tela.andar}
          </h3>
          <dl className="jogo-aya__numeros">
            <div>
              <dt>Tempo</dt>
              <dd>{tela.tempo}</dd>
            </div>
            <div>
              <dt>Derrotados</dt>
              <dd>{formatar(tela.derrotados)}</dd>
            </div>
            <div>
              <dt>Melhor andar</dt>
              <dd className={recorde ? "jogo-aya__recorde" : undefined}>
                {formatar(progresso.melhorAndar)}
                {recorde ? " (novo)" : ""}
              </dd>
            </div>
          </dl>
          <button type="button" className="jogo-aya__botao" onClick={aoComecar}>
            Tentar de novo
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="jogo-aya__sobre">
      <div className="jogo-aya__menu">
        <p className="jogo-aya__rotulo">Um segredo do Yeendé</p>
        <h3 className="jogo-aya__chamada jogo-aya__chamada--grande">
          Arquivo Sem Fim
        </h3>
        <p className="jogo-aya__texto">
          A Aya desce andar por andar. Cada um é mais difícil que o anterior, e
          a cada cinco espera um chefe. Até onde ela chega?
        </p>
        <dl className="jogo-aya__comandos">
          <dt>
            <span className="jogo-aya__tecla">↑↓←→</span>
          </dt>
          <dd>andar</dd>
          <dt>
            <span className="jogo-aya__tecla">Espaço</span>
          </dt>
          <dd>bicar (também rebate tiros)</dd>
          <dt>
            <span className="jogo-aya__tecla">X</span>
          </dt>
          <dd>atirar pena</dd>
          <dt>
            <span className="jogo-aya__tecla">Shift</span>{" "}
            <span className="jogo-aya__tecla">C</span>
          </dt>
          <dd>dash (fica intocável)</dd>
        </dl>
        <button type="button" className="jogo-aya__botao" onClick={aoComecar}>
          Começar
        </button>
        {onde !== "lendo" && progresso.partidas > 0 ? (
          <p className="jogo-aya__nota">
            Melhor andar {formatar(progresso.melhorAndar)} ·{" "}
            {formatar(progresso.partidas)}{" "}
            {progresso.partidas === 1 ? "partida" : "partidas"} ·{" "}
            {formatar(progresso.chefesVencidos)}{" "}
            {progresso.chefesVencidos === 1
              ? "chefe vencido"
              : "chefes vencidos"}
          </p>
        ) : null}
        {onde === "navegador" ? (
          <p className="jogo-aya__nota">
            Progresso guardado só neste navegador.
          </p>
        ) : null}
      </div>
    </div>
  );
}

const BOTOES_DE_DIRECAO: readonly {
  acao: Acao;
  icone: string;
  rotulo: string;
}[] = [
  { acao: "cima", icone: "chevron-up", rotulo: "Cima" },
  { acao: "esquerda", icone: "chevron-left", rotulo: "Esquerda" },
  { acao: "baixo", icone: "chevron-down", rotulo: "Baixo" },
  { acao: "direita", icone: "chevron-right", rotulo: "Direita" },
];

/* No celular e no tablet: direcional à esquerda, ações à direita. */
function ControlesDeToque({ motor }: { motor: { current: Motor | null } }) {
  const segurar = (acao: Acao) => ({
    onPointerDown: (evento: EventoDoPonteiro<HTMLButtonElement>) => {
      evento.preventDefault();
      motor.current?.apertar(acao, true);
    },
    onPointerUp: () => motor.current?.apertar(acao, false),
    onPointerLeave: () => motor.current?.apertar(acao, false),
    onPointerCancel: () => motor.current?.apertar(acao, false),
  });
  return (
    <div className="jogo-aya__toque" aria-hidden="true">
      <div className="jogo-aya__direcional">
        {BOTOES_DE_DIRECAO.map((b) => (
          <button
            key={b.acao}
            type="button"
            tabIndex={-1}
            className={`jogo-aya__botao-toque jogo-aya__botao-toque--${b.acao}`}
            {...segurar(b.acao)}
          >
            <Icone nome={b.icone} tamanho={18} />
          </button>
        ))}
      </div>
      <div className="jogo-aya__acoes-toque">
        <button
          type="button"
          tabIndex={-1}
          className="jogo-aya__botao-toque"
          {...segurar("dash")}
        >
          Dash
        </button>
        <button
          type="button"
          tabIndex={-1}
          className="jogo-aya__botao-toque"
          {...segurar("pena")}
        >
          Pena
        </button>
        <button
          type="button"
          tabIndex={-1}
          className="jogo-aya__botao-toque jogo-aya__botao-toque--principal"
          {...segurar("bicar")}
        >
          Bicar
        </button>
      </div>
    </div>
  );
}
