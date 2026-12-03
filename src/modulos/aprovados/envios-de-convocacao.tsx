import { useEffect, useId, useState } from "react";
import { getSupabaseClient } from "../../lib/sessao/supabaseClient.ts";
import { Aviso, Campo, Modal } from "../../ui/index.ts";

export const ENVIO_DE_CONVOCACAO_LIGADO =
  import.meta.env.VITE_CONVOCACOES_EMAIL === "true";
export type TipoDeEnvio = "contratacao" | "entrevista";
type EditalDoEnvio = { id: string; nome: string };
type ConvocadoParaEnvio = { id: string; nome: string };
type Destinatario = ConvocadoParaEnvio & {
  email: string | null;
  motivo: string | null;
};
type PreviaDoEnvio = {
  assunto: string;
  mensagem: string;
  confirmacao: string;
  fila_ativa: boolean;
  destinatarios: Destinatario[];
};
type RegistroDeEnvio = {
  id: string;
  nome: string;
  email: string;
  assunto: string;
  mensagem: string;
  criado_em: string;
  atualizado_em: string | null;
  situacao: string;
  resultado: string | null;
};

const SITUACOES: Readonly<Record<string, string>> = {
  NA_FILA: "Na fila",
  PROCESSANDO: "Processando",
  ENVIADO: "Aceito pelo servidor de e-mail",
  FALHOU: "Falhou",
  INCERTO: "Envio incerto",
  CANCELADO: "Cancelado",
};
const RESULTADOS: Readonly<Record<string, string>> = {
  DESTINATARIO_RECUSADO: "Endereço recusado pelo servidor de e-mail.",
  REJEITADO_SMTP: "Mensagem ou remetente recusado pelo servidor de e-mail.",
  SMTP_INDISPONIVEL: "O serviço de e-mail estava indisponível.",
  RESPOSTA_INDETERMINADA: "O servidor perdeu a conexão antes da confirmação.",
  DESTINATARIO_ALTERADO:
    "O e-mail ou a situação do candidato mudou após a revisão.",
};

function objeto(valor: unknown): valor is Record<string, unknown> {
  return Boolean(valor) && typeof valor === "object";
}

function destinatario(valor: unknown): valor is Destinatario {
  return (
    objeto(valor) &&
    typeof valor.id === "string" &&
    typeof valor.nome === "string" &&
    (valor.email === null || typeof valor.email === "string") &&
    (valor.motivo === null || typeof valor.motivo === "string")
  );
}

function previaDoBanco(valor: unknown): valor is PreviaDoEnvio {
  return (
    objeto(valor) &&
    typeof valor.assunto === "string" &&
    typeof valor.mensagem === "string" &&
    typeof valor.confirmacao === "string" &&
    typeof valor.fila_ativa === "boolean" &&
    Array.isArray(valor.destinatarios) &&
    valor.destinatarios.every(destinatario)
  );
}

function registro(valor: unknown): valor is RegistroDeEnvio {
  return (
    objeto(valor) &&
    [
      "id",
      "nome",
      "email",
      "assunto",
      "mensagem",
      "criado_em",
      "situacao",
    ].every((chave) => typeof valor[chave] === "string") &&
    (valor.atualizado_em === null || typeof valor.atualizado_em === "string") &&
    (valor.resultado === null || typeof valor.resultado === "string")
  );
}

const dataDoEnvio = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});
function data(valor: string) {
  const instante = new Date(valor);
  return Number.isFinite(instante.getTime())
    ? dataDoEnvio.format(instante)
    : "—";
}

function mensagemDeErro(codigo: string | undefined, conflito: string) {
  if (codigo === "PGRST202" || codigo === "42883")
    return "A fila de e-mails ainda está indisponível neste ambiente.";
  if (codigo === "42501")
    return "Você não tem permissão para enviar convocações deste edital.";
  if (codigo === "PT409") return conflito;
  if (codigo === "PT503")
    return "O processamento de e-mails está indisponível. Confira novamente após a ativação.";
  return "A operação não pôde ser concluída. Tente novamente.";
}

function HistoricoDosEnvios({
  edital,
  tipo,
}: {
  edital: string;
  tipo: TipoDeEnvio;
}) {
  const [pagina, setPagina] = useState(0);
  const [versao, setVersao] = useState(0);
  const [estado, setEstado] = useState<{
    registros: RegistroDeEnvio[];
    erro: string;
  } | null>(null);
  useEffect(() => {
    let ativa = true;
    getSupabaseClient()
      ?.rpc("listar_envios_convocacao", {
        p_edital: edital,
        p_tipo: tipo,
        p_offset: pagina * 50,
      })
      .then(({ data, error }) => {
        if (!ativa) return;
        setEstado(
          !error && Array.isArray(data) && data.every(registro)
            ? { registros: data, erro: "" }
            : {
                registros: [],
                erro: mensagemDeErro(error?.code, "Atualize o histórico."),
              },
        );
      });
    return () => {
      ativa = false;
    };
  }, [edital, tipo, pagina, versao]);
  function mudarPagina(nova: number) {
    setEstado(null);
    setPagina(nova);
  }
  return (
    <section aria-label="Histórico de envios">
      <button
        className="btn secondary"
        type="button"
        onClick={() => {
          setEstado(null);
          setVersao((v) => v + 1);
        }}
      >
        Atualizar histórico
      </button>
      {estado === null ? <p role="status">Consultando histórico…</p> : null}
      {estado?.erro ? <Aviso tom="danger">{estado.erro}</Aviso> : null}
      {estado && !estado.erro && estado.registros.length === 0 ? (
        <p>Nenhum envio neste edital.</p>
      ) : null}
      {estado?.registros.slice(0, 50).map((linha) => (
        <details key={linha.id} className="ui-card">
          <summary>
            {linha.nome} · {SITUACOES[linha.situacao] || linha.situacao}
          </summary>
          <p>
            {linha.email} · {data(linha.atualizado_em || linha.criado_em)}
          </p>
          <p>
            <strong>{linha.assunto}</strong>
          </p>
          <p className="convocacao-texto-do-email">{linha.mensagem}</p>
          {linha.resultado && RESULTADOS[linha.resultado] ? (
            <p>{RESULTADOS[linha.resultado]}</p>
          ) : null}
        </details>
      ))}
      {pagina > 0 ? (
        <button
          className="btn secondary"
          type="button"
          onClick={() => mudarPagina(pagina - 1)}
        >
          Página anterior
        </button>
      ) : null}
      {(estado?.registros.length ?? 0) > 50 ? (
        <button
          className="btn secondary"
          type="button"
          onClick={() => mudarPagina(pagina + 1)}
        >
          Próxima página
        </button>
      ) : null}
    </section>
  );
}

export function EnviosDeConvocacao({
  editais,
  edital,
  tipo,
  convocados,
  somenteHistorico,
  aoFechar,
}: {
  editais: readonly EditalDoEnvio[];
  edital: string;
  tipo: TipoDeEnvio;
  convocados: readonly ConvocadoParaEnvio[];
  somenteHistorico: boolean;
  aoFechar: () => void;
}) {
  const titulo = useId();
  const campoDoEdital = useId();
  const campoDoAssunto = useId();
  const campoDaMensagem = useId();
  const [editalDoHistorico, setEditalDoHistorico] = useState(edital);
  const [historico, setHistorico] = useState(somenteHistorico);
  const [selecionados, setSelecionados] = useState(
    () => new Set(convocados.length <= 100 ? convocados.map((c) => c.id) : []),
  );
  const [assunto, setAssunto] = useState(
    () =>
      `Convocação ${tipo === "entrevista" ? "para entrevista" : "para contratação"} · Edital ${editais.find((e) => e.id === edital)?.nome ?? ""}`,
  );
  const [mensagem, setMensagem] = useState("");
  const [previa, setPrevia] = useState<PreviaDoEnvio | null>(null);
  const [pedido, setPedido] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const [confirmado, setConfirmado] = useState(false);
  const cliente = getSupabaseClient();

  function revisar() {
    setPrevia(null);
    setErro("");
  }

  async function consultarPrevia(evento: React.FormEvent) {
    evento.preventDefault();
    if (!cliente || ocupado || selecionados.size < 1 || selecionados.size > 100)
      return;
    setOcupado(true);
    setErro("");
    try {
      const { data, error } = await cliente.rpc("prever_envios_convocacao", {
        p_edital: edital,
        p_tipo: tipo,
        p_ids: [...selecionados],
        p_assunto: assunto,
        p_mensagem: mensagem,
      });
      if (error || !previaDoBanco(data))
        setErro(mensagemDeErro(error?.code, "Confira novamente a prévia."));
      else {
        setPedido(crypto.randomUUID());
        setPrevia(data);
      }
    } catch {
      setErro("Não foi possível consultar a prévia.");
    } finally {
      setOcupado(false);
    }
  }

  async function enfileirar() {
    if (
      !cliente ||
      !previa ||
      !previa.fila_ativa ||
      !pedido ||
      ocupado ||
      previa.destinatarios.some((d) => d.motivo || !d.email)
    )
      return;
    setOcupado(true);
    setErro("");
    try {
      const { data, error } = await cliente.rpc(
        "enfileirar_envios_convocacao",
        {
          p_lote: pedido,
          p_edital: edital,
          p_tipo: tipo,
          p_ids: previa.destinatarios.map((d) => d.id),
          p_assunto: previa.assunto,
          p_mensagem: previa.mensagem,
          p_confirmacao: previa.confirmacao,
        },
      );
      if (error || data !== pedido)
        setErro(
          mensagemDeErro(
            error?.code,
            "A prévia mudou ou a mensagem já está no histórico. Confira antes de continuar.",
          ),
        );
      else {
        setConfirmado(true);
        setHistorico(true);
      }
    } catch {
      setErro(
        "O resultado ainda não foi confirmado. Consulte o histórico ou tente novamente neste mesmo lote.",
      );
    } finally {
      setOcupado(false);
    }
  }

  const impedidos =
    previa?.destinatarios.filter((d) => d.motivo || !d.email) || [];
  return (
    <Modal
      rotuloId={titulo}
      aoFechar={() => {
        if (!ocupado) aoFechar();
      }}
    >
      <div className="modal-head">
        <h3 id={titulo}>
          {historico
            ? "Fila e histórico de convocações"
            : "Convocação por e-mail"}
        </h3>
      </div>
      <div className="modal-body convocacao-envios">
        {!cliente ? (
          <Aviso tom="danger">A sessão do Yeendé está indisponível.</Aviso>
        ) : null}
        {erro ? <Aviso tom="danger">{erro}</Aviso> : null}
        {confirmado ? (
          <Aviso tom="info" papel="status">
            Lote incluído na fila de envio.
          </Aviso>
        ) : null}
        {historico ? (
          <>
            <Campo rotulo="Edital" idDoControle={campoDoEdital}>
              <select
                id={campoDoEdital}
                value={editalDoHistorico}
                onChange={(e) => {
                  setConfirmado(false);
                  setEditalDoHistorico(e.target.value);
                }}
              >
                <option value="">Escolha o edital</option>
                {editais.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nome}
                  </option>
                ))}
              </select>
            </Campo>
            {cliente && editalDoHistorico ? (
              <HistoricoDosEnvios
                key={editalDoHistorico}
                edital={editalDoHistorico}
                tipo={tipo}
              />
            ) : null}
          </>
        ) : previa ? (
          <>
            <p>
              <strong>{previa.assunto}</strong>
            </p>
            <p className="convocacao-texto-do-email">{previa.mensagem}</p>
            <h4>Destinatários ({previa.destinatarios.length})</h4>
            {!previa.fila_ativa ? (
              <Aviso tom="info">
                A prévia está disponível. A fila será liberada quando o SMTP
                institucional estiver conectado.
              </Aviso>
            ) : null}
            <ul>
              {previa.destinatarios.map((d) => (
                <li key={d.id}>
                  {d.nome} · {d.email || "Sem endereço"}
                  {d.motivo ? ` · ${d.motivo}` : ""}
                </li>
              ))}
            </ul>
            <div className="convocacao-acoes">
              <button
                className="btn secondary"
                type="button"
                disabled={ocupado}
                onClick={revisar}
              >
                Voltar e editar
              </button>
              {impedidos.length ? (
                <button
                  className="btn secondary"
                  type="button"
                  disabled={ocupado}
                  onClick={() => {
                    setSelecionados(
                      new Set(
                        previa.destinatarios
                          .filter((d) => d.email && !d.motivo)
                          .map((d) => d.id),
                      ),
                    );
                    revisar();
                  }}
                >
                  Retirar impedidos da seleção
                </button>
              ) : null}
              <button
                className="btn primary"
                type="button"
                disabled={ocupado || !previa.fila_ativa || impedidos.length > 0}
                onClick={() => void enfileirar()}
              >
                Confirmar e colocar na fila
              </button>
            </div>
          </>
        ) : (
          <form
            className="convocacao-envios"
            onSubmit={(e) => void consultarPrevia(e)}
          >
            <Campo rotulo="Assunto" idDoControle={campoDoAssunto}>
              <input
                id={campoDoAssunto}
                required
                disabled={ocupado}
                maxLength={200}
                value={assunto}
                onChange={(e) => setAssunto(e.target.value)}
              />
            </Campo>
            <Campo rotulo="Mensagem" idDoControle={campoDaMensagem}>
              <textarea
                id={campoDaMensagem}
                rows={7}
                required
                disabled={ocupado}
                maxLength={10000}
                value={mensagem}
                onChange={(e) => setMensagem(e.target.value)}
              />
            </Campo>
            <details>
              <summary>
                Selecionados ({selecionados.size} de {convocados.length}, até
                100 por lote)
              </summary>
              {convocados.map((c) => (
                <label className="convocacao-envio-destinatario" key={c.id}>
                  <input
                    type="checkbox"
                    disabled={ocupado}
                    checked={selecionados.has(c.id)}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setSelecionados((anterior) => {
                        const nova = new Set(anterior);
                        if (checked) nova.add(c.id);
                        else nova.delete(c.id);
                        return nova;
                      });
                    }}
                  />{" "}
                  {c.nome}
                </label>
              ))}
            </details>
            <div className="convocacao-acoes">
              <button
                className="btn primary"
                type="submit"
                disabled={
                  !cliente ||
                  ocupado ||
                  selecionados.size < 1 ||
                  selecionados.size > 100
                }
              >
                Conferir destinatários e mensagem
              </button>
              <button
                className="btn secondary"
                type="button"
                disabled={ocupado}
                onClick={() => {
                  setErro("");
                  setHistorico(true);
                }}
              >
                Ver histórico
              </button>
            </div>
          </form>
        )}
        <button
          className="btn secondary"
          type="button"
          disabled={ocupado}
          onClick={aoFechar}
        >
          Fechar
        </button>
      </div>
    </Modal>
  );
}
