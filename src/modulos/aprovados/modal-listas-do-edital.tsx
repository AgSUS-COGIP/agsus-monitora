import type {
  PropsDoModalListas,
  PropsDaOrigemDaClassificacao,
  PropsDoPainelDoArquivo,
} from "./tipos-dos-modais.ts";
import type {
  ListaDeAprovados,
  SnapshotDosAprovados,
} from "./tipos-do-estado.ts";
import { useRef, useState } from "react";
import {
  canConfigureCallList,
  canImportApprovedList,
  canReplaceApprovedList,
} from "../../lib/acessos/access-roles.ts";
import { formatNumberBR } from "../../lib/base/formatters";
import { PLANILHAS } from "../../lib/base/planilhas.ts";
import type { PreviaDaSubstituicao } from "./tipos-do-estado.ts";
import { origemDaLista } from "../../lib/aprovados/publicacao-de-aprovados.ts";
import {
  Abas,
  Aviso,
  BotaoDeAcao,
  classes,
  FecharModal,
  Modal,
  Selo,
  usarAlteradoNoModal,
} from "../../ui/index.ts";
import { abrirRegrasDoEdital } from "../regras-do-edital/abrir.ts";
import { ResumoDaChamada } from "./chamada-para-contratacao.tsx";
import { PreviaDaSubstituicaoDaLista } from "./previa-da-substituicao.tsx";

/*
  O modal "Listas do edital", aberto pelo Núcleo (`openImportModal` do
  controlador) com a página de aprovados possivelmente escondida — por isso é
  um portal. Duas abas: o XLSX da lista de aprovados e o resumo da
  configuração da lista de convocação, com "Editar nas Regras do edital"
  (a configuração se edita em Editais › Regras do edital, etapa Chamada para
  contratação: chamada-para-contratacao.tsx).

  A lista de aprovados vem do resultado final da Classificação quando o edital
  tem análise no sistema (migration 20261005160000): o modal diz a origem da
  lista vigente, oferece "Publicar da Classificação" (leva à Classificação no
  edital) e, para trocar pela planilha uma lista publicada de lá, pede o
  motivo. O XLSX continua para os editais sem análise no sistema.

  Substituir o XLSX tem dois passos (migration 20261030090000): "Substituir
  XLSX" lê a planilha e mostra a prévia do casamento (quem leva o estado, quem
  entra, quem fica sem par, quais status ficariam sem dono) e, se preciso,
  pede o motivo; só "Confirmar substituição" grava.
*/

const dataBR = (valor?: string | null) => {
  const d = new Date(valor ?? "");
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
};

const MODELO = PLANILHAS.modeloListaAprovados;
const TIPOS_ACEITOS =
  ".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function ResumoDaListaAtual({
  lista,
  podeSubstituir,
}: {
  lista: ListaDeAprovados | undefined;
  podeSubstituir: boolean;
}) {
  if (!lista) return <Selo>Sem lista importada</Selo>;
  const origem = origemDaLista(lista);
  if (!origem) return null;
  const daClassificacao = origem.tipo === "CLASSIFICACAO";
  return (
    <>
      <div className="approved-import-summary-head">
        <span className="approved-import-summary-icon" aria-hidden="true">
          <i className="fa-solid fa-file-circle-check" />
        </span>
        <div className="approved-import-summary-copy">
          <strong className="approved-import-summary-title">
            Lista atual cadastrada
          </strong>
        </div>
        <Selo tom={lista.ativo ? "aprovado" : "neutro"}>
          {lista.ativo ? "Lista ativa" : "Lista inativa"}
        </Selo>
      </div>
      <div className="approved-import-summary-details">
        <div className="approved-import-summary-detail">
          <span>Origem</span>
          <strong data-origem-da-lista={origem.tipo}>{origem.texto}</strong>
        </div>
        {daClassificacao ? null : (
          <div className="approved-import-summary-detail">
            <span>Arquivo atual</span>
            <strong>{lista.arquivo_nome || "Arquivo importado"}</strong>
          </div>
        )}
        <div className="approved-import-summary-detail compact">
          <span>Candidatos</span>
          <strong>
            {formatNumberBR(lista.total_candidatos ?? 0)} candidatos
          </strong>
        </div>
      </div>
      {podeSubstituir ? (
        <div className="approved-import-replace-warning">
          <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" />
          <span data-aviso-substituicao>
            Substituir mantém status, matrícula, convocação, sub judice e anexos
            de quem estiver na planilha nova (casado pelo nome e pela vaga); a
            prévia mostra quem fica sem par antes de confirmar.
            {daClassificacao
              ? " A lista foi publicada da Classificação: trocar pela planilha exige motivo."
              : " Com status na lista, substituir exige motivo."}
          </span>
        </div>
      ) : null}
    </>
  );
}

function DaClassificacao({
  estado,
  editalId,
  rotulo,
  publicacao,
}: PropsDaOrigemDaClassificacao) {
  const dados = publicacao?.dados;
  if (!dados) return null;
  const final = dados.resultado_final;
  if (!final && !dados.tem_analises) return null;
  return (
    <Aviso tom="info" papel="status" className="approved-import-classificacao">
      <span>
        {final
          ? `Este edital tem resultado final na Classificação (gerado em ${dataBR(final.gerada_em)}).`
          : "Este edital tem análises no sistema: a lista de aprovados sai do resultado final da Classificação."}
      </span>
      <button
        type="button"
        className="btn secondary"
        data-acao="ir-para-classificacao"
        data-tour="aprovados-listas-publicar-da-classificacao"
        onClick={() => estado.irParaClassificacao(editalId, rotulo)}
      >
        <i className="fa-solid fa-list-ol" aria-hidden="true" />{" "}
        {final ? "Publicar da Classificação" : "Abrir a Classificação"}
      </button>
    </Aviso>
  );
}

function HistoricoDasPublicacoes({
  publicacao,
}: {
  publicacao: SnapshotDosAprovados["publicacao"];
}) {
  const lista = publicacao?.dados?.publicacoes || [];
  if (!lista.length) return null;
  return (
    <details className="approved-import-historico">
      <summary>Histórico das publicações ({lista.length})</summary>
      <ul>
        {lista.map((p) => (
          <li key={p.id}>
            <strong>{dataBR(p.em)}</strong> ·{" "}
            {p.origem === "CLASSIFICACAO"
              ? `Classificação (regra v${p.versao_regra}): ${p.candidatos} candidatos, +${p.entram} −${p.saem}, ${p.mudam} mudaram de posição`
              : p.entram == null
                ? `Planilha: ${p.candidatos} candidatos`
                : `Planilha: ${p.candidatos} candidatos, +${p.entram} −${p.saem}`}
            {p.por ? ` · ${p.por}` : ""}
            {p.motivo ? ` · Motivo: ${p.motivo}` : ""}
            {p.pendencias?.length
              ? ` · ${p.pendencias.length} para revisar: ${p.pendencias.map((x) => x.nome).join(", ")}`
              : ""}
          </li>
        ))}
      </ul>
    </details>
  );
}

function PainelDoArquivo({
  ativa,
  estado,
  perfil,
  editalId,
  rotulo,
  lista,
  publicacao,
}: PropsDoPainelDoArquivo) {
  const arquivo = useRef<HTMLInputElement>(null);
  const [motivo, setMotivo] = useState("");
  const [previa, setPrevia] = useState<PreviaDaSubstituicao | null>(null);
  const daClassificacao = origemDaLista(lista)?.tipo === "CLASSIFICACAO";
  const podeImportar = canImportApprovedList(perfil);
  const podeSubstituir = canReplaceApprovedList(perfil);
  const soLeitura = Boolean(lista && !podeSubstituir);

  // A situação escolhida acompanha a da lista quando esta muda no banco.
  const situacao = lista?.ativo === false ? "false" : "true";
  const [escolhida, setEscolhida] = useState(situacao);
  const [situacaoVista, setSituacaoVista] = useState(situacao);
  if (situacao !== situacaoVista) {
    setSituacaoVista(situacao);
    setEscolhida(situacao);
  }
  const ativo = escolhida !== "false";
  // Prévia à espera de confirmação ou situação trocada: fechar pergunta antes.
  usarAlteradoNoModal(previa !== null || escolhida !== situacao);

  return (
    <div
      id="approvedImportPanelArquivo"
      className={classes(
        "approved-tabpanel approved-import-painel-arquivo",
        !ativa && "hidden",
      )}
      role="tabpanel"
      aria-labelledby="approvedImportTabArquivo"
    >
      <div
        id="approvedImportCurrentState"
        data-tour="aprovados-listas-origem"
        className={classes("approved-import-state", lista && "has-list")}
      >
        <ResumoDaListaAtual lista={lista} podeSubstituir={podeSubstituir} />
      </div>
      {publicacao?.erro ? (
        <Aviso tom="warning" papel="alert">
          Não foi possível ler o histórico das publicações.
          <button
            type="button"
            className="btn secondary small"
            data-acao="recarregar-publicacoes"
            onClick={() => void estado.carregarPublicacao(editalId)}
          >
            Tentar de novo
          </button>
        </Aviso>
      ) : null}
      <DaClassificacao
        estado={estado}
        editalId={editalId}
        rotulo={rotulo}
        publicacao={publicacao}
      />
      {soLeitura ? (
        <p id="approvedImportPermissionNote" className="modal-note">
          Só admin substitui ou remove o XLSX.
        </p>
      ) : null}
      <div className="form-grid">
        <div
          id="approvedImportFileRow"
          data-tour="aprovados-listas-arquivo"
          className={classes("form-row full", soLeitura && "hidden")}
        >
          <label htmlFor="approvedImportFile">Arquivo XLSX</label>
          {/* Uma lista nova (ou nenhuma) limpa o arquivo escolhido. */}
          <input
            key={lista?.lista_id ?? "sem-lista"}
            ref={arquivo}
            id="approvedImportFile"
            type="file"
            accept={TIPOS_ACEITOS}
            onChange={() => setPrevia(null)}
          />
          <small className="approved-field-hint">
            Colunas obrigatórias: codigo_vaga, cargo, classificacao, nota, nome,
            modalidade e codigo_candidato.
          </small>
        </div>
        <div className="form-row full">
          <label htmlFor="approvedImportActive">Situação da lista</label>
          <select
            id="approvedImportActive"
            value={escolhida}
            onChange={(evento) => setEscolhida(evento.target.value)}
          >
            <option value="true">Ativa — permite alterar candidatos</option>
            <option value="false">Inativa</option>
          </select>
        </div>
      </div>
      {previa && lista && previa.listaId === String(lista.lista_id) ? (
        <PreviaDaSubstituicaoDaLista
          previa={previa}
          motivo={motivo}
          aoMudarMotivo={setMotivo}
        />
      ) : null}
      <div className="approved-import-links">
        <a
          id="approvedImportModelLink"
          className="btn outline"
          href={MODELO.url}
          download={MODELO.nomeDoArquivo}
        >
          <i className="fa-solid fa-download" aria-hidden="true" /> Baixar
          modelo de importação
        </a>
        {lista && !daClassificacao ? (
          <button
            id="approvedImportDownloadCurrent"
            className="btn outline"
            type="button"
            onClick={() => void estado.baixarArquivoAtual(editalId)}
          >
            <i className="fa-solid fa-file-excel" aria-hidden="true" /> Baixar
            XLSX atual
          </button>
        ) : null}
      </div>
      <div className="approved-modal-actions approved-import-actions">
        {lista && podeSubstituir ? (
          <BotaoDeAcao
            estado={estado}
            acao="remover-lista"
            id="approvedImportRemove"
            className="btn red"
            onClick={() => void estado.removerLista(editalId, rotulo)}
          >
            <i className="fa-solid fa-trash" aria-hidden="true" /> Remover lista
          </BotaoDeAcao>
        ) : null}
        <span className="approved-action-spacer" />
        {lista && podeImportar ? (
          <BotaoDeAcao
            estado={estado}
            acao="lista-ativa"
            id="approvedImportToggleActive"
            className="btn secondary"
            onClick={() => void estado.definirListaAtiva({ editalId, ativo })}
          >
            <i className="fa-solid fa-power-off" aria-hidden="true" /> Aplicar
            situação
          </BotaoDeAcao>
        ) : null}
        {previa && lista ? (
          <button
            type="button"
            id="approvedImportCancelPrevia"
            className="btn secondary"
            onClick={() => setPrevia(null)}
          >
            Cancelar
          </button>
        ) : null}
        {podeImportar && !soLeitura && lista && previa ? (
          <BotaoDeAcao
            estado={estado}
            acao="importar"
            id="approvedImportConfirm"
            className="btn green"
            onClick={() =>
              void estado
                .importarLista({
                  editalId,
                  arquivo: previa.arquivo,
                  ativo,
                  motivo,
                  previa,
                })
                .then((foi) => {
                  if (foi) setPrevia(null);
                })
            }
          >
            <i className="fa-solid fa-check" aria-hidden="true" /> Confirmar
            substituição
          </BotaoDeAcao>
        ) : null}
        {podeImportar && !soLeitura && lista && !previa ? (
          <BotaoDeAcao
            estado={estado}
            acao="importar"
            id="approvedImportSubmit"
            data-tour="aprovados-listas-importar"
            className="btn green"
            onClick={() =>
              void estado
                .prepararSubstituicao({
                  editalId,
                  arquivo: arquivo.current?.files?.[0] || null,
                })
                .then((nova) => {
                  if (nova) setPrevia(nova);
                })
            }
          >
            <i className="fa-solid fa-rotate" aria-hidden="true" /> Substituir
            XLSX
          </BotaoDeAcao>
        ) : null}
        {podeImportar && !soLeitura && !lista ? (
          <BotaoDeAcao
            estado={estado}
            acao="importar"
            id="approvedImportSubmit"
            data-tour="aprovados-listas-importar"
            className="btn green"
            onClick={() =>
              void estado.importarLista({
                editalId,
                arquivo: arquivo.current?.files?.[0] || null,
                ativo,
                motivo,
              })
            }
          >
            <i className="fa-solid fa-file-import" aria-hidden="true" />{" "}
            Importar lista
          </BotaoDeAcao>
        ) : null}
      </div>
      <HistoricoDasPublicacoes publicacao={publicacao} />
    </div>
  );
}

const ABAS = [
  {
    nome: "arquivo",
    id: "approvedImportTabArquivo",
    painel: "approvedImportPanelArquivo",
    icone: "fa-file-arrow-up",
    rotulo: "Lista de aprovados",
  },
  {
    nome: "convocacao",
    id: "approvedImportTabConvocacao",
    painel: "approvedImportPanelConvocacao",
    icone: "fa-bullhorn",
    rotulo: "Lista de convocação",
  },
];

export function ModalListasDoEdital({
  estado,
  dados,
  editalId,
  rotulo,
}: PropsDoModalListas) {
  const [aba, setAba] = useState("arquivo");
  const { perfil, listas, configs, modelos } = dados;
  const publicacao =
    String(dados.publicacao?.editalId ?? "") === String(editalId)
      ? dados.publicacao
      : null;
  const lista = listas.find(
    (row) => String(row.edital_id) === String(editalId),
  );
  const fechar = estado.fecharModal;

  return (
    <Modal
      id="approvedImportModal"
      className="approved-modal"
      cartaoClassName="approved-modal-card approved-import-card"
      rotuloId="approvedImportTitle"
      aoFechar={fechar}
    >
      <div className="modal-head">
        <div>
          <h3 id="approvedImportTitle">Listas do edital</h3>
          <p id="approvedImportEdital" className="approved-modal-subtitle">
            {rotulo || "Edital"}
          </p>
        </div>
        <FecharModal className="btn secondary">Fechar</FecharModal>
      </div>
      <div className="modal-body">
        <Abas
          rotulo="Seções do formulário do edital"
          compactas
          ativa={aba}
          aoEscolher={setAba}
          abas={ABAS.map((item) => ({
            id: item.nome,
            rotulo: item.rotulo,
            icone: item.icone,
            idDaAba: item.id,
            idDoPainel: item.painel,
            dados: {
              "data-import-tab": item.nome,
              "data-tour": `aprovados-listas-aba-${item.nome}`,
            },
          }))}
        />
        <PainelDoArquivo
          ativa={aba === "arquivo"}
          estado={estado}
          perfil={perfil}
          editalId={editalId}
          rotulo={rotulo}
          lista={lista}
          publicacao={publicacao}
        />
        <div
          id="approvedImportPanelConvocacao"
          className={classes(
            "approved-tabpanel",
            aba !== "convocacao" && "hidden",
          )}
          role="tabpanel"
          aria-labelledby="approvedImportTabConvocacao"
        >
          <ResumoDaChamada
            configs={configs}
            modelos={modelos}
            editalId={editalId}
            acao={
              canConfigureCallList(perfil) ? (
                <button
                  type="button"
                  className="btn secondary small"
                  data-acao="editar-nas-regras-do-edital"
                  onClick={() => {
                    fechar();
                    abrirRegrasDoEdital(editalId, "chamada");
                  }}
                >
                  <i className="fa-solid fa-pen" aria-hidden="true" /> Editar
                  nas Regras do edital
                </button>
              ) : null
            }
          />
        </div>
      </div>
    </Modal>
  );
}
