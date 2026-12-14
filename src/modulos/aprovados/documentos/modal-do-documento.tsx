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
  CamposDoDocumento,
  EditalDoDocumento,
  TextosDoDocumento,
  TipoDoDocumento,
} from "../../../lib/aprovados/documentos/documentos-para-publicacao.ts";
import type { EstadoDosDocumentos, SaidaDoDocumento } from "./estado.ts";
import { useId, useMemo, useState, useSyncExternalStore } from "react";
import {
  CAMPOS_VAZIOS,
  colunasDoDocumento,
  convocadosNoPeriodo,
  documentoDosAprovados,
  documentoDosConvocados,
  exemplosDosCampos,
  MODELOS_DOS_DOCUMENTOS,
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

/*
  A lista de aprovados e a lista de convocados para o SEI e a publicação, na
  janela "Como fica no SEI" da Classificação (prévia A4 e painel). O painel
  tem "Dados" (o edital; nos convocados, quem entra — os escolhidos na
  Convocação ou os convocados num período — e a data limite; e os campos do
  edital nos textos), "Textos" (título e disposições) e "Colunas" (quais e em
  que ordem, o painel da Classificação). As saídas (PDF, DOCX, Copiar para o
  SEI) registram antes no banco (documentos/estado.ts). Os ajustes valem para
  esta emissão: fechar volta ao padrão.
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

const ABAS = [
  { id: "dados", rotulo: "Dados", icone: "fa-id-card" },
  { id: "textos", rotulo: "Textos", icone: "fa-align-left" },
  { id: "colunas", rotulo: "Colunas", icone: "fa-table-columns" },
];

const MODOS: { valor: Modo; rotulo: string }[] = [
  { valor: "escolhidos", rotulo: "Os escolhidos" },
  { valor: "periodo", rotulo: "Por data da convocação" },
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

  const [campos, setCampos] = useState<CamposDoDocumento>(CAMPOS_VAZIOS);
  const [textos, setTextos] = useState<TextosDoDocumento>(() =>
    textosPadrao(tipo),
  );
  // As colunas escolhidas (null = as do padrão).
  const [colunas, setColunas] = useState<string[] | null>(null);
  const disponiveis = useMemo(() => colunasDoDocumento(tipo), [tipo]);
  const escolhidas = colunasEscolhidas(disponiveis, colunas, tipo);
  const [aba, setAba] = useState("dados");
  const alterado =
    JSON.stringify(campos) !== JSON.stringify(CAMPOS_VAZIOS) ||
    JSON.stringify(textos) !== JSON.stringify(textosPadrao(tipo)) ||
    colunas !== null;

  const obterConfiguracao = (editalDaVaga: string, codigoVaga: string) =>
    configuracaoDaVaga(configs, modelos, editalDaVaga, codigoVaga);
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
      ? documentoDosConvocados({ ...base, dataLimite })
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
                  <Segmentado
                    rotulo="Quem entra"
                    opcoes={MODOS}
                    valor={modo}
                    aoMudar={(valor) => {
                      setModo(valor);
                      setDataLimite(null);
                    }}
                  />
                  {modo === "periodo" ? (
                    <>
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
                    </>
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
              {CAMPOS_DO_EDITAL.map(([campo, rotuloDoCampo]) => (
                <Campo key={campo} rotulo={rotuloDoCampo}>
                  <input
                    data-campo-documento={campo}
                    value={campos[campo]}
                    placeholder={exemplos[campo] || ""}
                    maxLength={campo === "autoridade" ? 1000 : 300}
                    onChange={(ev) =>
                      setCampos((c) => ({ ...c, [campo]: ev.target.value }))
                    }
                  />
                </Campo>
              ))}
              <Campo rotulo="Data (vazio = na data da assinatura)">
                <input
                  type="date"
                  data-campo-documento="data"
                  value={campos.data}
                  onChange={(ev) =>
                    setCampos((c) => ({ ...c, data: ev.target.value }))
                  }
                />
              </Campo>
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
                    setTextos((t) => ({ ...t, titulo: ev.target.value }))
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
                    setTextos((t) => ({ ...t, preliminares: ev.target.value }))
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
                    setTextos((t) => ({ ...t, finais: ev.target.value }))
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
                aoMudar={setColunas}
              />
            </div>
          </form>
        </>
      }
      acoesDoPainel={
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
            aba === "colunas" ? setColunas(null) : setTextos(textosPadrao(tipo))
          }
        >
          Restaurar o padrão
        </button>
      }
      saidas={
        <>
          <BotaoDeAcao
            estado={documentos}
            acao="documento-PDF"
            className="btn secondary"
            id="aprovadosDocumentoPdf"
            disabled={semCandidatos}
            onClick={() => emitir("PDF")}
          >
            <i className="fa-solid fa-file-pdf" aria-hidden="true" /> PDF
          </BotaoDeAcao>
          <BotaoDeAcao
            estado={documentos}
            acao="documento-DOCX"
            className="btn secondary"
            id="aprovadosDocumentoDocx"
            disabled={semCandidatos}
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
            disabled={semCandidatos}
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
