import type {
  EstadoDosRecursos,
  SnapshotDosRecursos,
  OpcoesDoEstadoDosRecursos,
} from "./tipos-do-estado.ts";
import type {
  RecursoDoPainel,
  CampoDoFiltroDosRecursos,
  FiltrosDosRecursos,
  IdentificadorDoRecurso,
} from "../../lib/recursos/tipos-dos-recursos.ts";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { pedirFiltro, usarPedidoDeFiltro } from "../../app/pedido-de-filtro.ts";
import { filtrosDeRecursos } from "../../lib/aya/filtro-da-aya.ts";
import { usarTemaEscuro } from "../../app/tema.ts";
import { obterDadosDoMonitoramento } from "../../componentes/dados-do-monitoramento.ts";
import { usarAreaAtual } from "../../componentes/usar-area-atual.ts";
import { FluxoDasEtapas } from "../../componentes/fluxo-das-etapas.tsx";
import {
  calcularIndicadores,
  diaEmBrasilia,
  enriquecerRecursos,
  FILTROS_VAZIOS,
  filtrarRecursos,
  opcoesDosFiltros,
  ORIGENS_PADRAO,
  pendenciasPrioritarias,
} from "../../lib/recursos/recursos-dos-candidatos.ts";
import { getSupabaseClient } from "../../lib/sessao/supabaseClient";
import {
  Aviso,
  EstadoVazio,
  Tela,
  usarNavegacaoDaLista,
} from "../../ui/index.ts";
import { textoDaAtualizacao } from "../../lib/conferencias/texto-da-conferencia.ts";
import { irParaTela } from "../../app/ir-para-tela.ts";
import { criarEstadoDosRecursos } from "./estado.ts";
import { FormularioDoRecurso } from "./formulario.tsx";
import { GavetaDoRecurso } from "./gaveta.tsx";
import {
  Filtros,
  filtrosAtivos,
  Graficos,
  Indicadores,
  Recorte,
  Topo,
} from "./paineis.tsx";
import { PainelDeModelos } from "./modelos.tsx";
import { pelaBusca, TabelaDeRecursos } from "./tabela.tsx";
import "./recursos.css";

/*
  Recursos dos candidatos, em duas entradas do menu (como Entrevistas):
  - Painel de recursos (view `recursos`, `modo` "painel"): acompanhar, só
    leitura — status, exportação, filtros, os quatro KPIs, recorte, gráficos,
    pendências e a fila; a linha abre o detalhe só para ler. Quem analisa tem
    "Analisar" (Analisar recursos com os mesmos filtros) e, no detalhe,
    "Analisar este recurso".
  - Analisar recursos (view `analisar-recursos`, `modo` "analise"): fazer —
    Novo recurso, Modelos de resposta, filtros e a fila; a linha abre a gaveta
    com as ações (etapas, parecer, decisão, ajuste da pontuação, resposta,
    anexos, editar e excluir). "Ver no painel" volta com os mesmos filtros.
  Cada uma tem o próprio estado (carga, gaveta), na própria `<section>`
  (`#page-recursos` e `#page-analisar-recursos`) do index.html. O legado
  continua dono da classe `.active` da seção e chama `render()` do
  controlador ao navegar. Os atalhos entre as duas deixam o pedido
  (`pedirFiltro`: os filtros e o recurso a abrir) e navegam (`irParaTela`).

  - Área: a área atual do app (menu lateral → dados-do-monitoramento.ts). Cada
    abertura carrega a área de agora; trocar de área com a tela aberta
    recarrega (e o que era da outra área sai: filtros, busca, gaveta).
  - Sessão: o cliente Supabase único do app (src/lib/sessao/supabaseClient.ts).
  - Tema: o do app (`html[data-theme="dark"]`, o seletor da barra lateral);
    os gráficos acompanham. Tela cheia: a do app (menu da conta).
  - Aviso (toast): o do app (`window.monitoraToast`, passado por src/main.ts).
  - Permissões: vêm do banco a cada carga (`pode_editar`, `pode_decidir` —
    o parecer jurídico — e `pode_administrar_modelos`); `render()` recarrega,
    então mudam sem recarregar a página. Quem só lê não vê os controles de
    edição; quem não decide não vê os botões de decisão.

  Sem tela de carregamento: antes da primeira carga, os KPIs, os gráficos, as
  pendências e a fila são o skeleton deles; falha na primeira carga vira um
  aviso com "Tentar novamente".
*/

const NUMEROS_ZERADOS = calcularIndicadores([]);

export type ModoDosRecursos = "painel" | "analise";
export const VIEW_DO_PAINEL = "recursos";
export const VIEW_DA_ANALISE = "analisar-recursos";

/* O pedido de um atalho entre as duas telas: os filtros e o recurso a abrir. */
type PedidoEntreTelas = {
  filtros?: Partial<FiltrosDosRecursos>;
  recurso?: IdentificadorDoRecurso;
};

/* Só os campos de filtro conhecidos, em texto (o pedido vem de outra tela). */
function filtrosDoPedido(pedido: PedidoEntreTelas): FiltrosDosRecursos {
  const recebidos = pedido.filtros || {};
  const proximos = { ...FILTROS_VAZIOS };
  for (const campo of Object.keys(proximos) as CampoDoFiltroDosRecursos[]) {
    const valor = recebidos[campo];
    if (typeof valor === "string") proximos[campo] = valor;
  }
  return proximos;
}

/** Vai para a outra tela de Recursos, com os filtros (e o recurso aberto). */
export function irParaRecursos(view: string, pedido: PedidoEntreTelas) {
  pedirFiltro(view, pedido);
  irParaTela({ view });
}

function textoDoStatus(
  e: SnapshotDosRecursos,
  recursos: readonly (RecursoDoPainel & { atualizado_em?: unknown })[],
) {
  if (e.semSessao) return "Sessão não localizada";
  if (e.erroAoCarregar && !e.carregado) return "Sem dados";
  if (!e.carregado) return "Carregando dados…";
  if (e.atualizando) return "Atualizando…";
  const ultima = recursos
    .map((r) =>
      typeof r.atualizado_em === "string" ? r.atualizado_em : r.criado_em,
    )
    .filter((data): data is string | number | Date => data !== undefined)
    .sort()
    .at(-1);
  return textoDaAtualizacao({ em: e.carregadoEm, mudancaEm: ultima });
}

/*
  A tela de uma área. Monta de novo quando a área muda (`key`): filtros, busca
  da fila e filtros recolhidos recomeçam, como recomeçavam no antigo quadro.
*/
function TelaDaArea({
  estado,
  e,
  modo,
}: {
  estado: EstadoDosRecursos;
  e: SnapshotDosRecursos;
  modo: ModoDosRecursos;
}) {
  const analise = modo === "analise";
  const [filtros, setFiltros] = useState(FILTROS_VAZIOS);
  const [buscaDaFila, setBuscaDaFila] = useState("");
  const escuro = usarTemaEscuro();
  const { carregado, dados, area } = e;

  const origens = dados?.origens?.length ? dados.origens : ORIGENS_PADRAO;
  const podeEditar = Boolean(carregado && dados?.pode_editar);
  // Quem decide (recursos_parecer): o banco diz a cada carga.
  const podeDecidir = Boolean(carregado && dados?.pode_decidir);
  const podeAdministrarModelos = Boolean(
    carregado && dados?.pode_administrar_modelos,
  );
  // Analisar recursos é de quem registra (editor) ou decide (parecer jurídico).
  const podeAnalisar = podeEditar || podeDecidir;
  const hoje = diaEmBrasilia();
  const recursos = useMemo(
    () => (dados ? enriquecerRecursos(dados, hoje) : []),
    [dados, hoje],
  );
  /*
    A base chegou e não tem recurso nenhum (não é "carregando" nem erro: sem
    a primeira carga, `carregado` segue falso).
  */
  const semRecursos = carregado && recursos.length === 0;
  const filtrados = useMemo(
    () => filtrarRecursos(recursos, filtros),
    [recursos, filtros],
  );
  const opcoes = useMemo(
    () => opcoesDosFiltros(recursos, origens),
    [recursos, origens],
  );
  const indicadores = useMemo(
    () => (carregado ? calcularIndicadores(filtrados) : NUMEROS_ZERADOS),
    [carregado, filtrados],
  );
  const pendencias = useMemo(
    () => pendenciasPrioritarias(filtrados),
    [filtrados],
  );
  const ativos = filtrosAtivos(filtros, opcoes);
  const aberto = e.gaveta ? recursos.find((r) => r.id === e.gaveta) : null;
  // Anterior/Próximo da gaveta: a fila como está na tela (filtros e busca).
  const naFila = useMemo(
    () => pelaBusca(filtrados, buscaDaFila),
    [filtrados, buscaDaFila],
  );
  const navegacao = usarNavegacaoDaLista(
    naFila,
    e.gaveta,
    (recurso) => recurso.id,
    (recurso) => estado.abrirGaveta(recurso.id),
  );
  const idEmEdicao = e.formulario?.id;
  const emEdicao =
    e.formulario?.modo === "edicao"
      ? recursos.find((r) => r.id === idEmEdicao)
      : null;

  // KPI, pendência e barra de gráfico: clicar de novo tira o filtro.
  const alternarFiltro = (campo: CampoDoFiltroDosRecursos, valor: string) =>
    setFiltros((atuais) => ({
      ...atuais,
      [campo]: atuais[campo] === valor ? "" : valor,
    }));
  const trocarFiltro = (campo: CampoDoFiltroDosRecursos, valor: string) =>
    setFiltros((atuais) => ({ ...atuais, [campo]: valor }));
  const recarregar = () => void estado.carregar(area);
  /*
    "Abrir" numa resposta com número da Aya, ou o atalho da outra tela: a tela
    abre já recortada (e com o recurso pedido aberto).
  */
  usarPedidoDeFiltro(
    analise ? VIEW_DA_ANALISE : VIEW_DO_PAINEL,
    carregado,
    (pedido: PedidoEntreTelas & Parameters<typeof filtrosDeRecursos>[1]) => {
      if (pedido.filtros) setFiltros(filtrosDoPedido(pedido));
      else setFiltros((atuais) => filtrosDeRecursos(atuais, pedido, opcoes));
      if (pedido.recurso && recursos.some((r) => r.id === pedido.recurso))
        estado.abrirGaveta(pedido.recurso);
    },
  );
  const irParaAnalise = (recurso?: IdentificadorDoRecurso) => {
    estado.fecharGaveta();
    irParaRecursos(VIEW_DA_ANALISE, {
      filtros,
      ...(recurso ? { recurso } : {}),
    });
  };

  return (
    <Tela className="recursos-tela">
      <Topo
        status={textoDoStatus(e, recursos)}
        aoAtualizar={recarregar}
        atualizarDesativado={!area || e.atualizando || e.semSessao}
        {...(analise
          ? {
              aoVerPainel: () => irParaRecursos(VIEW_DO_PAINEL, { filtros }),
              aoNovo: podeEditar ? estado.abrirNovo : undefined,
              novoDesativado: Boolean(e.acao),
              aoModelos: podeAdministrarModelos
                ? estado.abrirModelos
                : undefined,
            }
          : {
              exportacao: {
                excel: () => estado.exportar("excel", filtrados, origens),
                pdf: () => estado.exportar("pdf", filtrados, origens),
                desativado: !carregado || !filtrados.length,
              },
              aoAnalisar: podeAnalisar ? () => irParaAnalise() : undefined,
            })}
      />
      {analise && filtros.edital ? (
        <FluxoDasEtapas
          view={VIEW_DA_ANALISE}
          edital={{
            id: filtros.edital,
            numero: opcoes.editais.find((o) => o.valor === filtros.edital)
              ?.rotulo,
          }}
        />
      ) : null}

      {e.semSessao ? (
        <Aviso tom="warning" papel="alert" className="recursos-aviso-da-tela">
          {e.erroAoCarregar}
        </Aviso>
      ) : e.erroAoCarregar && !carregado ? (
        <Aviso tom="danger" papel="alert" className="recursos-aviso-da-tela">
          Não foi possível carregar os recursos: {e.erroAoCarregar}{" "}
          <button
            type="button"
            className="btn secondary small"
            onClick={recarregar}
          >
            Tentar novamente
          </button>
        </Aviso>
      ) : null}

      {/*
        Sem sessão, só o aviso: filtros, KPIs a zero, gráficos e tabela vazios
        diziam "nenhum recurso" quando o que falta é entrar de novo (como na
        Seleção e nas Entrevistas).
      */}
      {e.semSessao ? null : (
        <>
          <Filtros
            filtros={filtros}
            opcoes={opcoes}
            carregado={carregado}
            aoMudar={trocarFiltro}
            aoLimpar={() => setFiltros(FILTROS_VAZIOS)}
            analise={analise}
          />
          {analise ? null : (
            <>
              <Indicadores
                indicadores={indicadores}
                carregado={carregado}
                filtros={filtros}
                aoFiltrar={alternarFiltro}
              />
              <Recorte
                ativos={ativos}
                recursos={filtrados}
                carregado={carregado}
              />
              {/*
                Sem recurso na área, uma linha no lugar dos quatro gráficos e
                das pendências, que ocupavam a tela vazios. Carregando, seguem
                os skeletons; com falha na carga, o aviso de erro acima.
              */}
              {semRecursos ? (
                <article className="ui-card recursos-sem-recursos">
                  <EstadoVazio>
                    Nenhum recurso nesta área. Gráficos e pendências aparecem a
                    partir do primeiro.
                  </EstadoVazio>
                </article>
              ) : (
                <Graficos
                  recursos={filtrados}
                  pendencias={pendencias}
                  carregado={carregado}
                  filtros={filtros}
                  aoFiltrar={alternarFiltro}
                  escuro={escuro}
                />
              )}
            </>
          )}
          <TabelaDeRecursos
            recursos={filtrados}
            total={recursos.length}
            origens={origens}
            carregado={carregado}
            aoAbrir={estado.abrirGaveta}
            busca={buscaDaFila}
            aoBuscar={setBuscaDaFila}
            aoNovo={analise && podeEditar ? estado.abrirNovo : undefined}
            comemoracoes={e.comemoracoes}
            analise={analise}
          />
        </>
      )}

      {/* Com o formulário aberto, a gaveta sai de cena e volta quando ele fecha. */}
      {aberto && !e.formulario && !e.modelosAbertos ? (
        <GavetaDoRecurso
          estado={estado}
          recurso={aberto}
          navegacao={navegacao}
          detalhe={e.detalhes.get(aberto.id)}
          origens={origens}
          podeEditar={podeEditar}
          podeDecidir={podeDecidir}
          modelos={dados?.modelos || []}
          area={area}
          somenteLeitura={!analise}
          aoAnalisar={
            !analise && podeAnalisar
              ? () => irParaAnalise(aberto.id)
              : undefined
          }
        />
      ) : null}
      {analise && e.formulario && (e.formulario.modo === "novo" || emEdicao) ? (
        <FormularioDoRecurso
          key={e.formulario.abertura}
          estado={estado}
          recurso={emEdicao}
          detalhe={emEdicao ? e.detalhes.get(emEdicao.id) : null}
          recursos={recursos}
          editais={dados?.editais || []}
          origens={origens}
        />
      ) : null}
      {analise && e.modelosAbertos ? <PainelDeModelos estado={estado} /> : null}
    </Tela>
  );
}

export function TelaDeRecursos({
  estado,
  modo = "painel",
}: {
  estado: EstadoDosRecursos;
  modo?: ModoDosRecursos;
}) {
  const e = useSyncExternalStore(estado.assinar, estado.obter);
  const { area: areaDoApp } = usarAreaAtual();

  /*
    A área do app mudou com a tela já aberta (o menu corrige a área, ou outra
    aba): recarrega com a nova. Quem abre a tela é o `render()` do controlador
    — antes dele (`e.area` vazio), nada é pedido.
  */
  useEffect(() => {
    const { area } = estado.obter();
    if (area && areaDoApp && area !== areaDoApp)
      void estado.carregar(areaDoApp);
  }, [estado, areaDoApp]);

  return (
    <TelaDaArea key={e.area || "sem-area"} estado={estado} e={e} modo={modo} />
  );
}

/**
 * Cria a tela (rota `recursos`, o Painel de recursos; com `modo: "analise"`,
 * a rota `analisar-recursos`, src/app/telas.tsx): o conteúdo React, o estado e
 * `render()` a cada abertura (carrega a área atual do app e relê as
 * comemorações).
 */
export function criarRecursos({
  modo = "painel",
  supabase = getSupabaseClient(),
  toast,
  comemoracoesLigadas = () => false,
  areaAtual = () => obterDadosDoMonitoramento().areaAtual,
  baixar,
  baixarArquivo,
  abrirUrl,
  imprimir,
  novoId,
}: OpcoesDoEstadoDosRecursos & {
  modo?: ModoDosRecursos;
  comemoracoesLigadas?: () => boolean;
  areaAtual?: () => unknown;
} = {}) {
  const estado = criarEstadoDosRecursos({
    supabase,
    ...(toast ? { toast } : {}),
    baixar,
    baixarArquivo,
    abrirUrl,
    imprimir,
    novoId,
  });
  return {
    estado,
    nome:
      modo === "analise"
        ? "a tela de análise dos recursos"
        : "o painel de recursos",
    conteudo: <TelaDeRecursos estado={estado} modo={modo} />,
    render() {
      estado.definirComemoracoes(comemoracoesLigadas());
      return estado.carregar(String(areaAtual() ?? "").trim());
    },
  };
}

/** Analisar recursos (view `analisar-recursos`): a operação. */
export function criarAnaliseDeRecursos(
  opcoes: Omit<NonNullable<Parameters<typeof criarRecursos>[0]>, "modo"> = {},
) {
  return criarRecursos({ ...opcoes, modo: "analise" });
}
