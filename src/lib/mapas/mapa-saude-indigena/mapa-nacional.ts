/*
  O MAPA NACIONAL DA SAÚDE INDÍGENA, SEM LEAFLET

  O que o `drawDSEIBubbles`, o `drawCasai`, o `procCounts` e o
  `renderPainelNacional` do `legacy-app.js` decidiam, agora como entrada →
  saída: as bolhas dos DSEIs (tamanho pela população, cor pelos editais do
  recorte), as CASAIs nacionais, a lista
  "Territórios por vagas" e o enquadramento.

  Os editais chegam já recortados (filtros, busca, área, DSEI escolhido): o
  mapa só conta. Com filtro ativo, só aparecem os DSEIs e as CASAIs nacionais
  que têm edital no recorte.
*/
import type { CoordenadasDoMapa } from "../tipos-do-mapa.ts";
import type {
  BolhaDoDsei,
  ContagemDoDsei,
  DseiDoMapa,
  CasaiNacionalCompacta,
  TerritorioDoMapa,
  CasaiNacionalDoMapa,
  EnquadramentoDoMapa,
} from "./tipos.ts";
import { enquadramentoDoRecorte } from "../enquadramento-do-brasil.ts";
import { OPACIDADE_DA_BOLHA, raioDaBolha } from "../mapa-render.ts";
import { siglaDaUf } from "../uf-ibge.ts";
import {
  chaveDoDsei,
  formatarNumero,
  numero,
  plural,
  temCoordenada,
  texto,
} from "./chaves.ts";
import { CORES_DO_MAPA } from "./formas.ts";
// A contagem (editais, vagas, contratadas e ociosas por DSEI): contagem-por-dsei.ts.
import {
  CONTAGEM_VAZIA as VAZIO,
  percentualPreenchido,
  situacaoDoPreenchimento,
} from "./contagem-por-dsei.ts";

/*
  Uma bolha por DSEI com coordenada. Ordem: da maior para a menor, para que a
  menor fique por cima e as duas continuem clicáveis onde se sobrepõem (o
  leque, `leque-de-marcadores.ts`, separa as que caem no mesmo pixel).
*/

export function bolhasDosDsei({
  dseis = [],
  contagens = new Map(),
  filtroAtivo = false,
}: {
  dseis?: readonly DseiDoMapa[];
  contagens?: ReadonlyMap<string, ContagemDoDsei>;
  filtroAtivo?: boolean;
} = {}): BolhaDoDsei[] {
  const lista: readonly DseiDoMapa[] = Array.isArray(dseis) ? dseis : [];
  const populacaoMaxima = Math.max(0, ...lista.map((d) => numero(d?.pop))) || 1;

  return lista
    .filter((d) => d && temCoordenada(d.lat, d.lon))
    .map((d) => {
      const chave = chaveDoDsei(d.k);
      const { editais, vagas, contratadas, ociosas } =
        contagens.get(chave) || VAZIO;
      const comEdital = editais > 0;
      const raio = raioDaBolha(d.pop, populacaoMaxima);
      const cores = comEdital
        ? CORES_DO_MAPA.comEdital
        : CORES_DO_MAPA.semEdital;
      return {
        dsei: d,
        chave,
        lat: Number(d.lat),
        lon: Number(d.lon),
        raio,
        editais,
        vagas,
        contratadas,
        ociosas,
        comEdital,
        estilo: {
          radius: raio,
          color: cores.borda,
          weight: comEdital ? 3 : 1.5,
          fillColor: cores.preenchimento,
          fillOpacity: OPACIDADE_DA_BOLHA,
        },
      };
    })
    .filter((b) => !filtroAtivo || b.comEdital)
    .sort((a, b) => b.raio - a.raio);
}

/*
  "Territórios por vagas": os mesmos DSEIs que o mapa desenhou, por vagas
  (desempate pela população). A barra é o preenchimento, contratadas ÷ vagas
  (as vagas em seleção ainda não estão preenchidas, nem são ociosas): acima de
  80% ok, acima de 40% atenção, o resto crítico.
*/

/*
  Vagas por mil habitantes indígenas (população do SIGEPSI): compara o tamanho do processo
  seletivo com a população atendida. Sem população, `null`; uma casa decimal.
*/
export function vagasPorMilHabitantes(vagas: number, populacao: unknown) {
  const habitantes = numero(populacao);
  if (!habitantes) return null;
  return Math.round(((numero(vagas) * 1000) / habitantes) * 10) / 10;
}

export const formatarVagasPorMil = (valor: number) =>
  valor.toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

export function territoriosPorVagas(
  bolhas: readonly BolhaDoDsei[],
): TerritorioDoMapa[] {
  const lista: readonly BolhaDoDsei[] = Array.isArray(bolhas) ? bolhas : [];
  return [...lista]
    .sort(
      (a, b) => b.vagas - a.vagas || numero(b.dsei?.pop) - numero(a.dsei?.pop),
    )
    .map((b, indice) => {
      const preenchidas = percentualPreenchido(b);
      const vagasPorMil = vagasPorMilHabitantes(b.vagas, b.dsei?.pop);
      return {
        ...b,
        posicao: indice + 1,
        preenchidas,
        situacao: situacaoDoPreenchimento(preenchidas),
        vagasPorMil,
        detalhe: [
          plural(b.ociosas, "ociosa", "ociosas"),
          b.editais ? plural(b.editais, "processo", "processos") : "",
          numero(b.dsei?.pop) ? `${formatarNumero(b.dsei.pop)} hab.` : "",
          vagasPorMil !== null
            ? `${formatarVagasPorMil(vagasPorMil)} vagas/mil hab.`
            : "",
        ]
          .filter(Boolean)
          .join(" · "),
      };
    });
}

/*
  CASAIs nacionais (Brasília, São Paulo): as localizações 131 e 132 do
  SIGEPSI (`casaisNacionaisDoSigepsi`). O clique filtra a página pela busca
  "CASAI <cidade>", como antes.

  Os editais contam pelo nome do SIGEPSI ou, sem edital com esse nome, pela
  cidade: o SIGEPSI chama a de Brasília de "CASAI DF", e o edital está
  cadastrado como "CASAI Brasília" (17/11/2026: o mapa dizia 0 processos).
*/

/*
  A chave dos editais da CASAI nas contagens (`contarPorDsei`): a do nome do
  SIGEPSI ou, sem edital com esse nome, a da cidade ("CASAI DF" → "BRASILIA").
*/
export function chaveDosEditaisDaCasai(
  casai: { nome: string; cidade: string },
  contagens: ReadonlyMap<string, ContagemDoDsei>,
): string {
  const doNome = chaveDoDsei(casai.nome);
  return contagens.has(doNome) ? doNome : chaveDoDsei(casai.cidade) || doNome;
}

export function casaisNacionais({
  nac = [],
  contagens = new Map(),
  filtroAtivo = false,
}: {
  nac?: readonly CasaiNacionalCompacta[];
  contagens?: ReadonlyMap<string, ContagemDoDsei>;
  filtroAtivo?: boolean;
} = {}): CasaiNacionalDoMapa[] {
  const lista: readonly CasaiNacionalCompacta[] = Array.isArray(nac) ? nac : [];
  return lista
    .filter((a) => Array.isArray(a) && temCoordenada(a[2], a[3]))
    .map((a) => {
      const nome = texto(a[0]);
      const cidade = texto(a[4]);
      const { editais, vagas, contratadas, ociosas } =
        contagens.get(chaveDosEditaisDaCasai({ nome, cidade }, contagens)) ||
        VAZIO;
      return {
        chave: `${nome}|${a[2]}|${a[3]}`,
        nome,
        cnes: texto(a[1]),
        lat: Number(a[2]),
        lon: Number(a[3]),
        cidade,
        uf: siglaDaUf(a[5]) || texto(a[5]),
        editais,
        vagas,
        contratadas,
        ociosas,
        termoDeBusca: `CASAI ${cidade}`.trim(),
      };
    })
    .filter((c) => !filtroAtivo || c.editais > 0);
}

/*
  Enquadramento do mapa nacional: a regra comum aos mapas da Visão geral
  (`enquadramentoDoRecorte`, src/lib/mapas/enquadramento-do-brasil.ts) com os DSEIs
  e as CASAIs que sobraram. Sem filtro, o Brasil; um ponto só, zoom 7 nele.
*/

export function enquadramentoNacional({
  bolhas = [],
  casais = [],
  filtroAtivo = false,
}: {
  bolhas?: readonly BolhaDoDsei[];
  casais?: readonly CasaiNacionalDoMapa[];
  filtroAtivo?: boolean;
} = {}): EnquadramentoDoMapa {
  return enquadramentoDoRecorte({
    pontos: [...bolhas, ...casais].map((p): CoordenadasDoMapa => [
      p.lat,
      p.lon,
    ]),
    filtroAtivo,
  });
}

/*
  O CARTÃO DA BOLHA E DO LOSANGO (dica ao passar o mouse ou focar): os
  números do recorte, os mesmos de "Territórios por vagas" e do topo —
  editais, vagas, contratadas, ociosas e o % preenchido (com a cor da barra).
  Sem vagas, não há % a mostrar.
*/
export interface NumeroDoCartao {
  rotulo: string;
  valor: string;
}
export interface CartaoDoRecorte {
  titulo: string;
  linhas: string[];
  numeros: NumeroDoCartao[];
  preenchimento: { percentual: number; situacao: string } | null;
}

export function numerosDoCartao(c: ContagemDoDsei): {
  numeros: NumeroDoCartao[];
  preenchimento: CartaoDoRecorte["preenchimento"];
} {
  const percentual = percentualPreenchido(c);
  const numeros = [
    { rotulo: "Editais", valor: formatarNumero(c.editais) },
    { rotulo: "Vagas", valor: formatarNumero(c.vagas) },
    { rotulo: "Contratadas", valor: formatarNumero(c.contratadas) },
    { rotulo: "Ociosas", valor: formatarNumero(c.ociosas) },
  ];
  if (!c.vagas) return { numeros, preenchimento: null };
  return {
    numeros: [...numeros, { rotulo: "Preenchidas", valor: `${percentual}%` }],
    preenchimento: {
      percentual,
      situacao: situacaoDoPreenchimento(percentual),
    },
  };
}

/* O cartão (tooltip) da bolha do DSEI. */
export function dicaDaBolha(
  bolha: BolhaDoDsei,
  resumoDaRede: readonly string[] = [],
): CartaoDoRecorte {
  const d: Partial<DseiDoMapa> = bolha?.dsei || {};
  return {
    titulo: `DSEI ${texto(d.n)}`,
    linhas: [
      `População do DSEI: ${formatarNumero(d.pop)} indígenas`,
      ...resumoDaRede,
      `Estados administrativos: ${(d.ufs?.length ? d.ufs : [d.sedeuf]).filter(Boolean).join(", ")}`,
    ],
    ...numerosDoCartao(bolha || VAZIO),
  };
}

export function dicaDaCasaiNacional(
  casai: CasaiNacionalDoMapa,
): CartaoDoRecorte {
  return {
    titulo: casai.nome,
    linhas: [[casai.cidade, casai.uf].filter(Boolean).join(" – ")],
    ...numerosDoCartao(casai),
  };
}

/* O nome acessível da bolha (focável pelo teclado): o DSEI e os números do cartão. */
export function rotuloDaBolha(bolha: BolhaDoDsei): string {
  const { titulo, numeros } = dicaDaBolha(bolha);
  return `Abrir o ${titulo}: ${numeros
    .map((n) => `${n.rotulo.toLowerCase()} ${n.valor}`)
    .join(", ")}`;
}

export function popupDaCasaiNacional(casai: CasaiNacionalDoMapa) {
  return {
    titulo: casai.nome,
    linhas: [
      "Casa de Saúde Indígena (referência nacional)",
      [casai.cidade, casai.uf].filter(Boolean).join(" – "),
      casai.cnes ? `CNES: ${casai.cnes}` : "",
      `Processos seletivos: ${formatarNumero(casai.editais)}`,
    ].filter(Boolean),
  };
}
