import type {
  CampoDoFiltro,
  PropsDoPainel,
  PropsComTextos,
  PropsDoBloco,
  SnapshotDaVisaoGeral,
} from "./tipos.ts";
import type { LinhaDaVisaoGeral, Pendencia, Perfil } from "./tipos.ts";
import { MultiSelectBusca } from "../../componentes/multi-select-busca.tsx";
import {
  anoDaSelecao,
  anosDosEditais,
  editaisDoAno,
} from "../../lib/visao-geral/atalhos-de-filtro.ts";
import {
  primeiroNome,
  resumirEtapasDosEditais,
  resumoDeHoje,
  resumoDoDia,
  saudacao,
} from "../../lib/entrada/boas-vindas.ts";
import { formatNumberBR } from "../../lib/base/formatters";
import {
  situacaoDoIndicador,
  type SituacaoDoIndicador,
} from "../../lib/visao-geral/indicadores-do-monitoramento.ts";
import {
  andamentoPorFase,
  CAMPOS_DO_FILTRO,
  dataCurta,
  posResultado,
  processosPorProjeto,
  rotuloDoAtalho,
  vagasSemAprovado,
} from "../../lib/visao-geral/visao-geral.ts";
import {
  composicaoDoIndicador,
  type Composicao,
} from "../../lib/visao-geral/composicao-dos-numeros.ts";
import { ComposicaoDoNumero } from "./composicao.tsx";
import { EditaisDaPendencia } from "./editais-da-pendencia.tsx";
import {
  PERGUNTA_DO_INDICADOR,
  type IndicadorComSignificado,
} from "../../lib/visao-geral/o-que-significa.ts";
import { perguntarParaAAya } from "../../app/pergunta-para-a-aya.ts";
import {
  ChipDeFiltro,
  ChipsDeFiltro,
  ErroAoCarregar,
  EstadoVazio,
  ListaDePendencias,
  MaisOpcoes,
  MarcaDaBuscaNaPagina,
  PainelDeFiltros,
  Popover,
} from "../../ui/index.ts";
import { useState } from "react";
import { BotoesDeExportacao } from "../../ui/botoes-de-exportacao.tsx";
import { MaisAcoes } from "../../ui/mais-acoes.tsx";
import { VerEmRelatorios } from "../../componentes/ver-em-relatorios.tsx";

/*
  Os blocos da Visão geral no "painel de decisão" (layout A, escolhido em
  17/11/2026 entre três prévias):

  - Cabeçalho: a saudação e os editais com etapa na semana à esquerda; a hora
    da carga, "Filtros (n)", Atualizar, a exportação da tabela (Excel e
    PDF) e "Ver em Relatórios" (o montador com o recorte) à direita. Substituiu três
    faixas (o card de boas-vindas, o topo e o card "Filtros" quase vazio).
  - Filtros: o painel só aparece quando aberto pelo botão; os chips do
    recorte ficam sempre à vista, com "Limpar tudo".
  - Vagas: as vagas imediatas e as três parcelas delas (contratadas, em
    seleção, ociosas) com a barra da divisão; as contratações além das vagas
    imediatas e os inscritos numa linha embaixo. Esperam o acompanhamento (`aguardandoVagas`) para não
    mostrar um número que muda segundos depois.
  - Pede ação: os críticos e as pendências do pós-resultado, numa lista só.
  - Em andamento: as fases só dos editais abertos, sem as vazias.
  - "Processos por projeto" (só Projetos), como antes.
*/

const fmt = (valor: number) => formatNumberBR(valor);
const plural = (n: number, um: string, varios: string) =>
  `${fmt(n)} ${n === 1 ? um : varios}`;
const parte = (n: number, total: number) =>
  total > 0 ? Math.round((n / total) * 100) : 0;

/* ── Cabeçalho ──────────────────────────────────────────────────────── */

const horaCurta = (tempo: number) =>
  new Date(tempo).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });

/* Abre o Cronograma da área pelo item do menu (troca a área e a tela). */
function abrirCronogramaDaArea(area: string) {
  document
    .querySelector<HTMLElement>(
      `.menu-item[data-view="calendario"][data-area="${area}"]`,
    )
    ?.click();
}

/** Quantos filtros recortam a página (campos, busca e atalho). */
export const quantosFiltros = (e: SnapshotDaVisaoGeral) =>
  e.quantosFiltros + (e.busca.trim() ? 1 : 0) + (e.atalho ? 1 : 0);

export function Cabecalho({
  e,
  perfil,
  agora,
  filtrosAbertos,
  aoAlternarFiltros,
  aoExportar,
}: {
  e: SnapshotDaVisaoGeral;
  perfil: Perfil | null;
  agora: () => Date;
  filtrosAbertos: boolean;
  aoAlternarFiltros: () => void;
  /** O Exportar: a tabela como está, em Excel ou PDF. */
  aoExportar: (formato: "excel" | "pdf") => unknown;
}) {
  const status =
    e.erro && !e.carregado
      ? ""
      : !e.carregado
        ? "Carregando dados…"
        : e.carregadoEm
          ? `Atualizado às ${horaCurta(e.carregadoEm)}${e.acompanhamentoFalhou ? " · parte dos dados não carregou" : ""}`
          : "";
  const nome = perfil
    ? primeiroNome(perfil.nome || perfil.email?.split("@")[0])
    : "";
  const titulo = perfil
    ? [saudacao(agora().getHours()), nome].filter(Boolean).join(", ")
    : "";
  const agenda = e.carregado
    ? resumirEtapasDosEditais(e.linhasDaArea, agora())
    : null;
  const proxima = agenda?.proxima;
  const quantos = quantosFiltros(e);
  return (
    <header className="visao-geral-cabecalho">
      <div
        className="visao-geral-saudacao"
        role="status"
        aria-live="polite"
        data-tour="visao-geral-boas-vindas"
      >
        {titulo ? (
          <h2 className="visao-geral-saudacao-titulo">{titulo}</h2>
        ) : null}
        {agenda ? (
          <p className="visao-geral-saudacao-semana">
            {[resumoDeHoje(agenda.hoje), resumoDoDia(agenda.naSemana)]
              .filter(Boolean)
              .join(" ")}
            {proxima ? (
              <>
                <br />
                <strong>Próxima etapa</strong>
                {" · "}
                <time dateTime={proxima.data}>{dataCurta(proxima.data)}</time>
                {proxima.atividade ? ` · ${proxima.atividade}` : ""}
                {proxima.edital ? ` · ${proxima.edital}` : ""}
                {" · "}
                <button
                  type="button"
                  className="visao-geral-link"
                  data-tour="visao-geral-ver-cronograma"
                  onClick={() => abrirCronogramaDaArea(e.area)}
                >
                  Ver cronograma
                </button>
              </>
            ) : null}
          </p>
        ) : null}
      </div>
      <div className="ui-topo-acoes visao-geral-acoes">
        <span className="status-discreto" data-status-da-carga="">
          {status}
        </span>
        <button
          type="button"
          className="btn secondary"
          aria-expanded={filtrosAbertos}
          aria-controls="visaoGeralFiltros"
          data-tour="visao-geral-filtros"
          onClick={aoAlternarFiltros}
        >
          <i className="fa-solid fa-filter" aria-hidden="true" /> Filtros
          {quantos ? ` (${fmt(quantos)})` : ""}
        </button>
        <button
          type="button"
          className="btn secondary"
          data-acao="atualizar"
          onClick={() => void window.refreshData?.()}
        >
          <i className="fa-solid fa-rotate" aria-hidden="true" /> Atualizar
        </button>
        {/* No celular (abaixo de 768px), exportar e Relatórios ficam em "Mais ações". */}
        <MaisAcoes>
          <BotoesDeExportacao
            desativado={!e.carregado || !e.filtradas.length}
            excel={() => aoExportar("excel")}
            pdf={() => aoExportar("pdf")}
          />
          <VerEmRelatorios
            relatorio="montar-relatorio"
            origem="visao-geral"
            perfil={perfil}
            rotulo="Montar relatório com este recorte em Relatórios"
            desativado={!e.carregado || !e.filtradas.length}
          />
        </MaisAcoes>
      </div>
    </header>
  );
}

/* ── Filtros ────────────────────────────────────────────────────────── */

function CampoDoFiltro({
  campo,
  rotulo,
  todos,
  e,
  estado,
}: PropsDoPainel & { campo: CampoDoFiltro; rotulo: string; todos: string }) {
  const id = `visaoGeralFiltro-${campo}`;
  return (
    <div className="ui-campo">
      <label htmlFor={id}>{rotulo}</label>
      {e.carregado ? (
        <MultiSelectBusca
          id={id}
          opcoes={e.opcoes[campo]}
          selecionados={e.filtros[campo]}
          placeholder={todos}
          aoMudar={(valores) => estado.definirFiltro(campo, valores)}
        />
      ) : (
        <select id={id} disabled>
          <option>{todos}</option>
        </select>
      )}
    </div>
  );
}

/*
  Ano: escolhe todos os editais daquele ano entre as opções de Edital (os
  anos saem dos números, "11/2026"). Outra seleção de editais é "Seleção
  própria".
*/
function CampoDoAno({ e, estado }: PropsDoPainel) {
  const editais = e.opcoes.edital;
  const atual = anoDaSelecao(e.filtros.edital, editais);
  return (
    <div className="ui-campo">
      <label htmlFor="visaoGeralFiltroAno">Ano</label>
      <select
        id="visaoGeralFiltroAno"
        value={atual}
        disabled={!e.carregado}
        onChange={(evento) => {
          const ano = evento.target.value;
          if (ano === "personalizado") return;
          estado.definirFiltro("edital", ano ? editaisDoAno(editais, ano) : []);
        }}
      >
        <option value="">Todos os anos</option>
        {anosDosEditais(editais).map((ano) => (
          <option key={ano} value={String(ano)}>
            {ano}
          </option>
        ))}
        {atual === "personalizado" ? (
          <option value="personalizado" disabled>
            Seleção própria
          </option>
        ) : null}
      </select>
    </div>
  );
}

const resumoDosValores = (valores: readonly string[]) =>
  valores.length > 2 ? `${valores.length} selecionados` : valores.join(", ");

/*
  O painel dos campos abre pelo botão "Filtros" do cabeçalho; os chips do
  recorte ficam à vista mesmo com ele fechado (`.visao-geral-filtros`, que a
  Aya lê para saber o recorte).
*/
export function Filtros({
  e,
  estado,
  textos,
  aberto,
}: PropsComTextos & { aberto: boolean }) {
  const extras = CAMPOS_DO_FILTRO.filter((c) => c.mais);
  const extrasAtivos = extras.filter((c) => e.filtros[c.campo].length).length;
  const [maisAberto, setMaisAberto] = useState(extrasAtivos > 0);
  const quantos = quantosFiltros(e);
  if (!aberto && !quantos) return null;
  return (
    <div className="visao-geral-filtros">
      {aberto ? (
        <div id="visaoGeralFiltros">
          <PainelDeFiltros
            idDoTitulo="visaoGeralFiltrosTitulo"
            recolhivel={false}
            titulo={textos.filtros}
            subtitulo={textos.filtrosSubtitulo}
          >
            <div
              className="ui-grade-de-campos visao-geral-filtros-grade"
              data-tour="visao-geral-campos-do-filtro"
            >
              <CampoDoAno e={e} estado={estado} />
              {CAMPOS_DO_FILTRO.filter((c) => !c.mais).map((c) => (
                <CampoDoFiltro key={c.campo} {...c} e={e} estado={estado} />
              ))}
            </div>
            <MaisOpcoes
              id="visaoGeralMaisFiltros"
              aberto={maisAberto}
              aoAlternar={() => setMaisAberto((valor) => !valor)}
              quantos={extrasAtivos}
              titulo="Mostrar Fase e UF"
            >
              {extras.map((c) => (
                <CampoDoFiltro key={c.campo} {...c} e={e} estado={estado} />
              ))}
            </MaisOpcoes>
          </PainelDeFiltros>
        </div>
      ) : null}
      {quantos ? (
        <div className="visao-geral-recorte">
          <ChipsDeFiltro>
            {e.atalho ? (
              <ChipDeFiltro rotulo="Recorte" aoTirar={estado.tirarAtalho}>
                {rotuloDoAtalho(e.atalho)}
              </ChipDeFiltro>
            ) : null}
            {CAMPOS_DO_FILTRO.filter((c) => e.filtros[c.campo].length).map(
              ({ campo, rotulo }) => (
                <ChipDeFiltro
                  key={campo}
                  rotulo={rotulo}
                  aoTirar={() => estado.definirFiltro(campo, [])}
                >
                  {resumoDosValores(e.filtros[campo])}
                </ChipDeFiltro>
              ),
            )}
            {e.busca.trim() ? (
              <ChipDeFiltro
                rotulo="Busca"
                aoTirar={() => estado.definirBusca("")}
              >
                {e.busca.trim()}
              </ChipDeFiltro>
            ) : null}
          </ChipsDeFiltro>
          <MarcaDaBuscaNaPagina busca={e.busca} />
          <button
            type="button"
            className="btn ghost small"
            onClick={estado.limparTudo}
          >
            Limpar tudo
          </button>
        </div>
      ) : null}
    </div>
  );
}

/* ── Vagas ──────────────────────────────────────────────────────────── */

/* De onde vem o desconto das vagas imediatas (src/lib/visao-geral/vagas-reabertas.ts). */
const TITULO_DAS_REABERTAS =
  "Cada vaga conta uma vez: a vaga sem contratação reaberta em edital mais novo da mesma unidade, para o mesmo cargo, conta só no edital novo.";

/*
  Um número da faixa. Quatro jeitos de aparecer (revisão de 17/11/2026):
  carregando (o esqueleto), o valor (o zero confirmado é "0"), e "—" com o
  porquê quando o dado falta ou não se aplica ao recorte
  (`situacaoDoIndicador`).
*/
function Numero({
  chave,
  rotulo,
  valor,
  detalhe,
  titulo,
  tom,
  esperando,
  situacao,
  passos,
}: {
  chave: string;
  rotulo: string;
  valor: number;
  detalhe?: string;
  titulo?: string;
  tom?: string;
  esperando: boolean;
  situacao?: SituacaoDoIndicador;
  /** A composição do número: clicar nele abre as parcelas. */
  passos?: Composicao | null;
}) {
  const semValor = situacao && situacao.tipo !== "valor" ? situacao : null;
  const texto = semValor
    ? semValor.motivo
    : [detalhe, situacao?.tipo === "valor" ? situacao.cobertura : ""]
        .filter(Boolean)
        .join(" · ");
  return (
    <div
      className="visao-geral-numero"
      data-kpi={chave}
      data-tom={tom}
      data-situacao={esperando ? "pendente" : semValor?.tipo || "valor"}
      aria-busy={esperando || undefined}
      title={titulo}
    >
      <span className="visao-geral-numero-rotulo">
        {rotulo}
        {Object.hasOwn(PERGUNTA_DO_INDICADOR, chave) ? (
          // "O que significa": a resposta vem da Aya (docs/aya/), não da tela.
          <button
            type="button"
            className="visao-geral-numero-info"
            data-acao={`significado-${chave}`}
            aria-label={`O que significa ${rotulo}`}
            title={`O que significa ${rotulo}`}
            onClick={() =>
              perguntarParaAAya(
                PERGUNTA_DO_INDICADOR[chave as IndicadorComSignificado],
              )
            }
          >
            <i className="fa-solid fa-circle-info" aria-hidden="true" />
          </button>
        ) : null}
      </span>
      {esperando ? (
        <span className="ui-kpi-valor ui-esqueleto" aria-hidden="true" />
      ) : passos && !semValor ? (
        <Popover
          rotulo={`${rotulo}: ${fmt(valor)}`}
          dica="Ver a composição"
          gatilho={fmt(valor)}
          classeDoBotao="ui-kpi-valor visao-geral-numero-botao"
          className="visao-geral-numero-origem"
          lado="esquerda"
          acao={`composicao-${chave}`}
        >
          <div className="visao-geral-origem">
            <strong>{rotulo}</strong>
            <ComposicaoDoNumero passos={passos} />
          </div>
        </Popover>
      ) : (
        <span className="ui-kpi-valor">{semValor ? "—" : fmt(valor)}</span>
      )}
      {texto && !esperando ? (
        <span className="visao-geral-numero-detalhe">{texto}</span>
      ) : null}
    </div>
  );
}

/* O detalhe das vagas imediatas: o desconto das reabertas, ou que ele faltou. */
function detalheDasVagas(e: SnapshotDaVisaoGeral) {
  const k = e.indicadores;
  if (e.semDescontoDasReabertas)
    return { detalhe: "sem desconto das reabertas" };
  if (k.reabertas > 0)
    return {
      detalhe: `sem ${fmt(k.reabertas)} reabertas`,
      titulo: TITULO_DAS_REABERTAS,
    };
  return {};
}

export function Vagas({ e, textos }: Omit<PropsComTextos, "estado">) {
  const k = e.indicadores;
  const esperando = !e.carregado || e.aguardandoVagas;
  const rotulo = textos.rotulos;
  // Sem vagas no recorte, a porcentagem não se aplica.
  const daVaga = (n: number) =>
    k.vagas > 0 ? `${parte(n, k.vagas)}% das vagas` : undefined;
  return (
    <section
      className="ui-card visao-geral-kpis visao-geral-vagas"
      aria-label={textos.indicadores}
      data-tour="visao-geral-kpis"
    >
      <div className="visao-geral-vagas-numeros">
        <Numero
          chave="vagas"
          passos={composicaoDoIndicador(e.filtradas, "vagas")}
          rotulo={rotulo.kpi_vagas_label}
          valor={k.vagas}
          esperando={esperando}
          {...detalheDasVagas(e)}
        />
        <Numero
          chave="contratadas"
          passos={composicaoDoIndicador(e.filtradas, "contratadas")}
          tom="sucesso"
          rotulo={rotulo.kpi_contratadas_label}
          valor={k.contratadas}
          detalhe={daVaga(k.contratadas)}
          esperando={esperando}
        />
        <Numero
          chave="emSelecao"
          passos={composicaoDoIndicador(e.filtradas, "emSelecao")}
          tom="info"
          rotulo={rotulo.kpi_em_selecao_label}
          valor={k.emSelecao}
          detalhe={daVaga(k.emSelecao)}
          esperando={esperando}
          situacao={situacaoDoIndicador(k, "emSelecao")}
        />
        <Numero
          chave="ociosas"
          passos={composicaoDoIndicador(e.filtradas, "ociosas")}
          tom="alerta"
          rotulo={rotulo.kpi_ociosas_label}
          valor={k.ociosas}
          detalhe={daVaga(k.ociosas)}
          esperando={esperando}
          situacao={situacaoDoIndicador(k, "ociosas")}
        />
      </div>
      {!esperando && k.vagas > 0 ? (
        <div
          className="visao-geral-divisao"
          role="img"
          aria-label={`Das ${fmt(k.vagas)} vagas: ${fmt(k.contratadas)} contratadas, ${fmt(k.emSelecao)} em seleção e ${fmt(k.ociosas)} ociosas`}
        >
          {(
            [
              ["sucesso", k.contratadas],
              ["info", k.emSelecao],
              ["alerta", k.ociosas],
            ] as const
          )
            .filter(([, n]) => n > 0)
            .map(([tom, n]) => (
              <i key={tom} data-tom={tom} style={{ flexGrow: n }} />
            ))}
        </div>
      ) : (
        <div className="visao-geral-divisao is-vazia" aria-hidden="true" />
      )}
      <div className="visao-geral-vagas-outros">
        <Numero
          chave="alemDasVagas"
          passos={composicaoDoIndicador(e.filtradas, "alemDasVagas")}
          rotulo={rotulo.kpi_alem_das_vagas_label}
          valor={k.alemDasVagas}
          esperando={!e.carregado}
        />
        <Numero
          chave="inscritos"
          rotulo={rotulo.kpi_inscritos_label}
          valor={k.inscritos}
          esperando={!e.carregado}
          situacao={situacaoDoIndicador(k, "inscritos")}
        />
      </div>
    </section>
  );
}

/* ── Bloco com título e lista ───────────────────────────────────────── */

function Bloco({ id, titulo, className, children }: PropsDoBloco) {
  return (
    <section
      className={`ui-card ui-pilha visao-geral-bloco ${className}`}
      aria-labelledby={id}
    >
      <h2 className="ui-titulo" id={id}>
        {titulo}
      </h2>
      {children}
    </section>
  );
}

/* ── Pede ação: críticos e pós-resultado ────────────────────────────── */

export function PedeAcao({
  e,
  estado,
  textos,
  podeAgir = () => false,
  aoAgir = () => {},
}: PropsComTextos & {
  /** Quem pode resolver a pendência (importar a lista, atualizar status). */
  podeAgir?: (codigo: Pendencia) => boolean;
  aoAgir?: (codigo: Pendencia, linha: LinhaDaVisaoGeral) => void;
}) {
  // A pendência aberta: a lista dos editais dela, cada um com a ação.
  const [aberta, setAberta] = useState<Pendencia | null>(null);
  const criticos = e.indicadores.criticos;
  const pendencias = posResultado(e.filtradas, { comListas: e.comListas })
    .filter(({ quantos, codigo }) => quantos || e.atalho === `pos:${codigo}`)
    .map(({ codigo, rotulo, quantos }) => ({
      chave: codigo,
      titulo: rotulo,
      // Lista curta: quantas vagas ficam sem ninguém para chamar (estudo de 02/12/2026).
      detalhe:
        codigo === "lista_curta"
          ? `${plural(vagasSemAprovado(e.filtradas), "vaga", "vagas")} sem aprovado · ${plural(quantos, "edital", "editais")}`
          : plural(quantos, "edital", "editais"),
      tom: codigo === "sem_lista" ? "perigo" : "alerta",
      aoClicar: () => setAberta(codigo),
    }));
  const itens = [
    ...(criticos || e.criticosAtivo
      ? [
          {
            chave: "criticos",
            titulo: textos.rotulos.kpi_criticos_label,
            detalhe: plural(criticos, "edital", "editais"),
            tom: "perigo",
            ativo: e.criticosAtivo,
            aoClicar: estado.alternarCriticos,
          },
        ]
      : []),
    ...pendencias,
  ];
  return (
    <Bloco
      id="visaoGeralPedeAcaoTitulo"
      titulo="Pede ação"
      className="visao-geral-pede-acao"
    >
      {e.erro && !e.carregado ? (
        <ErroAoCarregar oQue="as pendências" />
      ) : (
        <ListaDePendencias
          itens={itens}
          carregando={!e.carregado}
          vazio="Nenhuma pendência."
        />
      )}
      {aberta ? (
        <EditaisDaPendencia
          codigo={aberta}
          linhas={e.filtradas}
          podeAgir={podeAgir(aberta)}
          aoAgir={(linha) => {
            setAberta(null);
            aoAgir(aberta, linha);
          }}
          filtrando={e.atalho === `pos:${aberta}`}
          aoFiltrar={() => estado.alternarAtalho(`pos:${aberta}`)}
          aoFechar={() => setAberta(null)}
        />
      ) : null}
    </Bloco>
  );
}

/* ── Em andamento, por fase ─────────────────────────────────────────── */

export function EmAndamento({ e, estado }: PropsDoPainel) {
  const {
    emAndamento,
    encerrados: comCronogramaEncerrado,
    concluidos,
    cancelados,
  } = andamentoPorFase(e.filtradas);
  const filtrada = e.filtros.fase.length === 1 ? e.filtros.fase[0] : null;
  // "Cronograma encerrado" é a data que passou; "concluído", só o digitado à mão.
  const encerrados = [
    comCronogramaEncerrado
      ? `${plural(comCronogramaEncerrado, "com", "com")} cronograma encerrado`
      : "",
    concluidos ? plural(concluidos, "concluído", "concluídos") : "",
    cancelados ? plural(cancelados, "cancelado", "cancelados") : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Bloco
      id="visaoGeralFasesTitulo"
      titulo="Em andamento, por fase"
      className="visao-geral-fases"
    >
      {e.erro && !e.carregado ? (
        <ErroAoCarregar oQue="as fases" />
      ) : !e.carregado ? (
        <div className="ui-esqueleto ui-esqueleto-linha" aria-hidden="true" />
      ) : (
        <>
          {emAndamento.length ? (
            <div className="visao-geral-fases-chips">
              {emAndamento.map(({ fase, quantos, tom }) => (
                <button
                  key={fase}
                  type="button"
                  className="ui-chip visao-geral-fase-chip"
                  data-tom={tom}
                  data-fase={fase}
                  aria-pressed={filtrada === fase}
                  title={`Filtrar pela fase ${fase}`}
                  onClick={() =>
                    estado.alternarFiltroUnico("fase", fase, "Filtro de fase")
                  }
                >
                  {fase} <b>{fmt(quantos)}</b>
                </button>
              ))}
            </div>
          ) : (
            <EstadoVazio>Nenhum edital em andamento.</EstadoVazio>
          )}
          {encerrados ? (
            <p className="visao-geral-encerrados">{encerrados}</p>
          ) : null}
        </>
      )}
    </Bloco>
  );
}

/* ── Processos por projeto (Projetos) ───────────────────────────────── */

export function ProcessosPorProjeto({ e, estado }: PropsDoPainel) {
  const projetos = processosPorProjeto(e.filtradas);
  if (!e.carregado || !projetos.length) return null;
  const filtrado = e.filtros.unidade.length === 1 ? e.filtros.unidade[0] : null;
  return (
    <Bloco
      id="visaoGeralProjetosTitulo"
      titulo="Processos por projeto"
      className="visao-geral-projetos"
    >
      <div
        className="visao-geral-itens visao-geral-itens-grade"
        data-tour="visao-geral-processos-por-projeto"
      >
        {projetos.map(({ projeto, processos, abertos, vagas, contratadas }) => (
          <button
            key={projeto}
            type="button"
            className="visao-geral-item"
            aria-pressed={filtrado === projeto}
            title={`Filtrar por ${projeto}`}
            onClick={() =>
              estado.alternarFiltroUnico(
                "unidade",
                projeto,
                "Filtro de projeto",
              )
            }
          >
            <span className="visao-geral-item-topo">
              <b title={projeto}>{projeto}</b>
              <span className="visao-geral-item-conta">{fmt(processos)}</span>
            </span>
            <small>
              {[
                plural(abertos, "aberto", "abertos"),
                plural(vagas, "vaga", "vagas"),
                plural(contratadas, "contratada", "contratadas"),
              ].join(" · ")}
            </small>
          </button>
        ))}
      </div>
    </Bloco>
  );
}
