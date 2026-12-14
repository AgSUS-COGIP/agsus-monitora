import type {
  EstadoDaClassificacao,
  ListaRegistrada,
  RetratoDaClassificacao,
} from "./tipos-do-estado.ts";
import { useId, useMemo, useState } from "react";
import {
  chaveDoModelo,
  listaComNotaDeDesempate,
  MODELOS_PADRAO,
  notaDeDesempate,
  notaDeDesempatePadrao,
  numeroDoEdital,
  paginaDaPrevia,
  textosDoModelo,
  unidadeDoEdital,
} from "../../lib/classificacao/documento-sei.ts";
import {
  colunasDisponiveis,
  colunasEscolhidas,
  colunasParaGuardar,
  ehOPadrao,
} from "../../lib/classificacao/colunas-do-documento.ts";
import { documentoDaRegra } from "../../lib/classificacao/regra.ts";
import { Abas, Campo } from "../../ui/index.ts";
import { JanelaDoDocumento } from "./janela-do-documento.tsx";
import {
  ColunasDoDocumento,
  type ColunaDisponivel,
} from "./colunas-do-documento.tsx";

/*
  "Como fica no SEI": o documento oficial da lista registrada, na janela de
  janela-do-documento.tsx (quase a tela toda, a PRÉVIA A4 no centro, com
  zoom; a mesma dos documentos da Lista de aprovados).
  Os textos do edital que o gestor ajusta antes de copiar ficam num painel
  recolhível à esquerda, em três abas: "Dados" (número do edital, processo
  SEI, unidade, autoridade do 1.1, local e data), "Textos" (título e
  disposições preliminares e finais do modelo desta lista e, nas listas por
  nota, a nota de desempate que vai abaixo de cada tabela com empate
  resolvido — uma só por edital) e "Colunas" (as
  colunas da tabela de cada vaga e a ordem delas, por publicação —
  colunas-do-documento.tsx). No celular, uma coluna: o painel em cima e a
  prévia embaixo. Rodapé fixo: "Restaurar o padrão" (na aba Colunas, as
  colunas; nas outras, os textos do modelo) e "Salvar no edital" (grava
  textos e colunas na regra, nova versão) à esquerda; "Baixar DOCX" e
  "Copiar para o SEI" (usam o rascunho) à direita.
*/

type Textos = { titulo: string; preliminares: string; finais: string };
type Documento = {
  edital: string;
  processo: string;
  unidade: string;
  autoridade: string;
  local: string;
  desempate: string;
  data: string | null;
  modelos: Record<string, Partial<Textos>>;
  colunas: Record<string, string[]>;
};
type CampoDoEdital = "edital" | "processo" | "unidade" | "autoridade" | "local";
type Fase = "PRELIMINAR" | "FINAL" | null;
type Registrado = ListaRegistrada & { retrato: RetratoDaClassificacao };

/* O que esta tela usa do estado da Classificação (estado.ts). */
export type EstadoDoDocumento = Pick<
  EstadoDaClassificacao,
  | "obter"
  | "documentoDaLista"
  | "marcaDoDocumento"
  | "salvarTextosDoDocumento"
  | "exportar"
  | "copiarParaSei"
>;

const CAMPOS_DO_EDITAL: ReadonlyArray<[CampoDoEdital, string, string]> = [
  ["edital", "Edital nº", ""],
  ["processo", "Processo SEI", "AGSUS.000000/2026-00"],
  ["unidade", "Unidade por extenso", ""],
  [
    "autoridade",
    "Autoridade (item 1.1)",
    "por intermédio da Diretoria de Atenção Integral à Saúde, no uso das atribuições…",
  ],
  ["local", "Local", "Brasília"],
];
const CAMPOS_DO_TEXTO = ["titulo", "preliminares", "finais"] as const;

const PADROES = MODELOS_PADRAO as unknown as Record<
  string,
  (Textos & { rotulo?: string }) | undefined
>;

const ABAS = [
  { id: "dados", rotulo: "Dados", icone: "fa-id-card" },
  { id: "textos", rotulo: "Textos", icone: "fa-align-left" },
  { id: "colunas", rotulo: "Colunas", icone: "fa-table-columns" },
];

function rascunhoInicial(
  documento: Documento,
  chave: string,
  rodape: string,
): Documento {
  return {
    ...documento,
    desempate: notaDeDesempate(documento, rodape),
    modelos: {
      ...documento.modelos,
      [chave]: textosDoModelo(documento, chave) as Textos,
    },
  };
}

/*
  Só fica gravado o modelo (e as colunas, e a nota de desempate) que difere do
  padrão das publicações; `rodape` = o rodapé da regra (o padrão da nota).
*/
export function documentoParaSalvar(
  rascunho: Documento,
  rodape = "",
): Documento {
  const desempate = String(rascunho.desempate ?? "").trim();
  const colunas = Object.fromEntries(
    Object.entries(rascunho.colunas || {}).filter(
      ([chave, ids]) => !ehOPadrao(ids, chave),
    ),
  );
  const modelos: Record<string, Partial<Textos>> = {};
  for (const [chave, textos] of Object.entries(rascunho.modelos || {})) {
    const padrao = PADROES[chave];
    const proprio = Object.fromEntries(
      CAMPOS_DO_TEXTO.map(
        (campo) => [campo, String(textos?.[campo] ?? "").trim()] as const,
      ).filter(([campo, v]) => v && v !== padrao?.[campo]),
    );
    if (Object.keys(proprio).length) modelos[chave] = proprio;
  }
  return {
    ...rascunho,
    desempate: desempate === notaDeDesempatePadrao(rodape) ? "" : desempate,
    modelos,
    colunas,
  };
}

export function DocumentoDoSei({
  estado,
  podeEditar,
  registrado,
  lista,
  fase,
  aoFechar,
}: {
  estado: EstadoDoDocumento;
  podeEditar: boolean;
  registrado: Registrado;
  lista: string;
  fase: Fase;
  aoFechar: () => void;
}) {
  const regraSalva = estado.obter().dados?.regra?.configuracao;
  const salvo = useMemo(
    () => documentoDaRegra(regraSalva) as Documento,
    [regraSalva],
  );
  const chave = chaveDoModelo(registrado.retrato.tipo, fase, lista);
  // O rodapé da regra (ou o do retrato) é o padrão da nota de desempate.
  const rodape =
    String(
      (regraSalva as { rodape?: unknown } | undefined)?.rodape ?? "",
    ).trim() || String(registrado.retrato.rodape ?? "").trim();
  const comNotaDeDesempate = listaComNotaDeDesempate(
    registrado.retrato.tipo,
    lista,
  );
  const [rascunho, setRascunho] = useState<Documento>(() =>
    rascunhoInicial(salvo, chave, rodape),
  );
  const [salvando, setSalvando] = useState(false);
  const [aba, setAba] = useState("dados");
  const id = useId();
  const exemplos: Partial<Record<CampoDoEdital, string>> = {
    edital: numeroDoEdital(registrado.retrato.edital?.edital),
    unidade: unidadeDoEdital(registrado.retrato.edital?.unidade).nome,
  };
  const textos: Partial<Textos> = rascunho.modelos[chave] || {};
  const disponiveis = colunasDisponiveis(registrado.retrato, lista) as
    ColunaDisponivel[] | null;
  const guardadas = rascunho.colunas?.[chave];
  const escolhidas = colunasEscolhidas(
    disponiveis,
    guardadas,
    chave,
  ) as string[];
  const paraUsar = documentoParaSalvar(rascunho, rodape);
  const mudou =
    JSON.stringify(paraUsar) !==
    JSON.stringify(documentoParaSalvar(salvo, rodape));

  const doc = estado.documentoDaLista(registrado, {
    lista,
    fase,
    documento: paraUsar,
  });
  const pagina = doc ? paginaDaPrevia(doc, estado.marcaDoDocumento()) : "";

  const mudarCampo = (
    campo: CampoDoEdital | "data" | "desempate",
    valor: string | null,
  ) => setRascunho((r) => ({ ...r, [campo]: valor }));
  const mudarTexto = (campo: keyof Textos, valor: string) =>
    setRascunho((r) => ({
      ...r,
      modelos: {
        ...r.modelos,
        [chave]: { ...r.modelos[chave], [campo]: valor },
      },
    }));
  const mudarColunas = (novas: string[]) =>
    setRascunho((r) => ({
      ...r,
      colunas: {
        ...r.colunas,
        [chave]: colunasParaGuardar(
          novas,
          disponiveis,
          r.colunas?.[chave],
          chave,
        ) as string[],
      },
    }));
  const restaurarColunas = () =>
    setRascunho((r) => {
      const colunas = { ...r.colunas };
      delete colunas[chave];
      return { ...r, colunas };
    });
  const restaurar = () =>
    aba === "colunas"
      ? restaurarColunas()
      : setRascunho((r) => ({
          ...r,
          desempate: notaDeDesempatePadrao(rodape),
          modelos: {
            ...r.modelos,
            [chave]: textosDoModelo({ modelos: {} }, chave) as Textos,
          },
        }));

  async function salvar() {
    setSalvando(true);
    await estado.salvarTextosDoDocumento(paraUsar);
    setSalvando(false);
  }

  return (
    <JanelaDoDocumento
      id="classificacaoDocumento"
      rotuloId="classificacaoDocumentoTitulo"
      titulo="Como fica no SEI"
      subtitulo={
        <>
          {PADROES[chave]?.rotulo} · {doc?.nome}
        </>
      }
      aoFechar={aoFechar}
      alterado={mudou}
      rotuloDoPainel="Textos e colunas"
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
            aria-label="Textos do documento"
            onSubmit={(ev) => ev.preventDefault()}
          >
            <div
              id={`${id}-dados`}
              role="tabpanel"
              aria-labelledby={`${id}-aba-dados`}
              className="ui-grade-de-campos"
              hidden={aba !== "dados"}
            >
              {CAMPOS_DO_EDITAL.map(([campo, rotulo, exemplo]) => (
                <Campo key={campo} rotulo={rotulo}>
                  <input
                    data-campo-documento={campo}
                    value={rascunho[campo] || ""}
                    placeholder={exemplos[campo] || exemplo}
                    maxLength={campo === "autoridade" ? 1000 : 300}
                    onChange={(ev) => mudarCampo(campo, ev.target.value)}
                  />
                </Campo>
              ))}
              <Campo rotulo="Data (vazio = na data da assinatura)">
                <input
                  type="date"
                  data-campo-documento="data"
                  value={rascunho.data || ""}
                  onChange={(ev) => mudarCampo("data", ev.target.value || null)}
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
                  value={textos.titulo || ""}
                  onChange={(ev) => mudarTexto("titulo", ev.target.value)}
                />
              </Campo>
              <Campo rotulo="1. Disposições preliminares (uma linha por item; > subitem)">
                <textarea
                  data-campo-documento="preliminares"
                  rows={12}
                  maxLength={10000}
                  value={textos.preliminares || ""}
                  onChange={(ev) => mudarTexto("preliminares", ev.target.value)}
                />
              </Campo>
              <Campo rotulo="2. Disposições finais">
                <textarea
                  data-campo-documento="finais"
                  rows={6}
                  maxLength={10000}
                  value={textos.finais || ""}
                  onChange={(ev) => mudarTexto("finais", ev.target.value)}
                />
              </Campo>
              {comNotaDeDesempate ? (
                <Campo rotulo="Nota de desempate (abaixo da tabela com empate)">
                  <textarea
                    data-campo-documento="desempate"
                    rows={2}
                    maxLength={1000}
                    value={rascunho.desempate || ""}
                    onChange={(ev) => mudarCampo("desempate", ev.target.value)}
                  />
                </Campo>
              ) : null}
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
                aoMudar={mudarColunas}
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
                ? "Volta às colunas padrão desta publicação"
                : "Volta aos textos padrão desta publicação"
            }
            onClick={restaurar}
          >
            Restaurar o padrão
          </button>
          {podeEditar ? (
            <button
              type="button"
              className="btn secondary small"
              data-acao="salvar-textos"
              disabled={!mudou || salvando || !regraSalva}
              onClick={() => void salvar()}
            >
              Salvar no edital
            </button>
          ) : null}
        </>
      }
      saidas={
        <>
          <button
            type="button"
            className="btn secondary"
            data-acao="baixar-docx"
            onClick={() =>
              void estado.exportar(registrado, "docx", lista, fase, paraUsar)
            }
          >
            <i className="fa-solid fa-file-word" aria-hidden="true" /> Baixar
            DOCX
          </button>
          <button
            type="button"
            className="btn"
            data-acao="copiar-sei"
            data-foco-inicial
            onClick={() =>
              void estado.copiarParaSei(registrado, {
                lista,
                fase,
                documento: paraUsar,
              })
            }
          >
            <i className="fa-solid fa-copy" aria-hidden="true" /> Copiar para o
            SEI
          </button>
        </>
      }
    />
  );
}
