import {
  BRASIL_BOUNDS,
  NAVEGACAO_BOUNDS,
} from "../../lib/mapas/brasil-bounds.ts";
import {
  FOLGA_DO_BRASIL,
  zoomQueCabe,
} from "../../lib/mapas/enquadramento-do-brasil.ts";

/*
  A GUARDA DO MAPA

  O que todo mapa da Visão geral tem, aplicado por `criarMapa` (leaflet.ts)
  no mapa que acabou de nascer — sem envolver `L.map` nem `L.tileLayer` no
  namespace do Leaflet, como fazia o antigo `map-guard.ts`:

    - `opcoesDoMapa`: limites da América do Sul, sem cópias do mundo, zoom em
      quartos, roda e teclado, de ZOOM_MINIMO (escala nacional) a ZOOM_MAXIMO;
    - `OPCOES_DOS_AZULEJOS`: o fundo de azulejos sem cópias laterais e sem
      recorte por `bounds` (ver a nota em `OPCOES_DOS_AZULEJOS`);
    - `protegerMapa`: enquadramentos presos aos limites, zoom mínimo que
      acompanha a moldura, régua, teclado (+, −, 0), nome acessível e o
      tamanho medido só quando o contêiner tem medida (abaixo).

  O MAPA ESCONDIDO. As telas visitadas ficam montadas e escondidas
  (src/app/telas.tsx): o contêiner do mapa fica com largura 0, e o `resize`
  da janela faz o Leaflet guardar essa medida. Com medida 0 ele não sabe
  enquadrar: no `fitBounds` a moldura menos a folga dá negativo, e no
  `flyTo`/`flyToBounds` ele divide pela largura. O ponto sai "Invalid LatLng
  object: (NaN, NaN)" (o único erro real gravado em TL_ERRO_APLICACAO de 23
  a 26/11/2026; conferido com o Leaflet 1.9.4). Por isso: `trackResize:
  false` (o `resize` da janela não remede o mapa escondido); um `ResizeObserver` remede
  só com medida real, e uma vez ao voltar a aparecer; e, sem medida, os
  enquadramentos só guardam o centro, sem animação nem conta de zoom. Quem
  enquadra de novo ao aparecer é o componente (`observarTamanho`, leaflet.ts).

  O Leaflet vem do CDN como `window.L`, sem tipos instalados: este arquivo
  declara só o que usa dele (os limites, o ponto, a régua e o mapa).
*/

/** `L.latLng`: um ponto. */
interface PontoDoLeaflet {
  lat: number;
  lng: number;
}

/** `L.latLngBounds`: uma caixa de limites. */
interface LimitesDoLeaflet {
  getSouth(): number;
  getWest(): number;
  getNorth(): number;
  getEast(): number;
}

/** A folga do enquadramento: `[x, y]` ou um ponto do Leaflet. */
type FolgaDoEnquadramento =
  unknown[] | { x?: unknown; y?: unknown } | null | undefined;

/** As opções de `fitBounds`/`flyToBounds`/`flyTo`/`setView`/`panTo`. */
interface OpcoesDoEnquadramento {
  maxZoom?: number;
  padding?: FolgaDoEnquadramento;
  [opcao: string]: unknown;
}

type Ouvinte = () => void;

/** Um interruptor de interação (`scrollWheelZoom`, `keyboard`…). */
type InteracaoDoMapa = { enable?: () => unknown } | undefined;

/** O mapa do Leaflet, no que o guarda usa, com as marcas que ele grava. */
interface MapaDaGuarda {
  options?: { enquadramentoProprio?: unknown; maxZoom?: unknown };
  setMaxBounds(limites: LimitesDoLeaflet): unknown;
  fitBounds(limites: unknown, opcoes?: OpcoesDoEnquadramento): unknown;
  flyToBounds?: (limites: unknown, opcoes?: OpcoesDoEnquadramento) => unknown;
  flyTo?: (
    centro: unknown,
    zoom?: unknown,
    opcoes?: OpcoesDoEnquadramento,
  ) => unknown;
  setView(
    centro: unknown,
    zoom?: unknown,
    opcoes?: OpcoesDoEnquadramento,
  ): unknown;
  panTo?: (centro: unknown, opcoes?: OpcoesDoEnquadramento) => unknown;
  setMinZoom?: (zoom: number) => unknown;
  setMaxZoom?: (zoom: number) => unknown;
  getSize?: () => { x?: number; y?: number } | undefined;
  getZoom?: () => number | undefined;
  getCenter?: () => unknown;
  getMinZoom?: () => number | undefined;
  getMaxZoom?: () => number | undefined;
  getContainer?: () => HTMLElement | undefined;
  eachLayer?: (
    visitar: (camada: { options?: { maxZoom?: unknown } } | undefined) => void,
  ) => unknown;
  invalidateSize(opcoes: { animate: boolean; pan: boolean }): unknown;
  panInsideBounds(
    limites: LimitesDoLeaflet,
    opcoes: { animate: boolean },
  ): unknown;
  whenReady(pronto: Ouvinte): unknown;
  on(eventos: string, ouvinte: Ouvinte): unknown;
  zoomIn(passo: number): unknown;
  zoomOut(passo: number): unknown;
  scrollWheelZoom?: InteracaoDoMapa;
  doubleClickZoom?: InteracaoDoMapa;
  touchZoom?: InteracaoDoMapa;
  boxZoom?: InteracaoDoMapa;
  keyboard?: InteracaoDoMapa;
  /** O Leaflet já tem centro e zoom (`setView` feito). */
  _loaded?: boolean;
  /** Do Leaflet: o centro em que a moldura não passa dos limites, naquele zoom. */
  _limitCenter?(centro: unknown, zoom: unknown, limites: unknown): unknown;
  /** Do Leaflet: há um zoom animado em andamento. */
  _animatingZoom?: boolean;
  __agsusMapGuarded?: boolean;
  __agsusOverviewMode?: boolean;
  __agsusRemovido?: boolean;
  __agsusStabilizeTimer?: number;
  __agsusResizeObserver?: ResizeObserver;
  __agsusObservadorDaMedida?: ResizeObserver;
  __agsusScaleControlAdded?: boolean;
}

/** O namespace `L`, no que a guarda usa. */
interface LeafletDaGuarda {
  latLngBounds: (a: unknown, b?: unknown) => LimitesDoLeaflet;
  latLng: (a: unknown, b?: unknown) => PontoDoLeaflet;
  control?: {
    scale?: (opcoes: {
      position: string;
      imperial: boolean;
      metric: boolean;
      maxWidth: number;
    }) => { addTo(mapa: MapaDaGuarda): unknown };
  };
}

/*
  Os limites vêm do contorno real do país, não de um retângulo estimado.
  Ver `src/lib/mapas/brasil-bounds.ts` para a medição e para o que a diferença custava.
*/
const BRAZIL_VIEW_BOUNDS = BRASIL_BOUNDS;

// Mantém o Brasil como enquadramento inicial, mas permite navegar pelo contexto
// geográfico da América do Sul sem criar cópias laterais do mapa.
const SOUTH_AMERICA_MAX_BOUNDS = NAVEGACAO_BOUNDS;
const HEALTH_MAP_MIN_ZOOM = 4.5;
const HEALTH_MAP_OVERVIEW_MAX_ZOOM = 4.5;

/*
  Faixa do zoom: 4.5 é o afastamento nacional (régua na faixa de 500 km);
  19, a aproximação na faixa de dezenas de metros.
*/
export const ZOOM_MINIMO = HEALTH_MAP_MIN_ZOOM;
export const ZOOM_MAXIMO = 19;

const DEFAULT_MAP_OPTIONS = {
  maxBoundsViscosity: 0.82,
  worldCopyJump: false,
  zoomSnap: 0.25,
  zoomDelta: 0.5,
  wheelPxPerZoomLevel: 72,
  scrollWheelZoom: true,
  doubleClickZoom: true,
  touchZoom: true,
  boxZoom: true,
  keyboard: true,
  keyboardPanDelta: 80,
};

/** As opções de `L.map`: as do componente sobre as da guarda, com os limites e a faixa do zoom. */
export function opcoesDoMapa(
  leaflet: object,
  opcoes: OpcoesDoEnquadramento = {},
): Record<string, unknown> {
  const L = leaflet as LeafletDaGuarda;
  return {
    ...DEFAULT_MAP_OPTIONS,
    ...opcoes,
    maxBounds: toMaxBounds(L),
    maxBoundsViscosity:
      opcoes.maxBoundsViscosity ?? DEFAULT_MAP_OPTIONS.maxBoundsViscosity,
    worldCopyJump: false,
    minZoom: ZOOM_MINIMO,
    maxZoom: ZOOM_MAXIMO,
    // O `resize` da janela remedia também o mapa escondido (medida 0): quem remede é a guarda.
    trackResize: false,
  };
}

/*
  O mapa está sem medida (contêiner escondido)? Pela medida que o próprio
  Leaflet usa (`getSize`). Mapa sem `getSize` (os falsos dos testes) conta
  como medido.
*/
function semMedida(map: MapaDaGuarda): boolean {
  const tamanho = map.getSize?.();
  if (!tamanho) return false;
  return !(Number(tamanho.x) > 0 && Number(tamanho.y) > 0);
}

/*
  No lugar do `resize` da janela: remede o mapa quando o contêiner muda de
  medida, só com medida real. Escondido (0), nada; ao voltar a aparecer,
  remede uma vez.
*/
function remedirComMedidaReal(map: MapaDaGuarda) {
  const container = map.getContainer?.();
  if (!container || typeof ResizeObserver === "undefined") return;
  let medida = "";
  let quadro = 0;
  const observador = new ResizeObserver((entradas) => {
    const caixa = entradas[entradas.length - 1]?.contentRect;
    if (!caixa || !(caixa.width > 0) || !(caixa.height > 0)) {
      medida = "";
      return;
    }
    const nova = `${caixa.width}x${caixa.height}`;
    if (nova === medida) return;
    medida = nova;
    window.cancelAnimationFrame?.(quadro);
    quadro = window.requestAnimationFrame(() => {
      if (map.__agsusRemovido) return;
      try {
        map.invalidateSize({ animate: false, pan: false });
      } catch {
        // mapa já removido
      }
    });
  });
  observador.observe(container);
  map.__agsusObservadorDaMedida = observador;
  map.on("unload", () => {
    window.cancelAnimationFrame?.(quadro);
    observador.disconnect();
  });
}

/*
  O recorte dos azulejos era a origem do vazio dentro do card.

  `bounds: NAVEGACAO_BOUNDS` mandava o Leaflet não pedir azulejo nenhum fora
  da caixa, que tem 57.5° de longitude. Só que o enquadramento do Brasil é
  decidido pela latitude: 39.0° em 480 px dão zoom 3.75, e a esse zoom cabem
  9.57 px por grau. Um card de 1642 px precisa então de 171.6° de longitude —
  114° para os quais, por causa do recorte, não existia azulejo. Medido no
  protótipo: **33% da área do card tinha mapa**; os outros 67% eram o fundo
  cinzento do container.

  `noWrap: true` continua a impedir as cópias laterais do mundo, que é o que
  o recorte defendia de facto. Quem limita a navegação é o `maxBounds` do
  mapa (`opcoesDoMapa`). A camada WMS da Funai não passa por aqui: ela declara
  `updateWhenIdle: false` e `keepBuffer: 3` de propósito.
*/
export const OPCOES_DOS_AZULEJOS = Object.freeze({
  noWrap: true,
  updateWhenIdle: true,
  keepBuffer: 2,
});

/*
  Liga a guarda ao mapa recém-criado (uma vez por mapa). Como o instalador
  antigo, só age com o Leaflet inteiro: um `L` ou um mapa sem a API que ela
  usa (os falsos dos testes dos componentes) ficam como estão.
*/
export function protegerMapa(leaflet: object, mapa: object): boolean {
  const L = leaflet as Partial<LeafletDaGuarda>;
  const m = mapa as Partial<MapaDaGuarda>;
  const completo =
    typeof L.latLng === "function" &&
    typeof L.latLngBounds === "function" &&
    typeof m.setMaxBounds === "function" &&
    typeof m.fitBounds === "function" &&
    typeof m.setView === "function" &&
    typeof m.whenReady === "function" &&
    typeof m.on === "function";
  if (!completo) return false;
  hardenMapInstance(L as LeafletDaGuarda, m as MapaDaGuarda);
  return true;
}

function hardenMapInstance(L: LeafletDaGuarda, map: MapaDaGuarda) {
  if (!map || map.__agsusMapGuarded) return;

  const maxBounds = toMaxBounds(L);
  const viewBounds = toViewBounds(L);
  const originalSetMaxBounds = map.setMaxBounds.bind(map);
  const originalFitBounds = map.fitBounds.bind(map);
  const originalFlyToBounds = map.flyToBounds?.bind(map);
  const originalFlyTo = map.flyTo?.bind(map);
  const originalSetView = map.setView.bind(map);
  const originalPanTo = map.panTo?.bind(map);
  const originalSetMinZoom = map.setMinZoom?.bind(map);

  map.__agsusMapGuarded = true;
  map.__agsusOverviewMode = true;

  /*
    O Brasil inteiro, com folga para as bolhas da borda
    (src/lib/mapas/enquadramento-do-brasil.ts). O zoom mínimo é a escala nacional
    (HEALTH_MAP_MIN_ZOOM) ou, numa moldura baixa, o zoom em quartos em que o
    país cabe com a folga — antes, preso em 4.5, o norte e o sul saíam
    cortados num mapa de 640 px. Recalculado a cada enquadramento do país:
    a moldura que cresce volta a 4.5.
  */
  const folgaDoBrasil = [FOLGA_DO_BRASIL, FOLGA_DO_BRASIL];
  const liberarZoomParaCaber = (
    bounds: unknown,
    padding: FolgaDoEnquadramento,
  ) => {
    const tamanho = map.getSize?.();
    if (!originalSetMinZoom || !tamanho?.x || !tamanho?.y) return;
    const caixa = L.latLngBounds(bounds);
    const folga = Math.max(
      ...(Array.isArray(padding) ? padding : [padding?.x, padding?.y]).map(
        (valor) => Number(valor) || 0,
      ),
    );
    const minimo = Math.min(
      HEALTH_MAP_MIN_ZOOM,
      zoomQueCabe({
        largura: tamanho.x,
        altura: tamanho.y,
        folga,
        limites: [
          [caixa.getSouth(), caixa.getWest()],
          [caixa.getNorth(), caixa.getEast()],
        ],
      }),
    );
    /*
      Moldura que cresce sobe o mínimo, e o Leaflet aproximava animando: ao
      abrir, o mapa encolhia e crescia sozinho. Aqui ele só vai para lá.
    */
    if (map._loaded && map.getCenter && Number(map.getZoom?.()) < minimo)
      originalSetView(map.getCenter(), minimo, { animate: false });
    originalSetMinZoom(minimo);
  };

  /*
    Sem medida, enquadrar daria NaN: só o centro da caixa vai para o mapa,
    sem animação, no zoom atual (ou no mínimo, se o mapa ainda não tem
    vista). O enquadramento de verdade vem quando o mapa aparecer.
  */
  const centrarSemMedida = (limites: LimitesDoLeaflet) =>
    originalSetView(
      L.latLng(
        (limites.getSouth() + limites.getNorth()) / 2,
        (limites.getWest() + limites.getEast()) / 2,
      ),
      map._loaded ? clampZoom(map, undefined) : HEALTH_MAP_MIN_ZOOM,
      { animate: false },
    );

  map.setMaxBounds = function setGuardedMaxBounds() {
    return originalSetMaxBounds(maxBounds);
  };

  if (originalSetMinZoom) {
    map.setMinZoom = function setGuardedMinZoom(value: unknown) {
      const requested = Number(value);
      const allowed = Number.isFinite(requested)
        ? Math.max(requested, HEALTH_MAP_MIN_ZOOM)
        : HEALTH_MAP_MIN_ZOOM;
      return originalSetMinZoom(allowed);
    };
    originalSetMinZoom(HEALTH_MAP_MIN_ZOOM);
  }

  /*
    No overview, quem decide o zoom é o tamanho REAL do card. O limite fixo em 3
    deixava Brasil pequeno e desperdiçava quase metade da área útil em monitores
    largos. Depois de invalidateSize(), fitBounds pode usar até zoom 4 e ocupar o
    espaço disponível sem recortar o país. Seleções territoriais continuam livres
    para aproximar além disso.
  */
  /*
    A bandeira é gravada DEPOIS do enquadramento, e isso não é estilo.

    O `fitBounds` do Leaflet termina chamando `this.setView(...)` — que aqui é o
    `setGuardedView` logo abaixo, e que zera `__agsusOverviewMode` para detectar
    quando a pessoa move o mapa. Gravando antes, todo `fitBounds` ligava a
    bandeira e o próprio `fitBounds` a desligava em seguida: ela era **sempre**
    falsa. Com isso `emOverview()` nunca era verdadeiro, o `ResizeObserver` se
    desconectava na primeira observação e o mapa nunca voltava a enquadrar
    depois de o card mudar de largura — o Brasil ficava encostado à esquerda com
    um vazio à direita.
  */
  map.fitBounds = function fitGuardedBounds(
    bounds: unknown,
    options: OpcoesDoEnquadramento = {},
  ) {
    const limited = limitBounds(L, bounds, maxBounds);
    if (semMedida(map)) return centrarSemMedida(limited);
    const overview = isBrazilOverviewBounds(L, limited);
    const requestedMax = Number(options.maxZoom);
    const maxZoom = overview
      ? Math.min(
          Number.isFinite(requestedMax)
            ? requestedMax
            : HEALTH_MAP_OVERVIEW_MAX_ZOOM,
          HEALTH_MAP_OVERVIEW_MAX_ZOOM,
        )
      : Number.isFinite(requestedMax)
        ? requestedMax
        : 8;
    const padding = options.padding ?? (overview ? folgaDoBrasil : [24, 24]);
    if (overview) liberarZoomParaCaber(limited, padding);
    const resultado = originalFitBounds(limited, {
      animate: false,
      ...options,
      padding,
      maxZoom,
    });
    map.__agsusOverviewMode = overview;
    return resultado;
  };

  if (originalFlyToBounds) {
    map.flyToBounds = function flyToGuardedBounds(
      bounds: unknown,
      options: OpcoesDoEnquadramento = {},
    ) {
      const limited = limitBounds(L, bounds, maxBounds);
      if (semMedida(map)) return centrarSemMedida(limited);
      const overview = isBrazilOverviewBounds(L, limited);
      if (overview) liberarZoomParaCaber(limited, folgaDoBrasil);
      /* Mesma razão do `fitBounds`: a animação termina em `setView`. */
      window.setTimeout(() => {
        map.__agsusOverviewMode = overview;
      }, 0);
      return originalFlyToBounds(limited, {
        padding: overview ? folgaDoBrasil : [32, 32],
        duration: 0.35,
        ...options,
        maxZoom: overview
          ? Math.min(
              options.maxZoom ?? HEALTH_MAP_OVERVIEW_MAX_ZOOM,
              HEALTH_MAP_OVERVIEW_MAX_ZOOM,
            )
          : (options.maxZoom ?? 9),
      });
    };
  }

  if (originalFlyTo) {
    map.flyTo = function flyToGuardedCenter(
      center: unknown,
      zoom: unknown,
      options: OpcoesDoEnquadramento = {},
    ) {
      map.__agsusOverviewMode = false;
      // Sem medida, o voo divide pela largura: vai direto, sem animação.
      if (semMedida(map))
        return originalSetView(
          clampLatLng(L, center, maxBounds),
          clampZoom(map, zoom),
          { ...options, animate: false },
        );
      /*
        O `setView` do Leaflet recua o centro para a moldura não passar dos
        limites; o voo não, e no pouso o mapa saltava de volta (17 px). Aqui o
        voo já parte para o centro em que vai ficar.
      */
      const zoomFinal = clampZoom(map, zoom);
      const centro = clampLatLng(L, center, maxBounds);
      return originalFlyTo(
        map._limitCenter?.(centro, zoomFinal, maxBounds) ?? centro,
        zoomFinal,
        {
          duration: 0.35,
          ...options,
        },
      );
    };
  }

  map.setView = function setGuardedView(
    center: unknown,
    zoom: unknown,
    options: OpcoesDoEnquadramento = {},
  ) {
    map.__agsusOverviewMode = false;
    return originalSetView(
      clampLatLng(L, center, maxBounds),
      clampZoom(map, zoom),
      options,
    );
  };

  if (originalPanTo) {
    map.panTo = function panToGuardedCenter(
      center: unknown,
      options: OpcoesDoEnquadramento = {},
    ) {
      return originalPanTo(clampLatLng(L, center, maxBounds), {
        animate: false,
        ...options,
      });
    };
  }

  enhanceMapAccessibility(L, map);
  remedirComMedidaReal(map);

  const fitBrazilOverview = () => {
    if (map.__agsusRemovido || semMedida(map)) return;
    try {
      map.invalidateSize({ animate: false, pan: false });
      // A medida guardada podia ser a de antes de esconder.
      if (semMedida(map)) return;
      liberarZoomParaCaber(viewBounds, folgaDoBrasil);
      originalFitBounds(viewBounds, {
        padding: folgaDoBrasil,
        maxZoom: HEALTH_MAP_OVERVIEW_MAX_ZOOM,
        animate: false,
      });
      /* Depois do fit, pela mesma razão explicada em `fitGuardedBounds`. */
      map.__agsusOverviewMode = true;
    } catch (error) {
      console.warn("Nao foi possivel reenquadrar o Brasil:", error);
    }
  };

  /*
    Um dono só para o enquadramento inicial.

    Antes havia disparos a esmo: um em `whenReady`, outro em 120 ms, outro em
    420 ms, mais o `resize`. Nenhum sabia se o card já tinha chegado ao tamanho
    final — os prazos eram chutes, e quando o card demorava mais que 420 ms o
    mapa ficava enquadrado para uma medida que já não existia.

    Quem sabe o tamanho final é o próprio elemento. O `ResizeObserver` observa o
    container e reenquadra quando as medidas param de mudar; enquanto estiver em
    overview e ninguém tiver aproximado, o enquadramento acompanha. Ao primeiro
    gesto de zoom da pessoa, `__agsusOverviewMode` cai e o observador se cala.

    ENQUADRAMENTO PRÓPRIO: os mapas React da Visão geral (`criarMapa`,
    src/modulos/mapa-saude-indigena/leaflet.ts) enquadram sozinhos — filtro,
    DSEI, pontos de Projetos — e refazem ao aparecer ou mudar de tamanho. Com
    `enquadramentoProprio`, este guarda não reenquadra o Brasil por cima deles
    (a corrida apagava o enquadramento dos pontos) nem fixa o mínimo em 4.5
    depois do primeiro enquadramento (o `setMinZoom` aproximava o mapa e
    cortava o norte e o sul); o mínimo é o de `liberarZoomParaCaber`.
  */
  const enquadramentoProprio = Boolean(map.options?.enquadramentoProprio);
  map.whenReady(() => {
    originalSetMaxBounds(maxBounds);
    if (!enquadramentoProprio) {
      originalSetMinZoom?.(HEALTH_MAP_MIN_ZOOM);
      fitBrazilOverview();
    }
    ensureFullManualZoomRange(map);
    addScaleControl(L, map);
    stabilizeMap(map, maxBounds);
    if (!enquadramentoProprio) observarTamanhoDoCard(map, fitBrazilOverview);
  });

  // Se o card muda de tamanho ainda em overview, recalcula com o tamanho final.
  // Se a pessoa já aproximou o mapa, o enquadramento manual é preservado.
  /*
    O zoom mínimo acompanha a moldura em TODO redimensionamento, também
    quando o mapa não reenquadra (enquadramento próprio, ou a pessoa já mexeu
    nele). Antes ele só era recalculado dentro de um enquadramento do país: o
    card que encolhia (janela mais baixa, barra lateral, celular) guardava o
    mínimo da medida antiga, o "−" ficava desabilitado e o norte e o sul do
    Brasil saíam cortados sem como afastar.
  */
  map.on("resize", () => {
    if (map.__agsusRemovido || semMedida(map)) return;
    liberarZoomParaCaber(viewBounds, folgaDoBrasil);
    stabilizeMap(map, maxBounds);
    if (enquadramentoProprio || !emOverview(map)) return;
    window.requestAnimationFrame(fitBrazilOverview);
  });
  map.on("drag move zoomend moveend layeradd", () =>
    stabilizeMap(map, maxBounds),
  );
  /*
    O `remove()` do Leaflet apaga os panes. Um estabilizar ou reenquadrar que
    chegasse depois (o StrictMode desmonta logo após montar; trocar de área
    também) lia `_leaflet_pos` de um pane que já não existe.

    O fim da animação de zoom é um prazo de 250 ms que o `remove()` não cancela
    (Leaflet 1.9.4) e cai no mesmo erro; ele desiste quando o zoom já acabou.
  */
  map.on("unload", () => {
    map.__agsusRemovido = true;
    map._animatingZoom = false;
    window.clearTimeout(map.__agsusStabilizeTimer);
  });
}

/*
  Overview é estado derivado, não guardado: a bandeira sozinha mentiria depois de
  um zoom por pinça, que não passa por `setView` nem por `flyTo`. O zoom corrente
  é a prova.
*/
function emOverview(map: MapaDaGuarda): boolean {
  return (
    Boolean(map.__agsusOverviewMode) &&
    Number(map.getZoom?.() ?? 0) <= HEALTH_MAP_OVERVIEW_MAX_ZOOM
  );
}

function observarTamanhoDoCard(map: MapaDaGuarda, reenquadrar: () => void) {
  const container = map.getContainer?.();
  if (!container || typeof ResizeObserver === "undefined") return;

  let ultimaLargura = 0;
  let ultimaAltura = 0;
  let pendente = 0;

  const observador = new ResizeObserver((entradas) => {
    const caixa = entradas[entradas.length - 1]?.contentRect;
    if (!caixa || caixa.width === 0 || caixa.height === 0) return;
    if (caixa.width === ultimaLargura && caixa.height === ultimaAltura) return;
    ultimaLargura = caixa.width;
    ultimaAltura = caixa.height;

    if (!emOverview(map)) {
      observador.disconnect();
      return;
    }

    // Reenquadra só depois de as medidas assentarem, para não fazer o trabalho
    // uma vez por quadro durante uma animação de layout.
    window.clearTimeout(pendente);
    pendente = window.setTimeout(reenquadrar, 60);
  });

  observador.observe(container);
  map.__agsusResizeObserver = observador;
  map.on("unload", () => {
    window.clearTimeout(pendente);
    observador.disconnect();
  });
}

function enhanceMapAccessibility(L: LeafletDaGuarda, map: MapaDaGuarda) {
  const container = map.getContainer?.();
  if (!container) return;

  container.tabIndex = 0;
  container.setAttribute("role", "application");
  // O mapa que já tem nome (Projetos, DSEI) fica com o dele.
  if (
    !container.hasAttribute("aria-label") &&
    !container.hasAttribute("aria-labelledby")
  ) {
    container.setAttribute(
      "aria-label",
      "Mapa da Saúde Indígena com foco inicial no Brasil e navegação permitida pela América do Sul. Use os botões mais e menos, a roda do mouse, duplo clique, gesto de pinça ou as teclas mais e menos para controlar o zoom.",
    );
  }

  map.scrollWheelZoom?.enable?.();
  map.doubleClickZoom?.enable?.();
  map.touchZoom?.enable?.();
  map.boxZoom?.enable?.();
  map.keyboard?.enable?.();

  container.addEventListener("keydown", (event) => {
    if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      map.zoomIn(1);
    } else if (event.key === "-" || event.key === "_") {
      event.preventDefault();
      map.zoomOut(1);
    } else if (event.key === "0") {
      event.preventDefault();
      // A folga e o zoom que cabe são os do `fitGuardedBounds`.
      map.fitBounds(toViewBounds(L), {
        maxZoom: HEALTH_MAP_OVERVIEW_MAX_ZOOM,
        animate: false,
      });
    }
  });
}

function ensureFullManualZoomRange(map: MapaDaGuarda) {
  const configuredMax = Number(map.options?.maxZoom);
  const layerMax = getLayerMaxZoom(map);
  const maxZoom = Number.isFinite(layerMax)
    ? layerMax
    : Number.isFinite(configuredMax)
      ? configuredMax
      : 18;

  map.setMaxZoom?.(Math.max(18, maxZoom));
}

function getLayerMaxZoom(map: MapaDaGuarda): number {
  let maxZoom = Number.NaN;
  map.eachLayer?.((layer) => {
    const value = Number(layer?.options?.maxZoom);
    if (Number.isFinite(value)) {
      maxZoom = Number.isFinite(maxZoom) ? Math.max(maxZoom, value) : value;
    }
  });
  return maxZoom;
}

function addScaleControl(L: LeafletDaGuarda, map: MapaDaGuarda) {
  if (map.__agsusScaleControlAdded || !L.control?.scale) return;
  L.control
    .scale({
      position: "bottomright",
      imperial: false,
      metric: true,
      maxWidth: 130,
    })
    .addTo(map);
  map.__agsusScaleControlAdded = true;
}

function stabilizeMap(map: MapaDaGuarda, maxBounds: LimitesDoLeaflet) {
  window.clearTimeout(map.__agsusStabilizeTimer);
  if (map.__agsusRemovido) return;
  map.__agsusStabilizeTimer = window.setTimeout(() => {
    if (map.__agsusRemovido || semMedida(map)) return;
    try {
      map.invalidateSize({ animate: false, pan: false });
      map.panInsideBounds(maxBounds, { animate: false });
      map.setMaxBounds(maxBounds);
    } catch (error) {
      console.warn("Nao foi possivel estabilizar o mapa:", error);
    }
  }, 40);
}

function toViewBounds(L: LeafletDaGuarda): LimitesDoLeaflet {
  return L.latLngBounds(BRAZIL_VIEW_BOUNDS);
}

function toMaxBounds(L: LeafletDaGuarda): LimitesDoLeaflet {
  return L.latLngBounds(SOUTH_AMERICA_MAX_BOUNDS);
}

function isBrazilOverviewBounds(L: LeafletDaGuarda, bounds: unknown): boolean {
  const incoming = L.latLngBounds(bounds);
  const latSpan = incoming.getNorth() - incoming.getSouth();
  const lngSpan = incoming.getEast() - incoming.getWest();
  return latSpan >= 30 && lngSpan >= 30;
}

function limitBounds(
  L: LeafletDaGuarda,
  bounds: unknown,
  maxBounds: LimitesDoLeaflet,
): LimitesDoLeaflet {
  const incoming = L.latLngBounds(bounds);
  const south = Math.max(incoming.getSouth(), maxBounds.getSouth());
  const west = Math.max(incoming.getWest(), maxBounds.getWest());
  const north = Math.min(incoming.getNorth(), maxBounds.getNorth());
  const east = Math.min(incoming.getEast(), maxBounds.getEast());

  /*
    Fora dos limites é a caixa vazia (sul acima do norte). Um ponto só é uma
    caixa de lado zero e vale: antes virava o continente inteiro, e o "ir até o
    ponto" do editor e do DSEI só com a sede afastava o mapa para zoom 4,5.
  */
  if (south > north || west > east) return maxBounds;
  return L.latLngBounds([south, west], [north, east]);
}

function clampLatLng(
  L: LeafletDaGuarda,
  center: unknown,
  maxBounds: LimitesDoLeaflet,
): PontoDoLeaflet {
  const point = Array.isArray(center)
    ? L.latLng(center[0], center[1])
    : L.latLng(center);
  return L.latLng(
    Math.max(maxBounds.getSouth(), Math.min(maxBounds.getNorth(), point.lat)),
    Math.max(maxBounds.getWest(), Math.min(maxBounds.getEast(), point.lng)),
  );
}

function clampZoom(map: MapaDaGuarda, zoom: unknown): number {
  const value = Number(zoom ?? map.getZoom?.() ?? 4);
  const min = Number(map.getMinZoom?.() ?? 3);
  const configuredMax = Number(
    map.getMaxZoom?.() ?? map.options?.maxZoom ?? 18,
  );
  const max = Number.isFinite(configuredMax) ? Math.max(configuredMax, 18) : 18;
  return Math.max(min, Math.min(value, max));
}
