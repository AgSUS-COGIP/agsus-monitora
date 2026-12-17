import { erroParaATela } from "../../lib/base/erro-na-tela.ts";
import { rotuloDaCopia } from "../../lib/carga/rotulo-da-copia.ts";
import type {
  EstadoDasEntrevistas,
  SnapshotDasEntrevistas,
  FiltrosDoPainel,
  CampoDoFiltro,
  OpcoesDaTelaDeEntrevistas,
} from "./tipos-do-painel.ts";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { usarPedidoDeFiltro } from "../../app/pedido-de-filtro.ts";
import { filtrosDeEntrevistas } from "../../lib/aya/filtro-da-aya.ts";
import { usarTemaEscuro } from "../../app/tema.ts";
import { obterDadosDoMonitoramento } from "../../componentes/dados-do-monitoramento.ts";
import { usarAreaAtual } from "../../componentes/usar-area-atual.ts";
import {
  calcularIndicadores,
  FILTROS_VAZIOS,
  filtrarAprovadosSemEntrevista,
  filtrarEntrevistas,
  opcoesDosFiltros,
  pendenciasDasEntrevistas,
  textoDasFontesDoPainel,
} from "../../lib/entrevistas/entrevistas-do-painel.ts";
import { textoDaAtualizacao } from "../../lib/conferencias/texto-da-conferencia.ts";
import { getSupabaseClient } from "../../lib/sessao/supabaseClient";
import { Aviso, Tela, usarNavegacaoDaLista } from "../../ui/index.ts";
import { hojeEmBrasilia } from "../../lib/entrevistas/fila-de-conducao.ts";
import {
  editalDoRecorte,
  gruposEmpatados,
  mapaDeEmpates,
} from "../../lib/entrevistas/painel-de-entrevistas.ts";
import { irParaTela } from "../../app/ir-para-tela.ts";
import { AgendaDosProximosDias, AvisoDeEmpates } from "./agenda-e-empates.tsx";
import { criarEstadoDasEntrevistas, MENSAGEM_SEM_ACESSO } from "./estado.ts";
import { GavetaDaEntrevista, GavetaDosSemEntrevista } from "./gaveta.tsx";
import {
  Filtros,
  filtrosAtivos,
  Graficos,
  Indicadores,
  Recorte,
  Topo,
} from "./paineis.tsx";
import {
  MENSAGEM_SEM_ENTREVISTAS,
  pelaBusca,
  TabelaDeEntrevistas,
} from "./tabela.tsx";
import { SeloDeAvisos } from "../conferencias/avisos-de-conferencia.tsx";
import "./entrevistas.css";

/*
  O PAINEL DE ENTREVISTAS (view `entrevistas`, "acompanhar"; gestão e
  coordenação), um módulo do app: monta direto na
  `<section id="page-entrevistas">` do index.html, como Recursos. A navegação
  é dona da classe `.active` da seção e chama `render()` do controlador ao
  navegar (a rota, src/app/telas.tsx).

  Fazer é em outra entrada do menu: "Conduzir entrevistas" (view
  `conduzir-entrevistas`, conduzir.tsx) — a fila do dia, a ficha de notas, o
  Preparar (configuração e convocação do edital) e os roteiros. O painel
  só lê, como o Painel das análises ao lado da Avaliação documental.

  O que mostra: os dados da planilha de entrevistas, carregada no banco pela
  sincronização (`sincronizar_entrevistas`), e os das entrevistas conduzidas
  no sistema (a mesma TB_ENTREVISTA); a última carga, os filtros, os KPIs, a
  agenda dos próximos dias (com um edital), os gráficos, as pendências
  (aprovados sem entrevista, sem análise, sem edital, nota divergente, sem
  comparecimento, sem nota e sem parecer), os empatados na nota da entrevista (o desempate é
  na Classificação), a tabela, a exportação e a gaveta com o caminho do
  candidato. O edital de treinamento fica fora (o cache do painel não o lê).

  - Área: a área atual do app (menu lateral → dados-do-monitoramento.ts). Cada
    abertura carrega a área de agora; trocar de área com a tela aberta
    recarrega (filtros, busca e gaveta recomeçam).
  - Sessão: o cliente Supabase único do app. Tema: o do app
    (`html[data-theme="dark"]`); os gráficos acompanham. Tela cheia: a do app.
  - Aviso (toast): o do app (`window.monitoraToast`, passado por src/main.ts).
  - Comemorações: o liga/desliga do app, relido a cada abertura (marco "vaga
    pronta", marcos.ts).

  Sem tela de carregamento: antes da primeira carga, os KPIs, os gráficos, as
  pendências e a tabela são o skeleton deles; falha na primeira carga vira
  um aviso com "Tentar novamente". Sem permissão no banco (42501), "Sem
  acesso às Entrevistas".

  Links antigos para as visões "Conduzir entrevistas" e "Roteiros" desta
  tela vão para a tela nova (src/lib/navegacao/navegacao.ts, `destinoDaTela`).
*/

const NUMEROS_ZERADOS = calcularIndicadores([]);

function textoDoStatus(e: SnapshotDasEntrevistas) {
  if (e.semSessao) return "Sessão não localizada";
  if (e.semAcesso) return "Sem acesso";
  if (e.erroAoCarregar && !e.carregado) return "Sem dados";
  if (!e.carregado) return "Carregando dados…";
  if (e.atualizando) return "Atualizando…";
  if (e.copiaDe) return rotuloDaCopia(e.copiaDe);
  return (
    (e.dados && textoDasFontesDoPainel(e.dados)) ||
    textoDaAtualizacao({ em: e.carregadoEm })
  );
}

/*
  A tela de uma área. Monta de novo quando a área muda (`key`): filtros e a
  busca da tabela recomeçam, como recomeçavam no antigo quadro.
*/
function TelaDaArea({
  estado,
  e,
}: {
  estado: EstadoDasEntrevistas;
  e: SnapshotDasEntrevistas;
}) {
  const [filtros, setFiltros] = useState<FiltrosDoPainel>(FILTROS_VAZIOS);
  const [buscaDaTabela, setBuscaDaTabela] = useState("");
  const escuro = usarTemaEscuro();
  const { carregado, dados, area } = e;

  const entrevistas = useMemo(() => dados?.entrevistas || [], [dados]);
  const criterios = dados?.criterios || [];
  const aprovados = useMemo(() => dados?.aprovadosSemEntrevista || [], [dados]);
  const filtradas = useMemo(
    () => filtrarEntrevistas(entrevistas, filtros),
    [entrevistas, filtros],
  );
  const aprovadosFiltrados = useMemo(
    () => filtrarAprovadosSemEntrevista(aprovados, filtros),
    [aprovados, filtros],
  );
  const opcoes = useMemo(() => opcoesDosFiltros(entrevistas), [entrevistas]);
  const indicadores = useMemo(
    () =>
      carregado
        ? calcularIndicadores(filtradas, aprovadosFiltrados)
        : NUMEROS_ZERADOS,
    [carregado, filtradas, aprovadosFiltrados],
  );
  const pendencias = useMemo(
    () => pendenciasDasEntrevistas(filtradas, aprovadosFiltrados),
    [filtradas, aprovadosFiltrados],
  );
  const grupos = useMemo(() => gruposEmpatados(filtradas), [filtradas]);
  const empates = useMemo(() => mapaDeEmpates(grupos), [grupos]);
  const doRecorte = useMemo(
    () => editalDoRecorte(filtradas, filtros.edital),
    [filtradas, filtros.edital],
  );
  const editalId = doRecorte?.editalId || "";
  const ativos = filtrosAtivos(filtros, opcoes);
  const aberta = e.gaveta ? entrevistas.find((x) => x.id === e.gaveta) : null;
  // Anterior/Próximo da gaveta: a tabela como está na tela (filtros e busca).
  const naTabela = useMemo(
    () => pelaBusca(filtradas, buscaDaTabela),
    [filtradas, buscaDaTabela],
  );
  const navegacao = usarNavegacaoDaLista(
    naTabela,
    e.gaveta,
    (entrevista) => entrevista.id,
    (entrevista) => estado.abrirGaveta(entrevista.id),
  );
  const vazio = carregado && !entrevistas.length;
  const bloqueado = e.semAcesso || e.semSessao;

  /* A agenda dos próximos dias é a do edital do recorte. */
  useEffect(() => {
    if (carregado) void estado.carregarAgenda(editalId);
  }, [estado, carregado, editalId]);
  const agenda = e.agenda?.editalId === editalId ? e.agenda.itens : null;
  const erroDaAgenda = e.agenda?.editalId === editalId ? e.agenda.erro : "";

  // KPI, pendência e fatia de gráfico: clicar de novo tira o filtro.
  const alternarFiltro = (campo: CampoDoFiltro, valor: string) =>
    setFiltros((atuais) => ({
      ...atuais,
      [campo]: atuais[campo] === valor ? "" : valor,
    }));
  const trocarFiltro = (campo: CampoDoFiltro, valor: string) =>
    setFiltros((atuais) => ({ ...atuais, [campo]: valor }));
  const recarregar = () => void estado.carregar(area);
  // "Abrir" numa resposta com número da Aya ou num caso de aviso de
  // conferência: o painel já recortado (e a entrevista do caso aberta).
  usarPedidoDeFiltro("entrevistas", carregado, (pedido) => {
    setFiltros((atuais) => filtrosDeEntrevistas(atuais, pedido, opcoes));
    if (
      pedido?.entrevista &&
      entrevistas.some((x) => x.id === pedido.entrevista)
    )
      estado.abrirGaveta(pedido.entrevista);
  });

  /* Outra tela, já no edital do recorte (ou no `id` pedido). */
  const irCom = (view: string, id = editalId) =>
    irParaTela({
      view,
      ...(id ? { edital: { id, titulo: doRecorte?.edital || "" } } : {}),
    });

  return (
    <Tela className="entrevistas-tela" tour="entrevistas-tela">
      <Topo
        status={textoDoStatus(e)}
        aoAtualizar={recarregar}
        atualizarDesativado={!area || e.atualizando || e.semSessao}
        exportacao={{
          excel: () => estado.exportar("excel", filtradas),
          pdf: () => estado.exportar("pdf", filtradas),
          desativado: !carregado || !filtradas.length,
        }}
      >
        <SeloDeAvisos modulo="entrevistas" />
      </Topo>

      {e.semSessao ? (
        <Aviso tom="warning" papel="alert">
          {e.erroAoCarregar}
        </Aviso>
      ) : null}
      {e.semAcesso ? (
        <Aviso tom="warning" papel="alert" className="entrevistas-sem-acesso">
          <strong>{MENSAGEM_SEM_ACESSO}</strong>
          <span>
            {e.erroAoCarregar} Peça a liberação do módulo Entrevistas a quem
            administra os acessos da sua coordenação.
          </span>
        </Aviso>
      ) : null}

      {bloqueado ? null : (
        <>
          {e.erroAoCarregar && !carregado ? (
            <Aviso tom="danger" papel="alert">
              Não foi possível carregar as entrevistas:{" "}
              {erroParaATela(e.erroAoCarregar)}{" "}
              <button
                type="button"
                className="btn secondary small"
                onClick={recarregar}
              >
                Tentar novamente
              </button>
            </Aviso>
          ) : null}
          {vazio ? (
            <Aviso tom="info" papel="status">
              {MENSAGEM_SEM_ENTREVISTAS}
            </Aviso>
          ) : null}
          <Filtros
            filtros={filtros}
            opcoes={opcoes}
            carregado={carregado && !vazio}
            aoMudar={trocarFiltro}
            aoLimpar={() => setFiltros(FILTROS_VAZIOS)}
          />
          <Indicadores
            indicadores={indicadores}
            carregado={carregado}
            filtros={filtros}
            aoFiltrar={alternarFiltro}
            aoAbrirSemEntrevista={estado.abrirSemEntrevista}
          />
          <Recorte ativos={ativos} />
          {editalId ? (
            <AgendaDosProximosDias
              itens={agenda}
              erro={erroDaAgenda}
              aoTentarDeNovo={() => void estado.carregarAgenda(editalId)}
              hoje={hojeEmBrasilia()}
              aoConduzir={() => irCom("conduzir-entrevistas")}
              aoAbrirAgenda={() => irCom("classificacao")}
            />
          ) : null}
          <Graficos
            entrevistas={filtradas}
            criterios={criterios}
            pendencias={pendencias}
            carregado={carregado}
            filtros={filtros}
            aoFiltrar={alternarFiltro}
            aoAbrirSemEntrevista={estado.abrirSemEntrevista}
            escuro={escuro}
          />
          <AvisoDeEmpates
            grupos={grupos}
            aoAbrirClassificacao={(id) => irCom("classificacao", id || "")}
          />
          <TabelaDeEntrevistas
            entrevistas={filtradas}
            total={entrevistas.length}
            carregado={carregado}
            empates={empates}
            aoAbrir={estado.abrirGaveta}
            busca={buscaDaTabela}
            aoBuscar={setBuscaDaTabela}
          />
        </>
      )}

      {aberta ? (
        <GavetaDaEntrevista
          entrevista={aberta}
          aoFechar={estado.fecharGaveta}
          navegacao={navegacao}
        />
      ) : null}
      {e.semEntrevistaAberta ? (
        <GavetaDosSemEntrevista
          aprovados={aprovadosFiltrados}
          aoFechar={estado.fecharSemEntrevista}
        />
      ) : null}
    </Tela>
  );
}

export function TelaDeEntrevistas({
  estado,
}: {
  estado: EstadoDasEntrevistas;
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

  return <TelaDaArea key={e.area || "sem-area"} estado={estado} e={e} />;
}

/**
 * Cria a tela (rota `entrevistas`, src/app/telas.tsx): o conteúdo React e o
 * controlador: `render()` a cada abertura (carrega a área atual do app e relê
 * as comemorações) e o estado.
 */
export function criarEntrevistas({
  supabase = getSupabaseClient(),
  toast,
  comemoracoesLigadas = () => false,
  areaAtual = () => obterDadosDoMonitoramento().areaAtual,
  baixar,
  armazenamento,
}: OpcoesDaTelaDeEntrevistas = {}) {
  const estado = criarEstadoDasEntrevistas({
    supabase,
    toast,
    baixar,
    armazenamento,
  });
  return {
    estado,
    nome: "o painel de entrevistas",
    conteudo: <TelaDeEntrevistas estado={estado} />,
    render() {
      estado.definirComemoracoes(comemoracoesLigadas());
      const area = String(areaAtual() ?? "").trim();
      return estado.carregar(area);
    },
  };
}
