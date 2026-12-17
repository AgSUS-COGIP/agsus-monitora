import type {
  CategoriaDaConvocacao,
  ModeloDaConvocacao,
  ConfiguracaoDaConvocacao,
  ConfiguracoesDaConvocacao,
  ModelosDaConvocacao,
  CandidatoDaConfiguracao,
  FormularioDaConvocacao,
  VagaDoFormulario,
  MudancasDaCategoria,
  DistribuicaoDaConvocacao,
} from "./tipos-da-configuracao-de-convocacao.ts";
import {
  linhasDaConfiguracao,
  identificadorDaConfiguracao,
  chaveUnicaDaConfiguracao,
  quadroDaConfiguracao,
} from "./dados-da-configuracao-de-convocacao.ts";
/*
  Configuração da lista de convocação: o que o banco guarda por edital (modelo
  de regras e vagas imediatas) e o rascunho que o formulário do edital edita.
  Sem DOM nem rede — a tela é `src/modulos/aprovados/`, e o cálculo
  da ordem está em `lista-convocacao-rules.ts`.

  O MODELO É PARTILHADO, E ISSO TEM DOIS LADOS

  Cinco dos oito editais da AgSUS que foram lidos têm regras idênticas. Apontar
  todos para o mesmo modelo faz uma correção valer para todos — e faz um
  descuido valer para todos também. Daí o editor mostrar, antes de salvar,
  quantos editais usam aquele modelo, e oferecer "Duplicar" como saída natural
  para quem quer mudar só o seu.

  O QUE SE GUARDA É A ENTRADA

  O edital dá percentuais, não quantidades. O formulário pede o percentual (no
  modelo) e o TOTAL de vagas imediatas (na vaga); o quadro por categoria é
  derivado na hora por `derivarQuadro`. Corrigir um percentual reordena as
  convocações de imediato, o que guardar o derivado não faria.
*/

import {
  categoriasDeReserva,
  ehSerieDoMgi,
  lerTermos,
  modeloEmBranco,
  normalizarModelo,
  normalizarTexto,
} from "./modelo-de-convocacao.ts";
import {
  derivarQuadro,
  normalizarQuadro,
  quadroVazio,
  sequenciaDeConvocacao,
} from "../lista-convocacao-rules.ts";

const text = (value: unknown) => String(value ?? "").trim();

// ── Leitura do banco ─────────────────────────────────────────────────────

/** `listar_modelos_convocacao` → modelo_id → modelo normalizado, com `editais`. */
export function lerModelosDoBanco(
  linhas: unknown,
): Map<string, ModeloDaConvocacao> {
  const usadas = new Set<string>();
  return new Map(
    linhasDaConfiguracao(linhas).map((linha) => [
      chaveUnicaDaConfiguracao(
        identificadorDaConfiguracao(linha.modelo_id),
        usadas,
      ),
      {
        ...normalizarModelo({
          id: linha.modelo_id,
          nome: linha.nome,
          distribuicao: linha.distribuicao,
          cotaMultipla: linha.cota_multipla,
          categorias: linhasDaConfiguracao(linha.categorias).map(
            (categoria) => ({
              ...categoria,
              termos: lerTermos(categoria.termos),
              posicoes: lerTermos(categoria.posicoes).map(Number),
              cascata: lerTermos(categoria.cascata),
            }),
          ),
        }),
        editais: Number(linha.editais) || 0,
      },
    ]),
  );
}

/**
 * `listar_configuracao_convocacao` → edital_id →
 * `{ proporcionalidade, modeloId, padraoImediata, vagas }`, com `vagas` por código.
 */
export function lerConfiguracoesDoBanco(
  linhas: unknown,
): Map<string, ConfiguracaoDaConvocacao> {
  const usadas = new Set<string>();
  return new Map(
    linhasDaConfiguracao(linhas).map((linha) => [
      chaveUnicaDaConfiguracao(
        identificadorDaConfiguracao(linha.edital_id),
        usadas,
      ),
      {
        proporcionalidade: linha.proporcionalidade !== false,
        modeloId: linha.modelo_id ? String(linha.modelo_id) : "",
        padraoImediata: Number(linha.padrao_imediata) || 0,
        vagas: mapaDasVagas(linha.vagas),
      },
    ]),
  );
}

function mapaDasVagas(valor: unknown): ConfiguracaoDaConvocacao["vagas"] {
  const usadas = new Set<string>();
  return new Map(
    linhasDaConfiguracao(valor).map((vaga) => [
      chaveUnicaDaConfiguracao(
        identificadorDaConfiguracao(vaga.codigo_vaga),
        usadas,
      ),
      {
        cargo: text(vaga.cargo),
        imediatas: Number(vaga.imediatas) || 0,
        manual: vaga.manual === true,
        quadro: quadroDaConfiguracao(vaga.quadro),
        fila: text(vaga.fila),
      },
    ]),
  );
}

// ── Configuração que vale para cada vaga ─────────────────────────────────

export const modeloPorId = (
  modelos: ModelosDaConvocacao | null | undefined,
  id: unknown,
) => modelos?.get(String(id || "")) || null;

/*
  Sem modelo escolhido vale um modelo em branco: só ampla concorrência,
  nenhuma reserva. As vagas que o gestor digitou continuam a existir e saem
  todas como ampla — dizer "cadastro de reserva" esconderia vagas que ele
  afirmou ter, e inventar categorias seria pior ainda.
*/
export function modeloDoEdital(
  configs: ConfiguracoesDaConvocacao | null | undefined,
  modelos: ModelosDaConvocacao | null | undefined,
  editalId: unknown,
) {
  const config = configs?.get(String(editalId));
  return modeloPorId(modelos, config?.modeloId) || modeloEmBranco();
}

/*
  A regra de precedência num sítio só:

    quadro manual da vaga  >  derivado do total da vaga  >  derivado do padrão

  A vaga que entra na fila de outra (lista dividida por modalidade) segue a
  principal: é ela que diz as imediatas e o quadro da fila única. Quem conta as
  vagas de cada vaga (a Classificação) passa `seguirFila: false`.
*/
export function configuracaoDaVaga(
  configs: ConfiguracoesDaConvocacao | null | undefined,
  modelos: ModelosDaConvocacao | null | undefined,
  editalId: unknown,
  codigoVaga: unknown,
  { seguirFila = true }: { seguirFila?: boolean } = {},
): {
  proporcionalidade: boolean;
  quadro: Record<string, number>;
  modelo: ModeloDaConvocacao;
  fila: string;
} {
  const config = configs?.get(String(editalId));
  const modelo = modeloDoEdital(configs, modelos, editalId);
  if (!config)
    return {
      proporcionalidade: true,
      quadro: quadroVazio(modelo),
      modelo,
      fila: "",
    };
  const propria = config.vagas.get(text(codigoVaga));
  const fila = propria?.fila || "";
  const vaga = fila && seguirFila ? config.vagas.get(fila) : propria;
  const quadro = vaga?.manual
    ? normalizarQuadro(vaga.quadro, modelo)
    : derivarQuadro(vaga ? vaga.imediatas : config.padraoImediata, modelo);
  return { proporcionalidade: config.proporcionalidade, quadro, modelo, fila };
}

// ── Formulário do edital ─────────────────────────────────────────────────

/*
  As vagas do formulário saem da lista importada, não de um cadastro à parte:
  o código da vaga só existe porque algum candidato o declarou. Vaga guardada
  cujo código sumiu do XLSX novo continua na lista, marcada, para que o gestor
  decida apagá-la em vez de a perder em silêncio.
*/
export function vagasDoEdital(
  candidatos: readonly CandidatoDaConfiguracao[] | null | undefined,
  configs: ConfiguracoesDaConvocacao | null | undefined,
  editalId: unknown,
) {
  const porCodigo = new Map<
    string,
    Pick<VagaDoFormulario, "codigo" | "cargo" | "na_lista" | "total">
  >();
  (candidatos || [])
    .filter((linha) => String(linha.edital_id) === String(editalId))
    .forEach((linha) => {
      const codigo = text(linha.codigo_vaga);
      if (!codigo) return;
      if (!porCodigo.has(codigo))
        porCodigo.set(codigo, {
          codigo,
          cargo: text(linha.cargo),
          na_lista: true,
          total: 0,
        });
      const vaga = porCodigo.get(codigo);
      if (vaga) vaga.total += 1;
    });

  configs?.get(String(editalId))?.vagas.forEach((guardada, codigo) => {
    if (porCodigo.has(codigo)) return;
    porCodigo.set(codigo, {
      codigo,
      cargo: guardada.cargo || "",
      na_lista: false,
      total: 0,
    });
  });

  return [...porCodigo.values()].sort(
    (a, b) =>
      a.cargo.localeCompare(b.cargo, "pt-BR") ||
      a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true }),
  );
}

/** O rascunho que o formulário edita, a partir do que está guardado. */
export function rascunhoDoFormulario(
  candidatos: readonly CandidatoDaConfiguracao[] | null | undefined,
  configs: ConfiguracoesDaConvocacao | null | undefined,
  editalId: unknown,
): FormularioDaConvocacao {
  const config = configs?.get(String(editalId));
  return {
    editalId: String(editalId || ""),
    proporcionalidade: config ? config.proporcionalidade : true,
    modeloId: config?.modeloId || "",
    padraoImediata: config ? config.padraoImediata : 0,
    vagas: vagasDoEdital(candidatos, configs, editalId).map((vaga) => {
      const guardada = config?.vagas.get(vaga.codigo);
      return {
        ...vaga,
        imediatas: guardada
          ? guardada.imediatas
          : (config?.padraoImediata ?? 0),
        manual: guardada?.manual === true,
        quadro: { ...(guardada?.quadro || {}) },
        fila: guardada?.fila || "",
      };
    }),
  };
}

/** Quadro que vale para a linha: o manual, ou o derivado do percentual. */
export function quadroDaVaga(
  vaga: Pick<VagaDoFormulario, "manual" | "quadro" | "imediatas">,
  modelo: ModeloDaConvocacao,
): Record<string, number> {
  return vaga.manual
    ? normalizarQuadro(vaga.quadro, modelo)
    : derivarQuadro(vaga.imediatas, modelo);
}

/** Argumentos de `salvar_configuracao_convocacao`. */
export function argumentosDaConfiguracao(formulario: FormularioDaConvocacao) {
  return {
    p_edital_id: formulario.editalId,
    p_proporcionalidade: formulario.proporcionalidade,
    p_modelo_id: formulario.modeloId || null,
    p_padrao_imediata: formulario.padraoImediata,
    p_vagas: formulario.vagas.map((vaga) => ({
      codigo_vaga: vaga.codigo,
      cargo: vaga.cargo || null,
      imediatas: vaga.imediatas,
      manual: vaga.manual,
      quadro: vaga.quadro || {},
      fila: vaga.fila || null,
    })),
  };
}

// ── Textos ───────────────────────────────────────────────────────────────

/** Percentual como o edital o escreve: "25%", "2,5%" — nunca "25.00%". */
export function formatarTaxa(valor: unknown) {
  return `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(
    Number(valor) || 0,
  )}%`;
}

/** Resumo legível de um quadro: "AC 6 · PP 3 · PCD 1". */
export function resumirQuadro(
  quadro: Record<string, number>,
  modelo: ModeloDaConvocacao,
) {
  return modelo.categorias
    .filter((categoria) => (quadro[categoria.id] || 0) > 0)
    .map((categoria) => `${categoria.sigla} ${quadro[categoria.id]}`)
    .join(" · ");
}

/** Os editais que usam cada modelo, pela configuração de convocação: modelo → ids dos editais. */
export function editaisPorModelo(configs: ConfiguracoesDaConvocacao) {
  const porModelo = new Map<string, string[]>();
  configs.forEach((config, editalId) => {
    if (!config.modeloId) return;
    const editais = porModelo.get(config.modeloId) ?? [];
    editais.push(editalId);
    porModelo.set(config.modeloId, editais);
  });
  return porModelo;
}

const ORDEM_NA_LISTA: Readonly<Record<string, string>> = Object.freeze({
  proporcional: "intercalada",
  serie_mgi: "ordem do MGI",
  ordem_agsus: "ordem da AgSUS",
  posicao_fixa: "posições do edital",
});

/*
  O rótulo do modelo na lista de escolha: o nome, as cotas, a ordem e os editais que o usam.
  Em 27/11/2026, 8 dos 11 modelos tinham o mesmo nome ("Lei 15.142/2025 … 25/3/2 e 5% PCD"),
  um deles com outra cota (PPIQ 30%), e o 93/2026 acabou no modelo do 81/2026 sem ninguém ver.
  `numeroDoEdital` devolve "81/2026" (vazio = edital que a pessoa não vê: entra na contagem).
*/
export function rotuloDoModeloNaLista(
  modelo: ModeloDaConvocacao,
  editais: readonly string[],
  numeroDoEdital: (editalId: string) => string,
  editalAtual = "",
) {
  const cotas =
    categoriasDeReserva(modelo)
      .map(
        (categoria) =>
          `${categoria.sigla} ${formatarTaxa(categoria.percentual)}`,
      )
      .join(" · ") || "sem cotas";
  const ordem = ORDEM_NA_LISTA[modelo.distribuicao] ?? modelo.distribuicao;
  const outros = editais.filter((id) => id !== editalAtual);
  const numeros = outros
    .map(numeroDoEdital)
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));
  const semNumero = outros.length - numeros.length;
  const nomes =
    numeros.length > 3
      ? [...numeros.slice(0, 3), `mais ${numeros.length - 3}`]
      : numeros;
  if (semNumero > 0)
    nomes.push(semNumero === 1 ? "1 edital" : `${semNumero} editais`);
  const usos = [
    ...(editais.includes(editalAtual) ? ["este edital"] : []),
    ...nomes,
  ];
  const quem = usos.length ? `usado por ${usos.join(", ")}` : "sem uso";
  return `${modelo.nome} — ${cotas} · ${ordem} · ${quem}`;
}

/*
  A regra da chamada no cabeçalho de cada vaga da Lista de convocação: a ordem e as cotas do
  modelo ("Ordem da AgSUS · PP 25% · IND 3% · QUI 2% · PCD 5%"). Sem proporcionalidade, "Só pela
  classificação". Sem nenhuma cota no modelo (edital sem modelo), `null`: a tela avisa e oferece
  configurar. O 93/2026 ficou dias sem modelo sem ninguém ver (27/11/2026).
*/
export function regraDaChamadaNaLista(
  modelo: ModeloDaConvocacao,
  proporcionalidade: boolean,
): string | null {
  if (!proporcionalidade) return "Só pela classificação, sem cotas";
  const reservas = categoriasDeReserva(modelo);
  if (!reservas.length) return null;
  const ordem = ORDEM_NA_LISTA[modelo.distribuicao] ?? modelo.distribuicao;
  const cotas = reservas
    .map(
      (categoria) => `${categoria.sigla} ${formatarTaxa(categoria.percentual)}`,
    )
    .join(" · ");
  return `${ordem.charAt(0).toUpperCase()}${ordem.slice(1)} · ${cotas}`;
}

/** "PP 25% · IND 3% · usado por 6 editais — editar muda todos" */
export function resumoDoModelo(modelo: ModeloDaConvocacao | null | undefined) {
  if (!modelo) return "Sem modelo: tudo como ampla.";
  const reservas = categoriasDeReserva(modelo)
    .map(
      (categoria) => `${categoria.sigla} ${formatarTaxa(categoria.percentual)}`,
    )
    .join(" · ");
  const usos =
    (modelo.editais ?? 0) > 1
      ? ` · usado por ${modelo.editais} editais — editar muda todos`
      : "";
  return `${reservas || "Sem reservas"}${usos}`;
}

/* "1ª", "2ª" — feminino, porque o que se numera é a vaga. */
export const ordinalFeminino = (numero: number) => `${numero}ª`;

/*
  As regras de uma reserva numa frase, para a ficha da categoria mostrar sem
  abrir os detalhes: "Fração de 0,5 sobe · sem limite máximo · vale com
  qualquer número de vagas".
*/
export function resumoDasRegrasDaCategoria(categoria: CategoriaDaConvocacao) {
  const partes = [
    categoria.arredondamento === "sempre_acima"
      ? "Arredonda sempre para cima"
      : "Fração de 0,5 sobe",
    categoria.teto > 0
      ? `no máximo ${formatarTaxa(categoria.teto)} das vagas`
      : "sem limite máximo",
    categoria.minimo > 1
      ? `só com ${categoria.minimo} vagas ou mais`
      : "vale com qualquer número de vagas",
  ];
  if (categoria.posicoes?.length)
    partes.push(
      `posições ${categoria.posicoes.map(ordinalFeminino).join(", ")}${
        categoria.intervalo
          ? ` e depois de ${categoria.intervalo} em ${categoria.intervalo}`
          : ""
      }`,
    );
  return partes.join(" · ");
}

/** Maior total que a prévia desenha: acima disso, a faixa de posições não ajuda. */
export const LIMITE_DA_PREVIA = 300;

/*
  A prévia da ordem de chamada: com `total` vagas imediatas, quantas vão para
  cada categoria (o quadro derivado do modelo, com arredondamento, limite e
  mínimo) e quem é chamado em cada posição. É a mesma conta da convocação, sem
  candidato nenhum — o que se vê aqui é o que a lista vai seguir.

  `primeiras` traz a 1ª posição de cada reserva ("PCD na 5ª"), que é o que se
  confere contra o edital ou o simulador do MGI.
*/
export function previaDaConvocacao(total: unknown, modelo: ModeloDaConvocacao) {
  const vagas = Math.min(lerInteiro(total), LIMITE_DA_PREVIA);
  const quadro: Record<string, number> = derivarQuadro(vagas, modelo);
  const sequencia: string[] = sequenciaDeConvocacao(quadro, modelo);
  const contagem: Record<string, number> = {};
  const posicoes = sequencia.map((id, indice) => {
    contagem[id] = (contagem[id] || 0) + 1;
    const categoria = modelo.categorias.find((item) => item.id === id);
    return {
      posicao: indice + 1,
      id,
      sigla: categoria?.sigla || "—",
      rotulo: categoria?.rotulo || "—",
      reserva: !categoria?.ampla,
      tom: categoria ? modelo.categorias.indexOf(categoria) : -1,
      noGrupo: contagem[id],
      doGrupo: quadro[id] || 0,
    };
  });
  const primeiras = categoriasDeReserva(modelo).map((categoria) => ({
    id: categoria.id,
    sigla: categoria.sigla,
    posicao: posicoes.find((item) => item.id === categoria.id)?.posicao ?? null,
    vagas: quadro[categoria.id] || 0,
    minimo: categoria.minimo,
  }));
  return {
    vagas,
    quadro,
    resumo: resumirQuadro(quadro, modelo),
    posicoes,
    primeiras,
  };
}

// ── Leitura dos campos ───────────────────────────────────────────────────

export function lerInteiro(valor: unknown) {
  const numero = Math.floor(Number(valor));
  return Number.isFinite(numero) && numero > 0 ? numero : 0;
}

export function lerTaxa(valor: unknown) {
  const numero = Number(String(valor).replace(",", "."));
  if (!Number.isFinite(numero) || numero <= 0) return 0;
  return Math.min(numero, 100);
}

export const lerPosicoes = (valor: unknown) =>
  lerTermos(valor)
    .map(lerInteiro)
    .filter(Boolean)
    .sort((a, b) => a - b);

// ── Editor do modelo ─────────────────────────────────────────────────────

/*
  Cópia profunda: enquanto o editor está aberto, o modelo guardado continua a
  valer para a tabela de vagas ao lado.
*/
export function copiaDoModelo(modelo: unknown) {
  return normalizarModelo(JSON.parse(JSON.stringify(modelo)));
}

/** Identificador estável a partir do rótulo, para categoria nova. */
export function idPeloRotulo(rotulo: string) {
  return normalizarTexto(rotulo).replace(/ /g, "_") || "categoria";
}

export function acrescentarCategoria(
  modelo: ModeloDaConvocacao,
): ModeloDaConvocacao {
  const base = "nova_reserva";
  let id = base;
  let sufixo = 2;
  while (modelo.categorias.some((categoria) => categoria.id === id)) {
    id = `${base}_${sufixo}`;
    sufixo += 1;
  }
  return {
    ...modelo,
    categorias: [
      ...modelo.categorias,
      {
        id,
        rotulo: "Nova reserva",
        sigla: "NR",
        ampla: false,
        acumulavel: false,
        percentual: 0,
        arredondamento: "meio_acima",
        teto: 0,
        minimo: 0,
        termos: [],
        posicoes: [],
        intervalo: 0,
        cascata: [],
        ordem: modelo.categorias.length,
      },
    ],
  };
}

/*
  Troca a distribuição do modelo. Ao escolher a ordem do simulador do MGI, a
  cota de PCD que ainda não tem posições recebe a série dele — 5ª, 21ª e de 20
  em 20, a ordem que o STF fixou —, que não sai do percentual (100 ÷ 5
  daria a 10ª). Fica escrita nos
  campos da ficha, à vista, e não escondida no cálculo.
*/
export const SERIE_DA_PCD_NO_MGI = Object.freeze({
  posicoes: Object.freeze([5, 21]),
  intervalo: 20,
});

const ePcd = (categoria: CategoriaDaConvocacao) =>
  categoria.id === "pcd" ||
  /(^| )(pcd|deficien[a-z]*)( |$)/.test(
    normalizarTexto(`${categoria.sigla} ${categoria.rotulo}`),
  );

export function comDistribuicao(
  modelo: ModeloDaConvocacao,
  distribuicao: DistribuicaoDaConvocacao,
): ModeloDaConvocacao {
  if (!ehSerieDoMgi(distribuicao)) return { ...modelo, distribuicao };
  return {
    ...modelo,
    distribuicao,
    categorias: modelo.categorias.map((categoria) =>
      !categoria.ampla && ePcd(categoria) && !categoria.posicoes?.length
        ? {
            ...categoria,
            posicoes: [...SERIE_DA_PCD_NO_MGI.posicoes],
            intervalo: SERIE_DA_PCD_NO_MGI.intervalo,
          }
        : categoria,
    ),
  };
}

export function removerCategoria(
  modelo: ModeloDaConvocacao,
  categoriaId: string,
) {
  return {
    ...modelo,
    categorias: modelo.categorias
      .filter((item) => item.id !== categoriaId)
      // A cascata das outras não pode apontar para o que deixou de existir.
      .map((item) => ({
        ...item,
        cascata: item.cascata.filter((id) => id !== categoriaId),
      })),
  };
}

/** `mudancas` é um objeto, ou uma função da categoria atual para o objeto. */
export function alterarCategoria(
  modelo: ModeloDaConvocacao,
  categoriaId: string,
  mudancas: MudancasDaCategoria,
) {
  return {
    ...modelo,
    categorias: modelo.categorias.map((item) =>
      item.id === categoriaId
        ? {
            ...item,
            ...(typeof mudancas === "function" ? mudancas(item) : mudancas),
          }
        : item,
    ),
  };
}

/* Marcar põe o destino no fim da cascata: a ordem é a ordem em que se marca. */
export function alternarNaCascata(
  cascata: readonly string[],
  destino: string,
  marcar: boolean,
) {
  const sem = cascata.filter((id) => id !== destino);
  return marcar ? [...sem, destino] : sem;
}

/*
  As marcadas vêm primeiro, na ordem da cascata; as outras a seguir, na ordem
  do modelo. Sem isto, a lista mostrava "2º PP" antes de "1º IND" — o número
  dizia a ordem e a disposição dizia outra coisa.
*/
export function destinosDaCascata(
  categoria: CategoriaDaConvocacao,
  modelo: ModeloDaConvocacao,
) {
  return modelo.categorias
    .filter((item) => item.id !== categoria.id && !item.ampla)
    .sort((a, b) => {
      const posA = categoria.cascata.indexOf(a.id);
      const posB = categoria.cascata.indexOf(b.id);
      if (posA >= 0 && posB >= 0) return posA - posB;
      if (posA >= 0 || posB >= 0) return posA >= 0 ? -1 : 1;
      return a.ordem - b.ordem;
    });
}

/*
  A regra de acumulação depende de haver uma categoria marcada como
  acumulável. Sem nenhuma, ela degrada em silêncio para "só a de maior
  percentual" — e o gestor ficaria a achar que configurou o 91/2026.
*/
export function faltaCategoriaAcumulavel(modelo: ModeloDaConvocacao) {
  return (
    modelo.cotaMultipla === "acumula_com_acumulavel" &&
    !modelo.categorias.some((categoria) => categoria.acumulavel)
  );
}

export function somaDasReservas(modelo: ModeloDaConvocacao) {
  return categoriasDeReserva(modelo).reduce(
    (total, categoria) => total + categoria.percentual,
    0,
  );
}

/*
  Os ids das categorias acompanham o rótulo só enquanto a categoria é nova.
  Renomear "Quilombola" depois de o modelo estar em uso não pode trocar o id:
  ele é a chave da cascata e do quadro manual já gravado.
*/
export function fixarIdsNovos(modelo: ModeloDaConvocacao) {
  return {
    ...modelo,
    categorias: modelo.categorias.map((categoria) =>
      categoria.id.startsWith("nova_reserva")
        ? { ...categoria, id: idPeloRotulo(categoria.rotulo) }
        : categoria,
    ),
  };
}

/** `p_modelo` de `salvar_modelo_convocacao`: listas viajam como texto. */
export function modeloParaSalvar(modelo: ModeloDaConvocacao) {
  return {
    id: modelo.id || null,
    nome: modelo.nome,
    distribuicao: modelo.distribuicao,
    cotaMultipla: modelo.cotaMultipla,
    categorias: modelo.categorias.map((categoria, indice) => ({
      id: categoria.id,
      rotulo: categoria.rotulo,
      sigla: categoria.sigla,
      ampla: categoria.ampla,
      acumulavel: categoria.acumulavel,
      percentual: categoria.percentual,
      arredondamento: categoria.arredondamento,
      teto: categoria.teto,
      minimo: categoria.minimo,
      termos: categoria.termos.join("; "),
      posicoes: categoria.posicoes.join("; "),
      intervalo: categoria.intervalo,
      cascata: categoria.cascata.join("; "),
      ordem: indice,
    })),
  };
}
