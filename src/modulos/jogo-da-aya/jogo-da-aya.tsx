import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { PointerEvent as EventoDoPonteiro } from "react";
import { FecharModal, Modal } from "../../ui/modal.tsx";
import { Icone } from "../../componentes/icone.tsx";
import type { Qualidade } from "./tela.ts";
import { criarMotor } from "./motor.ts";
import type { Acao, Motor, TelaDoJogo } from "./motor.ts";
import { criarEstadoDoJogo } from "./estado.ts";
import type { EstadoDoJogo } from "./estado.ts";
import { fecharSom } from "./som.ts";
import {
  elementoEmTelaCheia,
  pedirTelaCheia,
  sairDaTelaCheia,
} from "./controle.ts";
import {
  BOTAO,
  bencaoDoBotao,
  familiaDoControle,
  rotuloDoBotao,
} from "../../lib/jogo-da-aya/controle.ts";
import type { FamiliaDoControle } from "../../lib/jogo-da-aya/controle.ts";
import "./jogo-da-aya.css";

/*
  O Arquivo Sem Fim, o jogo escondido da Aya: um modal escuro com o canvas
  (o motor desenha) e, por cima, as telas em React (menu, título do andar,
  escolha da bênção, derrota). Abre por três cliques na Aya do painel ou por
  ↑↑↓↓←→←→BA (src/app/jogo-da-aya.ts). Como no Corta!, do Take: tela cheia
  (F), pausa (P, Esc com a partida rodando, ou sair da aba), controle com
  vibração e a qualidade que cai sozinha para leve quando o aparelho não dá
  conta. Esc fora da partida fecha.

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

const CHAVE_QUALIDADE = "agsus_monitora_jogo_da_aya_qualidade";
function lerQualidade(): Qualidade {
  try {
    return globalThis.localStorage?.getItem(CHAVE_QUALIDADE) === "leve"
      ? "leve"
      : "alta";
  } catch {
    return "alta";
  }
}
function gravarQualidade(q: Qualidade) {
  try {
    globalThis.localStorage?.setItem(CHAVE_QUALIDADE, q);
  } catch {
    /* sem armazenamento: vale só nesta abertura */
  }
}

export function JogoDaAya({
  aoFechar,
  estado = estadoDoJogo(),
}: {
  aoFechar: () => void;
  estado?: EstadoDoJogo;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const moldura = useRef<HTMLDivElement>(null);
  const placar = useRef<HTMLSpanElement>(null);
  const motor = useRef<Motor | null>(null);
  const [tela, definirTela] = useState<TelaDoJogo>({ tipo: "menu" });
  const [som, definirSom] = useState(false);
  const [recordeAntes, definirRecordeAntes] = useState(0);
  const [cheia, definirCheia] = useState(false);
  const [janelaCheia, definirJanelaCheia] = useState(false);
  const [controle, definirControle] = useState<FamiliaDoControle | null>(null);
  const [qualidade, definirQualidadeNaTela] = useState<Qualidade>(lerQualidade);
  const [recado, definirRecado] = useState("");
  const [noEscuro, definirNoEscuro] = useState(false);
  const { progresso, onde } = useSyncExternalStore(
    estado.assinar,
    estado.obter,
    estado.obter,
  );
  /* O que o controle e o teclado consultam fora do React (valem sempre o último). */
  const atual = useRef<{
    tela: TelaDoJogo;
    comecar: () => void;
    comecarNoEscuro: () => void;
    escolher: (i: number) => void;
  } | null>(null);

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
      qualidade: lerQualidade(),
      aoCairAQualidade: () => {
        definirQualidadeNaTela("leve");
        definirRecado("Qualidade leve ligada para o jogo seguir fluido.");
      },
      aoMudarControle: (id) =>
        definirControle(id === null ? null : familiaDoControle(id)),
      aoBotaoDoControle: (botao) => {
        const m = motor.current;
        if (!m || !atual.current) return;
        const {
          tela: agora,
          comecar,
          comecarNoEscuro,
          escolher,
        } = atual.current;
        if (botao === BOTAO.start) {
          if (m.pausado()) m.continuar();
          else if (!m.pausar() && agora.tipo === "fimDoEscuro")
            comecarNoEscuro();
          else if (
            !m.pausar() &&
            (agora.tipo === "menu" || agora.tipo === "morte")
          )
            comecar();
          return;
        }
        if (agora.tipo === "pausa" && botao === BOTAO.embaixo) m.continuar();
        else if (agora.tipo === "fimDoEscuro" && botao === BOTAO.embaixo)
          comecarNoEscuro();
        else if (
          (agora.tipo === "menu" || agora.tipo === "morte") &&
          botao === BOTAO.embaixo
        )
          comecar();
        else if (agora.tipo === "escolha") {
          const i = bencaoDoBotao(botao);
          if (i !== null) escolher(i);
        }
      },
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

  useEffect(() => {
    if (!recado) return undefined;
    const id = setTimeout(() => definirRecado(""), 4000);
    return () => clearTimeout(id);
  }, [recado]);

  /* A tela cheia de verdade avisa quando entra e sai (Esc do navegador inclusive). */
  useEffect(() => {
    const el = moldura.current;
    if (!el) return undefined;
    const doc = el.ownerDocument;
    const aoMudar = () => definirCheia(elementoEmTelaCheia(doc) === el);
    doc.addEventListener("fullscreenchange", aoMudar);
    doc.addEventListener("webkitfullscreenchange", aoMudar);
    return () => {
      doc.removeEventListener("fullscreenchange", aoMudar);
      doc.removeEventListener("webkitfullscreenchange", aoMudar);
      sairDaTelaCheia(doc);
    };
  }, []);

  /* Sair da aba ou da janela pausa a partida, como no Corta!. */
  useEffect(() => {
    const doc = canvas.current?.ownerDocument;
    if (!doc) return undefined;
    const pausar = () => {
      motor.current?.soltarTudo();
      motor.current?.pausar();
    };
    const aoEsconder = () => {
      if (doc.hidden) pausar();
    };
    doc.addEventListener("visibilitychange", aoEsconder);
    doc.defaultView?.addEventListener("blur", pausar);
    return () => {
      doc.removeEventListener("visibilitychange", aoEsconder);
      doc.defaultView?.removeEventListener("blur", pausar);
    };
  }, []);

  async function alternarTelaCheia() {
    const el = moldura.current;
    if (!el) return;
    const doc = el.ownerDocument;
    if (elementoEmTelaCheia(doc) || janelaCheia) {
      sairDaTelaCheia(doc);
      definirJanelaCheia(false);
    } else if (!(await pedirTelaCheia(el))) definirJanelaCheia(true);
    canvas.current?.focus();
  }

  function alternarPausa() {
    const m = motor.current;
    if (!m) return;
    if (m.pausado()) m.continuar();
    else m.pausar();
    canvas.current?.focus();
  }

  function trocarQualidade() {
    const nova: Qualidade = qualidade === "alta" ? "leve" : "alta";
    motor.current?.definirQualidade(nova);
    definirQualidadeNaTela(nova);
    gravarQualidade(nova);
  }

  /* O teclado do jogo: a tecla vai ao motor e não rola a página nem clica. */
  const alternar = useRef({
    telaCheia: alternarTelaCheia,
    pausa: alternarPausa,
  });
  useEffect(() => {
    alternar.current = { telaCheia: alternarTelaCheia, pausa: alternarPausa };
    atual.current = { tela, comecar, comecarNoEscuro, escolher };
  });
  useEffect(() => {
    const doc = canvas.current?.ownerDocument;
    if (!doc) return undefined;
    /* Esc com a partida rodando pausa (o modal só fecha fora dela): ouvido na
       janela, na captura, antes do modal. */
    const aoEsc = (evento: KeyboardEvent) => {
      if (evento.key !== "Escape" || !motor.current?.jogando()) return;
      evento.preventDefault();
      motor.current.pausar();
    };
    const aoApertar = (evento: KeyboardEvent) => {
      const m = motor.current;
      if (!m || evento.ctrlKey || evento.metaKey || evento.altKey) return;
      if (evento.code === "KeyM") {
        definirSom((ligado) => !ligado);
        return;
      }
      if (evento.code === "KeyF") {
        void alternar.current.telaCheia();
        return;
      }
      if (evento.code === "KeyP") {
        alternar.current.pausa();
        return;
      }
      const numero = /^Digit([1-3])$/.exec(evento.code)?.[1];
      if (numero) {
        m.escolher(Number(numero) - 1);
        return;
      }
      const acao = TECLAS[evento.code];
      if (!acao || m.pausado()) return;
      if (m.jogando()) evento.preventDefault();
      m.apertar(acao, true);
    };
    const aoSoltar = (evento: KeyboardEvent) => {
      const acao = TECLAS[evento.code];
      if (acao) motor.current?.apertar(acao, false);
    };
    doc.defaultView?.addEventListener("keydown", aoEsc, true);
    doc.addEventListener("keydown", aoApertar);
    doc.addEventListener("keyup", aoSoltar);
    return () => {
      doc.defaultView?.removeEventListener("keydown", aoEsc, true);
      doc.removeEventListener("keydown", aoApertar);
      doc.removeEventListener("keyup", aoSoltar);
    };
  }, []);

  function comecar() {
    definirRecordeAntes(progresso.melhorAndar);
    definirNoEscuro(false);
    motor.current?.comecar();
    canvas.current?.focus();
  }

  function comecarNoEscuro() {
    definirNoEscuro(true);
    motor.current?.comecarNoEscuro();
    canvas.current?.focus();
  }

  function escolher(i: number) {
    motor.current?.escolher(i);
    canvas.current?.focus();
  }

  const emTelaCheia = cheia || janelaCheia;
  const podePausar = tela.tipo === "jogo" || tela.tipo === "titulo";

  return (
    <Modal
      rotulo="Arquivo Sem Fim, o jogo da Aya"
      aoFechar={aoFechar}
      className="jogo-aya"
      cartaoClassName="jogo-aya__cartao"
    >
      <div
        ref={moldura}
        className={
          janelaCheia
            ? "jogo-aya__moldura jogo-aya__moldura--janela"
            : "jogo-aya__moldura"
        }
      >
        <div className="jogo-aya__palco">
          <canvas
            ref={canvas}
            className="jogo-aya__canvas"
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
            controle={controle}
            qualidade={qualidade}
            aoComecar={comecar}
            aoComecarNoEscuro={comecarNoEscuro}
            aoEscolher={escolher}
            aoContinuar={alternarPausa}
            aoTrocarQualidade={trocarQualidade}
          />
          {recado ? (
            <p className="jogo-aya__recado" role="status">
              {recado}
            </p>
          ) : null}
          <div className="jogo-aya__cantos">
            {podePausar || tela.tipo === "pausa" ? (
              <button
                type="button"
                className="jogo-aya__icone"
                aria-label={tela.tipo === "pausa" ? "Continuar" : "Pausar"}
                title={tela.tipo === "pausa" ? "Continuar (P)" : "Pausar (P)"}
                onClick={alternarPausa}
              >
                <Icone
                  nome={tela.tipo === "pausa" ? "play" : "pause"}
                  tamanho={16}
                />
              </button>
            ) : null}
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
            <button
              type="button"
              className="jogo-aya__icone"
              aria-pressed={emTelaCheia}
              aria-label={emTelaCheia ? "Sair da tela cheia" : "Tela cheia"}
              title={emTelaCheia ? "Sair da tela cheia (F)" : "Tela cheia (F)"}
              onClick={() => void alternarTelaCheia()}
            >
              <Icone
                nome={emTelaCheia ? "minimize" : "maximize"}
                tamanho={16}
              />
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
        <ControlesDeToque motor={motor} noEscuro={noEscuro} />
      </div>
    </Modal>
  );
}

function Sobreposicao({
  tela,
  progresso,
  onde,
  recordeAntes,
  controle,
  qualidade,
  aoComecar,
  aoComecarNoEscuro,
  aoEscolher,
  aoContinuar,
  aoTrocarQualidade,
}: {
  tela: TelaDoJogo;
  progresso: ReturnType<EstadoDoJogo["obter"]>["progresso"];
  onde: ReturnType<EstadoDoJogo["obter"]>["onde"];
  recordeAntes: number;
  controle: FamiliaDoControle | null;
  qualidade: Qualidade;
  aoComecar: () => void;
  aoComecarNoEscuro: () => void;
  aoEscolher: (i: number) => void;
  aoContinuar: () => void;
  aoTrocarQualidade: () => void;
}) {
  if (tela.tipo === "jogo") return null;
  const trocaDeQualidade = (
    <button
      type="button"
      className="jogo-aya__qualidade"
      onClick={aoTrocarQualidade}
      title="Leve: menos resolução, para aparelho mais simples"
    >
      Qualidade {qualidade === "alta" ? "alta" : "leve"}
    </button>
  );
  if (tela.tipo === "pausa")
    return (
      <div className="jogo-aya__sobre" aria-live="polite">
        <div className="jogo-aya__menu">
          <p className="jogo-aya__rotulo">
            {tela.escuro ? "No escuro" : `Andar ${tela.andar}`} · {tela.tempo}
          </p>
          <h3 className="jogo-aya__chamada jogo-aya__chamada--grande">
            Pausado
          </h3>
          <button
            type="button"
            className="jogo-aya__botao"
            onClick={aoContinuar}
          >
            Continuar
          </button>
          {trocaDeQualidade}
        </div>
      </div>
    );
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
            {tela.escuro
              ? "No escuro"
              : tela.chefe
                ? `Andar ${tela.andar} · Chefe`
                : `Andar ${tela.andar}`}
          </p>
          <p className="jogo-aya__nome-do-andar">{tela.nome}</p>
          {tela.andar > 1 && !tela.chefe && !tela.escuro ? (
            <p className="jogo-aya__nota">
              Inimigos {tela.maisRapido}% mais rápidos
            </p>
          ) : null}
          {tela.perigo ? (
            <p className="jogo-aya__nota jogo-aya__nota--perigo">
              {tela.perigo}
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
  if (tela.tipo === "fimDoEscuro")
    return (
      <div className="jogo-aya__sobre" aria-live="polite">
        <div>
          <p
            className={
              tela.venceu
                ? "jogo-aya__rotulo"
                : "jogo-aya__rotulo jogo-aya__rotulo--perigo"
            }
          >
            {tela.venceu
              ? "A Aya saiu do escuro"
              : "O Arquivo-Vivo pegou a Aya"}
          </p>
          <h3 className="jogo-aya__chamada jogo-aya__chamada--grande">
            O Arquivo no Escuro
          </h3>
          <dl className="jogo-aya__numeros">
            <div>
              <dt>Tempo</dt>
              <dd>{tela.tempo}</dd>
            </div>
            <div>
              <dt>Chaves</dt>
              <dd>{tela.chaves} de 3</dd>
            </div>
          </dl>
          <button
            type="button"
            className="jogo-aya__botao"
            onClick={aoComecarNoEscuro}
          >
            {tela.venceu ? "Jogar de novo" : "Tentar de novo"}
          </button>
          <button
            type="button"
            className="jogo-aya__qualidade"
            onClick={aoComecar}
          >
            Descer os andares
          </button>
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
          <dt>
            <span className="jogo-aya__tecla">P</span>{" "}
            <span className="jogo-aya__tecla">F</span>
          </dt>
          <dd>pausa e tela cheia</dd>
        </dl>
        {controle ? (
          <p className="jogo-aya__nota">
            Controle ligado: {rotuloDoBotao(controle, BOTAO.embaixo)} bica,{" "}
            {rotuloDoBotao(controle, BOTAO.esquerda)} pena,{" "}
            {rotuloDoBotao(controle, BOTAO.direita)} dash, Start pausa.
          </p>
        ) : null}
        <button type="button" className="jogo-aya__botao" onClick={aoComecar}>
          Começar
        </button>
        <button
          type="button"
          className="jogo-aya__botao jogo-aya__botao--escuro"
          onClick={aoComecarNoEscuro}
        >
          No escuro
        </button>
        <p className="jogo-aya__nota">
          No escuro: só a lanterna (X segura o foco), três chaves e a saída. O
          Arquivo-Vivo anda solto e ouve o dash e a bicada. Bicar de frente para
          a gaveta de um arquivo esconde a Aya, enquanto o fôlego durar.
        </p>
        {trocaDeQualidade}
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
function ControlesDeToque({
  motor,
  noEscuro,
}: {
  motor: { current: Motor | null };
  noEscuro: boolean;
}) {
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
          {noEscuro ? "Luz" : "Pena"}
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
