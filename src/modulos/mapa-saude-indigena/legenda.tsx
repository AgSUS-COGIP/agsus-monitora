import type { CSSProperties, ReactNode, SVGProps } from "react";
import type { MapaDasTerras } from "./tipos-do-painel.ts";
import { useEffect, useReducer } from "react";
import {
  EVENTO_DAS_TERRAS,
  FASES_DAS_TERRAS,
} from "../../modules/indigenous-territories-layer.ts";
import {
  CORES_DO_MAPA,
  DESENHO_DAS_FORMAS,
  TIPOS_DA_LEGENDA,
  formaDoTipo,
} from "../../lib/mapas/mapa-saude-indigena/formas.ts";

/* A forma de um tipo (sede, polo, CASAI, UBSI, unidade) em SVG, decorativa. */
export function Forma({
  tipo,
  cor,
  tamanho = 14,
}: {
  tipo: string;
  cor?: string;
  tamanho?: number;
}) {
  const { forma, cor: corDoTipo } = formaDoTipo(tipo);
  const desenho = DESENHO_DAS_FORMAS[forma];
  const props: Pick<
    SVGProps<SVGElement>,
    "fill" | "stroke" | "strokeWidth" | "strokeLinejoin"
  > = {
    fill: cor || corDoTipo,
    stroke: "#ffffff",
    strokeWidth: 1.6,
    strokeLinejoin: "round",
  };
  return (
    <svg
      viewBox="0 0 18 18"
      width={tamanho}
      height={tamanho}
      aria-hidden="true"
      focusable="false"
      className="mapa-si-forma"
      data-forma={forma}
    >
      {desenho ? (
        <path d={desenho} {...props} />
      ) : (
        <circle cx="9" cy="9" r="6.4" {...props} />
      )}
    </svg>
  );
}

/* Mesma regra da legenda antiga: sem a camada instalada, a fase fica ligada. */
const faseVisivel = (mapa: MapaDasTerras | null, fase: string) =>
  typeof mapa?.__agsusFaseDaTerraVisivel === "function"
    ? mapa.__agsusFaseDaTerraVisivel(fase) !== false
    : true;

/*
  As Terras Indígenas são três itens, um por fase, e cada um é interruptor da
  camada (`indigenous-territories-layer.ts`). O estado vem da camada: quando
  ela avisa (`agsus:terras-mudaram`), a legenda se redesenha.
*/
export function LegendaDasTerras({ mapa }: { mapa: MapaDasTerras | null }) {
  const [, atualizar] = useReducer((n) => n + 1, 0);
  useEffect(() => {
    if (!mapa?.on) return undefined;
    mapa.on(EVENTO_DAS_TERRAS, atualizar);
    return () => {
      mapa.off?.(EVENTO_DAS_TERRAS, atualizar);
    };
  }, [mapa]);
  const interativa = typeof mapa?.__agsusAlternarFaseDaTerra === "function";
  return (
    <div className="mapa-si-legenda__terras">
      <span className="mapa-si-legenda__subtitulo">
        Terras Indígenas (Funai)
      </span>
      {FASES_DAS_TERRAS.map(({ fase, rotulo }) => (
        <button
          key={fase}
          type="button"
          className="mapa-si-terra-fase"
          aria-pressed={faseVisivel(mapa, fase)}
          disabled={!interativa}
          onClick={() => {
            mapa?.__agsusAlternarFaseDaTerra?.(fase);
            atualizar();
          }}
        >
          <i
            className={`mapa-si-terra-fase__amostra mapa-si-terra-fase__amostra--${fase}`}
            aria-hidden="true"
          />
          <span>{rotulo}</span>
        </button>
      ))}
    </div>
  );
}

export function Amostra({ tipo, cor }: { tipo: string; cor?: string }) {
  const estilo: CSSProperties & { "--mapa-si-amostra"?: string } = cor
    ? { "--mapa-si-amostra": cor }
    : {};
  return (
    <i
      className={`mapa-si-amostra mapa-si-amostra--${tipo}`}
      style={cor ? estilo : undefined}
      aria-hidden="true"
    />
  );
}

/*
  A legenda numa faixa embaixo do mapa, sempre à vista e sem tapar o desenho
  (era uma caixa flutuante sobre o Sul e o Sudeste). Usada pelos mapas
  nacionais da Saúde Indígena e de Projetos, que a montam antes de o mapa
  existir: entrando depois, ela mudava a altura do desenho já aberto.
*/
export function LegendaDoMapa({ children }: { children: ReactNode }) {
  return (
    <footer
      className="mapa-si-legenda mapa-si-legenda--faixa"
      aria-label="Legenda do mapa"
    >
      {children}
    </footer>
  );
}

/*
  Legenda do mapa nacional da Saúde Indígena: as cores da bolha, a
  abrangência, a CASAI nacional e as terras.
*/
export function LegendaNacional({
  mapa,
  temAbrangencia,
}: {
  mapa: MapaDasTerras | null;
  temAbrangencia?: boolean;
}) {
  return (
    <LegendaDoMapa>
      <span className="mapa-si-legenda__item">
        <Amostra tipo="bolha" cor={CORES_DO_MAPA.semEdital.preenchimento} />
        DSEI (sede; tamanho = nº de indígenas)
      </span>
      <span className="mapa-si-legenda__item">
        <Amostra tipo="bolha" cor={CORES_DO_MAPA.comEdital.preenchimento} />
        DSEI com processo ativo
      </span>
      {temAbrangencia ? (
        <span className="mapa-si-legenda__item">
          <Amostra tipo="abrangencia" />
          abrangência oficial do DSEI
        </span>
      ) : null}
      <span className="mapa-si-legenda__item">
        <Amostra tipo="casai-nacional" cor={CORES_DO_MAPA.casaiNacional} />
        CASAI Nacional
      </span>
      <LegendaDasTerras mapa={mapa} />
    </LegendaDoMapa>
  );
}

/* Legenda do mapa do DSEI: as cinco formas, a linha do vínculo e as terras. */
export function LegendaDoDsei({ mapa }: { mapa: MapaDasTerras | null }) {
  return (
    <footer
      className="mapa-si-legenda mapa-si-legenda--rodape"
      aria-label="Legenda do mapa do DSEI"
    >
      {TIPOS_DA_LEGENDA.map((tipo) => (
        <span key={tipo} className="mapa-si-legenda__item">
          <Forma tipo={tipo} />
          {formaDoTipo(tipo).rotulo}
        </span>
      ))}
      <span className="mapa-si-legenda__item">
        <Amostra tipo="vinculo" />
        vínculo fora das UFs do DSEI
      </span>
      <LegendaDasTerras mapa={mapa} />
    </footer>
  );
}
