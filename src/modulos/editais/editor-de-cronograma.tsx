import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { RefObject } from "react";
import {
  STATUS_EXCEPCIONAIS,
  ehCancelamentoNoFormulario,
  TITULO_DO_STATUS_NO_HISTORICO,
  aplicarDatasEmLote,
  ehStatusNoHistorico,
  etapasDoModeloPadrao,
  formatarDataHora,
  novaEtapa,
  renumerar,
} from "../../lib/cronograma/cronograma-do-edital.ts";
import type {
  AnaliseDoCronograma,
  CronogramaDoFormulario,
  CronogramaNoBanco,
  EstadoDoCronograma,
  EtapaDoCronograma,
  RegistroDoHistoricoDoCronograma,
  ResultadoDoLote,
} from "../../lib/cronograma/cronograma-do-edital.ts";
import { editaisComCronogramaParaCopiar } from "../../lib/editais/editais-do-nucleo.ts";
import {
  Aviso,
  Campo,
  ErroAoCarregar,
  Kv,
  LinhasEsqueleto,
  Selo,
} from "../../ui/index.ts";
import { LancarRetificacao } from "./lancar-retificacao.tsx";
import type {
  EstadoDaRetificacao,
  RetificacaoParaAplicar,
} from "./lancar-retificacao.tsx";

/* O resumo do Núcleo (a lista de "copiar cronograma") é do tipo de `editais-do-nucleo.ts`. */
type ResumoParaCopiar = Parameters<typeof editaisComCronogramaParaCopiar>[0];
type EditalParaCopiar = ReturnType<
  typeof editaisComCronogramaParaCopiar
>[number];

/** O que o editor usa do estado da página (`estado.ts`). */
export interface EstadoDoEditorDeCronograma extends EstadoDaRetificacao {
  assinar(ouvinte: () => void): () => void;
  obter(): { geracao: number };
  confirmar(mensagem: string): boolean;
  /** O resumo do Núcleo. */
  editaisParaCopiar(): Promise<unknown>;
  /** A resposta de `get_monitoramento_cronograma`. */
  lerCronograma(id: string): Promise<unknown>;
}

type AvisoDoEditor = ResultadoDoLote["aviso"];

type MudarCronograma = (
  transformar: (atual: CronogramaDoFormulario) => CronogramaDoFormulario,
) => void;

export interface PropriedadesDoEditorDeCronograma {
  estado: EstadoDoEditorDeCronograma;
  idAtual: string;
  cronograma: CronogramaDoFormulario;
  previa: EstadoDoCronograma;
  analise: AnaliseDoCronograma;
  aoMudar: MudarCronograma;
  /** O número do edital do formulário (a retificação confere com ele). */
  numeroDoEdital?: string;
  /** Grava a retificação lida do PDF. Sem ela (edital novo), o botão não aparece. */
  aoAplicarRetificacao?: (dados: RetificacaoParaAplicar) => Promise<boolean>;
  /** Por que a retificação não pode ser aplicada agora ("" se pode). */
  impedimentoDaRetificacao?: string;
}

/*
  A seção "Cronograma do edital" do formulário. O rascunho (`cronograma`) e o
  que o calculado diz (`previa`) são de `modal-do-edital.tsx`; aqui fica o
  desenho e as ferramentas de preenchimento:

  - o modelo padrão, que cria as doze atividades de um edital da AgSUS e abre
    o preenchimento em lote, onde se colam as datas uma por linha;
  - "copiar cronograma de outro edital", a partir do resumo do Núcleo (a mesma
    carga dos indicadores da página);
  - "Lançar retificação (PDF)", só em edital cadastrado: lê a retificação
    publicada, compara com o gravado e aplica (`lancar-retificacao.tsx`).

  Classes de `editais.css` (só tokens: o tema escuro vem
  deles).
*/

const txt = (valor: unknown) => String(valor ?? "").trim();
const plural = (total: number, um: string, varios: string) =>
  `${total} ${total === 1 ? um : varios}`;

function CopiaDeCronograma({
  estado,
  idAtual,
  aoCopiar,
}: {
  estado: EstadoDoEditorDeCronograma;
  idAtual: string;
  aoCopiar: (
    etapas: EtapaDoCronograma[],
    fonte: EditalParaCopiar | undefined,
  ) => void;
}) {
  const { geracao } = useSyncExternalStore(estado.assinar, estado.obter);
  const [catalogo, setCatalogo] = useState<{
    geracao: number;
    lista: ResumoParaCopiar;
  }>({ geracao: -1, lista: [] });
  const [origem, setOrigem] = useState("");
  const [aviso, setAviso] = useState<AvisoDoEditor | null>(null);
  const [copiando, setCopiando] = useState(false);

  useEffect(() => {
    let vivo = true;
    const pedidoEm = estado.obter().geracao;
    estado
      .editaisParaCopiar()
      .then((lista) => {
        // Resposta que chegou depois de trocar de usuário não é desta sessão.
        if (vivo && estado.obter().geracao === pedidoEm)
          setCatalogo({
            geracao: pedidoEm,
            lista: (lista as ResumoParaCopiar | null) || [],
          });
      })
      .catch((erro) => {
        if (vivo && estado.obter().geracao === pedidoEm)
          setAviso({
            texto: `Não foi possível carregar os editais de origem: ${(erro as Error | null)?.message || erro}`,
            tom: "error",
          });
      });
    return () => {
      vivo = false;
    };
  }, [estado]);

  const carregado = catalogo.geracao === geracao;
  const opcoes = carregado
    ? editaisComCronogramaParaCopiar(catalogo.lista, idAtual)
    : [];
  const avisoVisivel: AvisoDoEditor | null =
    aviso ||
    (carregado && !opcoes.length
      ? {
          texto: "Nenhum outro edital possui cronograma cadastrado.",
          tom: "warning",
        }
      : null);

  async function copiar() {
    if (copiando || !origem) return;
    const fonte = opcoes.find((item) => String(item.id) === origem);
    if (
      !estado.confirmar(
        `Substituir o cronograma atual pelas etapas de ${fonte?.edital || "outro edital"}?`,
      )
    )
      return;
    setCopiando(true);
    try {
      const dados = (await estado.lerCronograma(
        origem,
      )) as CronogramaNoBanco | null;
      const etapas = Array.isArray(dados?.etapas) ? dados.etapas : [];
      if (!etapas.length)
        throw new Error("O edital selecionado não possui etapas cadastradas.");
      aoCopiar(
        etapas.map((etapa, indice) =>
          novaEtapa(
            {
              atividade: etapa.atividade,
              data_inicio: etapa.data_inicio,
              data_fim: etapa.data_fim,
              observacao: etapa.observacao,
            },
            indice + 1,
          ),
        ),
        fonte,
      );
      setAviso({
        texto: `${etapas.length} etapas copiadas. Revise as datas e salve o edital de destino.`,
        tom: "success",
      });
    } catch (erro) {
      setAviso({
        texto: `Erro ao copiar cronograma: ${(erro as Error | null)?.message || erro}`,
        tom: "error",
      });
    } finally {
      setCopiando(false);
    }
  }

  return (
    <section id="cronogramaCopyBox" className="ui-secao">
      <strong className="cronograma-copy-heading">
        Copiar cronograma de outro edital
      </strong>
      <div className="cronograma-copy-controls">
        <select
          id="cronogramaCopySource"
          aria-label="Edital de origem"
          value={origem}
          onChange={(evento) => {
            setOrigem(evento.target.value);
            setAviso(null);
          }}
        >
          <option value="">Selecione um edital com cronograma…</option>
          {opcoes.map((item) => (
            <option key={item.id} value={String(item.id)}>
              {`${item.unidade || "Unidade não informada"} — ${item.edital || "Edital sem número"} (${Number(item.cronograma_total || 0)} etapas)`}
            </option>
          ))}
        </select>
        <button
          type="button"
          id="cronogramaCopyApply"
          className="btn secondary"
          disabled={!origem || copiando}
          onClick={() => void copiar()}
        >
          {copiando ? (
            <>
              <span className="botao-girando" aria-hidden="true" /> Copiando…
            </>
          ) : (
            <>
              <i className="fa-solid fa-copy" aria-hidden="true" /> Copiar
              etapas
            </>
          )}
        </button>
      </div>
      <div
        id="cronogramaCopyFeedback"
        className={`cronograma-copy-feedback is-${avisoVisivel?.tom || "info"}`}
        hidden={!avisoVisivel}
      >
        {avisoVisivel?.texto || ""}
      </div>
    </section>
  );
}

function Validacao({
  erroDeCarga,
  analise,
}: {
  erroDeCarga: string;
  analise: AnaliseDoCronograma;
}) {
  if (erroDeCarga)
    return (
      <div id="cronogramaValidation" className="cronograma-validation">
        {/* O texto técnico vira frase que diz o que fazer (erro-na-tela.ts). */}
        <ErroAoCarregar oQue="o cronograma" mensagem={erroDeCarga} />
      </div>
    );
  const { erros, avisos } = analise;
  return (
    <div
      id="cronogramaValidation"
      className="cronograma-validation"
      hidden={!erros.length && !avisos.length}
    >
      {erros.length ? (
        <Aviso tom="danger" className="cronograma-validation-errors">
          <strong>
            <i className="fa-solid fa-circle-xmark" aria-hidden="true" />{" "}
            Corrija antes de salvar
          </strong>
          <ul>
            {erros.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </Aviso>
      ) : null}
      {avisos.length ? (
        <Aviso tom="warning" className="cronograma-validation-warnings">
          <strong>
            <i
              className="fa-solid fa-triangle-exclamation"
              aria-hidden="true"
            />{" "}
            Pontos para revisão
          </strong>
          <ul>
            {avisos.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </Aviso>
      ) : null}
    </div>
  );
}

function LoteDeDatas({
  aberto,
  aoFechar,
  aoAplicar,
  campo,
}: {
  aberto: boolean;
  aoFechar: () => void;
  aoAplicar: (texto: string) => AvisoDoEditor;
  campo: RefObject<HTMLTextAreaElement | null>;
}) {
  const [texto, setTexto] = useState("");
  const [aviso, setAviso] = useState<AvisoDoEditor | null>(null);
  return (
    <section
      id="cronogramaBulkDates"
      className="ui-secao cronograma-bulk-dates"
      hidden={!aberto}
    >
      <div className="cronograma-bulk-head">
        <h5>Colar datas do cronograma</h5>
        <button
          id="cronogramaBulkClose"
          type="button"
          className="btn outline"
          onClick={aoFechar}
        >
          Fechar
        </button>
      </div>
      <textarea
        ref={campo}
        id="cronogramaBulkInput"
        rows={8}
        aria-label="Datas do cronograma, uma por linha"
        placeholder={
          "17/06/2026\n18/06/2026 a 20/06/2026\n25/06/2026 a 03/07/2026"
        }
        value={texto}
        onChange={(evento) => setTexto(evento.target.value)}
      />
      <div
        id="cronogramaBulkFeedback"
        className={`cronograma-bulk-feedback is-${aviso?.tom || "info"}`}
        hidden={!aviso}
      >
        {aviso?.texto || ""}
      </div>
      <div className="cronograma-bulk-actions">
        <button
          id="cronogramaBulkApply"
          type="button"
          className="btn green"
          onClick={() => setAviso(aoAplicar(texto))}
        >
          <i className="fa-solid fa-calendar-check" aria-hidden="true" />{" "}
          Aplicar datas às etapas
        </button>
      </div>
    </section>
  );
}

function HistoricoDoCronograma({
  historico,
}: {
  historico: RegistroDoHistoricoDoCronograma[];
}) {
  return (
    <section className="ui-secao">
      <div className="cronograma-history-heading">
        <strong>Histórico do cronograma</strong>
        <span id="cronogramaHistoryCount">
          {plural(historico.length, "registro", "registros")}
        </span>
      </div>
      <div id="cronogramaHistory" className="cronograma-history-list">
        {historico.length ? (
          historico.map((item, indice) => (
            <article
              key={`${item.created_at}:${indice}`}
              className="cronograma-history-item"
            >
              <div className="cronograma-history-icon">
                <i
                  className={`fa-solid ${item.acao === "errata" ? "fa-file-pen" : ehStatusNoHistorico(item) ? "fa-calendar-check" : "fa-clock-rotate-left"}`}
                  aria-hidden="true"
                />
              </div>
              <div className="cronograma-history-content">
                <div>
                  <strong>
                    {item.acao === "errata"
                      ? item.numero_errata || "Errata"
                      : ehStatusNoHistorico(item)
                        ? TITULO_DO_STATUS_NO_HISTORICO
                        : "Alteração do cronograma"}
                  </strong>
                  <span>{formatarDataHora(item.created_at)}</span>
                </div>
                <p>{item.motivo || "Sem motivo informado"}</p>
                <small>
                  {item.created_by_email || "Usuário autenticado"}
                  {ehStatusNoHistorico(item)
                    ? null
                    : ` · ${Number(item.total_alteracoes || 0)} alteração(ões)`}
                </small>
              </div>
            </article>
          ))
        ) : (
          <div className="cronograma-history-empty">Sem histórico.</div>
        )}
      </div>
    </section>
  );
}

/**
 * @param {object} props.cronograma rascunho: `{ carregando, erroDeCarga, automatico,
 *   etapas, historico, statusExcepcional, etapaExcepcional, motivoExcepcional,
 *   dataExcepcional, retomada, motivo, errata }`
 * @param {(mudar: (atual: object) => object) => void} props.aoMudar
 */
export function EditorDeCronograma({
  estado,
  idAtual,
  cronograma,
  previa,
  analise,
  aoMudar,
  numeroDoEdital = "",
  aoAplicarRetificacao,
  impedimentoDaRetificacao = "",
}: PropriedadesDoEditorDeCronograma) {
  const [loteAberto, setLoteAberto] = useState(false);
  const [retificacaoAberta, setRetificacaoAberta] = useState(false);
  const campoDoLote = useRef<HTMLTextAreaElement>(null);
  const tabela = useRef<HTMLDivElement>(null);
  const c = cronograma;
  const excepcional = Boolean(txt(c.statusExcepcional));
  // Cancelado: o status, o motivo e a data são do cancelamento (Editais, "⋯").
  const cancelado = ehCancelamentoNoFormulario(c.statusExcepcional);

  const mudar = (mudancas: Partial<CronogramaDoFormulario>) =>
    aoMudar((atual) => ({ ...atual, ...mudancas }));
  const mudarEtapa = (
    indice: number,
    campo: "atividade" | "data_inicio" | "data_fim",
    valor: string,
  ) =>
    aoMudar((atual) => ({
      ...atual,
      etapas: atual.etapas.map((etapa, i) => {
        if (i !== indice) return etapa;
        const proxima = { ...etapa, [campo]: valor };
        /* Etapa de um dia: o fim acompanha o início enquanto estiver vazio
           ou igual a ele (digitar pelo teclado passa por anos parciais,
           como 0002-06-17, antes da data completa). */
        if (
          campo === "data_inicio" &&
          (!etapa.data_fim || etapa.data_fim === etapa.data_inicio)
        )
          proxima.data_fim = valor;
        return proxima;
      }),
    }));

  useEffect(() => {
    if (!loteAberto) return;
    campoDoLote.current?.focus();
    campoDoLote.current?.scrollIntoView?.({
      behavior: "smooth",
      block: "center",
    });
  }, [loteAberto]);

  function usarModeloPadrao() {
    if (
      c.etapas.length &&
      !estado.confirmar("Substituir o cronograma atual pelo modelo padrão?")
    )
      return;
    mudar({ etapas: etapasDoModeloPadrao() });
    setLoteAberto(true);
  }

  function limpar() {
    if (
      !c.etapas.length ||
      estado.confirmar("Remover todas as etapas do cronograma?")
    )
      mudar({ etapas: [] });
  }

  function aplicarLote(texto: string) {
    const { etapas, aviso } = aplicarDatasEmLote(c.etapas, texto);
    if (aviso.tom !== "error") {
      mudar({ etapas, automatico: true });
      tabela.current?.scrollIntoView?.({ behavior: "smooth", block: "center" });
    }
    return aviso;
  }

  return (
    <section
      id="cronogramaEditor"
      className="cronograma-editor ui-campo-largo"
      data-tour="editais-cronograma"
    >
      <div className="cronograma-heading">
        <h4>Cronograma do edital</h4>
        <label
          className="cronograma-auto-toggle"
          data-tour="editais-cronograma-automatico"
        >
          <input
            id="mCronogramaAutomatico"
            type="checkbox"
            checked={c.automatico}
            onChange={(evento) => mudar({ automatico: evento.target.checked })}
          />
          <span>Automático</span>
        </label>
      </div>

      <div className="ui-kv-grade" id="cronogramaPreview">
        <Kv rotulo="Status calculado">
          <span id="cronogramaStatusPreview">{previa.status}</span>
        </Kv>
        <Kv rotulo="Etapa calculada">
          <span id="cronogramaEtapaPreview">{previa.etapa}</span>
        </Kv>
        <Kv rotulo="Próxima atividade">
          <span id="cronogramaProximaPreview">{previa.proxima}</span>
        </Kv>
        <Kv rotulo="Progresso">
          <span id="cronogramaPercentualPreview">{previa.percentual}%</span>
        </Kv>
      </div>

      <div className="ui-acoes">
        <button
          id="cronogramaAddRow"
          type="button"
          className="btn secondary"
          onClick={() =>
            aoMudar((atual) => ({
              ...atual,
              etapas: [...atual.etapas, novaEtapa({}, atual.etapas.length + 1)],
            }))
          }
        >
          <i className="fa-solid fa-plus" aria-hidden="true" /> Adicionar etapa
        </button>
        <button
          id="cronogramaExample"
          data-tour="editais-cronograma-modelo-padrao"
          type="button"
          className="btn secondary"
          title="Criar as atividades padrão e preencher as datas em lote"
          onClick={usarModeloPadrao}
        >
          <i className="fa-solid fa-list-check" aria-hidden="true" /> Usar
          modelo padrão{" "}
          <Selo tom="aprovado" className="cronograma-recommended-badge">
            Recomendado
          </Selo>
        </button>
        <button
          id="cronogramaClear"
          type="button"
          className="btn outline"
          onClick={limpar}
        >
          <i className="fa-solid fa-trash" aria-hidden="true" /> Limpar
          cronograma
        </button>
        {aoAplicarRetificacao ? (
          <button
            id="cronogramaRetificacao"
            data-tour="editais-cronograma-retificacao"
            type="button"
            className="btn secondary"
            aria-expanded={retificacaoAberta}
            disabled={c.carregando}
            onClick={() => setRetificacaoAberta((aberta) => !aberta)}
          >
            <i className="fa-solid fa-file-pen" aria-hidden="true" /> Lançar
            retificação (PDF)
          </button>
        ) : null}
      </div>

      {aoAplicarRetificacao && retificacaoAberta ? (
        <LancarRetificacao
          estado={estado}
          numeroDoEdital={numeroDoEdital}
          etapas={c.etapas}
          impedimento={impedimentoDaRetificacao}
          aoAplicar={aoAplicarRetificacao}
          aoFechar={() => setRetificacaoAberta(false)}
        />
      ) : null}

      <CopiaDeCronograma
        estado={estado}
        idAtual={idAtual}
        aoCopiar={(etapas, fonte) =>
          aoMudar((atual) => ({
            ...atual,
            etapas,
            automatico: true,
            motivo:
              txt(atual.motivo) ||
              `Cronograma copiado do edital ${fonte?.edital || "selecionado"} — ${fonte?.unidade || ""}`.trim(),
          }))
        }
      />

      <Validacao erroDeCarga={c.erroDeCarga} analise={analise} />

      <LoteDeDatas
        aberto={loteAberto}
        campo={campoDoLote}
        aoFechar={() => setLoteAberto(false)}
        aoAplicar={aplicarLote}
      />

      <div className="ui-tabela-rolagem cronograma-table-wrap" ref={tabela}>
        <table className="cronograma-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Atividade</th>
              <th>Início</th>
              <th>Fim</th>
              <th>Origem</th>
              <th>
                <span className="sr-only">Remover</span>
              </th>
            </tr>
          </thead>
          <tbody id="cronogramaRows">
            {c.carregando ? (
              <LinhasEsqueleto colunas={6} linhas={4} />
            ) : c.etapas.length ? (
              c.etapas.map((etapa, indice) => (
                <tr key={indice} data-cronograma-index={indice}>
                  <td>
                    <strong>{indice + 1}</strong>
                  </td>
                  <td>
                    <input
                      data-field="atividade"
                      aria-label={`Atividade da etapa ${indice + 1}`}
                      placeholder="Nome da atividade"
                      value={etapa.atividade}
                      onChange={(evento) =>
                        mudarEtapa(indice, "atividade", evento.target.value)
                      }
                    />
                  </td>
                  <td>
                    <input
                      data-field="data_inicio"
                      type="date"
                      aria-label={`Início da etapa ${indice + 1}`}
                      value={etapa.data_inicio}
                      onChange={(evento) =>
                        mudarEtapa(indice, "data_inicio", evento.target.value)
                      }
                    />
                  </td>
                  <td>
                    <input
                      data-field="data_fim"
                      type="date"
                      aria-label={`Fim da etapa ${indice + 1}`}
                      value={etapa.data_fim}
                      onChange={(evento) =>
                        mudarEtapa(indice, "data_fim", evento.target.value)
                      }
                    />
                  </td>
                  <td>
                    <span className="cronograma-origin">{etapa.origem}</span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="cronograma-remove"
                      title="Remover"
                      aria-label={`Remover a etapa ${indice + 1}`}
                      onClick={() =>
                        aoMudar((atual) => ({
                          ...atual,
                          etapas: renumerar(
                            atual.etapas.filter((_, i) => i !== indice),
                          ),
                        }))
                      }
                    >
                      <i className="fa-solid fa-xmark" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={6} className="ui-vazio">
                  Nenhuma etapa cadastrada.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="cronograma-overrides">
        <Campo
          rotulo="Status manual excepcional"
          dica={
            cancelado
              ? "Para desfazer: Editais, ⋯ da linha, Desfazer cancelamento."
              : undefined
          }
        >
          <select
            id="mStatusOverride"
            value={c.statusExcepcional}
            disabled={cancelado}
            onChange={(evento) =>
              mudar({ statusExcepcional: evento.target.value })
            }
          >
            <option value="">Sem substituição</option>
            {cancelado ? (
              <option value={c.statusExcepcional}>{c.statusExcepcional}</option>
            ) : null}
            {STATUS_EXCEPCIONAIS.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Etapa manual excepcional">
          <input
            id="mEtapaOverride"
            placeholder="Só em exceção"
            value={c.etapaExcepcional}
            onChange={(evento) =>
              mudar({ etapaExcepcional: evento.target.value })
            }
          />
        </Campo>
        <div className="cronograma-override-detail" hidden={!excepcional}>
          <Campo rotulo="Motivo do status excepcional" obrigatorio>
            <input
              id="mStatusOverrideMotivo"
              maxLength={500}
              placeholder="Informe o ato ou motivo da decisão"
              readOnly={cancelado}
              value={c.motivoExcepcional}
              onChange={(evento) =>
                mudar({ motivoExcepcional: evento.target.value })
              }
            />
          </Campo>
        </div>
        <div className="cronograma-override-detail" hidden={!excepcional}>
          <Campo rotulo="Data da decisão" obrigatorio>
            <input
              id="mStatusOverrideData"
              type="date"
              readOnly={cancelado}
              value={c.dataExcepcional}
              onChange={(evento) =>
                mudar({ dataExcepcional: evento.target.value })
              }
            />
          </Campo>
        </div>
        <div className="cronograma-override-detail" hidden={!excepcional}>
          <Campo rotulo="Previsão de retomada">
            <input
              id="mStatusOverrideRetomada"
              type="date"
              value={c.retomada}
              onChange={(evento) => mudar({ retomada: evento.target.value })}
            />
          </Campo>
        </div>
      </div>

      <section className="ui-secao cronograma-governance">
        <strong className="cronograma-governance-heading">
          Registro da alteração
        </strong>
        <div className="cronograma-governance-grid">
          <Campo rotulo="Motivo da alteração" obrigatorio>
            <textarea
              id="mCronogramaMotivo"
              rows={2}
              maxLength={500}
              placeholder="Ex.: ajuste de datas"
              value={c.motivo}
              onChange={(evento) => mudar({ motivo: evento.target.value })}
            />
          </Campo>
          <Campo rotulo="Número da errata">
            <input
              id="mCronogramaErrata"
              maxLength={100}
              placeholder="Ex.: Errata nº 02/2026"
              value={c.errata}
              onChange={(evento) => mudar({ errata: evento.target.value })}
            />
          </Campo>
        </div>
      </section>

      <HistoricoDoCronograma historico={c.historico} />
    </section>
  );
}
