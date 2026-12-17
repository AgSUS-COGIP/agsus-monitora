import type { ModeloDaConvocacao } from "../../lib/aprovados/carta-de-convocacao/tipos-da-configuracao-de-convocacao.ts";
import type {
  PropsDaAbaDaConvocacao,
  CandidatoDaTabelaDaConvocacao,
  GrupoDaTabelaDaConvocacao,
  LinhaDaTabelaDaConvocacao,
  LinhaPlanaDaConvocacao,
  BlocoDaTabelaDaConvocacao,
  FiltrosDaConvocacao,
  SelecaoDaConvocacao,
  EstadoDaAbaDaConvocacao,
  ConvocacoesDaTabela,
} from "./tipos-da-aba-de-convocacao.ts";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  OPCOES_DO_FILTRO_DE_STATUS,
  SEM_STATUS,
  STATUS_CONTRATADO_EM_OUTRA_LISTA,
  STATUS_CONTRATADO_EM_OUTRO_EDITAL,
  STATUS_CONVOCADO,
  candidateCargosForEdital,
  manterSoAsOpcoes,
  opcoesDeEdital,
  paginateApprovedCandidates,
  statusEfetivo,
  summarizeApprovedCandidates,
} from "../../lib/aprovados/lista-aprovados-rules.ts";
import {
  csvDaConvocacao,
  estaAConvocar,
  montarListaDeConvocacao,
  resumirConvocacao,
} from "../../lib/aprovados/lista-convocacao-rules.ts";
import {
  canChangeCandidateStatus,
  canViewClassificacao,
  canViewEntrevistas,
} from "../../lib/acessos/access-roles.ts";
import {
  CentralDeConvocacoes,
  usarConducaoLigada,
} from "./central-de-convocacoes.tsx";
import { podeVerEntrevistasNaCentral } from "../../lib/aprovados/central-de-convocacoes.ts";
import {
  categoriasDeReserva,
  lerModalidade,
  rotuloDaCategoria,
  siglaDaCategoria,
} from "../../lib/aprovados/carta-de-convocacao/modelo-de-convocacao.ts";
import {
  configuracaoDaVaga,
  ordinalFeminino,
  regraDaChamadaNaLista,
  resumirQuadro,
} from "../../lib/aprovados/carta-de-convocacao/configuracao-de-convocacao.ts";
import { canConfigureCallList } from "../../lib/acessos/access-roles.ts";
import { tituloDaVaga } from "../../lib/aprovados/vaga-e-cargo.ts";
import { abrirRegrasDoEdital } from "../regras-do-edital/abrir.ts";
import { emGaveta } from "../../componentes/barra-lateral/usar-ambiente.ts";
import { MultiSelectBusca } from "../../componentes/multi-select-busca.tsx";
import {
  CARTOES_POR_VEZ,
  ITENS_POR_VEZ,
} from "../../lib/carga/carga-continua.ts";
import {
  EnviosDeConvocacao,
  ENVIO_DE_CONVOCACAO_LIGADO,
} from "./envios-de-convocacao.tsx";
import { formatNumberBR } from "../../lib/base/formatters";
import {
  Campo,
  GradeDeKpis,
  Kpi,
  LinhasEsqueleto,
  PainelDeFiltros,
  classes,
} from "../../ui/index.ts";
import {
  AcaoDeCarta,
  AcaoDeStatus,
  NomeDoCandidato,
  NotaDoCandidato,
  Paginacao,
  SeloDeStatus,
} from "./partes.tsx";

/*
  A aba "Lista de convocação" da página: a ordem de chamada que sai do modelo
  de regras e das vagas imediatas de cada edital. O cálculo está em
  `lib/aprovados/lista-convocacao-rules.ts`; aqui fica o desenho.

  Ordem e Classificação geral são coisas diferentes, e mostrar as duas lado a
  lado é o ponto: Ordem é a posição que o cálculo de convocação deu;
  Classificação geral é o número que veio pronto no XLSX importado, antes de
  qualquer cota entrar em jogo. Uma pessoa pode ter Ordem 2 e Classificação 5
  porque foi chamada mais cedo por conta de uma reserva.
*/

const text = (value: unknown) => String(value ?? "").trim();
const FILTROS_INICIAIS: FiltrosDaConvocacao = Object.freeze({
  editalId: [],
  cargo: [],
  status: [],
});

/*
  Devolve um teste de status já resolvido: a lista de escolhas é lida uma vez
  por desenho, e não por linha.
*/
function filtroDeStatus(escolhidos: readonly string[]) {
  if (!escolhidos.length) return () => true;
  return (candidato: CandidatoDaTabelaDaConvocacao) => {
    // O status da aba Aprovados: "Contratado em outra lista" também pelo sistema.
    const status = statusEfetivo(candidato);
    return escolhidos.some((escolha) =>
      escolha === SEM_STATUS ? !status : escolha === status,
    );
  };
}

/*
  A tabela é plana para poder paginar; o cabeçalho de cada vaga é reinserido
  no desenho, sempre que o grupo muda dentro da página. Paginar por grupo
  deixaria uma página com 3 linhas e outra com 400.

  Status é filtro de exibição e entra só aqui, DEPOIS do cálculo — recortar
  por ele antes tiraria da fila o desistente que o cálculo precisa de ver para
  repassar a vaga dele. Quem saiu vem no seu lugar da ordem original; para
  escondê-lo, o filtro de Status.
*/
function linhasPlanas(
  grupos: readonly GrupoDaTabelaDaConvocacao[],
  passaNoStatus: (candidato: CandidatoDaTabelaDaConvocacao) => boolean,
) {
  const linhas: LinhaPlanaDaConvocacao[] = [];
  grupos.forEach((grupo) => {
    grupo.linhas.forEach((linha) => {
      if (passaNoStatus(linha.candidato)) linhas.push({ grupo, linha });
    });
  });
  return linhas;
}

/*
  As linhas da página já vêm agrupadas por vaga — `linhasPlanas` percorre um
  grupo de cada vez —, então basta juntar as consecutivas do mesmo grupo. Cada
  bloco vira um <table> com o seu próprio cabeçalho.
*/
function emBlocos(linhas: readonly LinhaPlanaDaConvocacao[]) {
  const blocos: BlocoDaTabelaDaConvocacao[] = [];
  linhas.forEach(({ grupo, linha }) => {
    const ultimo = blocos.at(-1);
    if (ultimo && ultimo.grupo === grupo) ultimo.linhas.push(linha);
    else blocos.push({ grupo, linhas: [linha] });
  });
  return blocos;
}

function VagaDaConvocacao({
  grupo,
  linha,
}: {
  grupo: GrupoDaTabelaDaConvocacao;
  linha: LinhaDaTabelaDaConvocacao;
}) {
  if (!linha.posicao || linha.saiu)
    return <span className="convocacao-vaga fora">Fora da fila</span>;
  // A vaga herdada de quem saiu: a ordem não muda, e a linha diz de quem é a vaga.
  const noLugar = linha.noLugarDe ? (
    <small className="convocacao-no-lugar" data-no-lugar-de="">
      No lugar de {linha.noLugarDe.nome || "quem saiu"} (
      {linha.noLugarDe.posicao}º)
    </small>
  ) : null;
  if (!grupo.proporcionalidade)
    return linha.imediata ? (
      <>
        <span className="convocacao-vaga imediata">
          {linha.noLugarDe
            ? "Vaga imediata"
            : `${ordinalFeminino(linha.posicao)} · Vaga imediata`}
        </span>
        {noLugar}
      </>
    ) : (
      <span className="convocacao-vaga reserva">Cadastro de reserva</span>
    );
  const categoria = rotuloDaCategoria(grupo.modelo, linha.categoria ?? "");
  return (
    <>
      {linha.imediata ? (
        <span className="convocacao-vaga imediata">
          {linha.noLugarDe ? "Imediata" : ordinalFeminino(linha.posicao)} ·{" "}
          {categoria}
        </span>
      ) : (
        <span className="convocacao-vaga reserva">Reserva · {categoria}</span>
      )}
      {linha.categoriaReservada ? (
        <small className="convocacao-reversao">
          Vaga de {rotuloDaCategoria(grupo.modelo, linha.categoriaReservada)}{" "}
          sem candidato
        </small>
      ) : null}
      {noLugar}
    </>
  );
}

/*
  A coluna mostra o que a pessoa DECLAROU, e não a reserva em que acabou por
  concorrer: são coisas diferentes desde que a regra de cota múltipla entrou
  no cálculo. Quem declarou duas vê as duas siglas, com a que vale em
  destaque — sem isso, a lista pareceria ter perdido uma das cotas da pessoa.
*/
function ModalidadeDeclarada({
  candidato,
  linha,
  modelo,
}: {
  candidato: CandidatoDaTabelaDaConvocacao;
  linha: LinhaDaTabelaDaConvocacao;
  modelo: ModeloDaConvocacao;
}) {
  const declarada = text(candidato.modalidade);
  if (!declarada)
    return <span className="convocacao-modalidade vazia">Não declarada</span>;
  const reconhecida = lerModalidade(declarada, modelo).reconhecida;
  /*
    Sem modelo de convocação (ou com um só de ampla), nenhuma cota casa: o aviso diz isso, e não
    que o termo é desconhecido ("Pretos e pardos" é termo de toda cota, 93/2026 em 27/11/2026).
  */
  const semReservas = categoriasDeReserva(modelo).length === 0;
  const reservas = linha.reservas || [];
  const efetivas = linha.reservasEfetivas || [];
  return (
    <div className="convocacao-modalidade">
      <span>{declarada}</span>
      {reservas.length ? (
        <small className="convocacao-siglas">
          {reservas.map((id, indice) => {
            const sigla = siglaDaCategoria(modelo, id);
            return (
              <Fragment key={id}>
                {indice ? " · " : ""}
                {efetivas.includes(id) && reservas.length > 1 ? (
                  <strong>{sigla}</strong>
                ) : (
                  sigla
                )}
              </Fragment>
            );
          })}
        </small>
      ) : null}
      {reservas.length > 1 && efetivas.length < reservas.length ? (
        <small className="convocacao-multipla">
          Concorre só na de maior percentual
        </small>
      ) : null}
      {reconhecida ? null : (
        <small className="convocacao-alerta">
          <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" />{" "}
          {semReservas
            ? "Edital sem cotas no modelo de convocação — disputa só a ampla"
            : "Termo não reconhecido — disputa só a ampla"}
        </small>
      )}
    </div>
  );
}

/*
  O bloco por vaga: o texto descritivo ("Enfermeiro · UBS Móvel Itatiaia/RJ —
  4 vagas imediatas…") vem SEMPRE antes do cabeçalho de colunas daquela vaga,
  e não misturado como uma linha entre candidatos. Cada vaga tem o seu próprio
  <table>, com o seu próprio <thead>.
*/
function CabecalhoDoGrupo({
  grupo,
  podeConfigurar,
}: {
  grupo: GrupoDaTabelaDaConvocacao;
  podeConfigurar: boolean;
}) {
  const regra = regraDaChamadaNaLista(grupo.modelo, grupo.proporcionalidade);
  const quadro = grupo.proporcionalidade
    ? resumirQuadro(grupo.quadro, grupo.modelo)
    : "";
  const total = grupo.totalImediatas;
  const imediatas = total
    ? `${total} vaga${total === 1 ? "" : "s"} imediata${total === 1 ? "" : "s"}${quadro ? ` (${quadro})` : ""}`
    : "Sem vaga imediata — cadastro de reserva";
  const tipo = grupo.proporcionalidade ? "" : " · sem proporcionalidade";
  return (
    <div className="convocacao-grupo">
      <div className="convocacao-grupo-copy">
        <strong>{tituloDaVaga(grupo.codigoVaga, grupo.cargo)}</strong>
        <small>
          {grupo.edital || "Edital"}
          {grupo.unidade ? ` · ${grupo.unidade}` : ""} — {imediatas}
          {tipo}
        </small>
        {/* A regra que monta esta ordem; sem modelo, o aviso (e onde configurar). */}
        {regra ? (
          <small className="convocacao-grupo-regra" data-regra-da-chamada="">
            {regra}
          </small>
        ) : (
          <small
            className="convocacao-grupo-regra sem-modelo"
            data-regra-da-chamada="sem-modelo"
          >
            Sem modelo de convocação: todos disputam só a ampla
            {podeConfigurar && grupo.editalId ? (
              <>
                {" · "}
                <button
                  type="button"
                  className="convocacao-grupo-configurar"
                  data-convocacao-action="configurar-chamada"
                  onClick={() => abrirRegrasDoEdital(grupo.editalId, "chamada")}
                >
                  Configurar a chamada
                </button>
              </>
            ) : null}
          </small>
        )}
      </div>
    </div>
  );
}

function TabelaDoGrupo({
  grupo,
  linhas,
  perfil,
  estado,
  convocacoes,
  selecao,
}: {
  grupo: GrupoDaTabelaDaConvocacao;
  linhas: readonly LinhaDaTabelaDaConvocacao[];
  perfil: unknown;
  estado: EstadoDaAbaDaConvocacao;
  convocacoes: ConvocacoesDaTabela;
  selecao: SelecaoDaConvocacao | null;
}) {
  const podeEscolher = Boolean(selecao);
  return (
    <>
      <CabecalhoDoGrupo
        grupo={grupo}
        podeConfigurar={canConfigureCallList(perfil)}
      />
      <table className="approved-table convocacao-table">
        <thead>
          <tr>
            {podeEscolher ? (
              <th className="convocacao-th-escolha">
                <span className="sr-only">Escolher para a carta</span>
              </th>
            ) : null}
            <th className="num">Ordem</th>
            <th className="num">Classificação geral</th>
            <th>Vaga da convocação</th>
            <th>Nome</th>
            <th className="num">Nota</th>
            <th>Modalidade declarada</th>
            <th>Situação</th>
            <th className="approved-th-acoes">Ações</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((linha) => {
            const candidato = linha.candidato;
            return (
              <tr
                key={candidato.candidato_id}
                className={classes(
                  linha.imediata && "convocacao-linha-imediata",
                  (!linha.posicao || linha.saiu) && "convocacao-linha-fora",
                )}
                data-a-convocar={estaAConvocar(linha) ? "" : undefined}
              >
                {podeEscolher ? (
                  <td className="convocacao-escolha">
                    {selecao && candidato.lista_ativa ? (
                      <input
                        type="checkbox"
                        data-convocacao-action="escolher"
                        data-candidate-id={candidato.candidato_id}
                        aria-label={`Escolher ${candidato.nome} para a carta de convocação`}
                        checked={selecao.tem(candidato.candidato_id)}
                        onChange={() =>
                          selecao.alternar(candidato.candidato_id)
                        }
                      />
                    ) : null}
                  </td>
                ) : null}
                <td className="num">{linha.posicao ?? "—"}</td>
                <td className="num">{candidato.classificacao ?? "—"}</td>
                <td>
                  <VagaDaConvocacao grupo={grupo} linha={linha} />
                </td>
                <td>
                  <NomeDoCandidato
                    candidato={candidato}
                    aoAbrir={estado.abrirCandidato}
                  />
                </td>
                <td className="num">
                  <NotaDoCandidato candidato={candidato} />
                </td>
                <td>
                  <ModalidadeDeclarada
                    candidato={candidato}
                    linha={linha}
                    modelo={grupo.modelo}
                  />
                </td>
                <td>
                  <SeloDeStatus
                    status={text(candidato.status)}
                    situacao={text(candidato.contratacao_situacao)}
                    motivo={text(candidato.contratacao_motivo)}
                    dataConvocacao={
                      convocacoes.get(String(candidato.candidato_id))?.data
                    }
                    emOutroEdital={linha.contratadoEmOutroEdital}
                  />
                </td>
                <td className="approved-actions">
                  <div className="approved-actions-grupo">
                    <AcaoDeStatus
                      perfil={perfil}
                      candidato={candidato}
                      atributos={{ "data-convocacao-action": "status" }}
                      aoAbrir={estado.abrirStatus}
                    />
                    <AcaoDeCarta
                      perfil={perfil}
                      candidato={candidato}
                      atributos={{ "data-convocacao-action": "carta" }}
                      aoAbrir={estado.abrirCarta}
                    />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}

export function AbaConvocacao({
  ativa,
  estado,
  perfil,
  candidatos,
  listas,
  configs,
  modelos,
  convocacoes = new Map(),
  carregado,
  erroAoCarregar,
  tipo,
  aoMudarTipo,
  editalPedido = null,
}: PropsDaAbaDaConvocacao) {
  const conducaoLigada = usarConducaoLigada();
  const podeEntrevistas = podeVerEntrevistasNaCentral({
    verEntrevistas: canViewEntrevistas(perfil),
    conducaoLigada,
  });
  const visaoDaCentral = podeEntrevistas ? tipo : "contratacao";
  const [filtros, setFiltros] = useState(FILTROS_INICIAIS);
  /*
    Os escolhidos para a carta: sobrevivem a trocar de página e de filtro (a
    barra diz quantos são); quem saiu da lista carregada deixa de contar.
  */
  const [escolhidos, setEscolhidos] = useState(() => new Set<string>());
  const [envios, setEnvios] = useState<"preparar" | "historico" | null>(null);
  const podeEmitir = canChangeCandidateStatus(perfil);
  const [pagina, setPagina] = useState(1);
  // No celular cada linha é um cartão: a página começa menor (a pessoa pode aumentar).
  const [tamanho, setTamanho] = useState(() =>
    emGaveta() ? CARTOES_POR_VEZ : ITENS_POR_VEZ,
  );
  const tabela = useRef<HTMLDivElement>(null);

  const opcoesEditais: { value: string; label: string }[] = useMemo(
    () => opcoesDeEdital(listas),
    [listas],
  );
  const editais: string[] = manterSoAsOpcoes(filtros.editalId, opcoesEditais);
  const opcoesCargos: string[] = useMemo(
    () => candidateCargosForEdital(candidatos, editais),
    // `editais` é recalculado a cada desenho; a chave é o conteúdo.
    [candidatos, editais.join("\u0000")],
  );
  const cargos: string[] = manterSoAsOpcoes(filtros.cargo, opcoesCargos);

  /*
    O edital recorta ANTES do cálculo: cada edital é independente, então tirar
    os outros do caminho não mexe na ordem de nenhuma vaga. O cargo recorta
    DEPOIS: vagas de cargos diferentes podem ser uma fila só (lista dividida por
    modalidade), e cortar uma delas antes mudaria a ordem da outra.
  */
  const grupos = useMemo(() => {
    const noRecorte = candidatos.filter(
      (row) => !editais.length || editais.includes(String(row.edital_id)),
    );
    return montarListaDeConvocacao(noRecorte, (editalId, codigoVaga) =>
      configuracaoDaVaga(configs, modelos, editalId, codigoVaga),
    ).filter(
      (grupo) =>
        !cargos.length ||
        grupo.candidatos.some((row) => cargos.includes(text(row.cargo))),
    );
  }, [
    candidatos,
    configs,
    modelos,
    editais.join("\u0000"),
    cargos.join("\u0000"),
  ]);

  const resumo = resumirConvocacao(grupos);
  /*
    Os mesmos cards da aba Aprovados, no recorte desta aba (vista, edital e
    cargo; não a Situação), mais o Cadastro de reserva da chamada.
  */
  const doRecorte = useMemo(
    () =>
      summarizeApprovedCandidates(candidatos, {
        editalId: editais,
        cargo: cargos,
      }),
    // `editais` e `cargos` são recalculados a cada desenho; a chave é o conteúdo.
    [candidatos, editais.join("\u0000"), cargos.join("\u0000")],
  );
  const ativos = useMemo(
    () =>
      new Set(
        candidatos
          .filter((row) => row.lista_ativa)
          .map((row) => String(row.candidato_id)),
      ),
    [candidatos],
  );
  const escolhidosValidos = [...escolhidos].filter((id) => ativos.has(id));
  const pedidosDeEmail =
    ENVIO_DE_CONVOCACAO_LIGADO &&
    podeEmitir &&
    visaoDaCentral === "contratacao";
  const escolhidosDoEmail = pedidosDeEmail
    ? candidatos.filter(
        (c) => c.lista_ativa && escolhidos.has(String(c.candidato_id)),
      )
    : [];
  const editaisDoEmail = [
    ...new Set(escolhidosDoEmail.map((c) => String(c.edital_id))),
  ];
  const editalDoEmail =
    editaisDoEmail.length === 1 ? editaisDoEmail[0] || "" : "";
  const selecao: SelecaoDaConvocacao | null = podeEmitir
    ? {
        tem: (id) => escolhidos.has(String(id)),
        alternar: (id) =>
          setEscolhidos((atuais) => {
            const proximos = new Set(atuais);
            const chave = String(id);
            if (proximos.has(chave)) proximos.delete(chave);
            else proximos.add(chave);
            return proximos;
          }),
      }
    : null;

  /* "Marcar quem falta convocar": as vagas imediatas ainda sem chamada, no recorte. */
  function escolherAConvocar() {
    const ids = grupos.flatMap((grupo) =>
      grupo.linhas
        .filter((linha) => estaAConvocar(linha) && linha.candidato.lista_ativa)
        .map((linha) => String(linha.candidato.candidato_id)),
    );
    setEscolhidos(new Set(ids));
  }

  function exportarCsv() {
    const conteudo = csvDaConvocacao(grupos, {
      convocacoes,
      rotulo: (grupo, categoria) => rotuloDaCategoria(grupo.modelo, categoria),
    });
    estado.baixarArquivo(
      new Blob([conteudo], { type: "text/csv;charset=utf-8" }),
      "ordem-de-convocacao.csv",
    );
  }
  const todas = useMemo(
    () => linhasPlanas(grupos, filtroDeStatus(filtros.status)),
    [grupos, filtros.status],
  );
  const paginaAtual = useMemo(
    () => paginateApprovedCandidates(todas, pagina, tamanho),
    [todas, pagina, tamanho],
  );

  useEffect(() => {
    document.dispatchEvent(new CustomEvent("agsus:content-updated"));
  }, [paginaAtual.rows]);

  function mudarFiltro(campo: keyof FiltrosDaConvocacao, valores: string[]) {
    setFiltros((atuais) => {
      const proximos = { ...atuais, [campo]: valores };
      // Trocar de edital muda quais cargos existem.
      if (campo === "editalId")
        proximos.cargo = manterSoAsOpcoes(
          atuais.cargo,
          candidateCargosForEdital(candidatos, valores),
        );
      return proximos;
    });
    setPagina(1);
  }

  function limparFiltros() {
    setFiltros(FILTROS_INICIAIS);
    setPagina(1);
  }

  function irPara(destino: number) {
    const alvo = paginateApprovedCandidates(todas, destino, tamanho).page;
    if (alvo === paginaAtual.page) return;
    setPagina(alvo);
    tabela.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }

  const carregando = !carregado && !erroAoCarregar;
  const quantos = [editais, cargos, filtros.status].filter(
    (lista) => lista.length,
  ).length;
  /*
    Como na aba Aprovados: o card com situação filtra a tabela por ela (os
    números ignoram esse filtro); clicar de novo, ou no Total, tira o filtro.
  */
  const kpi = (
    idDoValor: string,
    chave: string,
    tom: string,
    icone: string,
    rotulo: string,
    valor: number,
    status?: string,
  ) => {
    const ativo = filtros.status.length === 1 && filtros.status[0] === status;
    const filtra = status !== undefined && carregado;
    return (
      <Kpi
        idDoValor={idDoValor}
        chave={chave}
        tom={tom}
        icone={icone}
        rotulo={rotulo}
        valor={formatNumberBR(valor)}
        carregando={carregando}
        ativo={!filtra || !status ? undefined : ativo}
        titulo={
          status === undefined
            ? undefined
            : status
              ? `Filtrar: ${rotulo}`
              : "Mostrar todas as situações"
        }
        aoClicar={
          filtra
            ? () => mudarFiltro("status", !status || ativo ? [] : [status])
            : undefined
        }
      />
    );
  };

  return (
    <div
      id="approvedPanelConvocacao"
      data-tour="aprovados-painel-convocacao"
      className={classes(
        "approved-tabpanel",
        !ativa && "hidden",
        visaoDaCentral === "entrevista" &&
          "central-convocacoes-modo-entrevista",
      )}
      role="tabpanel"
      aria-labelledby="approvedTabConvocacao"
    >
      <CentralDeConvocacoes
        tipo={visaoDaCentral}
        aoMudar={aoMudarTipo}
        podeEntrevistas={podeEntrevistas}
        podeClassificacao={canViewClassificacao(perfil)}
        editalPedido={editalPedido}
      />
      <PainelDeFiltros
        ativo={ativa && visaoDaCentral !== "entrevista"}
        tour="aprovados-convocacao-filtros"
        idDoTitulo="convocacaoFiltrosTitulo"
        className="approved-filters convocacao-filters"
        quantos={quantos}
        aoLimpar={limparFiltros}
      >
        <div className="ui-grade-de-campos">
          <Campo rotulo="Edital" idDoControle="convocacaoFilterEdital">
            <MultiSelectBusca
              id="convocacaoFilterEdital"
              placeholder="Todos os editais"
              opcoes={opcoesEditais}
              selecionados={editais}
              aoMudar={(valores) => mudarFiltro("editalId", valores)}
            />
          </Campo>
          <Campo rotulo="Cargo" idDoControle="convocacaoFilterCargo">
            <MultiSelectBusca
              id="convocacaoFilterCargo"
              placeholder="Todos os cargos"
              opcoes={opcoesCargos}
              selecionados={cargos}
              aoMudar={(valores) => mudarFiltro("cargo", valores)}
            />
          </Campo>
          <Campo rotulo="Situação" idDoControle="convocacaoFilterStatus">
            <MultiSelectBusca
              id="convocacaoFilterStatus"
              placeholder="Todas as situações"
              opcoes={OPCOES_DO_FILTRO_DE_STATUS}
              selecionados={filtros.status}
              aoMudar={(valores) => mudarFiltro("status", valores)}
            />
          </Campo>
        </div>
      </PainelDeFiltros>

      <GradeDeKpis
        tour="aprovados-convocacao-kpis"
        className="approved-kpis"
        rotulo="Resumo da lista de convocação"
      >
        {kpi(
          "convocacaoKpiTotal",
          "total",
          "info",
          "fa-users",
          "Total de aprovados",
          doRecorte.total,
          "",
        )}
        {kpi(
          "convocacaoKpiContratado",
          "contratado",
          "sucesso",
          "fa-user-check",
          "Contratados (sem migração)",
          doRecorte.contratado,
          "Contratado",
        )}
        {kpi(
          "convocacaoKpiDesistente",
          "desistente",
          "perigo",
          "fa-user-xmark",
          "Desistentes",
          doRecorte.desistente,
          "Desistente",
        )}
        {kpi(
          "convocacaoKpiMigracao",
          "migracao",
          "destaque",
          "fa-right-left",
          "Migração",
          doRecorte.migracao,
          "Migração",
        )}
        {kpi(
          "convocacaoKpiDocumentacaoRejeitada",
          "documentacao-rejeitada",
          "alerta",
          "fa-file-circle-xmark",
          "Documentação rejeitada",
          doRecorte.documentacaoRejeitada,
          "Documentação Rejeitada",
        )}
        {kpi(
          "convocacaoKpiConvocados",
          "convocados",
          "alerta",
          "fa-envelope-open-text",
          "Convocados",
          doRecorte.convocado,
          STATUS_CONVOCADO,
        )}
        {kpi(
          "convocacaoKpiContratadoEmOutraLista",
          "contratado-em-outra-lista",
          "neutro",
          "fa-copy",
          "Contratados em outra lista",
          doRecorte.contratadoEmOutraLista,
          STATUS_CONTRATADO_EM_OUTRA_LISTA,
        )}
        {kpi(
          "convocacaoKpiContratadoEmOutroEdital",
          "contratado-em-outro-edital",
          "neutro",
          "fa-id-card",
          "Contratados em outro edital",
          doRecorte.contratadoEmOutroEdital,
          STATUS_CONTRATADO_EM_OUTRO_EDITAL,
        )}
        {kpi(
          "convocacaoKpiReserva",
          "reserva",
          "alerta",
          "fa-user-clock",
          "Cadastro de reserva",
          resumo.reserva,
        )}
      </GradeDeKpis>

      <div
        className="convocacao-acoes"
        id="convocacaoAcoes"
        data-tour="aprovados-convocacao-acoes"
      >
        {podeEmitir ? (
          <>
            <span className="convocacao-escolhidos" aria-live="polite">
              {escolhidosValidos.length
                ? `${formatNumberBR(escolhidosValidos.length)} escolhido${escolhidosValidos.length === 1 ? "" : "s"}`
                : ""}
            </span>
            <button
              type="button"
              className="btn secondary"
              id="convocacaoEscolherAConvocar"
              data-tour="aprovados-escolher-a-convocar"
              disabled={!carregado || !resumo.aConvocar}
              onClick={escolherAConvocar}
            >
              <i className="fa-solid fa-list-check" aria-hidden="true" /> Marcar
              quem falta convocar
            </button>
            {escolhidosValidos.length ? (
              <button
                type="button"
                className="btn secondary"
                id="convocacaoLimparEscolha"
                onClick={() => setEscolhidos(new Set())}
              >
                Limpar escolha
              </button>
            ) : null}
            <button
              type="button"
              className="btn green"
              id="convocacaoCartaBtn"
              data-tour="aprovados-carta-de-convocacao"
              disabled={!escolhidosValidos.length}
              onClick={() => estado.abrirCarta(escolhidosValidos)}
            >
              <i
                className="fa-solid fa-envelope-open-text"
                aria-hidden="true"
              />{" "}
              Carta de convocação
            </button>
            <button
              type="button"
              className="btn secondary"
              id="convocacaoDocumentoBtn"
              data-tour="aprovados-lista-de-convocados"
              title="Os escolhidos, ou os convocados de um período, no documento para o SEI"
              onClick={() =>
                estado.abrirDocumento("CONVOCADOS", {
                  candidatoIds: escolhidosValidos,
                })
              }
            >
              <i className="fa-solid fa-file-lines" aria-hidden="true" /> Lista
              de convocados
            </button>
            <button
              type="button"
              className="btn secondary"
              id="convocacaoModelosBtn"
              data-tour="aprovados-modelos-da-carta"
              onClick={estado.abrirModelosDaCarta}
            >
              <i className="fa-solid fa-file-pen" aria-hidden="true" /> Modelos
              da carta
            </button>
            {pedidosDeEmail ? (
              <>
                <button
                  className="btn secondary"
                  type="button"
                  disabled={!editalDoEmail}
                  title={
                    !editalDoEmail
                      ? "Selecione candidatos de um único edital"
                      : undefined
                  }
                  onClick={() => setEnvios("preparar")}
                >
                  Preparar e-mail
                </button>
                <button
                  className="btn secondary"
                  type="button"
                  onClick={() => setEnvios("historico")}
                >
                  Fila e histórico de e-mails
                </button>
              </>
            ) : null}
          </>
        ) : null}
        <button
          type="button"
          className="btn secondary"
          id="convocacaoCsvBtn"
          data-tour="aprovados-exportar-csv"
          disabled={!carregado || !grupos.length}
          onClick={exportarCsv}
        >
          <i className="fa-solid fa-file-excel" aria-hidden="true" /> Exportar
          CSV
        </button>
      </div>

      <section
        className="ui-card ui-tabela approved-page-card"
        aria-label="Ordem de convocação"
        data-tour="aprovados-tabela-convocacao"
      >
        <div className="ui-tabela-rolagem" ref={tabela}>
          <div id="convocacaoRows" className="convocacao-grupos">
            {carregando ? (
              <table
                className="approved-table convocacao-table"
                aria-busy="true"
              >
                <tbody>
                  <LinhasEsqueleto colunas={podeEmitir ? 9 : 8} />
                </tbody>
              </table>
            ) : erroAoCarregar ? (
              <p className="ui-vazio">Sem dados.</p>
            ) : paginaAtual.rows.length ? (
              emBlocos(paginaAtual.rows).map(({ grupo, linhas }, indice) => (
                <TabelaDoGrupo
                  key={`${grupo.chave}\u0000${indice}`}
                  grupo={grupo}
                  linhas={linhas}
                  perfil={perfil}
                  estado={estado}
                  convocacoes={convocacoes}
                  selecao={selecao}
                />
              ))
            ) : (
              <p className="ui-vazio">
                Nenhum candidato encontrado para os filtros selecionados.
              </p>
            )}
          </div>
        </div>
        <Paginacao
          prefixo="convocacao"
          pagina={paginaAtual}
          tamanho={tamanho}
          unidade="linhas"
          aoIrPara={irPara}
          aoMudarTamanho={(valor: number) => {
            setTamanho(valor);
            setPagina(1);
          }}
        />
      </section>
      {pedidosDeEmail && envios ? (
        <EnviosDeConvocacao
          key={`${envios}:${editalDoEmail}`}
          editais={opcoesEditais.map((e) => ({ id: e.value, nome: e.label }))}
          edital={
            editalDoEmail || (editais.length === 1 ? editais[0] || "" : "")
          }
          tipo="contratacao"
          convocados={
            editaisDoEmail.length === 1
              ? escolhidosDoEmail.map((c) => ({
                  id: String(c.candidato_id),
                  nome: String(c.nome || "Candidato"),
                }))
              : []
          }
          somenteHistorico={envios === "historico"}
          aoFechar={() => setEnvios(null)}
        />
      ) : null}
    </div>
  );
}
