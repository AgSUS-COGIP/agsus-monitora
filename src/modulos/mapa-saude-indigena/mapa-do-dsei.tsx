import type {
  PropsDoMapaDoDsei,
  RegistroDoDsei,
  TerraDoMapa,
  LinhaDaTerra,
} from "../../lib/mapas/mapa-saude-indigena/tipos.ts";
import { terrasDoMapa } from "../../lib/mapas/mapa-saude-indigena/dados-do-mapa.ts";
import type { MapaDoPainel } from "./tipos-do-painel.ts";
import type {
  CamadaDoMapa,
  PosicaoDoLeaflet,
  LimitesDoLeaflet,
} from "./tipos-do-leaflet.ts";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  agruparPorProximidadeNaTela,
  posicoesSpiderfy,
} from "../../lib/mapas/mapa-render.ts";
import { formatarNumero } from "../../lib/mapas/mapa-saude-indigena/chaves.ts";
import {
  CORES_DO_MAPA,
  ESTILO_DA_LINHA_DE_VINCULO,
  TEXTO_DA_LINHA_DE_VINCULO,
} from "../../lib/mapas/mapa-saude-indigena/formas.ts";
import {
  classificarRegistros,
  dicaDoRegistro,
  limitesDoDsei,
  linhaDaTerra,
  pontosDoDistrito,
  popupDaSede,
  popupDoRegistro,
  registroDaSede,
  registrosDoDsei,
  registrosExternos,
  textoDosVinculosExternos,
  tiposDoTerritorio,
  visiveis,
  buscarNaLista,
} from "../../lib/mapas/mapa-saude-indigena/mapa-do-dsei.ts";
import { chaveDaUnidade } from "../../lib/mapas/mapa-saude-indigena/territorio-na-tela.ts";
import { EstadoVazio, classes } from "../../ui/index.ts";
import { MinimapaDoDsei } from "./minimapa.tsx";
import { Forma, LegendaDoDsei } from "./legenda.tsx";
import {
  DURACAO_DA_VOLTA_AO_BRASIL,
  adicionarFundo,
  conteudoEmElemento,
  criarMapa,
  desenharContornos,
  enquadrarNoBrasil,
  iconeDoRegistro,
  ligarDicaEPopup,
  observarTamanho,
  podeVoar,
  prefereMenosMovimento,
  remedir,
} from "./leaflet.ts";
import { FaixaDosControles } from "./painel-do-mapa.tsx";
import { usarUltimo } from "./usar-ultimo.ts";

const OPCOES_DO_ENQUADRAMENTO = Object.freeze({
  padding: [34, 34],
  maxZoom: 9,
});

/*
  O território de um DSEI: o mapa à esquerda, à direita as unidades (com os
  filtros por tipo) e as Terras Indígenas e povos. Monta uma vez por DSEI
  (`key` no pai): trocar de distrito começa sem tipo escondido. "Voltar ao
  Brasil", no topo e fixo no canto do mapa, pede a saída ao pai (o Esc faz o
  mesmo; volta-ao-brasil.ts).

  A chegada voa: o mapa nasce no Brasil (onde a pessoa estava) e desce até o
  território em DURACAO_DA_VOLTA_AO_BRASIL, a mesma duração da volta. Enquanto
  voa, as unidades ficam na coordenada verdadeira, sem leque (o leque é
  calculado em pixels do zoom de partida e abriria em linhas enormes); ao
  pousar, redesenha com o leque do zoom final. Se a abrangência oficial chega
  no meio do voo, o voo segue até ela. Com menos movimento, nasce já no
  território.
*/
export function MapaDoDsei({
  L,
  idDoMapa,
  dsei,
  telaCheia,
  acoes,
  aoVoltarAoBrasil,
  aoEscolherUnidade,
  detalhesDasUnidades,
}: PropsDoMapaDoDsei) {
  const refDoMapa = useRef<HTMLDivElement | null>(null);
  const [mapa, definirMapa] = useState<MapaDoPainel | null>(null);
  const camada = useRef<CamadaDoMapa | null>(null);
  const escopo = useRef<"territorio" | "completo">("territorio");
  // O voo de chegada: `emVoo` redesenha (sem leque / com leque); o ref é a leitura dos ouvintes.
  const [emVoo, definirEmVoo] = useState(false);
  const voando = useRef(false);
  const pararVoo = useRef<((pousou: boolean) => void) | null>(null);
  const [comExternos, definirComExternos] = useState(false);
  const [ocultos, definirOcultos] = useState(() => new Set<string>());
  const [terras, definirTerras] = useState<TerraDoMapa[]>([]);
  const idDoPainel = `${idDoMapa}-painel-lateral`;
  const chamadas = usarUltimo({ aoEscolherUnidade });

  const classificados = useMemo(
    () => classificarRegistros(registrosDoDsei(dsei), dsei),
    [dsei],
  );
  const externos = useMemo(
    () => registrosExternos(classificados),
    [classificados],
  );
  const tipos = useMemo(
    () => tiposDoTerritorio(classificados),
    [classificados],
  );
  const mostrados = useMemo(
    () => visiveis(classificados, ocultos),
    [classificados, ocultos],
  );
  // "Buscar ponto pelo nome" (como no SIGEPSI): recorta só a lista, não o mapa.
  // A busca é do DSEI: trocar de DSEI começa sem termo.
  const [buscaDoDsei, definirBuscaDoDsei] = useState({ k: dsei.k, termo: "" });
  const busca = buscaDoDsei.k === dsei.k ? buscaDoDsei.termo : "";
  const definirBusca = (termo: string) =>
    definirBuscaDoDsei({ k: dsei.k, termo });
  const naLista = useMemo(
    () => buscarNaLista(mostrados, busca),
    [mostrados, busca],
  );
  const limites = useMemo(
    () => limitesDoDsei(dsei, classificados),
    [dsei, classificados],
  );

  const voarAte = (alvo: MapaDoPainel, caixa: LimitesDoLeaflet) => {
    pararVoo.current?.(false);
    voando.current = true;
    definirEmVoo(true);
    let prazo: ReturnType<typeof setTimeout> | undefined;
    const aoPousar = () => terminar(true);
    function terminar(pousou: boolean) {
      clearTimeout(prazo);
      alvo.off("moveend", aoPousar);
      pararVoo.current = null;
      voando.current = false;
      if (pousou) definirEmVoo(false);
    }
    // Se a animação for interrompida sem `moveend`, o prazo solta.
    prazo = setTimeout(aoPousar, DURACAO_DA_VOLTA_AO_BRASIL * 1000 + 400);
    alvo.on("moveend", aoPousar);
    pararVoo.current = terminar;
    alvo.flyToBounds(caixa, {
      ...OPCOES_DO_ENQUADRAMENTO,
      duration: DURACAO_DA_VOLTA_AO_BRASIL,
    });
  };

  const enquadrar = (
    alvo: MapaDoPainel | null,
    qual: "territorio" | "completo",
    { animar = false, voar = false } = {},
  ) => {
    if (!L || !alvo) return;
    const pontos = limites[qual]?.length ? limites[qual] : limites.territorio;
    const primeiro = pontos[0];
    if (!primeiro) return;
    escopo.current = qual;
    const oficial =
      qual === "territorio" ? alvo.__agsusDseiCoverageBounds : null;
    const caixa =
      oficial?.isValid?.() === true ? oficial : L.latLngBounds(pontos);
    try {
      if (voar) voarAte(alvo, caixa);
      else
        alvo.fitBounds(caixa, { ...OPCOES_DO_ENQUADRAMENTO, animate: animar });
    } catch {
      alvo.setView(primeiro, 7, { animate: false });
    }
  };
  const ultimoEnquadrar = usarUltimo(enquadrar);

  // Cria o mapa do distrito; o `remove` do cleanup desfaz camada, ouvintes e terras.
  useEffect(() => {
    const elemento = refDoMapa.current;
    if (!L || !elemento) return undefined;
    const novo: MapaDoPainel = criarMapa(L, elemento);
    adicionarFundo(L, novo, elemento);
    // Aberto com a página escondida, reenquadra quando ela aparecer.
    const pararDeObservar = observarTamanho(novo, elemento, {
      aoAparecer: () => ultimoEnquadrar.current(novo, escopo.current),
    });
    const base = L.layerGroup().addTo(novo);
    const unidades = L.layerGroup().addTo(novo);
    void desenharContornos(L, base, "detalhe");
    camada.current = unidades;

    /*
      A camada de Terras Indígenas recorta as terras pelas unidades do
      distrito (a Funai deixou de publicar a abrangência) e devolve a lista que
      sobrou; quando a abrangência oficial chega, ela enquadra o território.
    */
    novo.__agsusAoMudarTerras = (lista: unknown) =>
      definirTerras(terrasDoMapa(lista));
    novo.__agsusSetDseiCoverage?.(
      dsei.n,
      pontosDoDistrito(dsei, classificados),
      dsei.ufs || [],
    );
    const aoChegarAbrangencia = (evento?: { bounds?: LimitesDoLeaflet }) => {
      if (escopo.current !== "territorio") return;
      if (evento?.bounds?.isValid?.() !== true) return;
      // No voo de chegada: segue até a abrangência (ou ela entra quando o voo começar).
      if (voando.current) {
        if (pararVoo.current)
          ultimoEnquadrar.current(novo, "territorio", { voar: true });
        return;
      }
      try {
        novo.fitBounds(evento.bounds, {
          ...OPCOES_DO_ENQUADRAMENTO,
          animate: false,
        });
      } catch {
        // mapa sem tamanho
      }
    };
    novo.on("agsus:dsei-coverage-ready", aoChegarAbrangencia);

    const voarAoAbrir = podeVoar(novo);
    voando.current = voarAoAbrir;
    definirEmVoo(voarAoAbrir);
    if (voarAoAbrir) enquadrarNoBrasil(L, novo);
    else ultimoEnquadrar.current(novo, "territorio");
    /*
      A troca para o mapa do DSEI muda a largura: o `fitBounds` feito antes
      do layout calcula o zoom com a medida antiga. Remede e reenquadra (ou
      parte no voo) depois. Sem quadro (aba em segundo plano), o prazo
      enquadra sem voar.
    */
    let abriu = false;
    const abrir = (voar: boolean) => {
      abriu = true;
      remedir(novo);
      if (!voar && voando.current && !pararVoo.current) {
        voando.current = false;
        definirEmVoo(false);
      }
      ultimoEnquadrar.current(novo, escopo.current, { voar });
    };
    const quadro = requestAnimationFrame(() => {
      if (!abriu) abrir(voarAoAbrir);
    });
    const espera = setTimeout(() => {
      if (!abriu) abrir(false);
      else if (!voando.current) {
        remedir(novo);
        ultimoEnquadrar.current(novo, escopo.current);
      }
    }, 80);
    definirMapa(novo);
    return () => {
      cancelAnimationFrame(quadro);
      clearTimeout(espera);
      pararVoo.current?.(false);
      pararDeObservar();
      novo.off("agsus:dsei-coverage-ready", aoChegarAbrangencia);
      novo.__agsusAoMudarTerras = null;
      novo.__agsusSetDseiCoverage?.("");
      novo.remove();
      camada.current = null;
      definirMapa(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- um mapa por DSEI: o pai troca a `key` quando o distrito muda.
  }, [L]);

  /*
    As unidades. Pontos que caem a menos de 14 px na tela abrem em leque, com
    uma linha até a coordenada verdadeira (que nunca muda); a sede (estrela)
    volta a cada redesenho, acima de tudo; as linhas de vínculo saem dela.
    Reagrupa a cada zoom, porque a proximidade é em pixels.
  */
  useEffect(() => {
    if (!L || !mapa || !camada.current) return undefined;
    const unidades = camada.current;
    const sede = registroDaSede(dsei);
    const marcadorDe = (
      registro: RegistroDoDsei,
      posicao?: PosicaoDoLeaflet,
    ) => {
      const marcador = L.marker(posicao || [registro.lat, registro.lon], {
        icon: iconeDoRegistro(L, document, registro),
        keyboard: true,
        title: registro.name,
        ...(registro.type?.key === "sede" ? { zIndexOffset: 400 } : {}),
      });
      return ligarDicaEPopup(marcador, document, {
        dica:
          registro.type?.key === "sede" ? null : dicaDoRegistro(registro, dsei),
        popup:
          registro.type?.key === "sede"
            ? popupDaSede(dsei)
            : popupDoRegistro(registro),
      });
    };
    const desenhar = () => {
      unidades.clearLayers();
      if (sede) unidades.addLayer(marcadorDe(sede));
      if (sede) {
        for (const r of visiveis(externos, ocultos)) {
          unidades.addLayer(
            L.polyline(
              [
                [sede.lat, sede.lon],
                [r.lat, r.lon],
              ],
              { ...ESTILO_DA_LINHA_DE_VINCULO },
            ).bindTooltip(
              conteudoEmElemento(document, {
                linhas: [TEXTO_DA_LINHA_DE_VINCULO],
              }),
              { sticky: true },
            ),
          );
        }
      }
      // No voo de chegada, cada unidade na coordenada verdadeira (o leque vem ao pousar).
      if (emVoo) {
        for (const registro of mostrados)
          unidades.addLayer(marcadorDe(registro));
        return;
      }
      agruparPorProximidadeNaTela(mostrados, (r: RegistroDoDsei) =>
        mapa.latLngToLayerPoint([r.lat, r.lon]),
      ).forEach((grupo) => {
        if (grupo.registros.length === 1) {
          const registro = grupo.registros[0];
          if (registro) unidades.addLayer(marcadorDe(registro));
          return;
        }
        const centro = mapa.latLngToLayerPoint([grupo.lat, grupo.lon]);
        posicoesSpiderfy(grupo.registros.length).forEach((pos, i) => {
          const registro = grupo.registros[i];
          if (!registro) return;
          const destino = mapa.layerPointToLatLng(
            centro.add(L.point(pos.x, pos.y)),
          );
          unidades.addLayer(
            L.polyline([[grupo.lat, grupo.lon], destino], {
              color: CORES_DO_MAPA.traco,
              weight: 1.1,
              opacity: 0.55,
              interactive: false,
            }),
          );
          unidades.addLayer(marcadorDe(registro, destino));
        });
      });
    };
    desenhar();
    mapa.on("zoomend", desenhar);
    return () => {
      mapa.off("zoomend", desenhar);
    };
  }, [L, mapa, dsei, mostrados, externos, ocultos, emVoo]);

  // Tela cheia muda o tamanho: remede.
  useEffect(() => {
    if (!mapa) return undefined;
    const quadro = requestAnimationFrame(() => remedir(mapa));
    return () => cancelAnimationFrame(quadro);
  }, [mapa, telaCheia]);

  const alternarExternos = () => {
    const proximo = !comExternos;
    definirComExternos(proximo);
    enquadrar(mapa, proximo ? "completo" : "territorio", {
      animar: !prefereMenosMovimento(),
    });
  };

  const alternarTipo = (chave: string) =>
    definirOcultos((atual) => {
      const novo = new Set(atual);
      if (novo.has(chave)) novo.delete(chave);
      else novo.add(chave);
      return novo;
    });

  const irParaUnidade = (registro: RegistroDoDsei) => {
    if (mapa) {
      const zoom = Math.max(mapa.getZoom(), 11);
      if (prefereMenosMovimento())
        mapa.setView([registro.lat, registro.lon], zoom, { animate: false });
      else mapa.flyTo([registro.lat, registro.lon], zoom, { duration: 0.45 });
    }
    chamadas.current.aoEscolherUnidade?.(registro);
  };

  const irParaTerra = (terra: LinhaDaTerra) => {
    if (!terra.caixa) return;
    mapa?.__agsusEnquadrarTerra?.(terra.nome, terra.caixa);
  };

  const linhasDasTerras = terras.map(linhaDaTerra);
  const tituloId = `${idDoMapa}-titulo`;

  return (
    <section
      className="ui-card mapa-si-painel mapa-si-painel--dsei"
      aria-labelledby={tituloId}
    >
      <header className="mapa-si-painel__topo">
        <div className="mapa-si-painel__titulos">
          <button
            type="button"
            className="btn small mapa-si-voltar"
            data-tour="visao-geral-mapa-voltar-ao-brasil"
            title="Voltar ao mapa do Brasil (Esc)"
            aria-keyshortcuts="Escape"
            onClick={() => aoVoltarAoBrasil?.()}
          >
            <span aria-hidden="true">←</span> Voltar ao Brasil
          </button>
          <h2 className="ui-titulo" id={tituloId}>
            Mapa do DSEI {dsei.n}
          </h2>
        </div>
        <div
          className="mapa-si-painel__acoes"
          role="group"
          aria-label="Controles do mapa"
        >
          {externos.length ? (
            <>
              <span className="mapa-si-chip-externo">
                {textoDosVinculosExternos(externos.length)}
              </span>
              <button
                type="button"
                className="btn small"
                aria-pressed={comExternos}
                onClick={alternarExternos}
              >
                {comExternos
                  ? "Voltar ao território"
                  : "Mostrar vínculos externos"}
              </button>
            </>
          ) : null}
          {acoes}
        </div>
      </header>
      <div className="mapa-si-painel__corpo">
        <div className="mapa-si-moldura">
          {L ? <FaixaDosControles /> : null}
          {L ? (
            <div
              ref={refDoMapa}
              id={idDoMapa}
              className="mapa-si-mapa"
              role="img"
              aria-label={`Mapa dos polos e unidades do DSEI ${dsei.n}`}
            />
          ) : null}
          {L ? <MinimapaDoDsei dsei={dsei} /> : null}
          {L ? (
            <button
              type="button"
              className="btn small mapa-si-voltar-no-mapa"
              title="Voltar ao mapa do Brasil (Esc)"
              aria-keyshortcuts="Escape"
              onClick={() => aoVoltarAoBrasil?.()}
            >
              <span aria-hidden="true">←</span> Voltar ao Brasil{" "}
              <kbd aria-hidden="true">Esc</kbd>
            </button>
          ) : null}
          {L ? null : (
            <EstadoVazio className="ui-vazio mapa-si-sem-mapa">
              Mapa indisponível sem conexão: o fundo geográfico precisa de
              internet.
            </EstadoVazio>
          )}
        </div>
        <aside
          className="mapa-si-lista"
          id={idDoPainel}
          aria-label={`Polos e unidades do DSEI ${dsei.n}`}
        >
          <>
            <div className="mapa-si-lista__topo">
              <span>Polos e unidades</span>
              <b>{formatarNumero(naLista.length)}</b>
            </div>
            {tipos.length > 1 ? (
              <div
                className="mapa-si-filtros"
                role="group"
                aria-label="Filtrar as unidades por tipo"
              >
                {tipos.map(({ tipo, quantidade }) => (
                  <button
                    key={tipo.key}
                    type="button"
                    aria-pressed={!ocultos.has(tipo.key)}
                    onClick={() => alternarTipo(tipo.key)}
                  >
                    <Forma tipo={tipo.key} tamanho={12} />
                    {tipo.label} <b>{formatarNumero(quantidade)}</b>
                  </button>
                ))}
              </div>
            ) : null}
            {mostrados.length > 1 ? (
              <input
                type="search"
                className="mapa-si-lista__busca"
                placeholder="Buscar ponto pelo nome ou município"
                aria-label={`Buscar polo ou unidade do DSEI ${dsei.n}`}
                value={busca}
                onChange={(evento) => definirBusca(evento.target.value)}
              />
            ) : null}
            {naLista.length ? (
              <ul className="mapa-si-lista__itens">
                {naLista.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      className="mapa-si-unidade"
                      aria-label={`Localizar ${r.name} no mapa`}
                      onClick={() => irParaUnidade(r)}
                    >
                      <Forma tipo={r.type.key} tamanho={16} />
                      <span className="mapa-si-unidade__corpo">
                        <strong title={r.name}>{r.name}</strong>
                        <small>
                          {r.city || "Localidade não informada"}
                          {r.ufAdministrativa ? ` · ${r.ufAdministrativa}` : ""}
                          {r.vinculo === "externo" ? (
                            <b className="mapa-si-unidade__externo">
                              {" "}
                              · fora da área
                            </b>
                          ) : null}
                        </small>
                        {detalhesDasUnidades?.get(chaveDaUnidade(r)) ? (
                          <small className="mapa-si-unidade__acesso">
                            {detalhesDasUnidades.get(chaveDaUnidade(r))}
                          </small>
                        ) : null}
                      </span>
                      <span className="mapa-si-unidade__tipo">
                        {r.type.label}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <EstadoVazio>
                {busca.trim() && mostrados.length
                  ? "Nenhum ponto com esse nome."
                  : ocultos.size
                    ? "Nada a mostrar com estes filtros."
                    : "Nenhuma unidade georreferenciada."}
              </EstadoVazio>
            )}
            <div className="mapa-si-lista__topo">
              <span>Terras Indígenas e povos</span>
              <b>{formatarNumero(linhasDasTerras.length)}</b>
            </div>
            {linhasDasTerras.length ? (
              <ul className="mapa-si-lista__itens">
                {linhasDasTerras.map((t, i) => (
                  <li key={`${t.nome}|${i}`}>
                    <button
                      type="button"
                      className="mapa-si-terra"
                      aria-label={`Localizar a Terra Indígena ${t.nome} no mapa`}
                      disabled={!t.caixa}
                      onClick={() => irParaTerra(t)}
                    >
                      <strong>{t.nome}</strong>
                      <span
                        className={classes(
                          "mapa-si-terra__povos",
                          !t.povoDeclarado && "mapa-si-terra__povos--ausente",
                        )}
                      >
                        {t.povos}
                      </span>
                      {t.detalhe ? <small>{t.detalhe}</small> : null}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <EstadoVazio>Nenhuma Terra Indígena no recorte.</EstadoVazio>
            )}
          </>
        </aside>
      </div>
      <LegendaDoDsei mapa={mapa} />
    </section>
  );
}
