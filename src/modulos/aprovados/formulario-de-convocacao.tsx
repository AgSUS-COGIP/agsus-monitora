import type {
  ModeloDaConvocacao,
  ReferenciaDoModelo,
  ConfiguracoesDaConvocacao,
  ModelosDaConvocacao,
  CandidatoDaConfiguracao,
  FormularioDaConvocacao,
  VagaDoFormulario,
  EditorDaConvocacao,
  EstadoDaConfiguracao,
} from "../../lib/aprovados/carta-de-convocacao/tipos-da-configuracao-de-convocacao.ts";
import { useMemo, useState } from "react";
import { usarLinhasDoMonitoramento } from "../../componentes/usar-linhas-do-monitoramento.ts";
import { canConfigureCallList } from "../../lib/acessos/access-roles.ts";
import {
  categoriasDeReserva,
  ehSerieDoMgi,
  modeloDeReferencia,
  modeloEmBranco,
} from "../../lib/aprovados/carta-de-convocacao/modelo-de-convocacao.ts";
import { totalDoQuadro } from "../../lib/aprovados/lista-convocacao-rules.ts";
import {
  comDistribuicao,
  copiaDoModelo,
  editaisPorModelo,
  lerInteiro,
  modeloPorId,
  quadroDaVaga,
  rascunhoDoFormulario,
  resumirQuadro,
  resumoDoModelo,
  rotuloDoModeloNaLista,
} from "../../lib/aprovados/carta-de-convocacao/configuracao-de-convocacao.ts";
import {
  diferencaDoEdital,
  type DiferencaDoEdital,
  type QuadroOficial,
} from "../../lib/aprovados/carta-de-convocacao/quadro-do-edital-na-convocacao.ts";
import { EditorDeModelo } from "./editor-de-modelo.tsx";
import { PreviaDaConvocacao } from "./previa-da-convocacao.tsx";
import { BotaoDeAcao, classes } from "../../ui/index.ts";
import { CampoEditavel, plural } from "./partes.tsx";

/*
  O formulário da Chamada para contratação do edital (Regras do edital, etapa
  5, por chamada-para-contratacao.tsx): o tipo de convocação, o MODELO de
  regras e quantas vagas imediatas cada vaga tem. O rascunho mora aqui,
  criado do que está no banco a cada abertura da etapa, e só vai para o banco
  em "Salvar convocação". O que se guarda é a entrada (percentual no modelo, total na
  vaga); o quadro por categoria é derivado na hora.
*/

/* Abre já na regra comum: Lei 15.142/2025 na ordem do simulador do MGI. */
const BASE_DE_MODELO_NOVO = "mgi-simulador";

function QuadroDaVaga({
  vaga,
  modelo,
  editavel,
  aoMudarCota,
}: {
  vaga: VagaDoFormulario;
  modelo: ModeloDaConvocacao;
  editavel: boolean;
  aoMudarCota: (categoria: string, valor: number) => void;
}) {
  if (vaga.fila)
    return (
      <span className="convocacao-quadro-derivado vazio">
        Na fila da vaga {vaga.fila}
      </span>
    );
  if (vaga.manual)
    return modelo.categorias.map((categoria) => (
      <label key={categoria.id} className="convocacao-quadro-campo">
        <span>{categoria.sigla}</span>
        <CampoEditavel
          type="number"
          min="0"
          step="1"
          inputMode="numeric"
          valor={vaga.quadro[categoria.id] ?? 0}
          ler={lerInteiro}
          data-convocacao-vaga-cota={categoria.id}
          aria-label={`${categoria.rotulo} da vaga ${vaga.codigo}`}
          disabled={!editavel}
          aoMudar={(valor: number) => aoMudarCota(categoria.id, valor)}
        />
      </label>
    ));
  const resumo = resumirQuadro(quadroDaVaga(vaga, modelo), modelo);
  return resumo ? (
    <span className="convocacao-quadro-derivado">{resumo}</span>
  ) : (
    <span className="convocacao-quadro-derivado vazio">
      Cadastro de reserva
    </span>
  );
}

/*
  O quadro da vaga difere do oficial do edital: os dois valores e, para quem
  edita, o botão que põe o do edital no rascunho. O botão some ao ser usado, e o
  foco segue para as imediatas da mesma vaga.
*/
function AvisoDoEdital({
  codigo,
  diferenca,
  aoUsar,
}: {
  codigo: string;
  diferenca: DiferencaDoEdital | null | undefined;
  /** `null` para quem só lê: o aviso fica, sem o botão. */
  aoUsar: ((mudanca: Partial<VagaDoFormulario>) => void) | null;
}) {
  if (!diferenca) return null;
  const { noEdital, aqui, mudanca } = diferenca;
  return (
    <div className="convocacao-quadro-aviso" data-convocacao-aviso-do-edital="">
      <span>
        <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" /> No
        edital: {noEdital}. Aqui: {aqui}.
      </span>
      {aoUsar && mudanca ? (
        <button
          type="button"
          className="btn outline small"
          data-convocacao-usar-do-edital=""
          aria-label={`Usar o do edital na vaga ${codigo}`}
          onClick={(evento) => {
            evento.currentTarget
              .closest("tr")
              ?.querySelector<HTMLInputElement>("[data-convocacao-imediatas]")
              ?.focus();
            aoUsar(mudanca);
          }}
        >
          Usar o do edital
        </button>
      ) : null}
    </div>
  );
}

export function FormularioDeConvocacao({
  estado,
  perfil,
  editalId,
  candidatos,
  configs,
  modelos,
  quadroOficial = null,
}: {
  estado: EstadoDaConfiguracao;
  perfil: unknown;
  editalId: unknown;
  candidatos: readonly CandidatoDaConfiguracao[];
  configs: ConfiguracoesDaConvocacao;
  modelos: ModelosDaConvocacao;
  /** O quadro do edital, para avisar onde o digitado difere; null = sem conferência. */
  quadroOficial?: QuadroOficial | null;
}) {
  const [formulario, setFormulario] = useState(() =>
    rascunhoDoFormulario(candidatos, configs, editalId),
  );
  /* O modelo em edição, ou `null`: { novo, modelo, editais, abertura }. */
  const [editor, setEditor] = useState<EditorDaConvocacao | null>(null);

  const editavel = canConfigureCallList(perfil);
  const escolhido = modeloPorId(modelos, formulario.modeloId);
  const modelo = useMemo(() => escolhido || modeloEmBranco(), [escolhido]);
  /*
    Sem modelo escolhido o quadro tem uma coluna só — a ampla —, e oferecer a
    sobrescrita manual daria um único campo "AC" que não distribui nada. A
    caixa fica desligada, dizendo o que falta fazer antes.
  */
  const semReservas = categoriasDeReserva(modelo).length === 0;
  /*
    Cada modelo na lista diz as cotas, a ordem e os editais que o usam: com o nome só, os modelos
    copiados ficavam iguais e era fácil escolher o de outro edital (rotuloDoModeloNaLista).
  */
  const { linhas } = usarLinhasDoMonitoramento();
  const modelosEmOrdem = useMemo(() => {
    const numeros = new Map(
      linhas.map((linha) => [String(linha.id), String(linha.edital ?? "")]),
    );
    const usos = editaisPorModelo(configs);
    return [...modelos.values()]
      .map((item) => ({
        id: item.id,
        rotulo: rotuloDoModeloNaLista(
          item,
          usos.get(item.id) ?? [],
          (id) => numeros.get(id) ?? "",
          String(editalId ?? ""),
        ),
      }))
      .sort((a, b) => a.rotulo.localeCompare(b.rotulo, "pt-BR"));
  }, [modelos, configs, linhas, editalId]);
  /*
    As vagas só entram em cena depois de haver regra: o quadro de cada uma é
    DERIVADO do modelo, e pedir números antes disso mostra um resultado que vai
    mudar assim que o modelo for escolhido. Enquanto o editor está aberto elas
    também saem da frente — é uma tarefa de cada vez, e o quadro desenhado a
    partir de um modelo ainda por salvar seria mentira.
  */
  const bloqueado = Boolean(editor) || !escolhido;
  /*
    A prévia começa com as vagas da maior vaga do edital: é a que mais mostra
    da ordem. Sem vagas informadas, o padrão do edital, e por fim 10.
  */
  const totalDaPrevia =
    Math.max(0, ...formulario.vagas.map((vaga) => vaga.imediatas || 0)) ||
    formulario.padraoImediata ||
    10;

  const mudar = (mudancas: Partial<FormularioDaConvocacao>) =>
    setFormulario((atual) => ({ ...atual, ...mudancas }));
  const mudarVaga = (
    codigo: string,
    transformar: (vaga: VagaDoFormulario) => Partial<VagaDoFormulario>,
  ) =>
    setFormulario((atual) => ({
      ...atual,
      vagas: atual.vagas.map((vaga) =>
        vaga.codigo === codigo ? { ...vaga, ...transformar(vaga) } : vaga,
      ),
    }));

  function abrirEditor(
    base: ModeloDaConvocacao | ReferenciaDoModelo | null,
    {
      novo = false,
      origem = null,
    }: { novo?: boolean; origem?: string | null } = {},
  ) {
    if (!base) return;
    const copia = copiaDoModelo(base);
    if (novo) copia.id = "";
    setEditor((anterior) => ({
      novo,
      // O modelo pronto de onde o rascunho partiu (o cartão marcado).
      base: origem,
      modelo: copia,
      editais: novo ? 0 : (modeloPorId(modelos, base.id)?.editais ?? 0),
      abertura: (anterior?.abertura ?? 0) + 1,
    }));
  }

  /*
    Lista dividida por modalidade: a vaga entra na fila de outra (a principal),
    que diz as imediatas e o quadro. Só um nível: quem já recebe outras vagas
    não entra na fila de ninguém, e só vaga com fila própria pode receber.
  */
  const recebeFila = new Set(
    formulario.vagas.map((vaga) => vaga.fila).filter(Boolean),
  );
  const rotuloDaVaga = (vaga: VagaDoFormulario) =>
    vaga.cargo && vaga.cargo !== vaga.codigo
      ? `${vaga.codigo} · ${vaga.cargo}`
      : vaga.codigo;

  function aplicarPadrao() {
    setFormulario((atual) => ({
      ...atual,
      vagas: atual.vagas.map((vaga) => ({
        ...vaga,
        imediatas: atual.padraoImediata,
      })),
    }));
    estado.toast("Total aplicado a todas as vagas. Falta salvar.");
  }

  const diferencas = useMemo(
    () =>
      new Map(
        formulario.vagas.map((vaga) => [
          vaga.codigo,
          diferencaDoEdital(vaga, formulario.vagas, modelo, quadroOficial),
        ]),
      ),
    [formulario.vagas, modelo, quadroOficial],
  );

  function usarODoEdital(codigo: string, mudanca: Partial<VagaDoFormulario>) {
    mudarVaga(codigo, () => mudanca);
    estado.toast(`Quadro do edital na vaga ${codigo}. Falta salvar.`);
  }

  /*
    Ao ligar a sobrescrita manual, o quadro derivado é copiado para os campos:
    começar do zero faria a vaga perder as vagas que já tinha.
  */
  function alternarManual(codigo: string, ligando: boolean) {
    mudarVaga(codigo, (vaga) => ({
      manual: ligando,
      quadro:
        ligando && totalDoQuadro(vaga.quadro) === 0
          ? quadroDaVaga(vaga, modelo)
          : vaga.quadro,
    }));
  }

  async function salvarModelo() {
    if (!editor) return;
    const novoId = await estado.salvarModelo(editor.modelo);
    if (novoId === null) return;
    mudar({ modeloId: novoId });
    setEditor(null);
  }

  async function removerModelo() {
    if (!editor) return;
    const removido = editor.modelo.id;
    if (!(await estado.removerModelo(editor.modelo, editor.editais))) return;
    setFormulario((atual) =>
      atual.modeloId === removido ? { ...atual, modeloId: "" } : atual,
    );
    setEditor(null);
  }

  return (
    <div id="convocacaoFormulario" className="convocacao-formulario">
      <fieldset className="convocacao-tipo" data-tour="aprovados-modelo-tipo">
        <legend>Tipo de convocação</legend>
        <label className="convocacao-tipo-card">
          <input
            type="radio"
            name="convocacaoTipo"
            value="com"
            checked={formulario.proporcionalidade}
            disabled={!editavel}
            onChange={() => mudar({ proporcionalidade: true })}
          />
          <span className="convocacao-tipo-copy">
            <strong>Com reserva de vagas</strong>
            <small>
              As cotas do edital entram na ordem de chamada, pelas regras do
              modelo abaixo.
            </small>
          </span>
        </label>
        <label className="convocacao-tipo-card">
          <input
            type="radio"
            name="convocacaoTipo"
            value="sem"
            checked={!formulario.proporcionalidade}
            disabled={!editavel}
            onChange={() => mudar({ proporcionalidade: false })}
          />
          <span className="convocacao-tipo-copy">
            <strong>Só pela classificação</strong>
            <small>Sem cotas: chama pela ordem da nota, do 1º ao último.</small>
          </span>
        </label>
      </fieldset>

      {/* Sem proporcionalidade não há reserva a distribuir; o quadro sai da frente. */}
      <div
        id="convocacaoQuadro"
        data-tour="aprovados-modelo-de-regras"
        className={classes(
          "convocacao-quadro",
          !formulario.proporcionalidade && "hidden",
        )}
      >
        <div className="convocacao-bloco-head">
          <div>
            <strong>Modelo de regras</strong>
          </div>
          <div className="convocacao-bloco-acoes">
            <select
              id="convocacaoModelo"
              className="convocacao-modelo-select"
              aria-label="Modelo de regras"
              value={formulario.modeloId}
              disabled={!editavel}
              onChange={(evento) => {
                mudar({ modeloId: evento.target.value });
                setEditor(null);
              }}
            >
              <option value="">— sem modelo —</option>
              {modelosEmOrdem.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.rotulo}
                </option>
              ))}
            </select>
            {editavel ? (
              <button
                id="convocacaoEditarModelo"
                className="btn outline"
                type="button"
                disabled={!escolhido}
                onClick={() => abrirEditor(escolhido)}
              >
                <i className="fa-solid fa-sliders" aria-hidden="true" /> Editar
              </button>
            ) : null}
            {editavel ? (
              <button
                id="convocacaoNovoModelo"
                className="btn outline"
                type="button"
                onClick={() =>
                  abrirEditor(modeloDeReferencia(BASE_DE_MODELO_NOVO), {
                    novo: true,
                    origem: BASE_DE_MODELO_NOVO,
                  })
                }
              >
                <i className="fa-solid fa-plus" aria-hidden="true" /> Novo
              </button>
            ) : null}
          </div>
        </div>
        <p
          id="convocacaoModeloResumo"
          className={classes(
            "convocacao-modelo-resumo",
            (escolhido?.editais ?? 0) > 1 && "compartilhado",
          )}
        >
          {resumoDoModelo(escolhido)}
        </p>
        {escolhido && !editor ? (
          <PreviaDaConvocacao
            key={escolhido.id}
            id="convocacaoPreviaDoModelo"
            modelo={modelo}
            totalInicial={totalDaPrevia}
            acao={
              /*
                O modelo salvo não muda sozinho de regra: o botão abre o editor
                já com a ordem do MGI (e a série 5ª, 21ª… da PCD), para conferir
                na prévia e salvar.
              */
              editavel && !ehSerieDoMgi(modelo.distribuicao) ? (
                <button
                  id="convocacaoUsarOrdemDoMgi"
                  className="btn outline"
                  type="button"
                  onClick={() =>
                    abrirEditor(comDistribuicao(escolhido, "serie_mgi"))
                  }
                >
                  <i className="fa-solid fa-list-ol" aria-hidden="true" /> Usar
                  a ordem do MGI
                </button>
              ) : null
            }
          />
        ) : null}
        <div
          id="convocacaoEditorModelo"
          className={classes("convocacao-editor", !editor && "hidden")}
        >
          {editor ? (
            <EditorDeModelo
              key={editor.abertura}
              estado={estado}
              editor={editor}
              totalDaPrevia={totalDaPrevia}
              aoAlterar={(transformar) =>
                setEditor((atual) =>
                  atual
                    ? {
                        ...atual,
                        modelo: transformar(atual.modelo),
                      }
                    : atual,
                )
              }
              aoEscolherBase={(id) => {
                const partida = id ? modeloDeReferencia(id) : modeloEmBranco();
                if (!partida) return;
                // O nome já digitado sobrevive à troca de base: é do edital, não da regra.
                abrirEditor(
                  { ...partida, id: "", nome: editor.modelo.nome },
                  { novo: true, origem: id },
                );
              }}
              aoDuplicar={() => {
                abrirEditor(
                  {
                    ...editor.modelo,
                    id: "",
                    nome: `${editor.modelo.nome} (cópia)`,
                  },
                  { novo: true },
                );
                estado.toast("Cópia aberta. Salve para criar o modelo novo.");
              }}
              aoRemover={() => void removerModelo()}
              aoCancelar={() => setEditor(null)}
              aoSalvar={() => void salvarModelo()}
            />
          ) : null}
        </div>
        <p
          id="convocacaoVagasBloqueadas"
          className={classes(
            "convocacao-vagas-bloqueadas",
            !bloqueado && "hidden",
          )}
        >
          {editor
            ? "Termine o modelo primeiro: salve ou cancele, e as vagas do edital voltam."
            : bloqueado
              ? "Escolha um modelo de regras acima, ou crie um, para informar as vagas de cada uma."
              : ""}
        </p>
        <div
          id="convocacaoVagasBloco"
          data-tour="aprovados-modelo-vagas"
          className={bloqueado ? "hidden" : undefined}
        >
          <div className="convocacao-bloco-head">
            <div>
              <strong>Vagas do edital</strong>
              <small>Zero = cadastro de reserva.</small>
            </div>
            <div className="convocacao-bloco-acoes">
              <label
                className="convocacao-padrao-campo"
                htmlFor="convocacaoPadraoImediata"
              >
                Padrão
                <CampoEditavel
                  id="convocacaoPadraoImediata"
                  type="number"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  valor={formulario.padraoImediata}
                  ler={lerInteiro}
                  disabled={!editavel}
                  aoMudar={(padraoImediata: number) =>
                    mudar({ padraoImediata })
                  }
                />
              </label>
              {editavel ? (
                <button
                  id="convocacaoAplicarPadrao"
                  className="btn outline"
                  type="button"
                  onClick={aplicarPadrao}
                >
                  <i
                    className="fa-solid fa-arrow-down-1-9"
                    aria-hidden="true"
                  />{" "}
                  Aplicar a todas
                </button>
              ) : null}
              <span id="convocacaoVagasResumo" className="chip blue">
                {plural(formulario.vagas.length, "vaga", "vagas")}
              </span>
            </div>
          </div>
          <div className="table-wrap convocacao-vagas-wrap">
            <table className="approved-table convocacao-vagas-table">
              <thead id="convocacaoVagasHead">
                <tr>
                  <th>Vaga</th>
                  <th className="num">Imediatas</th>
                  <th>Quadro de vagas</th>
                  <th className="num">Manual</th>
                  <th>Fila</th>
                </tr>
              </thead>
              <tbody id="convocacaoVagasRows">
                {formulario.vagas.length ? (
                  formulario.vagas.map((vaga) => (
                    <tr key={vaga.codigo} data-convocacao-vaga={vaga.codigo}>
                      <td>
                        <div className="approved-name">
                          <strong>{vaga.codigo}</strong>
                          <small>
                            {vaga.cargo || "Cargo não identificado"}
                            {vaga.na_lista
                              ? ` · ${plural(vaga.total, "candidato", "candidatos")}`
                              : " · fora da lista atual"}
                          </small>
                        </div>
                      </td>
                      <td className="num">
                        <CampoEditavel
                          type="number"
                          min="0"
                          step="1"
                          inputMode="numeric"
                          valor={vaga.imediatas ?? 0}
                          ler={lerInteiro}
                          data-convocacao-imediatas=""
                          aria-label={`Vagas imediatas da vaga ${vaga.codigo}`}
                          disabled={!editavel || Boolean(vaga.fila)}
                          aoMudar={(imediatas: number) =>
                            mudarVaga(vaga.codigo, () => ({ imediatas }))
                          }
                        />
                      </td>
                      <td className="convocacao-quadro-celula">
                        <QuadroDaVaga
                          vaga={vaga}
                          modelo={modelo}
                          editavel={editavel}
                          aoMudarCota={(categoria, valor) =>
                            mudarVaga(vaga.codigo, (atual) => ({
                              quadro: { ...atual.quadro, [categoria]: valor },
                            }))
                          }
                        />
                        <AvisoDoEdital
                          codigo={vaga.codigo}
                          diferenca={diferencas.get(vaga.codigo)}
                          aoUsar={
                            editavel
                              ? (mudanca) => usarODoEdital(vaga.codigo, mudanca)
                              : null
                          }
                        />
                      </td>
                      <td className="num">
                        <input
                          type="checkbox"
                          data-convocacao-manual=""
                          checked={vaga.manual}
                          disabled={
                            semReservas || !editavel || Boolean(vaga.fila)
                          }
                          title={
                            semReservas
                              ? "Escolha um modelo de regras para poder distribuir as vagas por cota."
                              : "Editar à mão o quadro desta vaga"
                          }
                          aria-label={`Editar à mão o quadro da vaga ${vaga.codigo}`}
                          onChange={(evento) =>
                            alternarManual(vaga.codigo, evento.target.checked)
                          }
                        />
                      </td>
                      <td>
                        <select
                          className="convocacao-fila-select"
                          data-convocacao-fila=""
                          aria-label={`Fila da vaga ${vaga.codigo}`}
                          value={vaga.fila}
                          disabled={!editavel || recebeFila.has(vaga.codigo)}
                          title={
                            recebeFila.has(vaga.codigo)
                              ? "Outras vagas entram na fila desta."
                              : undefined
                          }
                          onChange={(evento) =>
                            mudarVaga(vaga.codigo, () => ({
                              fila: evento.target.value,
                            }))
                          }
                        >
                          <option value="">Própria</option>
                          {formulario.vagas
                            .filter(
                              (outra) =>
                                outra.codigo !== vaga.codigo && !outra.fila,
                            )
                            .map((outra) => (
                              <option key={outra.codigo} value={outra.codigo}>
                                {rotuloDaVaga(outra)}
                              </option>
                            ))}
                        </select>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="approved-empty">
                      Importe a lista de aprovados para que as vagas apareçam
                      aqui.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      {editavel ? null : (
        <p id="convocacaoPermissionNote" className="modal-note">
          Sem permissão para configurar a convocação deste edital.
        </p>
      )}
      <div className="approved-modal-actions approved-import-actions">
        <span className="approved-action-spacer" />
        {editavel ? (
          <BotaoDeAcao
            estado={estado}
            acao="salvar-configuracao"
            id="convocacaoSalvar"
            data-tour="aprovados-modelo-salvar"
            className="btn green"
            onClick={() => void estado.salvarConfiguracao(formulario)}
          >
            <i className="fa-solid fa-floppy-disk" aria-hidden="true" /> Salvar
            convocação
          </BotaoDeAcao>
        ) : null}
      </div>
    </div>
  );
}
