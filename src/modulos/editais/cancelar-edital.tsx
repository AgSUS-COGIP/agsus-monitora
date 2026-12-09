import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { hojeEmBrasilia } from "../../lib/cronograma/cronograma-do-edital.ts";
import {
  DOCUMENTO_MAXIMO,
  MOTIVO_MAXIMO,
  bloqueioDoCancelamento,
  erroDoMotivoDeDesfazer,
  errosDoCancelamento,
  lerCancelamentoDoEdital,
  semErros,
  textoDaListaNoCancelamento,
  textoDoCancelamentoAtual,
  textoDoDesfazer,
} from "../../lib/editais/cancelar-edital.ts";
import type {
  CancelamentoDoEdital,
  DadosDoCancelamento,
} from "../../lib/editais/cancelar-edital.ts";
import {
  Aviso,
  Campo,
  CarregandoConteudo,
  FecharModal,
  Modal,
} from "../../ui/index.ts";
import type {
  DadosParaCancelarEdital,
  DadosParaDesfazerCancelamento,
} from "./estado.ts";

/*
  Cancelar edital e desfazer o cancelamento (o "⋯" da linha de Editais). O
  modal lê o cancelamento no banco (`obter_cancelamento_do_edital`): se o
  edital está cancelado, mostra a decisão e pede o motivo de desfazer; senão,
  pede a data da decisão, o motivo e o documento e diz o que acontece com a
  lista de aprovados. A regra é `src/lib/editais/cancelar-edital.ts`; a
  gravação, `estado.cancelarEdital` e `estado.desfazerCancelamento`.
*/

/** O que o modal usa do estado da página (`estado.ts`). */
export interface EstadoDoCancelamento {
  assinar(ouvinte: () => void): () => unknown;
  obter(): { salvando: boolean };
  lerCancelamento(id: unknown): Promise<unknown>;
  cancelarEdital(dados: DadosParaCancelarEdital): Promise<boolean>;
  desfazerCancelamento(dados: DadosParaDesfazerCancelamento): Promise<boolean>;
  fecharModal(): unknown;
}

/** A linha do edital, no que o modal mostra. */
export interface LinhaDoCancelamento {
  readonly id?: unknown;
  readonly edital?: unknown;
  readonly unidade?: unknown;
}

export interface PropriedadesDoCancelamento {
  estado: EstadoDoCancelamento;
  /** A linha do edital (a da tabela); `null` se sumiu da lista. */
  linha: LinhaDoCancelamento | null;
  agora?: () => Date;
}

type Carga =
  | { tipo: "carregando" }
  | { tipo: "erro"; mensagem: string }
  | { tipo: "pronto"; leitura: CancelamentoDoEdital };

const relogio = () => new Date();

export function CancelarEdital({
  estado,
  linha,
  agora = relogio,
}: PropriedadesDoCancelamento) {
  const idDoTitulo = useId();
  const salvando = useSyncExternalStore(
    estado.assinar,
    () => estado.obter().salvando,
  );
  const [carga, setCarga] = useState<Carga>({ tipo: "carregando" });
  const [dados, setDados] = useState<DadosDoCancelamento>({
    dataDecisao: "",
    motivo: "",
    documento: "",
  });
  const [tentou, setTentou] = useState(false);

  const id = String(linha?.id ?? "");
  useEffect(() => {
    if (!id) return undefined;
    let vivo = true;
    estado
      .lerCancelamento(id)
      .then((lido) => {
        if (!vivo) return;
        const leitura = lerCancelamentoDoEdital(lido);
        setCarga(
          leitura
            ? { tipo: "pronto", leitura }
            : {
                tipo: "erro",
                mensagem:
                  "O banco devolveu o cancelamento num formato estranho.",
              },
        );
      })
      .catch((erro: unknown) => {
        console.error("Erro ao ler o cancelamento do edital:", erro);
        if (vivo)
          setCarga({
            tipo: "erro",
            mensagem: "Não foi possível ler o cancelamento do edital.",
          });
      });
    return () => {
      vivo = false;
    };
  }, [estado, id]);

  const fechar = () => estado.fecharModal();
  const nome = String(linha?.edital ?? "").trim() || "edital";
  const unidade = String(linha?.unidade ?? "").trim();
  const leitura = carga.tipo === "pronto" ? carga.leitura : null;
  const desfazer = Boolean(leitura?.cancelado);
  const alterado = Boolean(
    dados.motivo.trim() || dados.dataDecisao || dados.documento.trim(),
  );

  const cabecalho = (
    <>
      <h3 id={idDoTitulo}>
        {desfazer ? "Desfazer o cancelamento do" : "Cancelar o edital"} {nome}
      </h3>
      {unidade ? <p className="ui-texto-secundario">{unidade}</p> : null}
    </>
  );
  const soFechar = (
    <div className="ui-acoes">
      <FecharModal className="btn secondary">Fechar</FecharModal>
    </div>
  );

  if (!linha || !leitura)
    return (
      <Modal
        id="cancelarEdital"
        tamanho="pequeno"
        rotuloId={idDoTitulo}
        aoFechar={fechar}
      >
        {cabecalho}
        {!linha ? (
          <Aviso tom="warning">Este edital não está mais na lista.</Aviso>
        ) : carga.tipo === "erro" ? (
          <Aviso tom="danger" papel="alert">
            {carga.mensagem}
          </Aviso>
        ) : (
          <CarregandoConteudo
            semMoldura
            rotulo={`Carregando o cancelamento do ${nome}…`}
          />
        )}
        {soFechar}
      </Modal>
    );

  const mudar = (campo: keyof DadosDoCancelamento) => (valor: string) =>
    setDados((atual) => ({ ...atual, [campo]: valor }));

  if (desfazer && leitura.atual) {
    const atual = leitura.atual;
    const erro = tentou ? erroDoMotivoDeDesfazer(dados.motivo) : "";
    async function confirmarDesfazer() {
      setTentou(true);
      if (erroDoMotivoDeDesfazer(dados.motivo)) return;
      await estado.desfazerCancelamento({
        id,
        edital: nome,
        motivo: dados.motivo,
      });
    }
    return (
      <Modal
        id="cancelarEdital"
        tamanho="medio"
        rotuloId={idDoTitulo}
        aoFechar={fechar}
        alterado={alterado}
      >
        {cabecalho}
        <Aviso tom="danger">
          <span data-cancelamento-atual>{textoDoCancelamentoAtual(atual)}</span>
        </Aviso>
        {leitura.podeDesfazer ? (
          <>
            <div className="ui-grade-de-campos">
              <Campo
                rotulo="Motivo para desfazer"
                obrigatorio
                largo
                erro={erro || undefined}
              >
                <textarea
                  id="desfazerCancelamentoMotivo"
                  maxLength={MOTIVO_MAXIMO}
                  data-foco-inicial
                  value={dados.motivo}
                  onChange={(evento) => mudar("motivo")(evento.target.value)}
                />
              </Campo>
            </div>
            <Aviso>{textoDoDesfazer(atual)}</Aviso>
            <div className="ui-acoes">
              <FecharModal className="btn secondary" disabled={salvando}>
                Voltar
              </FecharModal>
              <button
                type="button"
                className="btn"
                data-acao="confirmar-desfazer-cancelamento"
                disabled={salvando}
                onClick={() => void confirmarDesfazer()}
              >
                Desfazer cancelamento
              </button>
            </div>
          </>
        ) : (
          <>
            <Aviso tom="warning">
              Seu perfil pode consultar Editais, mas não desfazer o
              cancelamento.
            </Aviso>
            {soFechar}
          </>
        )}
      </Modal>
    );
  }

  const bloqueio = bloqueioDoCancelamento(leitura);
  if (bloqueio)
    return (
      <Modal
        id="cancelarEdital"
        tamanho="pequeno"
        rotuloId={idDoTitulo}
        aoFechar={fechar}
      >
        {cabecalho}
        <Aviso tom="warning">
          <span data-bloqueio-do-cancelamento>{bloqueio}</span>
        </Aviso>
        {soFechar}
      </Modal>
    );

  const erros = errosDoCancelamento(dados, agora());
  const visiveis = tentou ? erros : {};
  async function confirmarCancelamento() {
    setTentou(true);
    if (!semErros(errosDoCancelamento(dados, agora()))) return;
    await estado.cancelarEdital({ id, edital: nome, ...dados });
  }

  return (
    <Modal
      id="cancelarEdital"
      tamanho="medio"
      rotuloId={idDoTitulo}
      aoFechar={fechar}
      alterado={alterado}
    >
      {cabecalho}
      <div className="ui-grade-de-campos">
        <Campo rotulo="Data da decisão" obrigatorio erro={visiveis.dataDecisao}>
          <input
            id="cancelarDataDecisao"
            type="date"
            max={hojeEmBrasilia(agora())}
            data-foco-inicial
            value={dados.dataDecisao}
            onChange={(evento) => mudar("dataDecisao")(evento.target.value)}
          />
        </Campo>
        <Campo rotulo="Documento" erro={visiveis.documento}>
          <input
            id="cancelarDocumento"
            type="text"
            maxLength={DOCUMENTO_MAXIMO}
            autoComplete="off"
            placeholder="Ofício, processo SEI"
            value={dados.documento}
            onChange={(evento) => mudar("documento")(evento.target.value)}
          />
        </Campo>
        <Campo rotulo="Motivo" obrigatorio largo erro={visiveis.motivo}>
          <textarea
            id="cancelarMotivo"
            maxLength={MOTIVO_MAXIMO}
            value={dados.motivo}
            onChange={(evento) => mudar("motivo")(evento.target.value)}
          />
        </Campo>
      </div>
      <Aviso tom={leitura.listaVigente ? "warning" : "info"}>
        <span data-lista-no-cancelamento>
          {textoDaListaNoCancelamento(leitura.listaVigente)}
        </span>
      </Aviso>
      <div className="ui-acoes">
        <FecharModal className="btn secondary" disabled={salvando}>
          Voltar
        </FecharModal>
        <button
          type="button"
          className="btn red"
          data-acao="confirmar-cancelamento"
          disabled={salvando}
          onClick={() => void confirmarCancelamento()}
        >
          Cancelar edital
        </button>
      </div>
    </Modal>
  );
}
