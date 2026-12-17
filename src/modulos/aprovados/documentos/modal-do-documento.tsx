import type {
  CandidatoAprovado,
  ConvocacaoDoAprovado,
} from "../tipos-do-estado.ts";
import type {
  ConfiguracoesDaConvocacao,
  ModelosDaConvocacao,
} from "../../../lib/aprovados/carta-de-convocacao/tipos-da-configuracao-de-convocacao.ts";
import type { ModeloDaCarta } from "../../../lib/aprovados/carta-de-convocacao/tipos-da-carta.ts";
import type {
  AjustesDoDocumento,
  CamposDoDocumento,
  DisputaDosAjustes,
  EditalDoDocumento,
  ParteDoAjuste,
  TipoDoDocumento,
} from "../../../lib/aprovados/documentos/documentos-para-publicacao.ts";
import type { EstadoDosDocumentos, SaidaDoDocumento } from "./estado.ts";
import {
  useEffect,
  useId,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ajustesSalvos,
  chamadasTemOrdem,
  colunasDoDocumento,
  comAsPartes,
  convocadosNoPeriodo,
  disputaAberta,
  documentoDosAprovados,
  documentoDosConvocados,
  exemplosDosCampos,
  juntarComOSalvo,
  MODELOS_DOS_DOCUMENTOS,
  mesmosAjustes,
  ordemDeConvocacao,
  ordenarConvocados,
  ordenarNaMao,
  ordenarPelaChamada,
  somarDisputas,
  textosPadrao,
} from "../../../lib/aprovados/documentos/documentos-para-publicacao.ts";
import { configuracaoDaVaga } from "../../../lib/aprovados/carta-de-convocacao/configuracao-de-convocacao.ts";
import {
  emissaoInicial,
  modelosParaEmitir,
} from "../../../lib/aprovados/carta-de-convocacao/carta-de-convocacao.ts";
import { paginaDaPrevia } from "../../../lib/classificacao/documento-sei.ts";
import { colunasEscolhidas } from "../../../lib/classificacao/colunas-do-documento.ts";
import {
  Abas,
  Aviso,
  BotaoDeAcao,
  Campo,
  Segmentado,
} from "../../../ui/index.ts";
import { JanelaDoDocumento } from "../../classificacao/janela-do-documento.tsx";
import { ColunasDoDocumento } from "../../classificacao/colunas-do-documento.tsx";
import { OrdemNaMao } from "./ordem-na-mao.tsx";
import "./documentos.css";

/*
  A lista de aprovados e a lista de convocados para o SEI e a publicação, na
  janela "Como fica no SEI" da Classificação (prévia A4 e painel). O painel
  tem "Dados" (o edital; nos convocados, quem entra — os escolhidos na
  Convocação ou os convocados num período —, em que ordem e a data limite; e,
  recolhidos, os campos do edital nos textos), "Textos" (título e disposições) e "Colunas" (quais e em
  que ordem, o painel da Classificação). As saídas (PDF, DOCX, Copiar para o
  SEI) registram antes no banco (documentos/estado.ts). A janela abre com os
  ajustes salvos no edital (ou o padrão); "Salvar no edital" grava os desta
  janela, menos a data (documentos/estado.ts). Se outra pessoa salvou no meio,
  o que ela mudou entra na janela e só o que se mudou aqui fica por cima; o que
  as duas mudaram fica com o dela, e um aviso deixa escolher (juntarComOSalvo).
*/

type Modo = "escolhidos" | "periodo";
type CampoDoEdital = keyof Omit<CamposDoDocumento, "data">;

const CAMPOS_DO_EDITAL: ReadonlyArray<[CampoDoEdital, string]> = [
  ["edital", "Edital nº"],
  ["processo", "Processo SEI"],
  ["unidade", "Unidade por extenso"],
  ["autoridade", "Autoridade (item 1.1)"],
  ["local", "Local"],
];

const NOMES_DAS_PARTES: Record<ParteDoAjuste, string> = {
  edital: "Edital nº",
  processo: "Processo SEI",
  unidade: "Unidade",
  autoridade: "Autoridade",
  local: "Local",
  titulo: "Título",
  preliminares: "Disposições preliminares",
  finais: "Disposições finais",
  colunas: "Colunas",
};

const ABAS = [
  { id: "dados", rotulo: "Dados", icone: "fa-id-card" },
  { id: "textos", rotulo: "Textos", icone: "fa-align-left" },
  { id: "colunas", rotulo: "Colunas", icone: "fa-table-columns" },
];

const MODOS: { valor: Modo; rotulo: string }[] = [
  { valor: "escolhidos", rotulo: "Os escolhidos" },
  { valor: "periodo", rotulo: "Por data da convocação" },
];

type OrdemDaLista = "fila" | "chamada" | "mao";
const ORDENS: { valor: OrdemDaLista; rotulo: string }[] = [
  { valor: "fila", rotulo: "Ordem de convocação" },
  { valor: "chamada", rotulo: "Ordem em que foram chamados" },
  { valor: "mao", rotulo: "Organizar à mão" },
];

const texto = (valor: unknown) => String(valor ?? "").trim();

export interface EstadoPaiDoDocumento {
  documentos: EstadoDosDocumentos;
  carta: {
    assinar: (ouvinte: () => void) => () => unknown;
    obter: () => { modelos: readonly ModeloDaCarta[] };
  };
  fecharModal: () => void;
}

/** Os editais com lista ativa entre os candidatos, pelo nome. */
function editaisDosCandidatos(candidatos: readonly CandidatoAprovado[]) {
  const editais = new Map<string, EditalDoDocumento & { id: string }>();
  for (const c of candidatos) {
    const id = texto(c.edital_id);
    if (!id || editais.has(id)) continue;
    editais.set(id, { id, nome: texto(c.edital), unidade: texto(c.unidade) });
  }
  return [...editais.values()].sort((a, b) =>
    a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }),
  );
}

export function ModalDoDocumento({
  estado,
  tipo,
  editalInicial,
  escolhidos,
  candidatos: daArea,
  convocacoes,
  configs,
  modelos,
}: {
  estado: EstadoPaiDoDocumento;
  tipo: TipoDoDocumento;
  editalInicial: string;
  /** Os escolhidos na Convocação (lista de convocados). */
  escolhidos: readonly string[];
  candidatos: readonly CandidatoAprovado[];
  convocacoes: ReadonlyMap<string, ConvocacaoDoAprovado>;
  configs: ConfiguracoesDaConvocacao;
  modelos: ModelosDaConvocacao;
}) {
  const { documentos } = estado;
  const { salvo, acao } = useSyncExternalStore(
    documentos.assinar,
    documentos.obter,
  );
  // Os modelos da carta dão o prazo da data limite.
  const { modelos: modelosDaCarta } = useSyncExternalStore(
    estado.carta.assinar,
    estado.carta.obter,
  );
  const hoje = documentos.hoje();
  const id = useId();
  const convocados = tipo === "CONVOCADOS";
  const ativos = useMemo(() => daArea.filter((c) => c.lista_ativa), [daArea]);
  const editais = useMemo(() => editaisDosCandidatos(ativos), [ativos]);
  const deEscolha = useMemo(
    () => ativos.filter((c) => escolhidos.includes(String(c.candidato_id))),
    [ativos, escolhidos],
  );
  const [editalId, setEditalId] = useState(
    () =>
      texto(editalInicial) ||
      texto(deEscolha[0]?.edital_id) ||
      editais[0]?.id ||
      "",
  );
  const edital = editais.find((e) => e.id === editalId) || editais[0] || null;
  useEffect(() => {
    if (edital?.id) void documentos.carregarSalvo(edital.id);
  }, [documentos, edital?.id]);
  const doEdital = useMemo(
    () => ativos.filter((c) => texto(c.edital_id) === edital?.id),
    [ativos, edital?.id],
  );

  // A última leva do edital: o dia da convocação mais recente.
  const ultimaData = useMemo(() => {
    let maior = "";
    for (const c of doEdital) {
      const d = texto(convocacoes.get(String(c.candidato_id))?.data).slice(
        0,
        10,
      );
      if (d > maior) maior = d;
    }
    return maior;
  }, [doEdital, convocacoes]);
  const [modo, setModo] = useState<Modo>(
    deEscolha.length ? "escolhidos" : "periodo",
  );
  const [ordemDaLista, setOrdemDaLista] = useState<OrdemDaLista>("fila");
  // A ordem organizada à mão, desta janela (começa na que estava na tela).
  const [naMao, setNaMao] = useState<readonly string[]>([]);
  const [periodo, setPeriodo] = useState<{ de: string; ate: string } | null>(
    null,
  );
  const de = periodo?.de ?? (ultimaData || hoje);
  const ate = periodo?.ate ?? (ultimaData || hoje);

  const candidatos = useMemo(() => {
    if (!convocados) return doEdital;
    if (modo === "escolhidos")
      return deEscolha.filter((c) => texto(c.edital_id) === edital?.id);
    return convocadosNoPeriodo(doEdital, convocacoes, { de, ate });
  }, [convocados, modo, doEdital, deEscolha, edital?.id, convocacoes, de, ate]);

  // A data limite: a da carta (prazo do modelo) a partir da convocação mais recente.
  const baseDaData = useMemo(() => {
    let maior = "";
    for (const c of candidatos) {
      const d = texto(convocacoes.get(String(c.candidato_id))?.data).slice(
        0,
        10,
      );
      if (d > maior) maior = d;
    }
    return maior || hoje;
  }, [candidatos, convocacoes, hoje]);
  const modeloDaCarta = modelosParaEmitir(modelosDaCarta, candidatos)[0];
  const [dataLimiteEscolhida, setDataLimite] = useState<string | null>(null);
  const dataLimite =
    dataLimiteEscolhida ?? emissaoInicial(modeloDaCarta, baseDaData).dataLimite;

  // Os ajustes: os salvos no edital (ou o padrão) até o gestor mudar algo.
  const salvoDoEdital =
    edital && salvo?.editalId === edital.id ? salvo.dados : null;
  const base = useMemo(
    () => ajustesSalvos(salvoDoEdital, tipo),
    [salvoDoEdital, tipo],
  );
  const [rascunho, setRascunho] = useState<{
    editalId: string;
    /** O salvo de que o rascunho partiu. */
    antes: AjustesDoDocumento;
    meus: AjustesDoDocumento;
    disputa: DisputaDosAjustes | null;
  } | null>(null);
  const { ajustes, disputa } = useMemo(() => {
    if (!rascunho || rascunho.editalId !== edital?.id)
      return { ajustes: base, disputa: null };
    const junto = juntarComOSalvo(rascunho.antes, rascunho.meus, base);
    return {
      ajustes: junto.ajustes,
      disputa: somarDisputas(rascunho.disputa, junto.disputa),
    };
  }, [rascunho, edital?.id, base]);
  // A data é de cada emissão: não vem do edital nem se salva.
  const [data, setData] = useState("");
  const { textos, colunas } = ajustes;
  const campos = { ...ajustes.campos, data };
  const mudar = (mudancas: Partial<AjustesDoDocumento>) => {
    const meus = { ...ajustes, ...mudancas };
    setRascunho({
      editalId: edital?.id || "",
      antes: base,
      meus,
      disputa: disputaAberta(disputa, ajustes, meus),
    });
  };
  const resolverDisputa = (comOMeu: boolean) =>
    setRascunho({
      editalId: edital?.id || "",
      antes: base,
      meus:
        comOMeu && disputa
          ? comAsPartes(ajustes, disputa.meus, disputa.partes)
          : ajustes,
      disputa: null,
    });
  const desatualizado = Boolean(
    edital && salvo?.editalId === edital.id && salvo.desatualizado,
  );
  const disponiveis = useMemo(() => colunasDoDocumento(tipo), [tipo]);
  const escolhidas = colunasEscolhidas(disponiveis, colunas, tipo);
  const [aba, setAba] = useState("dados");
  const mudou = !mesmosAjustes(tipo, ajustes, base);
  const alterado = mudou || data !== "";

  const obterConfiguracao = (editalDaVaga: string, codigoVaga: string) =>
    configuracaoDaVaga(configs, modelos, editalDaVaga, codigoVaga);
  // Os convocados como saem na tabela, para organizar à mão.
  const naOrdem = (qual: OrdemDaLista) => {
    if (!convocados) return [];
    const fila = ordemDeConvocacao(doEdital, obterConfiguracao);
    return qual === "chamada"
      ? ordenarPelaChamada(candidatos, convocacoes, fila)
      : qual === "mao"
        ? ordenarNaMao(ordenarConvocados(candidatos, fila), naMao)
        : ordenarConvocados(candidatos, fila);
  };
  const escolherOrdem = (nova: OrdemDaLista) => {
    if (nova === "mao" && ordemDaLista !== "mao")
      setNaMao(naOrdem(ordemDaLista).map((c) => String(c.candidato_id)));
    setOrdemDaLista(nova);
  };
  const semOrdemDeChamada =
    ordemDaLista === "chamada" &&
    candidatos.length > 1 &&
    !chamadasTemOrdem(candidatos, convocacoes);
  const montar = (treinamento: boolean) => {
    const base = {
      edital: { ...(edital || { nome: "", unidade: "" }), treinamento },
      candidatos,
      obterConfiguracao,
      campos,
      textos,
      colunas: escolhidas,
      hoje,
    };
    return convocados
      ? documentoDosConvocados({
          ...base,
          dataLimite,
          fila: doEdital,
          chamadas: ordemDaLista === "chamada" ? convocacoes : null,
          naMao: ordemDaLista === "mao" ? naMao : null,
        })
      : documentoDosAprovados(base);
  };
  const doc = edital ? montar(false) : null;
  const pagina = doc ? paginaDaPrevia(doc, documentos.marca()) : "";
  const exemplos: Partial<Record<CampoDoEdital, string>> = {
    ...(edital ? exemplosDosCampos(edital) : {}),
    processo: "AGSUS.000000/2026-00",
  };

  const emitir = (saida: SaidaDoDocumento) =>
    edital
      ? void documentos.emitir({
          tipo,
          editalId: edital.id,
          candidatoIds: candidatos.map((c) => String(c.candidato_id)),
          saida,
          montar,
        })
      : undefined;
  const semCandidatos = !candidatos.length;
  const rotulo = MODELOS_DOS_DOCUMENTOS[tipo].rotulo;
  const quantos = `${candidatos.length} ${candidatos.length === 1 ? "candidato" : "candidatos"}`;

  return (
    <JanelaDoDocumento
      id="aprovadosDocumento"
      rotuloId="aprovadosDocumentoTitulo"
      titulo={rotulo}
      subtitulo={
        <>
          {edital?.nome || "Sem edital com lista ativa"} · {quantos}
        </>
      }
      aoFechar={estado.fecharModal}
      alterado={alterado}
      rotuloDoPainel="Dados, textos e colunas"
      pagina={pagina}
      nome={doc?.nome || ""}
      painel={
        <>
          <Abas
            rotulo="Ajustes do documento"
            compactas
            abas={ABAS.map((a) => ({
              ...a,
              idDaAba: `${id}-aba-${a.id}`,
              idDoPainel: `${id}-${a.id}`,
            }))}
            ativa={aba}
            aoEscolher={setAba}
          />
          {desatualizado ? (
            <Aviso tom="warning" papel="alert">
              Outra pessoa salvou este edital e a versão nova não carregou.{" "}
              <button
                type="button"
                className="aprovados-documento-link"
                data-acao="recarregar-salvo"
                onClick={() =>
                  edital ? void documentos.carregarSalvo(edital.id) : undefined
                }
              >
                Recarregar
              </button>
            </Aviso>
          ) : null}
          {disputa ? (
            <Aviso tom="warning" papel="alert">
              Outra pessoa também mudou:{" "}
              {disputa.partes.map((p) => NOMES_DAS_PARTES[p]).join(", ")}. Está
              valendo o que ela salvou.{" "}
              <button
                type="button"
                className="aprovados-documento-link"
                data-acao="usar-o-meu"
                onClick={() => resolverDisputa(true)}
              >
                Usar o meu
              </button>{" "}
              <button
                type="button"
                className="aprovados-documento-link"
                data-acao="manter-o-salvo"
                onClick={() => resolverDisputa(false)}
              >
                Manter o dela
              </button>
            </Aviso>
          ) : null}
          <form
            className="classificacao-documento-textos"
            aria-label="Dados do documento"
            onSubmit={(ev) => ev.preventDefault()}
          >
            <div
              id={`${id}-dados`}
              role="tabpanel"
              aria-labelledby={`${id}-aba-dados`}
              className="ui-grade-de-campos"
              hidden={aba !== "dados"}
            >
              <Campo rotulo="Edital">
                <select
                  id="aprovadosDocumentoEdital"
                  data-foco-inicial
                  value={edital?.id || ""}
                  onChange={(ev) => {
                    setEditalId(ev.target.value);
                    setPeriodo(null);
                    setDataLimite(null);
                  }}
                >
                  {editais.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.nome}
                    </option>
                  ))}
                </select>
              </Campo>
              {convocados ? (
                <>
                  <div className="ui-campo">
                    <span className="aprovados-documento-rotulo">
                      Quem entra
                    </span>
                    <Segmentado
                      rotulo="Quem entra"
                      opcoes={MODOS}
                      valor={modo}
                      aoMudar={(valor) => {
                        setModo(valor);
                        setDataLimite(null);
                      }}
                    />
                  </div>
                  {modo === "periodo" ? (
                    <div className="aprovados-documento-periodo">
                      <Campo rotulo="Convocados de">
                        <input
                          type="date"
                          id="aprovadosDocumentoDe"
                          value={de}
                          onChange={(ev) =>
                            setPeriodo({ de: ev.target.value, ate })
                          }
                        />
                      </Campo>
                      <Campo rotulo="Até">
                        <input
                          type="date"
                          id="aprovadosDocumentoAte"
                          value={ate}
                          onChange={(ev) =>
                            setPeriodo({ de, ate: ev.target.value })
                          }
                        />
                      </Campo>
                    </div>
                  ) : null}
                  <Campo rotulo="Ordem da lista">
                    <select
                      id="aprovadosDocumentoOrdem"
                      value={ordemDaLista}
                      onChange={(ev) => {
                        const nova = ORDENS.find(
                          (o) => o.valor === ev.target.value,
                        );
                        if (nova) escolherOrdem(nova.valor);
                      }}
                    >
                      {ORDENS.map((o) => (
                        <option key={o.valor} value={o.valor}>
                          {o.rotulo}
                        </option>
                      ))}
                    </select>
                  </Campo>
                  {semOrdemDeChamada ? (
                    <Aviso tom="info" papel="status">
                      Todos têm a mesma data de convocação, sem horário que os
                      diferencie. A lista fica na ordem de convocação.{" "}
                      <button
                        type="button"
                        className="aprovados-documento-link"
                        data-acao="organizar-na-mao"
                        onClick={() => escolherOrdem("mao")}
                      >
                        Organizar à mão
                      </button>
                    </Aviso>
                  ) : null}
                  {ordemDaLista === "mao" && !semCandidatos ? (
                    <OrdemNaMao
                      candidatos={naOrdem("mao").map((c) => ({
                        id: String(c.candidato_id),
                        nome: texto(c.nome),
                        vaga: texto(c.cargo) || texto(c.codigo_vaga),
                      }))}
                      aoMudar={setNaMao}
                    />
                  ) : null}
                  <Campo rotulo="Data limite">
                    <input
                      type="date"
                      id="aprovadosDocumentoDataLimite"
                      value={dataLimite}
                      onChange={(ev) => setDataLimite(ev.target.value)}
                    />
                  </Campo>
                </>
              ) : null}
              {semCandidatos ? (
                <Aviso tom="info" papel="status">
                  {convocados
                    ? modo === "escolhidos"
                      ? "Nenhum escolhido deste edital na Convocação."
                      : "Nenhum convocado neste período."
                    : "Nenhum aprovado neste edital."}
                </Aviso>
              ) : null}
              {/* Nos convocados, recolhidos: quase sempre já vêm do edital. */}
              <details
                className="aprovados-documento-cabecalho"
                open={!convocados}
              >
                <summary>Dados do edital no documento</summary>
                <div className="ui-grade-de-campos">
                  {CAMPOS_DO_EDITAL.map(([campo, rotuloDoCampo]) => (
                    <Campo key={campo} rotulo={rotuloDoCampo}>
                      <input
                        data-campo-documento={campo}
                        value={campos[campo]}
                        placeholder={exemplos[campo] || ""}
                        maxLength={campo === "autoridade" ? 1000 : 300}
                        onChange={(ev) =>
                          mudar({
                            campos: { ...campos, [campo]: ev.target.value },
                          })
                        }
                      />
                    </Campo>
                  ))}
                  <Campo rotulo="Data (vazio = na data da assinatura)">
                    <input
                      type="date"
                      data-campo-documento="data"
                      value={campos.data}
                      onChange={(ev) => setData(ev.target.value)}
                    />
                  </Campo>
                </div>
              </details>
            </div>
            <div
              id={`${id}-textos`}
              role="tabpanel"
              aria-labelledby={`${id}-aba-textos`}
              className="classificacao-documento-textos-do-modelo"
              hidden={aba !== "textos"}
            >
              <Campo rotulo="Título">
                <textarea
                  data-campo-documento="titulo"
                  rows={3}
                  maxLength={10000}
                  value={textos.titulo}
                  onChange={(ev) =>
                    mudar({ textos: { ...textos, titulo: ev.target.value } })
                  }
                />
              </Campo>
              <Campo rotulo="1. Disposições preliminares (uma linha por item; > subitem)">
                <textarea
                  data-campo-documento="preliminares"
                  rows={12}
                  maxLength={10000}
                  value={textos.preliminares}
                  onChange={(ev) =>
                    mudar({
                      textos: { ...textos, preliminares: ev.target.value },
                    })
                  }
                />
              </Campo>
              <Campo rotulo="2. Disposições finais">
                <textarea
                  data-campo-documento="finais"
                  rows={6}
                  maxLength={10000}
                  value={textos.finais}
                  onChange={(ev) =>
                    mudar({ textos: { ...textos, finais: ev.target.value } })
                  }
                />
              </Campo>
            </div>
            <div
              id={`${id}-colunas`}
              role="tabpanel"
              aria-labelledby={`${id}-aba-colunas`}
              hidden={aba !== "colunas"}
            >
              <ColunasDoDocumento
                disponiveis={disponiveis}
                escolhidas={escolhidas}
                aoMudar={(novas) => mudar({ colunas: novas })}
              />
            </div>
          </form>
        </>
      }
      acoesDoPainel={
        <>
          <button
            type="button"
            className="btn secondary small"
            data-acao="restaurar-textos"
            title={
              aba === "colunas"
                ? "Volta às colunas padrão deste documento"
                : "Volta aos textos padrão deste documento"
            }
            onClick={() =>
              aba === "colunas"
                ? mudar({ colunas: null })
                : mudar({ textos: textosPadrao(tipo) })
            }
          >
            Restaurar o padrão
          </button>
          {documentos.podeEmitir() ? (
            <button
              type="button"
              className="btn secondary small"
              id="aprovadosDocumentoSalvar"
              data-acao="salvar-textos"
              title={
                salvoDoEdital && !salvoDoEdital.temRegra
                  ? "O edital ainda não tem regra de classificação; os ajustes se salvam nela."
                  : "Grava no edital os dados, os textos e as colunas (menos a data)"
              }
              disabled={
                !mudou ||
                Boolean(acao) ||
                !edital ||
                desatualizado ||
                !salvoDoEdital?.temRegra
              }
              onClick={() => {
                if (edital)
                  void documentos
                    .salvar(tipo, edital.id, ajustes)
                    .then((ok) =>
                      ok
                        ? setRascunho((r) =>
                            r?.editalId === edital.id ? null : r,
                          )
                        : undefined,
                    );
              }}
            >
              Salvar no edital
            </button>
          ) : null}
        </>
      }
      saidas={
        <>
          <BotaoDeAcao
            estado={documentos}
            acao="documento-PDF"
            className="btn secondary"
            id="aprovadosDocumentoPdf"
            disabled={semCandidatos || desatualizado}
            onClick={() => emitir("PDF")}
          >
            <i className="fa-solid fa-file-pdf" aria-hidden="true" /> PDF
          </BotaoDeAcao>
          <BotaoDeAcao
            estado={documentos}
            acao="documento-DOCX"
            className="btn secondary"
            id="aprovadosDocumentoDocx"
            disabled={semCandidatos || desatualizado}
            onClick={() => emitir("DOCX")}
          >
            <i className="fa-solid fa-file-word" aria-hidden="true" /> Baixar
            DOCX
          </BotaoDeAcao>
          <BotaoDeAcao
            estado={documentos}
            acao="documento-SEI"
            className="btn"
            id="aprovadosDocumentoSei"
            disabled={semCandidatos || desatualizado}
            onClick={() => emitir("SEI")}
          >
            <i className="fa-solid fa-copy" aria-hidden="true" /> Copiar para o
            SEI
          </BotaoDeAcao>
        </>
      }
    />
  );
}
