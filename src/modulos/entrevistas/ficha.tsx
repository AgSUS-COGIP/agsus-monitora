import type {
  Avaliador,
  Convocado,
} from "../../lib/entrevistas/fila-de-conducao.ts";
import type { DadosDoEdital } from "./tipos.ts";
import type { Comparecimento } from "./cabecalho-da-ficha.tsx";
import type { OpcaoDeNota } from "./campo-de-nota.tsx";
import type { AbaDaFicha } from "./abas-da-ficha.tsx";
import type { LinhaDaMatriz } from "./matriz-de-notas.tsx";
import type {
  AspectoDaFicha,
  CompetenciaDaFicha,
  DadosDaLinha,
  EstadoLocalDaFicha,
  ModoDaFicha,
  PayloadDasNotas,
  PropriedadesDaFicha,
} from "./tipos-da-ficha.ts";
import { useEffect, useMemo, useRef, useState } from "react";
import { guardaDeAlteracoes } from "../../app/guarda-de-alteracoes.ts";
import {
  aspectosDoRoteiro,
  aspectosIncompletos,
  atribuicoesDaBanca,
  avaliaACompetencia,
  avaliacoesDoMapa,
  avaliadoresDaFicha,
  bancasDoEdital,
  calcularEntrevista,
  chaveDaNota,
  mapaDasAvaliacoes,
  mediaDosAspectos,
  motivosDoParecer,
  nomeDoCargo,
  notasAlteradas,
  podeLancarPor,
  rotuloDoLancamento,
} from "../../lib/entrevistas/conducao-de-entrevista.ts";
import { textoDaEscala } from "../../lib/entrevistas/digitacao-de-notas.ts";
import { listaBr } from "../../lib/entrevistas/resumo-da-entrevista.ts";
import {
  lerNumero,
  maximoDaCompetencia,
  minimoEmPontos,
  notaAceita,
  notaNaEscala,
  opcoesDaEscala,
  pontuacaoMaxima,
  rotuloDoPeso,
} from "../../lib/entrevistas/roteiro-de-entrevista.ts";
import { Aviso, classes, Segmentado } from "../../ui/index.ts";
import { Popover } from "../../ui/popover.tsx";
import { AbasDaFicha } from "./abas-da-ficha.tsx";
import { CabecalhoDaFicha } from "./cabecalho-da-ficha.tsx";
import { nivelDaNota } from "./campo-de-nota.tsx";
import { MatrizDeNotas } from "./matriz-de-notas.tsx";
import {
  parecerPronto,
  textoDoParecerDaEntrevista,
} from "../../lib/entrevistas/parecer-da-entrevista.ts";
import { rotuloDaVersao } from "../../lib/base/nome-da-versao.ts";
import { dataHoraBR } from "../../lib/entrevistas/entrevistas-do-painel.ts";
import {
  entrevistaConcluida,
  MOTIVOS_DA_REABERTURA_DA_ENTREVISTA,
  podeConcluirAEntrevista,
} from "../../lib/entrevistas/reabertura-da-entrevista.ts";
import { ReabrirAFicha } from "../avaliacao-documental/ficha/reabrir-a-ficha.tsx";
import { ParecerPronto } from "./parecer-pronto.tsx";
import {
  JustificativaDaBanca,
  ObservacaoDoAvaliador,
} from "./textos-da-ficha.tsx";
import { numeroBR, ResultadoDaFicha } from "./resultado-da-ficha.tsx";

/*
  Ficha de notas de um convocado, em MODO DE ANÁLISE: ocupa a área de conteúdo
  (só o menu lateral do sistema fica), no desenho da ficha da Avaliação
  documental — cabeçalho enxuto e preso (cabecalho-da-ficha.tsx), a matriz
  de notas à esquerda, o resultado vivo numa lateral (resultado-da-ficha.tsx)
  e um rodapé mínimo preso embaixo.

  Componente independente: recebe o payload do edital (`dados`: roteiro,
  banca, permissões), o convocado, a lista para anterior/próximo
  (`convocados`) e as ações (`aoSalvar`, `aoAbrir`, `aoFechar`; `copiar`
  troca a área de transferência nos testes); não depende da tela em volta.

  Com tudo lançado (ou com a falta marcada), o parecer aparece em texto
  pronto embaixo da matriz, com "Copiar parecer" (parecer-pronto.tsx), como
  na ficha da Avaliação documental.

  O lançamento normal é a secretaria passando a limpo a folha de cada
  avaliador: o modo padrão é POR AVALIADOR — uma aba por avaliador e, nela,
  a matriz competências × aspectos (ou uma coluna "Nota" sem aspectos), com
  o fluxo de planilha da matriz-de-notas.tsx. Completo um avaliador, a ficha
  passa sozinha ao próximo (o check aparece na aba); com todos completos, o
  foco vai ao botão principal. "Por competência" (para lançar ao vivo) troca
  as abas pelas competências e as linhas pelos avaliadores; a escolha fica no
  navegador (só conveniência). Digitar a primeira nota marca "Compareceu" se
  o comparecimento ainda não foi informado. Com "Faltou", a matriz some e
  fica a confirmação com o efeito no parecer.

  A prévia (calcularEntrevista, as mesmas regras do banco) muda na hora;
  depois de salvar vale o que o banco devolveu.

  Lançamento "Cada avaliador lança a sua": só as notas do membro ligado ao
  perfil ficam abertas (o administrador global lança por todos).

  Avaliador por competência (a configuração da banca diz quais competências
  cada membro avalia; padrão: todas): na aba do avaliador, as competências
  que não são dele aparecem esmaecidas ("avaliada por …"), sem células; no
  modo por competência, só os avaliadores dela. Contadores ("3/12", "faltam N
  notas") e a digitação contam só as células atribuídas; a prévia faz a
  média só de quem avalia (o banco recusa a nota fora da competência).

  Concluir e reabrir (20261117050000), como a ficha da Avaliação documental:
  com o resultado definido e tudo salvo, "Concluir" fecha a ficha; concluída,
  ela é só leitura (o banco recusa o lançamento) e o rodapé diz quem concluiu
  e quando; a coordenação do edital reabre com um motivo da lista.

  Teclado: dígitos lançam e avançam; Enter/setas andam; Ctrl+Enter salva;
  Esc volta à lista. Celular: um avaliador por vez, uma competência por
  linha com as células grandes e o teclado numérico.
*/

const CHAVE_DO_MODO = "monitora.entrevistas.ficha-de-notas.modo";
const MODOS: { valor: ModoDaFicha; rotulo: string }[] = [
  { valor: "avaliador", rotulo: "Por avaliador" },
  { valor: "competencia", rotulo: "Por competência" },
];

function lerModo(): ModoDaFicha {
  try {
    return globalThis.localStorage?.getItem(CHAVE_DO_MODO) === "competencia"
      ? "competencia"
      : "avaliador";
  } catch {
    return "avaliador";
  }
}
function guardarModo(modo: ModoDaFicha) {
  try {
    globalThis.localStorage?.setItem(CHAVE_DO_MODO, modo);
  } catch {
    /* sem armazenamento: vale só nesta abertura */
  }
}

function estadoInicial(
  dados: DadosDoEdital,
  convocado: Convocado,
  aspectos: AspectoDaFicha[],
): EstadoLocalDaFicha {
  const bancas = bancasDoEdital(dados.avaliadores);
  const mapa = mapaDasAvaliacoes(convocado.avaliacoes, aspectos);
  const observacoes = Object.fromEntries(
    (convocado.observacoes || []).map((o) => [o.avaliador, o.texto || ""]),
  );
  const banca =
    convocado.banca ?? (bancas.length === 1 ? (bancas[0] ?? null) : null);
  return {
    compareceu:
      convocado.compareceu === "S" || convocado.compareceu === "N"
        ? convocado.compareceu
        : null,
    banca,
    bancaInicial: banca,
    original: mapa,
    mapa,
    observacoesOriginais: observacoes,
    observacoes,
    justificativaOriginal: convocado.justificativa || "",
    justificativa: convocado.justificativa || "",
  };
}

/* As observações que mudaram (texto sem espaços nas pontas; vazio = apagar). */
function observacoesAlteradas(
  originais: Record<string, string>,
  atuais: Record<string, string>,
) {
  return [...new Set([...Object.keys(originais), ...Object.keys(atuais)])]
    .filter((id) => (originais[id] || "").trim() !== (atuais[id] || "").trim())
    .map((id) => ({ avaliador: id, texto: (atuais[id] || "").trim() || null }));
}

const vazio = (valor: unknown) => (valor ?? "") === "";
const horaCurta = (data: Date) =>
  data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/*
  Os motivos do parecer para a lateral, curtos: com falta, só o da falta (as
  competências sem nota não importam); várias competências sem nota viram
  uma frase só.
*/
function motivosCurtos(motivos: string[], compareceu: Comparecimento) {
  if (compareceu === "N") return motivos.slice(0, 1);
  const semNota = motivos.filter((m) => m.startsWith("Sem nota em "));
  if (semNota.length < 2) return motivos;
  const primeiro = motivos.indexOf(semNota[0] ?? "");
  const resto = motivos.filter((m) => !semNota.includes(m));
  resto.splice(primeiro, 0, `Sem nota em ${semNota.length} competências.`);
  return resto;
}

function LegendaDaEscala({
  niveis,
  destaque,
}: {
  niveis: readonly OpcaoDeNota[];
  destaque?: number;
}) {
  if (!niveis.length) return null;
  return (
    <p className="entrevistas-legenda" aria-label="Níveis da escala">
      {niveis.map((n) => (
        <span
          key={n.valor}
          className={classes(destaque === n.valor && "is-destaque")}
          title={n.descricao || undefined}
        >
          <b>{numeroBR(n.valor)}</b> {n.rotulo}
        </span>
      ))}
    </p>
  );
}

function Atalhos() {
  const linhas = [
    ["0–5", "lança e passa à próxima"],
    ["Enter · setas", "andam pela matriz"],
    ["Tab · Shift+Tab", "próxima · anterior"],
    ["Backspace", "apaga; vazia, volta"],
    ["Ctrl+Enter", "salva"],
    ["Esc", "volta à lista"],
  ];
  return (
    <Popover
      rotulo="Atalhos do teclado"
      gatilho="?"
      className="entrevistas-popover-acima"
      acao="atalhos-da-ficha"
    >
      <dl className="entrevistas-atalhos">
        {linhas.map(([tecla, efeito]) => (
          <div key={tecla}>
            <dt>
              <kbd>{tecla}</kbd>
            </dt>
            <dd>{efeito}</dd>
          </div>
        ))}
      </dl>
    </Popover>
  );
}

export function FichaDoCandidato({
  dados: dadosDoEdital,
  convocado,
  convocados,
  salvando,
  aoSalvar,
  campoDaConferencia,
  notaSinalizada,
  aoCorrigir,
  aoConcluir = undefined,
  aoReabrir = undefined,
  aoAbrir,
  aoFechar,
  copiar = undefined,
}: PropriedadesDaFicha) {
  // Concluída: só leitura (como sem permissão de editar) até a coordenação reabrir.
  const concluida = entrevistaConcluida(convocado);
  const dados = useMemo(
    () =>
      concluida ? { ...dadosDoEdital, pode_editar: false } : dadosDoEdital,
    [dadosDoEdital, concluida],
  );
  const roteiro = dados.configuracao?.roteiro || null;
  const arredondamento = dados.configuracao?.arredondamento ?? null;
  const aspectos = useMemo(() => aspectosDoRoteiro(roteiro), [roteiro]);
  const [f, setF] = useState(() => estadoInicial(dados, convocado, aspectos));
  const [erro, setErro] = useState("");
  const [modo, setModo] = useState(lerModo);
  const [aba, setAba] = useState<string | null>(null);
  const [emFoco, setEmFoco] = useState<string | null>(null);
  const [salvoEm, setSalvoEm] = useState<Date | null>(null);
  const [pedidoDeAvanco, setPedidoDeAvanco] = useState(0);
  const [focarNaAba, setFocarNaAba] = useState<string | null>(null);
  const principal = useRef<HTMLButtonElement | null>(null);

  /*
    O payload novo é a verdade só com a ficha limpa ou logo depois do próprio
    salvamento: voltar à tela relê o edital (conduzir.tsx, render()) e não
    pode apagar as notas que ainda não foram salvas.
  */
  const sujoRef = useRef(false);
  const recomecarAoChegar = useRef(false);
  useEffect(() => {
    if (sujoRef.current && !recomecarAoChegar.current) return;
    recomecarAoChegar.current = false;
    setF(estadoInicial(dados, convocado, aspectos));
  }, [dados, convocado, aspectos]);
  useEffect(() => {
    globalThis.scrollTo?.({ top: 0 });
  }, [convocado.id]);

  const competencias = useMemo(
    () =>
      (roteiro?.competencias || [])
        .slice()
        .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0)),
    [roteiro],
  );
  const bancas = bancasDoEdital(dados.avaliadores);
  const avaliadores = avaliadoresDaFicha(dados.avaliadores, convocado, f.banca);
  const avalia = (a: Avaliador, c: CompetenciaDaFicha) =>
    avaliaACompetencia(a, c.id, competencias);
  const atribuicoes = useMemo(
    () => atribuicoesDaBanca(dados.avaliadores, competencias),
    [dados.avaliadores, competencias],
  );
  const resultado = useMemo(
    () =>
      calcularEntrevista({
        roteiro,
        arredondamento,
        compareceu: f.compareceu,
        avaliacoes: avaliacoesDoMapa(f.mapa, aspectos),
        atribuicoes,
      }),
    [roteiro, f.compareceu, f.mapa, aspectos, atribuicoes, arredondamento],
  );
  const motivos = motivosCurtos(
    motivosDoParecer(resultado, f.compareceu, roteiro),
    f.compareceu,
  );
  const alteradas = notasAlteradas(f.original, f.mapa, aspectos);
  // Para o rodapé: as células mudadas (com aspectos, uma nota do banco são vários aspectos).
  const celulasAlteradas = [
    ...new Set([...Object.keys(f.original), ...Object.keys(f.mapa)]),
  ].filter(
    (chave) => lerNumero(f.original[chave]) !== lerNumero(f.mapa[chave]),
  ).length;
  const incompletas = aspectosIncompletos(f.mapa, aspectos);
  const mudouComparecimento = Boolean(
    f.compareceu && f.compareceu !== (convocado.compareceu || null),
  );
  // Sujo só pelo que a pessoa mudou; a banca única preenchida sozinha não conta.
  const mudouBanca = f.banca !== null && f.banca !== f.bancaInicial;
  const bancaDiferenteDoBanco =
    f.banca !== null && Number(f.banca) !== Number(convocado.banca ?? NaN);
  const invalidas = Object.entries(f.mapa).filter(([chave, valor]) => {
    if (vazio(valor)) return false;
    const competencia = competencias.find((c) => c.id === chave.split("|")[0]);
    return (
      competencia && !notaAceita(roteiro, competencia, valor, f.original[chave])
    );
  }).length;
  const algumEditavel = avaliadores.some((a) => podeLancarPor(dados, a));
  const lista = convocados?.length ? convocados : dados.convocados || [];
  const posicao = lista.findIndex((c) => c.id === convocado.id);
  const anterior = posicao > 0 ? (lista[posicao - 1] ?? null) : null;
  const proximo = posicao >= 0 ? lista[posicao + 1] || null : null;
  const maxima = pontuacaoMaxima(competencias);
  const modoAvaliador = dados.configuracao?.lancamento === "AVALIADOR";
  const obsAlteradas = observacoesAlteradas(
    f.observacoesOriginais,
    f.observacoes,
  );
  const mudouJustificativa =
    f.justificativa.trim() !== f.justificativaOriginal.trim();
  const sujo =
    alteradas.length > 0 ||
    mudouComparecimento ||
    mudouBanca ||
    obsAlteradas.length > 0 ||
    mudouJustificativa;
  sujoRef.current = sujo;
  // Notas não salvas: o F5 e o fechar pedem confirmação, a versão nova do
  // sistema espera e a página desligada não fecha (guarda-de-alteracoes.ts).
  useEffect(
    () =>
      guardaDeAlteracoes.registrar({
        comAlteracoes: () => sujoRef.current,
        naoGuardado: () => sujoRef.current,
      }),
    [],
  );
  const faltou = f.compareceu === "N";
  const [tentouSalvar, setTentouSalvar] = useState(false);
  const campoDaJustificativa = useRef<HTMLTextAreaElement | null>(null);
  // A mesma regra do banco (lancar_notas_entrevista): Inapto ou Faltou pedem a justificativa.
  const justificativaObrigatoria = faltou || resultado.parecer === "INAPTO";
  const motivoDaJustificativa = faltou ? "Faltou" : "Inapto";
  const faltaJustificativa =
    justificativaObrigatoria && !f.justificativa.trim();
  const mudarObservacao = (avaliador: string, texto: string) =>
    setF((atual) => ({
      ...atual,
      observacoes: { ...atual.observacoes, [avaliador]: texto },
    }));
  const mostrarBanca =
    bancas.length > 1 ||
    (convocado.banca !== null &&
      convocado.banca !== undefined &&
      !bancas.includes(Number(convocado.banca)));

  /* As células de uma competência × avaliador (uma por aspecto, ou uma só). */
  const chavesDe = (c: CompetenciaDaFicha, a: Avaliador) =>
    aspectos.length
      ? aspectos.map((x) => ({
          chave: chaveDaNota(c.id, a.id, x.id),
          nome: x.nome || "",
        }))
      : [{ chave: chaveDaNota(c.id, a.id), nome: "" }];
  const valida = (c: CompetenciaDaFicha, chave: string) =>
    !vazio(f.mapa[chave]) &&
    notaAceita(roteiro, c, f.mapa[chave], f.original[chave]);
  const [campoDestacado] = useState(() => {
    if (!campoDaConferencia || faltou || !roteiro) return null;
    for (const avaliador of avaliadores) {
      if (!podeLancarPor(dados, avaliador)) continue;
      for (const competencia of competencias) {
        if (!avalia(avaliador, competencia)) continue;
        const alvo = chavesDe(competencia, avaliador).find(({ chave }) => {
          const valor = f.mapa[chave];
          return campoDaConferencia === "nota-ausente"
            ? vazio(valor)
            : !vazio(valor) &&
                (notaSinalizada === undefined ||
                  lerNumero(valor) === notaSinalizada) &&
                !notaNaEscala(roteiro, competencia, valor);
        });
        if (alvo)
          return {
            chave: alvo.chave,
            avaliador: avaliador.id,
            competencia: competencia.id,
          };
      }
    }
    return null;
  });
  const escalaDe = useMemo(() => {
    const porMaximo = new Map<
      string,
      Pick<LinhaDaMatriz, "opcoes" | "escala" | "decimal">
    >();
    return (c: CompetenciaDaFicha) => {
      const chave = String(c.nota_maxima);
      const existente = porMaximo.get(chave);
      if (existente) return existente;
      const opcoes = opcoesDaEscala(roteiro, c.nota_maxima);
      const escala = {
        opcoes,
        escala: textoDaEscala(opcoes.map((o) => o.valor)),
        decimal: opcoes.some((o) => !Number.isInteger(o.valor)),
      };
      porMaximo.set(chave, escala);
      return escala;
    };
  }, [roteiro]);

  const contar = (
    pares: readonly (readonly [CompetenciaDaFicha, string])[],
  ) => ({
    preenchidas: pares.filter(([c, chave]) => valida(c, chave)).length,
    total: pares.length,
  });
  // Só as células atribuídas: as competências que o avaliador avalia.
  const paresDoAvaliador = (a: Avaliador) =>
    competencias
      .filter((c) => avalia(a, c))
      .flatMap((c) => chavesDe(c, a).map((x) => [c, x.chave] as const));
  const paresDaCompetencia = (c: CompetenciaDaFicha) =>
    avaliadores
      .filter((a) => avalia(a, c))
      .flatMap((a) => chavesDe(c, a).map((x) => [c, x.chave] as const));
  const progresso = contar(avaliadores.flatMap(paresDoAvaliador));

  const abas: (AbaDaFicha & { editavel: boolean })[] =
    modo === "avaliador"
      ? avaliadores.map((a) => ({
          id: a.id,
          titulo: a.nome || "",
          detalhe: [a.origem, a.ativo === false ? "saiu da banca" : ""]
            .filter(Boolean)
            .join(" · "),
          ...contar(paresDoAvaliador(a)),
          pendente: incompletas.some((x) => x.avaliador === a.id),
          editavel: podeLancarPor(dados, a),
        }))
      : competencias.map((c, i) => ({
          id: c.id,
          titulo: `${i + 1}. ${c.nome}`,
          ...contar(paresDaCompetencia(c)),
          pendente: incompletas.some((x) => x.competencia === c.id),
          editavel: avaliadores.some(
            (a) => avalia(a, c) && podeLancarPor(dados, a),
          ),
        }));
  const abaPadrao =
    abas.find((x) => x.id === campoDestacado?.[modo]) ||
    abas.find((x) => x.editavel && x.preenchidas < x.total) ||
    abas.find((x) => x.editavel) ||
    abas[0];
  const ativa = abas.find((x) => x.id === aba) || abaPadrao || null;
  /* A aba padrão fica fixa ao abrir (e ao trocar o modo): completar não a troca por baixo. */
  const abriu = useRef(false);
  useEffect(() => {
    if (ativa && ativa.id !== aba) setAba(ativa.id);
    // Ao abrir (com teclado), o foco já vai para a primeira célula vazia.
    if (ativa && !abriu.current) {
      abriu.current = true;
      if (globalThis.matchMedia?.("(pointer: coarse)").matches !== true)
        setFocarNaAba(ativa.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só a troca da aba ativa (pelo id) dispara, não cada novo objeto.
  }, [ativa?.id, aba]);
  const abasRef = useRef(abas);
  abasRef.current = abas;

  /* Fim da matriz: com a aba completa, passa à próxima incompleta (ou ao botão principal). */
  useEffect(() => {
    if (!pedidoDeAvanco) return undefined;
    const atuais = abasRef.current;
    const i = atuais.findIndex((x) => x.id === ativa?.id);
    const atual = atuais[i];
    if (!atual || atual.preenchidas < atual.total) return undefined;
    const falta = (x: (typeof abas)[number]) =>
      x.editavel && x.preenchidas < x.total;
    const seguinte =
      atuais.slice(i + 1).find(falta) || atuais.slice(0, i).find(falta);
    const t = setTimeout(() => {
      if (seguinte) {
        setFocarNaAba(seguinte.id);
        setAba(seguinte.id);
      } else principal.current?.focus();
    }, 380);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só a cada pedido: o resto é lido no momento.
  }, [pedidoDeAvanco]);

  const linhas = !ativa
    ? []
    : modo === "avaliador"
      ? competencias.flatMap((c, i) => {
          const a = avaliadores.find((x) => x.id === ativa.id);
          if (!a) return [];
          if (a && !avalia(a, c))
            return linhaNaoAtribuida({
              id: c.id,
              titulo: `${i + 1}. ${c.nome}`,
              c,
              a,
            });
          return linhaDaMatriz({
            id: c.id,
            titulo: `${i + 1}. ${c.nome}`,
            detalhe: detalheDaCompetencia(c),
            descricao: c.descricao || undefined,
            c,
            a,
          });
        })
      : avaliadores
          .filter((a) => {
            const c = competencias.find((x) => x.id === ativa.id);
            return !c || avalia(a, c);
          })
          .flatMap((a) => {
            const c = competencias.find((x) => x.id === ativa.id);
            if (!c) return [];
            return linhaDaMatriz({
              id: a.id,
              titulo: a.nome || "",
              detalhe: [a.origem, a.ativo === false ? "saiu da banca" : ""]
                .filter(Boolean)
                .join(" · "),
              c,
              a,
            });
          });

  function detalheDaCompetencia(c: CompetenciaDaFicha | undefined) {
    if (!c) return "";
    const minimo = minimoEmPontos(c);
    const peso = rotuloDoPeso(c.peso);
    return [
      minimo !== null ? `mín. ${numeroBR(minimo)}` : "",
      peso ? `peso ${peso}` : "",
      c.avaliacao === "GRUPO" ? "em grupo" : "",
    ]
      .filter(Boolean)
      .join(" · ");
  }

  /* A competência que não é deste avaliador: esmaecida, sem células, com quem a avalia. */
  function linhaNaoAtribuida({
    id,
    titulo,
    c,
    a,
  }: DadosDaLinha): LinhaDaMatriz {
    const outros = avaliadores
      .filter((x) => x.id !== a.id && avalia(x, c))
      .map((x) => x.nome || "");
    return {
      id,
      titulo,
      ...escalaDe(c),
      media: null,
      abaixoDoMinimo: false,
      incompleta: false,
      celulas: [],
      aviso: outros.length
        ? `avaliada por ${listaBr(outros)}`
        : "ninguém desta banca avalia",
    };
  }

  function linhaDaMatriz({
    id,
    titulo,
    detalhe,
    descricao,
    c,
    a,
  }: DadosDaLinha): LinhaDaMatriz {
    const editavel = podeLancarPor(dados, a);
    const campos = chavesDe(c, a);
    const media = aspectos.length
      ? mediaDosAspectos(
          aspectos,
          Object.fromEntries(
            aspectos.map((x) => [x.id, f.mapa[chaveDaNota(c.id, a.id, x.id)]]),
          ),
        )
      : null;
    const minimo = minimoEmPontos(c);
    const peso = lerNumero(c.peso) ?? 1;
    return {
      id,
      titulo,
      detalhe,
      descricao,
      ...escalaDe(c),
      media,
      abaixoDoMinimo:
        media !== null && minimo !== null && media * peso < minimo,
      incompleta: incompletas.some(
        (x) => x.competencia === c.id && x.avaliador === a.id,
      ),
      celulas: campos.map((campo) => {
        const valor = f.mapa[campo.chave] ?? "";
        return {
          chave: campo.chave,
          valor,
          rotulo: `Nota de ${a.nome} em ${c.nome}${campo.nome ? ` · ${campo.nome}` : ""}`,
          editavel,
          invalida:
            valor !== "" &&
            !valor.endsWith(",") &&
            !notaAceita(roteiro, c, valor, f.original[campo.chave]),
        };
      }),
    };
  }

  const mudarNota = (chave: string, valor: string) =>
    setF((atual) => ({
      ...atual,
      compareceu: atual.compareceu || (vazio(valor) ? null : "S"),
      mapa: { ...atual.mapa, [chave]: valor },
    }));

  function trocarModo(novo: ModoDaFicha) {
    setModo(novo);
    setAba(null);
    guardarModo(novo);
  }

  function podeSair() {
    if (!sujo) return true;
    return (
      globalThis.confirm?.("Sair sem salvar as notas desta ficha?") === true
    );
  }
  const voltar = () => {
    if (podeSair()) aoFechar();
  };
  const ir = (alvo: Convocado | null) => {
    if (alvo && podeSair()) aoAbrir(alvo.id);
  };
  const voltarRef = useRef(voltar);
  voltarRef.current = voltar;
  useEffect(() => {
    const aoTeclar = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape" || ev.defaultPrevented) return;
      if (document.querySelector(".modal.show, .ui-gaveta")) return;
      ev.preventDefault();
      voltarRef.current();
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, []);

  async function salvar({ abrirProximo = false } = {}) {
    setErro("");
    setTentouSalvar(true);
    if (invalidas) {
      setErro("Há notas fora da escala do roteiro; corrija antes de salvar.");
      return;
    }
    const incompleta = incompletas[0];
    if (incompleta && !faltou) {
      const c = competencias.find((x) => x.id === incompleta.competencia);
      const a = avaliadores.find((x) => x.id === incompleta.avaliador);
      setAba((modo === "avaliador" ? a?.id : c?.id) ?? null);
      setErro(
        `Complete os ${aspectos.length} aspectos de ${a?.nome || "um avaliador"} em “${c?.nome || ""}” (ou apague todos).`,
      );
      return;
    }
    if (faltaJustificativa) {
      setErro(
        `Escreva a justificativa da banca: ela é obrigatória para ${motivoDaJustificativa}.`,
      );
      campoDaJustificativa.current?.focus();
      return;
    }
    if (!sujo) {
      if (abrirProximo && proximo) aoAbrir(proximo.id);
      else setErro("Nada mudou nesta ficha.");
      return;
    }
    const p: PayloadDasNotas = { notas: alteradas };
    if (obsAlteradas.length) p.observacoes = obsAlteradas;
    if (mudouJustificativa) p.justificativa = f.justificativa.trim() || null;
    if (mudouComparecimento || bancaDiferenteDoBanco) {
      if (f.compareceu) p.compareceu = f.compareceu;
      if (f.banca !== null) p.banca = Number(f.banca);
    }
    recomecarAoChegar.current = true;
    const resposta = await aoSalvar(p);
    if (resposta?.erro) {
      recomecarAoChegar.current = false;
      setErro(resposta.erro);
      return;
    }
    setSalvoEm(new Date());
    if (resposta?.ok && aoCorrigir) {
      aoCorrigir();
      return;
    }
    if (abrirProximo && proximo) aoAbrir(proximo.id);
  }

  async function concluir() {
    setErro("");
    const resposta = await aoConcluir?.();
    if (resposta?.erro) setErro(resposta.erro);
  }

  const niveis =
    roteiro?.escala === "NIVEIS" && competencias[0]
      ? escalaDe(competencias[0]).opcoes.filter((o) => o.rotulo)
      : [];
  const valorEmFoco = emFoco ? f.mapa[emFoco] : undefined;
  const destaque =
    valorEmFoco !== undefined && valorEmFoco !== ""
      ? nivelDaNota(niveis, valorEmFoco)?.valor
      : undefined;
  const competenciaAtiva =
    modo === "competencia" && ativa
      ? resultado.competencias.find((x) => x.id === ativa.id)
      : null;
  // Parecer definitivo só com tudo lançado; antes, a lateral é uma prévia neutra.
  const faltamNotas = progresso.total - progresso.preenchidas;
  const pendencia = faltou
    ? ""
    : faltamNotas > 0
      ? faltamNotas === 1
        ? "falta 1 nota"
        : `faltam ${faltamNotas} notas`
      : f.compareceu !== "S"
        ? "falta o comparecimento"
        : "";
  const tom = pendencia
    ? "neutro"
    : resultado.parecer === "APTO"
      ? "ok"
      : resultado.parecer === "INAPTO"
        ? "reprova"
        : "neutro";
  const estadoDaGravacao = salvando
    ? { tom: "salvando", texto: "Salvando…" }
    : sujo
      ? {
          tom: "pendente",
          texto: celulasAlteradas
            ? `${celulasAlteradas} ${celulasAlteradas === 1 ? "nota alterada" : "notas alteradas"}, sem salvar`
            : "Alterações sem salvar",
        }
      : salvoEm
        ? { tom: "salvo", texto: `Salvo às ${horaCurta(salvoEm)}` }
        : { tom: "salvo", texto: "Sem alterações" };
  const podeConcluir =
    Boolean(aoConcluir) &&
    podeConcluirAEntrevista({
      podeEditar: Boolean(dadosDoEdital.pode_editar),
      concluida,
      sujo,
      pendencia,
      compareceu: f.compareceu,
    }) &&
    !faltaJustificativa;

  return (
    <section
      className="entrevistas-analise"
      id="entrevistasFichaDoCandidato"
      aria-labelledby="entrevistasFichaTitulo"
      data-tour="entrevistas-ficha"
    >
      <CabecalhoDaFicha
        candidato={convocado.candidato || ""}
        codigo={convocado.codigo}
        vaga={convocado.vaga}
        cargo={nomeDoCargo(convocado.cargo)}
        modalidade={convocado.modalidade}
        notaDaAnalise={convocado.nota_analise}
        roteiro={roteiro}
        aspectos={aspectos.length}
        lancamento={rotuloDoLancamento(dados.configuracao?.lancamento)}
        gravado={{
          nota: convocado.nota ?? null,
          parecer: convocado.parecer || "SEM_PARECER",
        }}
        compareceu={f.compareceu}
        podeEditar={Boolean(dados.pode_editar)}
        salvando={salvando}
        aoMudarComparecimento={(compareceu) =>
          setF((atual) => ({ ...atual, compareceu }))
        }
        bancas={bancas}
        banca={f.banca}
        mostrarBanca={mostrarBanca}
        aoMudarBanca={(banca) => setF((atual) => ({ ...atual, banca }))}
        posicao={posicao}
        total={lista.length}
        anterior={anterior}
        proximo={proximo}
        aoAnterior={() => ir(anterior)}
        aoProximo={() => ir(proximo)}
        aoVoltar={voltar}
      />

      <form
        className="entrevistas-analise-formulario"
        onSubmit={(e) => {
          e.preventDefault();
          void salvar();
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey)) return;
          e.preventDefault();
          if (dados.pode_editar && !salvando) void salvar();
        }}
      >
        <div className="entrevistas-analise-grade">
          <div className="entrevistas-analise-principal">
            {!roteiro ? (
              <Aviso tom="warning">
                Configure a entrevista do edital antes de lançar notas.
              </Aviso>
            ) : null}

            {roteiro && faltou ? (
              <div className="entrevistas-falta" role="status">
                <i className="fa-solid fa-user-xmark" aria-hidden="true" />
                <div>
                  <strong>Faltou à entrevista</strong>
                  <p>
                    {roteiro.ausencia_elimina !== false
                      ? "A ausência elimina neste roteiro: parecer Inapto, total 0."
                      : "Neste roteiro a ausência não elimina; o total fica 0."}
                  </p>
                </div>
              </div>
            ) : null}

            {roteiro && !faltou && avaliadores.length ? (
              <div className="entrevistas-folha">
                <div className="entrevistas-folha-topo">
                  <AbasDaFicha
                    rotulo={
                      modo === "avaliador" ? "Avaliadores" : "Competências"
                    }
                    abas={abas}
                    ativa={ativa?.id || ""}
                    idDoPainel="entrevistasFichaPainel"
                    modo={modo}
                    aoEscolher={(id) => {
                      setFocarNaAba(null);
                      setAba(id);
                    }}
                  />
                  <Segmentado
                    rotulo="Lançar"
                    className="entrevistas-modo-da-ficha"
                    tour="entrevistas-ficha-modo"
                    opcoes={MODOS}
                    valor={modo}
                    aoMudar={trocarModo}
                  />
                </div>
                {modoAvaliador && dados.pode_editar && !dados.admin_global ? (
                  <p className="entrevistas-folha-nota">
                    Você lança só as suas notas.
                    {algumEditavel
                      ? ""
                      : " Nenhum membro desta banca está ligado ao seu perfil."}
                  </p>
                ) : null}
                <div
                  id="entrevistasFichaPainel"
                  role="tabpanel"
                  className="entrevistas-folha-corpo"
                >
                  {competenciaAtiva && ativa ? (
                    <div className="entrevistas-folha-titulo">
                      <h3>{ativa.titulo}</h3>
                      <p className="entrevistas-folha-resumo">
                        {[
                          detalheDaCompetencia(
                            competencias.find((c) => c.id === ativa.id),
                          ),
                          `média da banca ${numeroBR(competenciaAtiva.media)}`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                  ) : null}
                  <MatrizDeNotas
                    key={`${modo}:${ativa?.id}:${f.banca}`}
                    rotulo={`Notas · ${ativa?.titulo || ""}`}
                    colunas={
                      aspectos.length
                        ? aspectos.map((x) => ({
                            id: x.id,
                            nome: x.nome || "",
                          }))
                        : [{ id: "nota", nome: "Nota" }]
                    }
                    linhas={linhas}
                    mostrarMedia={aspectos.length > 0}
                    desabilitado={salvando}
                    focarAoMontar={Boolean(ativa && focarNaAba === ativa.id)}
                    chaveEmDestaque={campoDestacado?.chave}
                    aoMudar={mudarNota}
                    aoFim={() => setPedidoDeAvanco((n) => n + 1)}
                    aoFocar={setEmFoco}
                  />
                  {modo === "competencia" && ativa && !linhas.length ? (
                    <Aviso tom="warning">
                      Ninguém desta banca avalia esta competência. Ajuste na
                      configuração da banca.
                    </Aviso>
                  ) : null}
                  <LegendaDaEscala niveis={niveis} destaque={destaque} />
                  {modo === "avaliador" && ativa
                    ? (() => {
                        const a = avaliadores.find((x) => x.id === ativa.id);
                        return a ? (
                          <ObservacaoDoAvaliador
                            key={a.id}
                            nome={a.nome || ""}
                            valor={f.observacoes[a.id] || ""}
                            editavel={
                              Boolean(dados.pode_editar) &&
                              podeLancarPor(dados, a) &&
                              !salvando
                            }
                            aoMudar={(texto) => mudarObservacao(a.id, texto)}
                          />
                        ) : null;
                      })()
                    : null}
                  {modo === "competencia" ? (
                    <div
                      className="entrevistas-observacoes"
                      aria-label="Observações dos avaliadores"
                    >
                      <h4 className="entrevistas-subtitulo">
                        Observações dos avaliadores{" "}
                        <small>(opcionais, sobre a entrevista toda)</small>
                      </h4>
                      {avaliadores.map((a) => (
                        <ObservacaoDoAvaliador
                          key={a.id}
                          nome={a.nome || ""}
                          comNome
                          valor={f.observacoes[a.id] || ""}
                          editavel={
                            Boolean(dados.pode_editar) &&
                            podeLancarPor(dados, a) &&
                            !salvando
                          }
                          aoMudar={(texto) => mudarObservacao(a.id, texto)}
                        />
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : roteiro && !faltou ? (
              <Aviso tom="warning">
                Nenhum membro na banca {f.banca ?? ""}. Cadastre a banca na
                configuração.
              </Aviso>
            ) : null}
            {roteiro ? (
              <JustificativaDaBanca
                valor={f.justificativa}
                obrigatoria={justificativaObrigatoria}
                motivo={motivoDaJustificativa}
                editavel={Boolean(dados.pode_editar) && !salvando}
                mostrarErro={tentouSalvar}
                campoRef={campoDaJustificativa}
                aoMudar={(justificativa) =>
                  setF((atual) => ({ ...atual, justificativa }))
                }
              />
            ) : null}
            {roteiro && parecerPronto(resultado.parecer, pendencia) ? (
              <ParecerPronto
                texto={textoDoParecerDaEntrevista({
                  candidato: convocado.candidato || "",
                  codigo: convocado.codigo,
                  edital: dados.edital?.edital,
                  vaga: convocado.vaga,
                  cargo: nomeDoCargo(convocado.cargo),
                  roteiro: roteiro.nome,
                  versao: rotuloDaVersao({
                    versao: roteiro.versao,
                    nome: roteiro.nome_versao,
                  }),
                  avaliadores,
                  competencias: competencias.map((c) => {
                    const linha = resultado.competencias.find(
                      (x) => x.id === c.id,
                    );
                    return {
                      nome: c.nome,
                      nota: linha?.nota ?? null,
                      maximo: maximoDaCompetencia(c) ?? 0,
                      minimo: linha?.minimo ?? null,
                    };
                  }),
                  total: resultado.total,
                  maxima,
                  minimoTotal: resultado.minimoTotal,
                  parecer: resultado.parecer,
                  motivos: motivosDoParecer(resultado, f.compareceu, roteiro),
                  faltou,
                  ausenciaElimina: roteiro.ausencia_elimina !== false,
                  justificativa: f.justificativa,
                })}
                sujo={sujo}
                copiar={copiar}
              />
            ) : null}
          </div>
          {roteiro ? (
            <ResultadoDaFicha
              parecer={resultado.parecer}
              total={resultado.total}
              maxima={maxima}
              minimoTotal={resultado.minimoTotal}
              abaixoDoMinimoTotal={resultado.abaixoDoMinimoTotal}
              competencias={competencias.map((c) => {
                const linha = resultado.competencias.find((x) => x.id === c.id);
                return {
                  id: c.id,
                  nome: c.nome,
                  nota: linha?.nota ?? null,
                  maximo: maximoDaCompetencia(c) ?? 0,
                  minimo: linha?.minimo ?? null,
                  abaixoDoMinimo: Boolean(linha?.abaixoDoMinimo),
                  eliminatoria: Boolean(linha?.eliminatoria),
                };
              })}
              motivos={motivos}
              lancadas={progresso.preenchidas}
              esperadas={progresso.total}
              faltou={faltou}
              pendencia={pendencia}
            />
          ) : null}
        </div>

        {concluida && roteiro ? (
          <div className="entrevistas-analise-barra" data-concluida="">
            <span
              className="entrevistas-gravacao"
              data-estado="concluida"
              role="status"
            >
              <i className="fa-solid fa-lock" aria-hidden="true" /> Concluída
              {convocado.concluida_por ? ` por ${convocado.concluida_por}` : ""}
              {dataHoraBR(convocado.concluida_em)
                ? ` em ${dataHoraBR(convocado.concluida_em)}`
                : ""}
            </span>
            <span className="entrevistas-rodape-resultado" data-tom={tom}>
              {numeroBR(resultado.total)} / {numeroBR(maxima)}
            </span>
            {erro ? (
              <span className="entrevistas-analise-erro" role="alert">
                {erro}
              </span>
            ) : null}
            {dadosDoEdital.pode_reabrir && aoReabrir ? (
              <ReabrirAFicha
                className="entrevistas-reabrir"
                motivos={MOTIVOS_DA_REABERTURA_DA_ENTREVISTA}
                loja={{
                  reabrir: async (motivo, complemento) => {
                    const r = await aoReabrir(motivo, complemento);
                    return r?.erro ? { ok: false, erro: r.erro } : { ok: true };
                  },
                }}
              />
            ) : null}
            {proximo ? (
              <button
                type="button"
                ref={principal}
                className="btn"
                onClick={() => ir(proximo)}
              >
                <span>
                  <span className="entrevistas-so-largo">Abrir o </span>
                  próximo
                </span>
                <i className="fa-solid fa-arrow-right" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        ) : null}
        {dados.pode_editar && roteiro ? (
          <div className="entrevistas-analise-barra">
            <span
              className="entrevistas-gravacao"
              data-estado={estadoDaGravacao.tom}
              role="status"
            >
              {estadoDaGravacao.texto}
            </span>
            <span className="entrevistas-rodape-resultado" data-tom={tom}>
              {numeroBR(resultado.total)} / {numeroBR(maxima)}
            </span>
            {erro ? (
              <span className="entrevistas-analise-erro" role="alert">
                {erro}
              </span>
            ) : faltaJustificativa ? (
              <button
                type="button"
                className="entrevistas-falta-para-salvar"
                data-acao="ir-para-justificativa"
                onClick={() => campoDaJustificativa.current?.focus()}
              >
                <i
                  className="fa-solid fa-circle-exclamation"
                  aria-hidden="true"
                />{" "}
                Falta a justificativa da banca
              </button>
            ) : null}
            <Atalhos />
            <button
              type="submit"
              ref={proximo ? undefined : principal}
              className={proximo ? "btn secondary" : "btn"}
              disabled={salvando}
            >
              {salvando ? "Salvando…" : "Salvar"}
            </button>
            {podeConcluir ? (
              <button
                type="button"
                className="btn secondary"
                data-acao="concluir-entrevista"
                disabled={salvando}
                onClick={() => void concluir()}
              >
                <i className="fa-solid fa-lock" aria-hidden="true" />
                Concluir
              </button>
            ) : null}
            {proximo ? (
              <button
                type="button"
                ref={principal}
                className="btn"
                disabled={salvando}
                onClick={() => void salvar({ abrirProximo: true })}
              >
                <span>
                  Salvar e{" "}
                  <span className="entrevistas-so-largo">abrir o </span>
                  próximo
                </span>
                <i className="fa-solid fa-arrow-right" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        ) : null}
      </form>
    </section>
  );
}
