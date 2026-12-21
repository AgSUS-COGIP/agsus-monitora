// @vitest-environment node
import { tituloDaVaga, vagaECargo } from "../src/lib/aprovados/vaga-e-cargo.ts";
import { bloco } from "./apoio/bloco.ts";
import {
  buscaDaCentralDasEntrevistas,
  ehAbaDosAprovados,
  ehTipoDaCentral,
  podeAbrirCentralDasEntrevistas,
  podeVerEntrevistasNaCentral,
} from "../src/lib/aprovados/central-de-convocacoes.ts";
import { describe, expect, it, beforeAll, beforeEach, vi } from "vitest";
import {
  bancasDoPerfil,
  copiaParaOCampo,
  validadeDaCopia,
} from "../src/lib/entrevistas/conducao-para-o-campo.ts";
import {
  modeloDeReferencia,
  normalizarModelo,
  modeloEmBranco,
} from "../src/lib/aprovados/carta-de-convocacao/modelo-de-convocacao.ts";
import {
  derivarQuadro,
  montarConvocacaoDaVaga,
  sequenciaDeConvocacao,
  estaForaDaFila,
  jaFoiChamado,
  statusNaFila,
  montarListaDeConvocacao,
  repetidosNoEdital,
  situacaoNaChamada,
  quadroVazio,
} from "../src/lib/aprovados/lista-convocacao-rules.ts";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { erroDe, uma } from "./apoio/banco-dos-robos.ts";
import { moldeDeBanco } from "./apoio/molde-de-banco.ts";
import {
  agendaPorCandidato,
  conflitosDaAgenda,
  convocadosDaLista,
  diasDaRegra,
  gerarAgenda,
  gerarXlsxDaAgenda,
  horariosDaRegra,
  horariosLivres,
  itensParaSalvar,
  juntarComConvocados,
  lerDias,
  linhasDaAgenda,
  moverNaAgenda,
  normalizarRegraDaAgenda,
  ordenarConvocados,
  temAjusteManual,
  textoDaDuracao,
  trocarNaAgenda,
  validarRegraDaAgenda,
} from "../src/lib/entrevistas/agenda-das-entrevistas.ts";
import {
  type ConvocadoDaAgenda,
  type ItemDaAgenda,
} from "../src/lib/entrevistas/tipos-da-agenda.ts";
import { definido } from "./definido.ts";
import {
  acompanharCasamento,
  casamentoLido,
  numerosDoCasamento,
  pedidoLido,
  textoDoCasamentoParado,
  type CasamentoDaLista,
} from "../src/lib/aprovados/casamento-da-lista.ts";
import {
  lerModelosDoBanco,
  lerConfiguracoesDoBanco,
  configuracaoDaVaga,
  argumentosDaConfiguracao,
  rascunhoDoFormulario,
} from "../src/lib/aprovados/carta-de-convocacao/configuracao-de-convocacao.ts";
import {
  diferencaDoEdital,
  lerQuadroOficial,
} from "../src/lib/aprovados/carta-de-convocacao/quadro-do-edital-na-convocacao.ts";
import {
  linhaPeloNome,
  linhasEmTokens,
  tokensDaVaga,
} from "../src/lib/editais/quadro-da-vaga-pelo-nome.ts";
import type {
  ModeloDaConvocacao,
  VagaDoFormulario,
} from "../src/lib/aprovados/carta-de-convocacao/tipos-da-configuracao-de-convocacao.ts";
import { criarEstadoDaListaDeAprovados } from "../src/modulos/aprovados/estado.ts";
import { vistaDaLista } from "../src/lib/base/ativos-e-historico.ts";
import {
  separarAprovados,
  vistaDoPedido,
} from "../src/lib/aprovados/ativos-e-historico-dos-aprovados.ts";
import { clienteDosAprovados } from "./clientes-falsos.ts";
import { expandirCandidatosCompactos } from "../src/lib/aprovados/candidatos-aprovados-compactos.ts";
import {
  STATUS_DO_CANDIDATO,
  matriculaNormalizada,
  outrasLinhasContratadasDaMatricula,
  statusEfetivo,
  canEditCandidateStatus,
  podeTirarOStatus,
  statusGuardaMatricula,
  summarizeApprovedCandidates,
  tomDoStatus,
  filterApprovedCandidates,
  opcoesDeEdital,
} from "../src/lib/aprovados/lista-aprovados-rules.ts";
import { compararNumeroDoEdital } from "../src/lib/editais/numero-do-edital.ts";
import {
  passoDoResultadoFinal,
  resultadosFinaisForaDaLista,
} from "../src/lib/aprovados/resultado-final-na-lista.ts";
import { type CandidatoDasRegrasDeAprovados } from "../src/lib/aprovados/tipos-das-regras-de-aprovados.ts";
import { type CandidatoDaConvocacao } from "../src/lib/aprovados/tipos-da-lista-de-convocacao.ts";
import { dadosDaAgenda } from "../src/lib/entrevistas/dados-da-agenda.ts";
import {
  resultadoDaPublicacao,
  situacaoDaPublicacao,
} from "../src/lib/aprovados/dados-da-publicacao-de-aprovados.ts";
import {
  candidatosDaListaFinal,
  motivoValido,
  origemDaLista,
  resumoDasOrigens,
} from "../src/lib/aprovados/publicacao-de-aprovados.ts";
import { strFromU8, unzipSync, zipSync } from "fflate";
import { carregarBibliotecasDoPdf } from "../src/lib/avaliacao-documental/espelho-em-pdf.ts";
import {
  argumentosDoRegistro,
  COLUNAS_DA_EXPORTACAO,
  csvDaExportacao,
  identificacaoDaExportacao,
  linhasDaExportacao,
  nomeDoArquivoDaExportacao,
  planilhasDaExportacao,
  registroDaResposta,
  xlsxDaExportacao,
  type CandidatoDaExportacao,
  type PedidoDaExportacao,
  type RegistroDaExportacao,
} from "../src/lib/aprovados/exportacao/exportacao-da-lista-de-aprovados.ts";
import { pdfDaExportacao } from "../src/lib/aprovados/exportacao/exportacao-da-lista-de-aprovados-em-pdf.ts";
import {
  argumentosDoRegistroDoResumo,
  COLUNAS_DO_ARQUIVO_DO_RESUMO,
  csvDoResumo,
  identificacaoDoResumo,
  linhasDoArquivoDoResumo,
  nomeDoArquivoDoResumo,
  xlsxDoResumo,
} from "../src/lib/paineis/exportacao-do-resumo-por-cargo.ts";
import { pdfDoResumo } from "../src/lib/paineis/exportacao-do-resumo-por-cargo-em-pdf.ts";
import {
  montarResumoPorCargoEStatus,
  type CandidatoDoResumo,
  lerRegimeEJornada,
  categoriaDoVinculo,
  linhasPlanasDoResumo,
  reconcilia,
  resumoAteOLimite,
  situacoesNaFila,
  type ContagemDoResumo,
} from "../src/lib/paineis/resumo-por-cargo-e-status.ts";
import { cartasDoHistorico } from "../src/lib/aprovados/carta-de-convocacao/dados-da-carta.ts";
import { publicacaoDoEdital } from "../src/lib/aprovados/dados-do-historico-de-publicacoes.ts";
import { criarEstadoDaCarta } from "../src/modulos/aprovados/carta-de-convocacao/estado.ts";
import {
  cargoDaVaga,
  chaveDaLocalidade,
  localidadeDoCargo,
  naLocalidade,
  opcoesDeLocalidade,
} from "../src/lib/aprovados/localidade-da-vaga.ts";
import { acoesDaLinhaDoAprovado } from "../src/lib/aprovados/acoes-da-linha-dos-aprovados.ts";
import { ordenarAprovados } from "../src/lib/aprovados/ordem-dos-aprovados.ts";
import {
  chamadaDaDecisao,
  contarAbertas,
  editaisDasPendencias,
  filtrarPendencias,
  normalizarPendencia,
  normalizarResposta,
  textoDaAlteracao,
  textoDoDetalhe,
} from "../src/lib/aprovados/pendencias-do-edital.ts";
import { CONFLITO_DE_VERSAO } from "../src/lib/base/conflito-de-versao.ts";
import { criarEstadoDaConducao } from "../src/modulos/entrevistas/estado-da-conducao.ts";
import {
  type ClienteDaConducao,
  type CopiasDaConducao,
} from "../src/modulos/entrevistas/tipos-do-estado-da-conducao.ts";
import {
  entrevistaConcluida,
  MOTIVOS_DA_REABERTURA_DA_ENTREVISTA,
  podeConcluirAEntrevista,
  validarReaberturaDaEntrevista,
} from "../src/lib/entrevistas/reabertura-da-entrevista.ts";
import {
  LIMITE_DO_LOTE,
  SEM_STATUS_EM_LOTE,
  editaisDoLote,
  motivosDeFora,
  planejarStatusEmLote,
  resumoDoStatusAtual,
  statusDoLotePara,
  textoDaConfirmacaoDoLote,
} from "../src/lib/aprovados/status-em-lote-dos-aprovados.ts";

bloco("lib/aprovados/central-de-convocacoes", () => {
  /* A Central de convocações (#581) no endereço e quem a vê. */
  describe("central de convocações", () => {
    it("aceita só as abas e os tipos que existem", () => {
      expect(
        ["aprovados", "convocacao", "pendencias", "outra", ""].map(
          ehAbaDosAprovados,
        ),
      ).toEqual([true, true, true, false, false]);
      expect(
        ["contratacao", "entrevista", "Entrevista"].map(ehTipoDaCentral),
      ).toEqual([true, true, false]);
    });

    it("a busca do atalho põe aba e tipo e mantém os outros filtros", () => {
      expect(buscaDaCentralDasEntrevistas("")).toBe(
        "aba=convocacao&tipo=entrevista",
      );
      expect(
        buscaDaCentralDasEntrevistas("listas=inativas&aba=pendencias"),
      ).toBe("listas=inativas&aba=convocacao&tipo=entrevista");
    });

    it("Para entrevistas pede as Entrevistas e Conduzir ligada; o atalho, também a Lista de aprovados", () => {
      expect(
        podeVerEntrevistasNaCentral({
          verEntrevistas: true,
          conducaoLigada: true,
        }),
      ).toBe(true);
      expect(
        podeVerEntrevistasNaCentral({
          verEntrevistas: true,
          conducaoLigada: false,
        }),
      ).toBe(false);
      const tudo = {
        verAprovados: true,
        aprovadosLigada: true,
        verEntrevistas: true,
        conducaoLigada: true,
      };
      expect(podeAbrirCentralDasEntrevistas(tudo)).toBe(true);
      for (const falta of Object.keys(tudo))
        expect(
          podeAbrirCentralDasEntrevistas({ ...tudo, [falta]: false }),
        ).toBe(false);
    });
  });
});

bloco("conducao-para-o-campo", () => {
  /*
  O que a condução guarda no aparelho: quem avalia leva só a sua banca; quem
  não tem banca no edital leva o edital inteiro; o cálculo da convocação não
  vai. Dados fictícios.
*/

  const EDITAL = {
    edital: { id: "E1" },
    meu_perfil: "p-ana",
    avaliadores: [
      { perfil: "p-ana", banca: 2, ativo: true },
      { perfil: "p-ana", banca: 3, ativo: false },
      { perfil: "p-bia", banca: 1, ativo: true },
    ],
    convocados: [
      { id: "c1", banca: 1 },
      { id: "c2", banca: 2 },
      { id: "c3", banca: null },
    ],
  };
  const AGENDA = { itens: [{ banca: 1 }, { banca: 2 }] };

  describe("o que a condução leva para o campo", () => {
    it("as bancas de quem está na tela são as ativas do seu perfil", () => {
      expect([...bancasDoPerfil(EDITAL)]).toEqual([2]);
      expect(bancasDoPerfil({ ...EDITAL, meu_perfil: "p-cid" }).size).toBe(0);
      expect(bancasDoPerfil(null).size).toBe(0);
    });

    it("quem avalia leva só os convocados e os horários da sua banca, sem o cálculo", () => {
      const copia = copiaParaOCampo({
        resposta: EDITAL,
        previsao: { situacao: "PREVISTA" },
        agenda: AGENDA,
      });
      expect(copia.soDaBanca).toBe(true);
      expect(copia.resposta).toMatchObject({ convocados: [{ id: "c2" }] });
      expect(copia.agenda).toEqual({ itens: [{ banca: 2 }] });
      expect(copia.calculo).toBeNull();
      expect(copia.formato).toBe(1);
    });

    it("quem não tem banca no edital (coordenação) leva o edital inteiro", () => {
      const resposta = { ...EDITAL, meu_perfil: "p-cid" };
      const copia = copiaParaOCampo({
        resposta,
        previsao: null,
        agenda: AGENDA,
      });
      expect(copia.soDaBanca).toBe(false);
      expect(copia.resposta).toBe(resposta);
      expect(copia.agenda).toBe(AGENDA);
      expect(copia.calculo).toBeNull();
    });

    it("diz até quando a cópia fica no aparelho (48 h)", () => {
      expect(
        validadeDaCopia(Date.UTC(2026, 10, 17, 13, 14), "America/Sao_Paulo"),
      ).toBe("19/11, 10:14");
    });
  });
});

bloco("cadastro-de-reserva-na-intercalada", () => {
  /*
    Edital 97/2025 (16/12/2026): cada UF tem uma vaga imediata, muitas de cota,
    e o cadastro de reserva repetia o quadro imediato. Com 1 vaga de PP saía o
    cadastro inteiro de PP; com 1 da ampla (ou nenhuma), nenhuma cota entrava.
    O item 5.2.4.1 manda o cadastro seguir a alternância e a proporcionalidade.
    Dados fictícios.
  */
  const INTERCALADA = normalizarModelo(
    modeloDeReferencia("portaria-5801-trans"),
  );
  const MODALIDADES = {
    AC: "Ampla Concorrência",
    PP: "Ampla Concorrência; Pretos e Pardos",
    IND: "Ampla Concorrência; Indígenas",
    PCD: "Ampla Concorrência; PCD",
  };
  // A ampla tem as melhores notas: as cotas só aparecem pela vaga delas.
  const candidatos = (
    ["AC", "PP", "IND", "PCD"] as (keyof typeof MODALIDADES)[]
  ).flatMap((sigla) =>
    Array.from({ length: 12 }, (_, i) => ({
      candidato_id: `${sigla}${i + 1}`,
      nome: `${sigla}${i + 1}`,
      nota: (sigla === "AC" ? 100 : 50) - i,
      modalidade: MODALIDADES[sigla],
      status: null as string | null,
    })),
  );
  const montar = (
    quadro: Record<string, number>,
    status: Record<string, string> = {},
    modelo = INTERCALADA,
  ) =>
    montarConvocacaoDaVaga({
      candidatos: candidatos.map((c) => ({
        ...c,
        status: status[c.candidato_id] ?? null,
      })),
      quadro,
      modelo,
    }).linhas;
  const primeiras = (quadro: Record<string, number>, n = 6) =>
    montar(quadro)
      .slice(0, n)
      .map((l) => l.candidato.nome);

  it("depois da vaga imediata de cota, o cadastro começa pela ampla e alterna", () => {
    expect(primeiras({ pretos_pardos: 1 })).toEqual([
      "PP1",
      "AC1",
      "AC2",
      "PP2",
      "PCD1",
      "AC3",
    ]);
    expect(primeiras({ indigena: 1 })).toEqual([
      "IND1",
      "AC1",
      "PP1",
      "AC2",
      "PP2",
      "PCD1",
    ]);
    expect(montar({ pretos_pardos: 1 }).filter((l) => l.imediata)).toHaveLength(
      1,
    );
  });

  it("depois da vaga imediata da ampla, ou sem nenhuma, as cotas entram", () => {
    const alternada = ["AC1", "PP1", "AC2", "PP2", "PCD1", "AC3"];
    expect(primeiras({ ampla: 1 })).toEqual(alternada);
    expect(primeiras({})).toEqual(alternada);
  });

  it("marcar Contratado não muda a ordem: a próxima chamada é a posição seguinte", () => {
    const quadro = { pretos_pardos: 1 };
    const ordem = (linhas: ReturnType<typeof montar>) =>
      linhas.map((l) => `${l.posicao} ${l.candidato.nome}`);
    const contratado = montar(quadro, { PP1: "Contratado" });
    expect(ordem(contratado)).toEqual(ordem(montar(quadro)));
    // Quem sai da vaga de PP deixa a vaga para o próximo de PP, no número dele.
    const herdeira = montar(quadro, { PP1: "Desistente" }).find(
      (l) => l.imediata,
    );
    expect(herdeira).toMatchObject({
      posicao: 4,
      categoria: "pretos_pardos",
      candidato: { nome: "PP2" },
    });
  });

  it("no longo prazo, a proporção é a dos percentuais, com as imediatas na conta", () => {
    const categorias = montar({ pretos_pardos: 1 })
      .slice(0, 20)
      .map((l) => l.categoria);
    const quantas = (id: string) => categorias.filter((c) => c === id).length;
    expect(quantas("pretos_pardos")).toBe(6);
    expect(quantas("pcd")).toBe(2);
  });

  it("a reserva com mínimo de vagas só entra quando a vaga chega a ele", () => {
    const comMinimo = normalizarModelo({
      ...INTERCALADA,
      categorias: INTERCALADA.categorias.map((c) =>
        c.id === "pretos_pardos" ? { ...c, minimo: 4 } : c,
      ),
    });
    expect(
      montar({ ampla: 1 }, {}, comMinimo)
        .slice(0, 4)
        .map((l) => l.categoria === "pretos_pardos"),
    ).toEqual([false, false, false, true]);
  });

  it("modelo só com quadro manual, sem percentual, continua repetindo o quadro", () => {
    const semPercentual = normalizarModelo({
      ...INTERCALADA,
      categorias: INTERCALADA.categorias.map((c) => ({ ...c, percentual: 0 })),
    });
    expect(
      montar({ ampla: 1, pretos_pardos: 1 }, {}, semPercentual)
        .slice(0, 6)
        .map((l) => l.candidato.nome),
    ).toEqual(["AC1", "PP1", "AC2", "PP2", "AC3", "PP3"]);
  });
});

bloco("fila-de-quem-ja-foi-contratado-e-vaga-da-ampla", () => {
  /*
    16/12/2026. "Contratado em outra lista" tirava da fila quem foi contratado
    em OUTRO edital; e a vaga da ampla de quem saiu ia para o próximo da ordem,
    que podia ser um cotista com nota menor (05/2026, 5.9). Dados fictícios.
  */
  const modelo = normalizarModelo(modeloDeReferencia("portaria-5801-trans"));
  const pessoa = (
    nome: string,
    nota: number,
    extra: Record<string, unknown> = {},
  ) => ({
    candidato_id: String(extra.candidato_id ?? nome),
    edital_id: "e1",
    edital: "1/2099",
    cargo: "Cargo",
    codigo_vaga: "V1",
    nome,
    nota,
    modalidade: "Ampla Concorrência",
    status: null,
    ...extra,
  });
  const PP = "Ampla Concorrência; Pretos e Pardos";
  const OUTRA = "Contratado em outra lista";
  const filas = (candidatos: ReturnType<typeof pessoa>[], ampla = 1) =>
    montarListaDeConvocacao(candidatos, () => ({
      proporcionalidade: true,
      quadro: { ampla },
      modelo,
    }));
  const imediatas = (candidatos: ReturnType<typeof pessoa>[], ampla = 1) =>
    filas(candidatos, ampla)[0]!
      .linhas.filter((l) => l.imediata)
      .map((l) => `${l.posicao} ${l.candidato.nome}`);

  it("contratado em outro edital continua na fila, com o número e a vaga", () => {
    const [fila] = filas([
      pessoa("ANA", 90, { status: OUTRA }),
      pessoa("BIA", 80),
      // Contratada, com o mesmo nome, mas em outro edital.
      pessoa("ANA", 70, {
        candidato_id: "ana-2",
        edital_id: "e2",
        status: "Contratado",
      }),
    ]);
    expect(fila!.linhas[0]).toMatchObject({
      posicao: 1,
      imediata: true,
      contratadoEmOutroEdital: true,
    });
    expect(fila!.linhas[0]!.saiu).toBeUndefined();
    expect(situacaoNaChamada(fila!.linhas[0])).toBe("A convocar");
  });

  it.each([
    ["nome", { nome: "Ána  Lima" }, {}],
    [
      "matrícula",
      { nome: "ANA L.", matricula: "0012-3" },
      { matricula: "123" },
    ],
  ])(
    "repetido no mesmo edital (pelo %s) sai da fila, mesmo em outra vaga",
    (_, gemea, propria) => {
      const grupos = filas([
        pessoa("ANA LIMA", 90, { status: OUTRA, ...propria }),
        pessoa("BIA", 80),
        pessoa("x", 70, {
          candidato_id: "cota",
          codigo_vaga: "V2",
          status: "Contratado",
          ...gemea,
        }),
      ]);
      const linhas = grupos.find((g) => g.codigoVaga === "V1")!.linhas;
      expect(linhas[0]!.saiu).toBe(true);
      expect(linhas[0]!.contratadoEmOutroEdital).toBeUndefined();
      expect(linhas[1]).toMatchObject({ imediata: true, posicao: 2 });
    },
  );

  it("a linha repetida que não foi contratada não tira a pessoa da fila", () => {
    expect(
      repetidosNoEdital([
        pessoa("ANA", 90, { status: OUTRA }),
        pessoa("ANA", 90, { candidato_id: "b", status: "Desistente" }),
      ]).size,
    ).toBe(0);
  });

  it("a vaga da ampla de quem saiu vai para o mais bem classificado, e não para a cota da posição seguinte", () => {
    const candidatos = [
      pessoa("A1", 99, { status: "Desistente" }),
      pessoa("A2", 98),
      pessoa("A3", 97),
      pessoa("P1", 50, { modalidade: PP }),
    ];
    // A ordem continua a da sequência: o cotista na 2ª, sem a vaga da ampla.
    expect(filas(candidatos)[0]!.linhas.map((l) => l.candidato.nome)).toEqual([
      "A1",
      "P1",
      "A2",
      "A3",
    ]);
    expect(imediatas(candidatos)).toEqual(["3 A2"]);
  });

  it("quem já foi chamado da reserva fica com a vaga: ninguém a mais é chamado", () => {
    const candidatos = [
      pessoa("A1", 99, { status: "Desistente" }),
      pessoa("A2", 98),
      pessoa("P1", 50, { modalidade: PP, status: "Convocado" }),
    ];
    expect(imediatas(candidatos)).toEqual(["2 P1"]);
    expect(
      filas(candidatos)[0]!.linhas.some(
        (l) => situacaoNaChamada(l) === "A convocar",
      ),
    ).toBe(false);
  });

  it("a vaga da cota sem cotista volta para a ampla pela classificação", () => {
    const linhas = montarConvocacaoDaVaga({
      candidatos: [
        pessoa("P1", 60, { modalidade: PP, status: "Desistente" }),
        pessoa("A1", 99),
        pessoa("A2", 98),
        pessoa("D1", 40, { modalidade: "Ampla Concorrência; PCD" }),
      ],
      quadro: { pretos_pardos: 1 },
      modelo,
    }).linhas;
    expect(linhas.find((l) => l.imediata)).toMatchObject({
      candidato: { nome: "A1" },
      categoria: "ampla",
      categoriaReservada: "pretos_pardos",
    });
  });
});

bloco("convocacao-ampla-antes-da-cota", () => {
  /*
  Regra 2 do cabeçalho de lista-convocacao-rules.ts: ser chamado pela ampla
  não gasta a vaga da cota. A auditoria de 10/11/2026 achou o contrário quando
  a posição de reserva vem antes de uma de ampla na sequência: o cotista mais
  bem classificado ocupava a reserva, mesmo estando dentro das vagas da ampla,
  e a Convocação chamava uma pessoa diferente da que a Classificação publica.
*/
  const MGI = normalizarModelo(modeloDeReferencia("mgi-simulador"));

  const candidato = (nome: string, nota: number, modalidade: string) => ({
    candidato_id: nome,
    nome,
    nota,
    modalidade,
  });

  const CANDIDATOS = [
    candidato("B", 95, "Ampla concorrência"),
    candidato("A", 90, "Pretos e pardos"),
    candidato("C", 80, "Ampla concorrência"),
    candidato("E", 70, "Ampla concorrência"),
    candidato("D", 60, "Pretos e pardos"),
  ];

  describe("convocação: a ampla antes da cota nas vagas imediatas", () => {
    const quadro = derivarQuadro(4, MGI);
    const resultado = montarConvocacaoDaVaga({
      candidatos: CANDIDATOS,
      quadro,
      modelo: MGI,
    });
    const imediatas = resultado.linhas.filter((l) => l.imediata);

    it("o caso parte da sequência AC, PP, AC, AC", () => {
      const sequencia = sequenciaDeConvocacao(quadro, MGI);
      expect(sequencia).toHaveLength(4);
      expect(sequencia[1]).not.toBe(sequencia[0]);
      expect([sequencia[0], sequencia[2], sequencia[3]]).toEqual([
        sequencia[0],
        sequencia[0],
        sequencia[0],
      ]);
    });

    it("a cotista dentro das vagas da ampla não gasta a vaga da cota", () => {
      expect(imediatas.map((l) => l.candidato.nome).sort()).toEqual([
        "A",
        "B",
        "C",
        "D",
      ]);
      // E fica no cadastro de reserva.
      expect(
        resultado.linhas.find((l) => l.candidato.nome === "E")?.imediata,
      ).toBe(false);
    });

    it("a ordem de chamada segue a sequência: a ampla na ordem da classificação, a cota com D", () => {
      const sequencia = sequenciaDeConvocacao(quadro, MGI);
      expect(
        imediatas.map((l) => [l.posicao, l.candidato.nome, l.categoria]),
      ).toEqual([
        [1, "B", sequencia[0]],
        [2, "D", sequencia[1]],
        [3, "A", sequencia[2]],
        [4, "C", sequencia[3]],
      ]);
    });
  });

  describe("convocação: os outros casos do bloco imediato", () => {
    const quadro = derivarQuadro(4, MGI);
    const sequencia = sequenciaDeConvocacao(quadro, MGI);
    const ordem = (candidatos: ReturnType<typeof candidato>[]) =>
      montarConvocacaoDaVaga({ candidatos, quadro, modelo: MGI })
        .linhas.filter((l) => l.imediata)
        .map((l) => [l.candidato.nome, l.categoria]);

    it("cotista fora das vagas da ampla ocupa a reserva, como antes", () => {
      expect(
        ordem([
          candidato("B", 95, "Ampla concorrência"),
          candidato("C", 90, "Ampla concorrência"),
          candidato("E", 85, "Ampla concorrência"),
          candidato("A", 80, "Pretos e pardos"),
          candidato("D", 60, "Pretos e pardos"),
        ]),
      ).toEqual([
        ["B", sequencia[0]],
        ["A", sequencia[1]],
        ["C", sequencia[2]],
        ["E", sequencia[3]],
      ]);
    });

    it("reserva sem cotista reverte para a ampla e a chamada segue a nota", () => {
      const resultado = montarConvocacaoDaVaga({
        candidatos: [
          candidato("B", 95, "Ampla concorrência"),
          candidato("C", 90, "Ampla concorrência"),
          candidato("E", 85, "Ampla concorrência"),
          candidato("F", 80, "Ampla concorrência"),
          candidato("G", 70, "Ampla concorrência"),
        ],
        quadro,
        modelo: MGI,
      });
      const imediatas = resultado.linhas.filter((l) => l.imediata);
      expect(imediatas.map((l) => l.candidato.nome)).toEqual([
        "B",
        "C",
        "E",
        "F",
      ]);
      // A 2ª posição era da reserva e reverteu para a ampla.
      expect(imediatas[1]?.categoriaReservada).toBe(sequencia[1]);
    });

    it("com menos candidatos que vagas, chama todos", () => {
      expect(
        ordem([
          candidato("A", 90, "Pretos e pardos"),
          candidato("B", 80, "Ampla concorrência"),
        ]).map(([nome]) => nome),
      ).toEqual(["A", "B"]);
    });
  });
});

bloco("exportacao-de-aprovados-no-banco", () => {
  /*
  Migration 20261110190000 (exportação da Lista de aprovados, já aplicada; o SQL
  dela está em tests/fixtures/sql-do-banco/) num Postgres de verdade (PGlite).
  As tabelas da lista são as colunas que a RPC lê; a sessão e as permissões são
  imitações que leem configurações do teste (teste.uid, teste.nivel,
  teste.areas, teste.visiveis). Dados fictícios.
*/

  const NOME = "20261110190000_exportacao_da_lista_de_aprovados.sql";
  const ler = (caminho: string) =>
    readFileSync(caminho, "utf8").replace(/\r\n/g, "\n");
  const MIGRATION = ler(`tests/fixtures/sql-do-banco/${NOME}`);

  const USUARIO = "11111111-1111-1111-1111-111111111111";
  const EDITAL_A1 = "a0000000-0000-0000-0000-0000000000a1";
  const EDITAL_A2 = "a0000000-0000-0000-0000-0000000000a2";
  const EDITAL_TREINO = "a0000000-0000-0000-0000-0000000000a9";
  const EDITAL_SEM_LISTA = "a0000000-0000-0000-0000-0000000000a8";
  const EDITAL_B = "b0000000-0000-0000-0000-0000000000b1";

  const INFRAESTRUTURA = `
create role anon;
create role authenticated;
create schema private;
create schema auth;

create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('teste.uid', true), '')::uuid
$$;
create function private.pode_recurso(p_recurso text, p_minimo integer default 1) returns boolean
language sql stable as $$
  select p_recurso = 'aprovados'
     and coalesce(nullif(current_setting('teste.nivel', true), ''), '0')::integer >= greatest(p_minimo, 1)
$$;
create function private."FC_AREAS_USUARIO"() returns text[] language sql stable as $$
  select string_to_array(coalesce(current_setting('teste.areas', true), ''), ',')
$$;
create function private."FC_EDITAIS_VISIVEIS"() returns uuid[] language sql stable as $$
  select nullif(current_setting('teste.visiveis', true), '')::uuid[]
$$;
create function private."FC_EH_TREINAMENTO"(p_marca text) returns boolean
language sql immutable as $$ select coalesce(p_marca, 'N') = 'S' $$;
create function private.autor_da_sessao(out email text, out nome text) returns record
language sql stable as $$ select 'pessoa@exemplo.org'::text, 'Pessoa de Teste'::text $$;

create table public."TB_AREA" ("CO_AREA" text primary key);
create table public."TB_MONITORAMENTO_INDIGENA" (
  id uuid primary key, edital text, unidade text, "CO_AREA" text, "ST_TREINAMENTO" text
);
create table public."TB_LISTA_APROVADO" (
  id uuid primary key default gen_random_uuid(), edital_id text, vigente boolean, ativo boolean
);
create table public."TB_CANDIDATO_APROVADO" (
  id uuid primary key default gen_random_uuid(), lista_id uuid, nome text, cargo text,
  modalidade text, removido_em timestamptz
);

insert into public."TB_AREA" values ('saude-indigena'), ('sede');
insert into public."TB_MONITORAMENTO_INDIGENA" values
  ('${EDITAL_A1}', '01/2026', 'Unidade A', 'saude-indigena', 'N'),
  ('${EDITAL_A2}', '02/2026', 'Unidade B', 'saude-indigena', 'N'),
  ('${EDITAL_TREINO}', '99/2026', 'Treino', 'saude-indigena', 'S'),
  ('${EDITAL_SEM_LISTA}', '03/2026', 'Sem lista', 'saude-indigena', 'N'),
  ('${EDITAL_B}', '10/2026', 'Sede', 'sede', 'N');
`;

  async function montarBancoComLista(): Promise<PGlite> {
    const db = await PGlite.create();
    await db.exec(INFRAESTRUTURA);
    const lista = async (edital: string, vigente = true) =>
      (
        await db.query<{ id: string }>(
          `insert into public."TB_LISTA_APROVADO" (edital_id, vigente, ativo) values ($1, $2, true) returning id`,
          [edital, vigente],
        )
      ).rows[0]?.id;
    const candidatos = async (
      listaId: string | undefined,
      n: number,
      cargo: string,
      modalidade: string,
      removido = false,
    ) =>
      db.query(
        `insert into public."TB_CANDIDATO_APROVADO" (lista_id, nome, cargo, modalidade, removido_em)
       select $1, 'Pessoa ' || g, $2, $3, case when $4 then now() end from generate_series(1, $5) g`,
        [listaId, cargo, modalidade, removido, n],
      );
    const a1 = await lista(EDITAL_A1);
    await candidatos(a1, 6, "Enfermeiro", "Ampla concorrência");
    await candidatos(a1, 3, " Enfermeiro ", "Pessoas pretas e pardas");
    await candidatos(a1, 2, "Médico", "Ampla concorrência");
    await candidatos(a1, 4, "Médico", "Ampla concorrência", true); // removidos
    const antiga = await lista(EDITAL_A1, false); // substituída: não conta
    await candidatos(antiga, 50, "Enfermeiro", "Ampla concorrência");
    const a2 = await lista(EDITAL_A2);
    await candidatos(a2, 5, "Técnico", "Ampla concorrência");
    await candidatos(await lista(EDITAL_TREINO), 7, "Treino", "Ampla");
    await candidatos(await lista(EDITAL_B), 8, "Analista", "Ampla");
    return db;
  }

  const bancoComLista = moldeDeBanco(montarBancoComLista);

  async function como(
    db: PGlite,
    {
      uid = USUARIO,
      nivel = 1,
      areas = "saude-indigena",
      visiveis = "",
    }: { uid?: string; nivel?: number; areas?: string; visiveis?: string } = {},
  ) {
    await db.query(
      `select set_config('teste.uid', $1, false), set_config('teste.nivel', $2, false),
            set_config('teste.areas', $3, false), set_config('teste.visiveis', $4, false)`,
      [uid, String(nivel), areas, visiveis],
    );
  }

  type Pedido = {
    area?: string;
    formato?: string;
    editais?: string[];
    cargos?: string[];
    modalidades?: string[];
    situacoes?: string[];
    aviso?: boolean;
    total?: number | null;
    registros?: number | null;
  };
  const registrar = (db: PGlite, p: Pedido = {}) =>
    db.query<{
      r: {
        exportacao_id: string;
        emitida_em: string;
        recorte: number;
        registros: number;
      };
    }>(
      `select public.registrar_exportacao_aprovados($1, $2, $3::uuid[], $4, $5, $6, $7, $8, $9) as r`,
      [
        p.area ?? "saude-indigena",
        p.formato ?? "XLSX",
        p.editais ?? [EDITAL_A1, EDITAL_A2],
        p.cargos ?? [],
        p.modalidades ?? [],
        p.situacoes ?? [],
        p.aviso ?? false,
        p.total === undefined ? 16 : p.total,
        p.registros === undefined ? (p.total ?? 16) : p.registros,
      ],
    );

  describe("registrar_exportacao_aprovados (PGlite)", () => {
    let db: PGlite;
    /*
    A primeira chamada monta o molde do banco (lenta com a suíte em carga):
    fica aqui, com prazo próprio, fora do prazo de 10 s do beforeEach.
  */
    beforeAll(() => bancoComLista(), 60_000);
    beforeEach(async () => {
      db = await bancoComLista();
      await db.exec(MIGRATION);
      await como(db);
    });

    it("registra a exportação com o total da lista vigente contado no banco", async () => {
      const { rows } = await registrar(db, { formato: "csv" });
      const r = rows[0]?.r;
      expect(r?.recorte).toBe(16);
      expect(r?.registros).toBe(16);
      expect(r?.exportacao_id).toMatch(/^[0-9a-f-]{36}$/);
      expect(r?.emitida_em).toBeTruthy();
      const linha = await uma<Record<string, unknown>>(
        db,
        `select "CO_AREA", "TP_FORMATO", "DS_FILTRO", "QT_EDITAL", "QT_RECORTE", "QT_REGISTRO",
              "CO_USUARIO", "NO_USUARIO" from public."TL_EXPORTACAO_APROVADO"`,
      );
      expect(linha).toEqual({
        CO_AREA: "saude-indigena",
        TP_FORMATO: "CSV",
        DS_FILTRO: {
          editais: [EDITAL_A1, EDITAL_A2],
          cargos: [],
          modalidades: [],
          situacoes: [],
          recorte_do_aviso: false,
        },
        QT_EDITAL: 2,
        QT_RECORTE: 16,
        QT_REGISTRO: 16,
        CO_USUARIO: USUARIO,
        NO_USUARIO: "Pessoa de Teste",
      });
    });

    it("aplica cargo e modalidade no banco (sem espaço nas pontas) e aceita zero registros", async () => {
      const enf = await registrar(db, { cargos: ["Enfermeiro"], total: 9 });
      expect(enf.rows[0]?.r.recorte).toBe(9);
      const ppp = await registrar(db, {
        cargos: ["Enfermeiro"],
        modalidades: ["Pessoas pretas e pardas"],
        total: 3,
      });
      expect(ppp.rows[0]?.r.recorte).toBe(3);
      const nada = await registrar(db, {
        cargos: ["Cargo que não existe"],
        total: 0,
      });
      expect(nada.rows[0]?.r.recorte).toBe(0);
    });

    it("com situação ou recorte do aviso, os registros podem ser menos que o recorte, nunca mais", async () => {
      const parte = await registrar(db, {
        situacoes: ["Contratado", "__sem_status__"],
        registros: 4,
      });
      expect(parte.rows[0]?.r.registros).toBe(4);
      const aviso = await registrar(db, { aviso: true, registros: 1 });
      expect(aviso.rows[0]?.r.registros).toBe(1);
      expect(
        await erroDe(
          registrar(db, { situacoes: ["Contratado"], registros: 17 }),
        ),
      ).toMatchObject({
        codigo: "22023",
      });
      expect(await erroDe(registrar(db, { registros: 15 }))).toMatchObject({
        codigo: "22023",
      });
    });

    it("recusa quando a tela tem outro total (lista mudou)", async () => {
      const erro = await erroDe(registrar(db, { total: 15 }));
      expect(erro?.codigo).toBe("40001");
      expect(erro?.mensagem).toContain("15 na tela, 16 no banco");
      expect(
        (
          await uma<{ n: number }>(
            db,
            `select count(*)::int n from public."TL_EXPORTACAO_APROVADO"`,
          )
        )?.n,
      ).toBe(0);
    });

    it("confere sessão, perfil e área", async () => {
      await como(db, { uid: "" });
      expect((await erroDe(registrar(db)))?.codigo).toBe("28000");
      await como(db, { nivel: 0 });
      expect((await erroDe(registrar(db)))?.codigo).toBe("42501");
      await como(db, { areas: "sede" });
      expect((await erroDe(registrar(db)))?.codigo).toBe("42501");
      await como(db);
      expect(
        (await erroDe(registrar(db, { area: "nao-existe" })))?.codigo,
      ).toBe("22023");
    });

    it("não aceita edital de outra área, sem lista vigente, de treinamento ou fora da coordenação", async () => {
      for (const editais of [
        [EDITAL_A1, EDITAL_B],
        [EDITAL_SEM_LISTA],
        [EDITAL_TREINO],
        ["c0000000-0000-0000-0000-000000000000"],
      ])
        expect((await erroDe(registrar(db, { editais })))?.codigo).toBe(
          "42501",
        );
      await como(db, { visiveis: `{${EDITAL_A2}}` });
      expect((await erroDe(registrar(db)))?.codigo).toBe("42501");
      const so = await registrar(db, { editais: [EDITAL_A2], total: 5 });
      expect(so.rows[0]?.r.recorte).toBe(5);
    });

    it("valida formato, situação, quantidades e tamanho dos filtros", async () => {
      const casos: Pedido[] = [
        { formato: "XLS" },
        { formato: "" },
        { situacoes: ["Aprovado"] },
        { editais: [] },
        { total: null },
        { registros: -1 },
        { cargos: ["x".repeat(301)] },
        { cargos: Array.from({ length: 1001 }, (_, i) => `Cargo ${i}`) },
      ];
      for (const caso of casos)
        expect(
          (await erroDe(registrar(db, caso)))?.codigo,
          JSON.stringify(caso).slice(0, 80),
        ).toBe("22023");
    });

    it("deixa a tabela fechada para o app e a RPC só para authenticated", async () => {
      const r = await uma<Record<string, boolean>>(
        db,
        `select has_table_privilege('authenticated', 'public."TL_EXPORTACAO_APROVADO"', 'select') as ler,
              has_table_privilege('authenticated', 'public."TL_EXPORTACAO_APROVADO"', 'insert') as gravar,
              has_function_privilege('anon', 'public.registrar_exportacao_aprovados(text, text, uuid[], text[], text[], text[], boolean, integer, integer)', 'execute') as anon,
              has_function_privilege('authenticated', 'public.registrar_exportacao_aprovados(text, text, uuid[], text[], text[], text[], boolean, integer, integer)', 'execute') as autenticado,
              (select relrowsecurity from pg_class where oid = 'public."TL_EXPORTACAO_APROVADO"'::regclass) as rls`,
      );
      expect(r).toEqual({
        ler: false,
        gravar: false,
        anon: false,
        autenticado: true,
        rls: true,
      });
    });
  });
});

bloco("kpis-das-entrevistas-em-grade", () => {
  /*
  Os KPIs da tela de Entrevistas em grade equilibrada. Eram oito cards numa
  grade de sete colunas a partir de 1380px: sete na primeira linha e o
  último sozinho na segunda (11/11/2026). O jsdom não mede layout, então o
  teste confere no CSS de origem que cada corte da grade divide os oito
  cards por igual: 8 numa linha, 4 × 2 no meio e as 2 colunas de src/ui/ no
  celular.
*/

  const ler = (caminho: string) =>
    readFileSync(caminho, "utf8")
      .replace(/\r\n/g, "\n")
      .replace(/\/\*[\s\S]*?\*\//g, "");

  /** Colunas de `seletor` em cada `@media` (a condição como está no CSS). */
  function colunasPorMedia(css: string, seletor: string): Map<string, number> {
    const colunas = new Map<string, number>();
    for (const media of css.matchAll(/@media([^{]+)\{/g)) {
      // O corpo do @media vai até a chave que fecha a dele.
      let nivel = 1;
      let fim = (media.index ?? 0) + media[0].length;
      while (nivel > 0 && fim < css.length) {
        if (css[fim] === "{") nivel += 1;
        if (css[fim] === "}") nivel -= 1;
        fim += 1;
      }
      const corpo = css.slice((media.index ?? 0) + media[0].length, fim - 1);
      for (const [, seletores = "", declaracoes = ""] of corpo.matchAll(
        /([^{}]+)\{([^{}]*)\}/g,
      )) {
        const lista = seletores.split(",").map((s) => s.trim());
        const repeticao = /grid-template-columns:\s*repeat\((\d+),/.exec(
          declaracoes,
        );
        if (lista.includes(seletor) && repeticao)
          colunas.set(
            (media[1] ?? "").replace(/\s+/g, " ").trim(),
            Number(repeticao[1]),
          );
      }
    }
    return colunas;
  }

  /** Quantos <Kpi> a grade de Indicadores das Entrevistas monta. */
  function kpisDaGrade(): number {
    const jsx = ler("src/modulos/entrevistas/paineis.tsx");
    const grade =
      /<GradeDeKpis[\s\S]*?className="entrevistas-kpis"[\s\S]*?<\/GradeDeKpis>/.exec(
        jsx,
      );
    return grade ? (grade[0].match(/<Kpi\b/g) || []).length : 0;
  }

  describe("KPIs das Entrevistas em grade equilibrada", () => {
    const css = ler("src/modulos/entrevistas/entrevistas.css");
    const colunas = colunasPorMedia(css, ".entrevistas-kpis");
    const total = kpisDaGrade();

    it("monta os oito indicadores", () => {
      expect(total).toBe(8);
    });

    it("põe os oito numa fileira só em tela larga", () => {
      expect(colunas.get("(min-width: 1380px)")).toBe(total);
    });

    it("faz 4 × 2 nas telas médias, sem buraco entre o celular e a tela larga", () => {
      expect(colunas.get("(min-width: 641px) and (max-width: 1379px)")).toBe(4);
    });

    it("no celular, fica com as duas colunas de src/ui/", () => {
      const ui = ler("src/ui/ui.css");
      expect(colunasPorMedia(ui, ".ui-kpis").get("(max-width: 640px)")).toBe(2);
    });

    it("nenhum corte deixa um card sozinho na última linha", () => {
      expect(colunas.size).toBeGreaterThan(0);
      for (const [condicao, n] of colunas)
        expect({ condicao, sobra: total % n }).toEqual({ condicao, sobra: 0 });
    });
  });
});

bloco("lib/agenda-das-entrevistas", () => {
  /*
  O motor da agenda das entrevistas (src/lib/entrevistas/agenda-das-entrevistas.ts):
  dias da regra, horários (duração, intervalo, pausa, reserva), distribuição
  pelas bancas, ordem dos candidatos, agrupar por cargo, o aviso de que não
  cabe ou de que sobra muito, e o ajuste manual com conflitos.
*/

  const regra = (campos = {}) => ({
    datas: {
      modo: "INTERVALO",
      inicio: "2026-10-09", // sexta
      fim: "2026-10-13", // terça
      so_dias_uteis: true,
    },
    periodos: [{ inicio: "08:00", fim: "10:00" }],
    duracao_min: 30,
    intervalo_min: 0,
    bancas: 1,
    ...campos,
  });

  const c = (
    n: number,
    campos: Partial<ConvocadoDaAgenda> = {},
  ): ConvocadoDaAgenda => ({
    analiseId: `a${n}`,
    nome: `Candidato ${n}`,
    vaga: "V1",
    cargo: "Enfermeiro",
    posicao: n,
    modalidades: ["AC"],
    ...campos,
  });

  describe("regra da agenda: dias e validação", () => {
    it("intervalo com dias úteis pula sábado e domingo; feriado excluído sai", () => {
      expect(diasDaRegra(regra())).toEqual([
        "2026-10-09",
        "2026-10-12",
        "2026-10-13",
      ]);
      expect(
        diasDaRegra(
          regra({
            datas: { ...regra().datas, excluir: ["2026-10-12"] },
          }),
        ),
      ).toEqual(["2026-10-09", "2026-10-13"]);
      expect(
        diasDaRegra(
          regra({ datas: { ...regra().datas, so_dias_uteis: false } }),
        ),
      ).toHaveLength(5);
    });

    it("lista de dias aceita dd/mm/aaaa e ISO, sem repetir, e acusa os inválidos", () => {
      expect(lerDias("06/10/2026, 2026-10-05 6/10/2026 31/02/2026")).toEqual({
        dias: ["2026-10-05", "2026-10-06"],
        invalidos: ["31/02/2026"],
      });
      expect(
        diasDaRegra({ datas: { modo: "LISTA", dias: ["2026-10-10"] } }),
      ).toEqual(["2026-10-10"]);
    });

    it("recusa período invertido ou sobreposto, pausa invertida, duração e bancas fora dos limites", () => {
      expect(validarRegraDaAgenda(regra())).toEqual([]);
      const erros = validarRegraDaAgenda(
        regra({
          periodos: [
            { inicio: "08:00", fim: "12:00" },
            { inicio: "11:00", fim: "13:00" },
          ],
          pausa: { inicio: "13:00", fim: "12:00" },
          duracao_min: 2,
          bancas: 30,
        }),
      );
      expect(erros).toEqual([
        "Os períodos não podem se sobrepor.",
        "Duração de cada entrevista entre 5 e 240 minutos.",
        "A pausa precisa de início antes do fim (HH:MM).",
        "De 1 a 20 bancas simultâneas.",
      ]);
      expect(validarRegraDaAgenda({ datas: { modo: "INTERVALO" } })[0]).toBe(
        "Informe a data de início e a de fim.",
      );
    });

    it("normaliza o que falta com os padrões e fixa o fuso de Brasília", () => {
      const r = normalizarRegraDaAgenda({ ordem: "INVENTADA", fuso: "UTC" });
      expect(r.ordem).toBe("CLASSIFICACAO");
      expect(r.fuso).toBe("America/Sao_Paulo");
      expect(r.periodos).toEqual([
        { inicio: "08:00", fim: "12:00" },
        { inicio: "14:00", fim: "18:00" },
      ]);
    });
  });

  describe("horários: duração, intervalo, pausa e reserva", () => {
    it("de duração + intervalo em duração + intervalo, sem passar do fim do período", () => {
      const h = horariosDaRegra(
        regra({
          datas: { modo: "LISTA", dias: ["2026-10-13"] },
          duracao_min: 40,
          intervalo_min: 10,
        }),
      );
      expect(h.map((x) => `${x.inicio}-${x.fim}`)).toEqual([
        "08:00-08:40",
        "08:50-09:30",
      ]);
    });

    it("a pausa não recebe entrevista: a próxima começa no fim dela", () => {
      const h = horariosDaRegra(
        regra({
          datas: { modo: "LISTA", dias: ["2026-10-13"] },
          periodos: [{ inicio: "11:00", fim: "14:00" }],
          duracao_min: 45,
          pausa: { inicio: "12:00", fim: "13:00" },
        }),
      );
      expect(h.map((x) => x.inicio)).toEqual(["11:00", "13:00"]);
    });

    it("reservar o primeiro horário marca o primeiro de cada período, que não é distribuído", () => {
      const r = regra({
        datas: { modo: "LISTA", dias: ["2026-10-13"] },
        periodos: [
          { inicio: "08:00", fim: "09:00" },
          { inicio: "14:00", fim: "15:00" },
        ],
        reservar_primeiro_horario: true,
      });
      expect(
        horariosDaRegra(r)
          .filter((h) => h.reservado)
          .map((h) => h.inicio),
      ).toEqual(["08:00", "14:00"]);
      const { itens } = gerarAgenda([c(1), c(2), c(3)], r);
      expect(itens.map((i) => i.inicio)).toEqual(["08:30", "14:30"]);
    });
  });

  describe("distribuição pelas bancas", () => {
    it("no mesmo horário, banca 1, banca 2…; depois o próximo horário e o próximo dia", () => {
      const { itens, totais } = gerarAgenda(
        [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => c(n)),
        regra({ bancas: 2 }),
      );
      expect(
        itens.slice(0, 4).map((i) => [i.analiseId, i.data, i.inicio, i.banca]),
      ).toEqual([
        ["a1", "2026-10-09", "08:00", 1],
        ["a2", "2026-10-09", "08:00", 2],
        ["a3", "2026-10-09", "08:30", 1],
        ["a4", "2026-10-09", "08:30", 2],
      ]);
      expect(itens[8]).toMatchObject({
        data: "2026-10-12",
        inicio: "08:00",
        banca: 1,
        origem: "GERADA",
        fim: "08:30",
      });
      expect(totais).toMatchObject({
        convocados: 9,
        comHorario: 9,
        semHorario: 0,
        lugares: 24,
        diasNecessarios: 2,
      });
    });

    it("não cabe: avisa quantos ficaram sem horário e quanto tempo falta", () => {
      const r = regra({
        datas: { modo: "LISTA", dias: ["2026-10-13"] },
        intervalo_min: 10,
        bancas: 2,
      });
      // 08:00, 08:40, 09:20 → 3 horários × 2 bancas = 6 lugares.
      const res = gerarAgenda(
        [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => c(n)),
        r,
      );
      expect(res.semHorario.map((x) => x.analiseId)).toEqual([
        "a7",
        "a8",
        "a9",
      ]);
      expect(res.totais.faltaMin).toBe(80);
      expect(res.avisos).toEqual([
        expect.objectContaining({
          codigo: "NAO_CABE",
          texto:
            "3 convocados ficaram sem horário: faltam cerca de 1 h 20 min de entrevistas com 2 bancas. Acrescente dias, períodos ou bancas.",
        }),
      ]);
    });

    it("sobra muito: avisa os horários livres e quantos dias bastam", () => {
      const res = gerarAgenda([c(1), c(2)], regra());
      expect(res.avisos[0]).toMatchObject({
        codigo: "SOBRA",
        texto: "Sobram 10 horários livres: bastam 1 dos 3 dias.",
      });
    });
  });

  describe("ordem dos candidatos e agrupar por cargo", () => {
    const lista = [
      c(2, { nome: "Zeca", vaga: "V2", cargo: "Médico", modalidades: ["PP"] }),
      c(1, { nome: "Ana", vaga: "V2", cargo: "Médico" }),
      c(1, {
        analiseId: "b1",
        nome: "Bruno",
        vaga: "V1",
        cargo: "Enfermeiro",
        modalidades: ["PCD"],
      }),
      c(2, { analiseId: "b2", nome: "Ícaro", vaga: "V1", cargo: "Enfermeiro" }),
    ];
    const ordem = (o: string, extra: Record<string, unknown> = {}) =>
      ordenarConvocados(lista, { ordem: o, ...extra }).map((x) => x.nome);

    it("classificação: posição em todas as vagas, empate pela ordem da lista", () => {
      expect(ordem("CLASSIFICACAO")).toEqual(["Ana", "Bruno", "Zeca", "Ícaro"]);
    });
    it("vaga/cargo: pelo código da vaga e depois a posição", () => {
      expect(ordem("VAGA")).toEqual(["Bruno", "Ícaro", "Ana", "Zeca"]);
    });
    it("alfabética, sem diferenciar acentos", () => {
      expect(ordem("ALFABETICA")).toEqual(["Ana", "Bruno", "Ícaro", "Zeca"]);
    });
    it("modalidade: ampla primeiro, depois as cotas em ordem alfabética", () => {
      expect(ordem("MODALIDADE")).toEqual(["Ana", "Ícaro", "Bruno", "Zeca"]);
    });
    it("agrupar por cargo junta o cargo inteiro antes do próximo, na ordem escolhida", () => {
      expect(ordem("CLASSIFICACAO", { agrupar_por_cargo: true })).toEqual([
        "Ana",
        "Zeca",
        "Bruno",
        "Ícaro",
      ]);
    });
    it("com bancas, um cargo novo começa num horário novo", () => {
      const { itens } = gerarAgenda(
        [
          c(1, { cargo: "Médico" }),
          c(2, { analiseId: "e1", cargo: "Enfermeiro" }),
          c(3, { analiseId: "e2", cargo: "Enfermeiro" }),
        ],
        regra({ bancas: 2, agrupar_por_cargo: true }),
      );
      expect(itens.map((i) => [i.analiseId, i.inicio, i.banca])).toEqual([
        ["a1", "08:00", 1],
        ["e1", "08:30", 1],
        ["e2", "08:30", 2],
      ]);
    });
  });

  describe("convocados da lista de convocação", () => {
    it("lê o retrato (analise_id) e o resultado do motor (analiseId), sem repetir o cotista", () => {
      const retrato = {
        vagas: [
          {
            codigo: "169681",
            cargo: "Cirurgião Dentista",
            geral: [
              {
                analise_id: "x1",
                nome: "Ana",
                posicao: 1,
                modalidades: ["AC"],
              },
            ],
            listas: {
              PP: [
                { analise_id: "x1", nome: "Ana", posicao: 1 },
                {
                  analise_id: "x2",
                  nome: "Caio",
                  posicao: 1,
                  modalidades: ["PP"],
                },
              ],
            },
          },
        ],
      };
      expect(
        convocadosDaLista(retrato).map((x) => [x.analiseId, x.vaga]),
      ).toEqual([
        ["x1", "169681"],
        ["x2", "169681"],
      ]);
      const resultado = {
        vagas: [
          {
            codigo: "1",
            geral: [{ analiseId: "y1", nome: "Bia", posicao: 1 }],
            porModalidade: {},
          },
        ],
      };
      expect(convocadosDaLista(resultado)[0]?.analiseId).toBe("y1");
    });
  });

  describe("ajuste manual e conflitos", () => {
    const r = regra({ bancas: 2 });
    const base = () => gerarAgenda([c(1), c(2), c(3)], r).itens;

    it("mover para um horário livre vira ajuste manual; tirar o horário deixa sem horário", () => {
      const livre = horariosLivres(base(), r)[0];
      expect(livre).toMatchObject({
        data: "2026-10-09",
        inicio: "08:30",
        banca: 2,
      });
      const movido = moverNaAgenda(base(), "a1", definido(livre));
      expect(movido[0]).toMatchObject({
        inicio: "08:30",
        banca: 2,
        origem: "MANUAL",
      });
      expect(temAjusteManual(movido)).toBe(true);
      expect(temAjusteManual(base())).toBe(false);
      expect(itensParaSalvar(moverNaAgenda(base(), "a1", null))).toHaveLength(
        2,
      );
    });

    it("trocar dois de lugar troca horário e banca, os dois como manuais", () => {
      const trocado = trocarNaAgenda(base(), "a1", "a3");
      expect(trocado.find((i) => i.analiseId === "a1")).toMatchObject({
        inicio: "08:30",
        banca: 1,
        origem: "MANUAL",
      });
      expect(trocado.find((i) => i.analiseId === "a3")).toMatchObject({
        inicio: "08:00",
        banca: 1,
        origem: "MANUAL",
      });
      expect(conflitosDaAgenda(trocado)).toEqual([]);
    });

    it("acusa mesma banca e horário sobreposto, e candidato repetido", () => {
      const itens = moverNaAgenda(base(), "a3", {
        data: "2026-10-09",
        inicio: "08:15",
        fim: "08:45",
        banca: 1,
      });
      const conflitos = conflitosDaAgenda(
        [...itens, { ...definido(itens[1]) }],
        {
          nomes_das_bancas: ["Sala A"],
        },
      );
      expect(conflitos.map((x) => x.tipo).sort()).toEqual([
        "HORARIO",
        "REPETIDO",
      ]);
      expect(conflitos.find((x) => x.tipo === "HORARIO")?.texto).toBe(
        "Candidato 1 e Candidato 3: Sala A, 09/10/2026, 08:00.",
      );
    });

    it("acusa a entrevista longa que cobre outras além da vizinha", () => {
      const item = (n: number, inicio: string, fim: string): ItemDaAgenda => ({
        ...c(n),
        data: "2026-10-09",
        inicio,
        fim,
        banca: 1,
        origem: "GERADA",
      });
      const conflitos = conflitosDaAgenda([
        item(1, "08:00", "10:00"),
        item(2, "08:30", "08:45"),
        item(3, "09:00", "09:30"),
        item(4, "10:00", "10:30"),
      ]);
      expect(conflitos.map((x) => x.ids)).toEqual([
        ["a1", "a2"],
        ["a1", "a3"],
      ]);
    });

    it("o mapa do documento traz data, hora e banca por análise", () => {
      expect(agendaPorCandidato(base()).get("a2")).toEqual({
        data: "2026-10-09",
        inicio: "08:00",
        fim: "08:30",
        banca: 2,
      });
    });

    it("a agenda salva se junta à lista atual; quem saiu da lista fica marcado", () => {
      const salvos: ItemDaAgenda[] = [
        {
          ...c(1),
          data: "2026-10-09",
          inicio: "08:00",
          fim: "08:30",
          banca: 1,
          origem: "MANUAL",
        },
        {
          ...c(9),
          analiseId: "zz",
          nome: "Fora",
          data: "2026-10-09",
          inicio: "09:00",
          fim: "09:30",
          banca: 1,
          origem: "GERADA",
        },
      ];
      const itens = juntarComConvocados(salvos, [c(1), c(2)]);
      expect(
        itens.map((i) => [i.analiseId, i.inicio, Boolean(i.foraDaLista)]),
      ).toEqual([
        ["a1", "08:00", false],
        ["a2", null, false],
        ["zz", "09:00", true],
      ]);
      expect(itens[0]?.origem).toBe("MANUAL");
    });
  });

  describe("exportação", () => {
    it("planilha por dia, hora e banca, com o nome da banca e quem ficou sem horário no fim", () => {
      const itens = moverNaAgenda(
        gerarAgenda([c(1), c(2)], regra({ bancas: 2 })).itens,
        "a1",
        null,
      );
      const linhas = linhasDaAgenda(itens, {
        nomes_das_bancas: ["", "Sala B"],
      });
      expect(linhas[0]?.[2]).toBe("Início (Brasília)");
      expect(linhas[1]).toEqual([
        "09/10/2026",
        "sex",
        "08:00",
        "08:30",
        "Sala B",
        "Candidato 2",
        "V1",
        "Enfermeiro",
        "AC",
        "Gerada",
      ]);
      expect(linhas[2]?.[0]).toBe("Sem horário");
      const bytes = gerarXlsxDaAgenda(itens);
      expect(bytes[0]).toBe(0x50);
      expect(bytes[1]).toBe(0x4b);
    });

    it("duração por extenso", () => {
      expect(textoDaDuracao(45)).toBe("45 min");
      expect(textoDaDuracao(120)).toBe("2 h");
      expect(textoDaDuracao(150)).toBe("2 h 30 min");
    });
  });

  describe("agenda do dia (Entrevistas)", () => {
    it("hoje é o dia de Brasília, mesmo de madrugada em UTC", async () => {
      const { hojeEmBrasilia } =
        await import("../src/lib/entrevistas/agenda-das-entrevistas.ts");
      expect(hojeEmBrasilia(new Date("2026-10-06T02:30:00Z"))).toBe(
        "2026-10-05",
      );
    });

    it("abre em hoje, ou no próximo dia com entrevista, ou no último", async () => {
      const { diaInicialDaAgenda } =
        await import("../src/lib/entrevistas/agenda-das-entrevistas.ts");
      const dias = ["2026-10-08", "2026-10-06", "2026-10-06"];
      expect(diaInicialDaAgenda(dias, "2026-10-06")).toBe("2026-10-06");
      expect(diaInicialDaAgenda(dias, "2026-10-07")).toBe("2026-10-08");
      expect(diaInicialDaAgenda(dias, "2026-10-09")).toBe("2026-10-08");
      expect(diaInicialDaAgenda([], "2026-10-09")).toBe("");
    });
  });
});

bloco("lib/aprovados-colunas-e-acoes-da-linha", () => {
  /*
    Lista de aprovados, revisão de 17/11/2026: código da vaga, cargo, lotação e
    edital em colunas próprias (ordenáveis) e as ações da linha como uma
    principal com nome + "Mais ações". Dados fictícios.
  */
  const EDITOR = { permissoes: { aprovados: "editor" } };
  const LEITOR = { permissoes: { aprovados: "leitor" } };
  const ADMIN = { perfil: "admin" };

  const linha = (extra: Record<string, unknown> = {}) => ({
    candidato_id: "c1",
    nome: "Pessoa Fictícia",
    edital_id: "00000000-0000-4000-8000-000000000093",
    edital: "93/2026",
    unidade: "DSEI Exemplo",
    cargo: "Enfermeiro - Pacaraima/RR - 2 vagas",
    codigo_vaga: "179698",
    lista_ativa: true,
    status: "",
    ...extra,
  });

  describe("cargo e lotação em colunas separadas", () => {
    it("o cargo é o primeiro trecho; a lotação, o lugar", () => {
      const cargo =
        "Técnico de Enfermagem - Polo Base Exemplo - Cadastro Reserva";
      expect(cargoDaVaga(cargo)).toBe("Técnico de Enfermagem");
      expect(localidadeDoCargo(cargo)).toBe("Polo Base Exemplo");
      expect(cargoDaVaga("Analista")).toBe("Analista");
      expect(localidadeDoCargo("Analista")).toBe("");
    });

    it("vaga, lotação e edital ordenam", () => {
      const linhas = [
        linha({
          candidato_id: "a",
          codigo_vaga: "300",
          cargo: "X - Sede/DF",
          edital: "95/2026",
        }),
        linha({
          candidato_id: "b",
          codigo_vaga: "100",
          cargo: "X - Aldeia Alfa",
          edital: "93/2026",
        }),
        linha({
          candidato_id: "c",
          codigo_vaga: "200",
          cargo: "X",
          edital: "94/2026",
        }),
      ];
      const ids = (chave: "vaga" | "lotacao" | "edital") =>
        ordenarAprovados(linhas, { chave, sentido: "asc" }).map(
          (l) => l.candidato_id,
        );
      expect(ids("vaga")).toEqual(["b", "c", "a"]);
      // Sem lotação vai para o fim.
      expect(ids("lotacao")).toEqual(["b", "a", "c"]);
      expect(ids("edital")).toEqual(["b", "c", "a"]);
    });
  });

  describe("ações da linha: principal com nome e Mais ações", () => {
    it("quem edita: Mudar status à vista; o resto no menu", () => {
      const { principal, outras } = acoesDaLinhaDoAprovado(EDITOR, linha(), 2);
      expect(principal).toEqual({ id: "status", rotulo: "Mudar status" });
      expect(outras.map((a) => a.rotulo)).toEqual([
        "Ver detalhes",
        "Ver anexos (2)",
        "Carta de convocação",
        "Ver na Classificação",
      ]);
    });

    it("quem só lê: Abrir, e Ver na Classificação no menu", () => {
      const { principal, outras } = acoesDaLinhaDoAprovado(LEITOR, linha());
      expect(principal.rotulo).toBe("Abrir");
      expect(outras.map((a) => a.id)).toEqual(["classificacao"]);
    });

    it("status travado: aparece apagado, com o motivo", () => {
      const { principal, outras } = acoesDaLinhaDoAprovado(
        EDITOR,
        linha({ status: "Contratado" }),
      );
      expect(principal.id).toBe("candidato");
      expect(outras[0]).toEqual({
        id: "status",
        rotulo: "Mudar status (status já definido: só o admin altera)",
        desabilitado: true,
      });
    });

    it("o admin tem a decisão judicial e, no sub judice, remover", () => {
      const { outras } = acoesDaLinhaDoAprovado(
        ADMIN,
        linha({ sub_judice: true }),
      );
      expect(outras.map((a) => a.id)).toEqual(
        expect.arrayContaining(["alteracao-judicial", "remove-subjudice"]),
      );
    });
  });
});

bloco("lib/aprovados-ativos-e-historico", () => {
  /*
    Ativos (a lista de trabalho): lista ativa. Histórico: a lista inativa e a
    de edital cancelado ou desativado. O edital concluído fica nos Ativos: é
    a lista dele que está em convocação (em produção, com a regra de Editais,
    os 85 editais foram para o Histórico e os Ativos ficaram vazios).
  */
  const LINHAS = [
    { id: "e1", status: "Em andamento" },
    { id: "e2", status: "Concluído" },
    { id: "e3", status: "Em andamento", ativo: false },
    { id: "e4", status: "Suspenso" },
    { id: "e5", status: "Cancelado" },
  ];
  const LISTAS = [
    { edital_id: "e1", ativo: true },
    { edital_id: "e2", ativo: true },
    { edital_id: "e3", ativo: true },
    { edital_id: "e4", ativo: false },
    { edital_id: "e5", ativo: true },
    { edital_id: "e9", ativo: true },
  ];
  const CANDIDATOS = [
    { candidato_id: "a", edital_id: "e1", lista_ativa: true },
    { candidato_id: "b", edital_id: "e2", lista_ativa: true },
    { candidato_id: "c", edital_id: "e3", lista_ativa: true },
    { candidato_id: "d", edital_id: "e4", lista_ativa: false },
    { candidato_id: "f", edital_id: "e5", lista_ativa: true },
    { candidato_id: "e", edital_id: "e9", lista_ativa: true },
  ];

  it("separa pela lista ativa; concluído fica nos Ativos", () => {
    const { ativos, historico } = separarAprovados(LISTAS, CANDIDATOS, LINHAS);
    expect(ativos.candidatos.map((c) => c.candidato_id)).toEqual([
      "a",
      "b",
      "e",
    ]);
    expect(ativos.listas.map((l) => l.edital_id)).toEqual(["e1", "e2", "e9"]);
    // Edital sem linha do monitoramento conta como vigente (sem situação).
    expect(ativos.editais).toBe(3);
    expect(ativos.situacoes.map((s) => s.rotulo).sort()).toEqual([
      "Concluído",
      "Em andamento",
      "Sem situação",
    ]);
    // Desativado, cancelado e a lista inativa (mesmo de edital Suspenso).
    expect(historico.candidatos.map((c) => c.candidato_id)).toEqual([
      "c",
      "d",
      "f",
    ]);
    expect(historico.editais).toBe(3);
    expect(historico.situacoes.map((s) => s.rotulo).sort()).toEqual([
      "Cancelado",
      "Desativado",
      "Suspenso",
    ]);
  });

  it("o pedido abre a vista onde o edital ou a pessoa está", () => {
    const separados = separarAprovados(LISTAS, CANDIDATOS, LINHAS);
    const id = (c: { candidato_id: string }) => c.candidato_id;
    expect(vistaDoPedido(separados, "ativos", { editalIds: ["e5"] }, id)).toBe(
      "historico",
    );
    expect(
      vistaDoPedido(separados, "historico", { editalIds: ["e1"] }, id),
    ).toBe("ativos");
    expect(
      vistaDoPedido(separados, "historico", { candidatoIds: ["d"] }, id),
    ).toBe("historico");
    // Fora das duas, ou sem pedido: fica onde está.
    expect(vistaDoPedido(separados, "ativos", { editalIds: ["x"] }, id)).toBe(
      "ativos",
    );
    expect(vistaDoPedido(separados, "historico", {}, id)).toBe("historico");
    // Em Todas, o pedido sempre está: fica em Todas.
    expect(vistaDoPedido(separados, "todas", { editalIds: ["e5"] }, id)).toBe(
      "todas",
    );
  });

  it("Todas junta as listas e os candidatos das duas, na ordem em que vieram", () => {
    const { todas } = separarAprovados(LISTAS, CANDIDATOS, LINHAS);
    expect(todas.candidatos.map((c) => c.candidato_id)).toEqual(
      CANDIDATOS.map((c) => c.candidato_id),
    );
    expect(todas.listas).toHaveLength(LISTAS.length);
    expect(todas.editais).toBe(6);
    expect(vistaDaLista("todas")).toBe("todas");
    expect(vistaDaLista("qualquer")).toBe("ativos");
  });
});

bloco("lib/aprovados-filtro-de-edital-em-ordem", () => {
  /*
    O filtro de edital da Lista de aprovados vinha em ordem de texto:
    "92/2026, 94/2025, 94/2026, 95/2025, 95/2026, 97/2026". Agora, do mais
    recente para o mais antigo: o ano, depois o número.
  */
  it("ordena pelo ano e pelo número, do mais recente para o mais antigo", () => {
    const listas = [
      { edital_id: "a", edital: "92/2026", unidade: "DSEI Rio Tapajós" },
      { edital_id: "b", edital: "94/2025", unidade: "DSEI Tocantins" },
      { edital_id: "c", edital: "94/2026", unidade: "DSEI Vilhena" },
      { edital_id: "d", edital: "95/2025", unidade: "DSEI Bahia" },
      { edital_id: "e", edital: "95/2026", unidade: "DSEI Minas Gerais" },
      { edital_id: "f", edital: "97/2026", unidade: "DSEI Maranhão" },
      { edital_id: "g", edital: "03/2025", unidade: "DSEI Alto Rio Solimões" },
      { edital_id: "h", edital: "100/2026", unidade: "CASAI Brasília" },
      { edital_id: "a", edital: "92/2026", unidade: "DSEI Rio Tapajós" },
    ];
    expect(opcoesDeEdital(listas).map((o) => o.label)).toEqual([
      "100/2026 · CASAI Brasília",
      "97/2026 · DSEI Maranhão",
      "95/2026 · DSEI Minas Gerais",
      "94/2026 · DSEI Vilhena",
      "92/2026 · DSEI Rio Tapajós",
      "95/2025 · DSEI Bahia",
      "94/2025 · DSEI Tocantins",
      "03/2025 · DSEI Alto Rio Solimões",
    ]);
  });

  it("no mesmo número, a unidade; sem número, no fim", () => {
    const listas = [
      { edital_id: "x", edital: "", unidade: "Sem número" },
      { edital_id: "b", edital: "10/2026", unidade: "DSEI Xingu" },
      { edital_id: "a", edital: "10/2026", unidade: "DSEI Araguaia" },
    ];
    expect(opcoesDeEdital(listas).map((o) => o.value)).toEqual(["a", "b", "x"]);
    expect(compararNumeroDoEdital("Edital nº 091/2026", "91/2026")).toBe(0);
    expect(compararNumeroDoEdital("3/2026", "12/2025")).toBeLessThan(0);
    expect(compararNumeroDoEdital(null, "1/2020")).toBeGreaterThan(0);
  });
});

bloco("lib/casamento-da-lista", () => {
  /* O que `acompanharCasamento` devolve: o casamento ou o erro. */
  type Acompanhamento = { casamento?: CasamentoDaLista; erro?: string };

  /*
  A prévia do casamento da lista de aprovados (migration 20261030090000): a
  conta é do job Python; a tela lê o plano, espera o job e mostra os números.
*/

  const P = "11111111-1111-4111-8111-111111111111";
  const C1 = "22222222-2222-4222-8222-222222222222";
  const C2 = "33333333-3333-4333-8333-333333333333";

  const calculado = (extra = {}) => ({
    pedido_id: P,
    origem: "XLSX",
    situacao: "CALCULADO",
    erro: null,
    disparo: "ACEITO",
    exige_motivo: true,
    pode_substituir: true,
    anteriores: 3,
    novos_total: 3,
    manuais: {},
    plano: {
      versao: 1,
      vinculos: [{ candidato_id: C1, chave: "1", forma: "NOME" }],
      resumo: {
        casados: 1,
        entram: 2,
        sem_par: 2,
        sem_dono: 1,
        preservados: 1,
        mudam: 0,
        sub_judice_mantidos: 1,
        ambiguos: 0,
      },
      pendencias: [
        {
          candidato_id: C2,
          nome: "Paulo",
          status: "Desistente",
          matricula: null,
        },
      ],
      mudam: [],
      revisar: [C2],
    },
    novos: null,
    revisar: [],
    ...extra,
  });

  describe("respostas do banco", () => {
    it("o pedido e o casamento calculado", () => {
      expect(pedidoLido({ pedido_id: P, situacao: "PENDENTE" })).toEqual({
        pedido_id: P,
        situacao: "PENDENTE",
      });
      const c = casamentoLido(calculado());
      expect(definido(c.plano).vinculos).toEqual([
        { candidato_id: C1, chave: "1", forma: "NOME" },
      ]);
      expect(definido(c.plano).pendencias[0]).toMatchObject({
        nome: "Paulo",
        status: "Desistente",
        matricula: "",
      });
      expect(numerosDoCasamento(c)).toEqual({
        casados: 1,
        entram: 2,
        semPar: 2,
        semDono: 1,
        preservados: 1,
        mudam: 0,
        subJudiceMantidos: 1,
      });
    });

    it("recusa o que vem fora do formato", () => {
      expect(() =>
        pedidoLido({ pedido_id: "x", situacao: "PENDENTE" }),
      ).toThrow();
      expect(() => casamentoLido(calculado({ plano: null }))).toThrow();
      expect(() =>
        casamentoLido(
          calculado({
            plano: {
              ...calculado().plano,
              vinculos: [{ candidato_id: C1, chave: "1", forma: "AUTOMATICO" }],
            },
          }),
        ),
      ).toThrow();
      expect(() => casamentoLido(calculado({ situacao: "OUTRA" }))).toThrow();
    });

    it("por que a prévia parou", () => {
      expect(
        textoDoCasamentoParado({
          situacao: "ERRO",
          erro: "A lista mudou.",
          disparo: "",
        }),
      ).toBe("A lista mudou.");
      expect(
        textoDoCasamentoParado({
          situacao: "DESCARTADO",
          erro: "",
          disparo: "",
        }),
      ).toBe("Outra prévia começou depois desta.");
      expect(
        textoDoCasamentoParado({
          situacao: "PENDENTE",
          erro: "",
          disparo: "SEM_TOKEN",
        }),
      ).toContain("não chegou ao GitHub");
    });
  });

  describe("acompanharCasamento", () => {
    const pendente = () => ({
      ...calculado(),
      situacao: "PENDENTE",
      plano: null,
    });

    it("espera o job e devolve o plano", async () => {
      const obter = vi
        .fn()
        .mockResolvedValueOnce(pendente())
        .mockResolvedValueOnce(pendente())
        .mockResolvedValueOnce(calculado());
      const esperar = vi.fn(async () => {});
      const r: Acompanhamento = await acompanharCasamento({
        pedidoId: P,
        obter,
        esperar,
        intervaloMs: 10,
      });
      expect(definido(r.casamento).situacao).toBe("CALCULADO");
      expect(obter).toHaveBeenCalledTimes(3);
      expect(esperar).toHaveBeenCalledWith(10);
    });

    it("o pedido não chegou ao GitHub: para na hora", async () => {
      const obter = vi
        .fn()
        .mockResolvedValue({ ...pendente(), disparo: "SEM_TOKEN" });
      const r: Acompanhamento = await acompanharCasamento({
        pedidoId: P,
        obter,
        esperar: async () => {},
      });
      expect(r.erro).toContain("não chegou ao GitHub");
      expect(obter).toHaveBeenCalledTimes(1);
    });

    it("o prazo passou", async () => {
      let t = 0;
      const r: Acompanhamento = await acompanharCasamento({
        pedidoId: P,
        obter: async () => pendente(),
        esperar: async (ms) => {
          t += ms;
        },
        agora: () => t,
        intervaloMs: 60000,
        prazoMs: 180000,
      });
      expect(r.erro).toBe(
        "O cálculo do casamento não chegou em 3 min. Tente de novo.",
      );
    });

    it("o job deu erro", async () => {
      const r: Acompanhamento = await acompanharCasamento({
        pedidoId: P,
        obter: async () => ({
          ...pendente(),
          situacao: "ERRO",
          erro: "A lista vigente mudou desde o pedido; peça a prévia de novo.",
        }),
        esperar: async () => {},
      });
      expect(r.erro).toContain("A lista vigente mudou");
    });

    it("a tela mudou: para sem aviso", async () => {
      const r: Acompanhamento = await acompanharCasamento({
        pedidoId: P,
        obter: async () => pendente(),
        esperar: async () => {},
        vigente: () => false,
      });
      expect(r).toEqual({ erro: "" });
    });
  });
});

bloco("lib/configuracao-da-convocacao-dados", () => {
  describe("dados da configuração de convocação", () => {
    it.each([
      {},
      [null],
      [{ nome: "Sem identidade" }],
      [{ modelo_id: "m1", categorias: [null] }],
      [{ modelo_id: "m1" }, { modelo_id: "m1" }],
    ])(
      "recusa modelos malformados sem aproveitar só parte da resposta: %j",
      (dados) => {
        expect(() => lerModelosDoBanco(dados)).toThrow(
          /Configuração de convocação inválida/,
        );
      },
    );
    it.each([
      {},
      [null],
      [{ edital_id: "e1", vagas: [null] }],
      [{ edital_id: "e1", vagas: [{ codigo_vaga: "v1", quadro: [] }] }],
      [{ edital_id: "e1" }, { edital_id: "e1" }],
      [
        {
          edital_id: "e1",
          vagas: [{ codigo_vaga: "v1" }, { codigo_vaga: "v1" }],
        },
      ],
    ])("recusa configurações malformadas e chaves duplicadas: %j", (dados) => {
      expect(() => lerConfiguracoesDoBanco(dados)).toThrow(
        /Configuração de convocação inválida/,
      );
    });
    it("mantém mapas vazios para respostas ausentes e aceita listas sem reservas nem vagas", () => {
      expect(lerModelosDoBanco(null).size).toBe(0);
      expect(lerConfiguracoesDoBanco(undefined).size).toBe(0);
      expect(
        definido(
          lerModelosDoBanco([{ modelo_id: "m1", categorias: [] }]).get("m1"),
        ).categorias,
      ).toHaveLength(1);
      expect(
        definido(
          lerConfiguracoesDoBanco([{ edital_id: "e1", vagas: [] }]).get("e1"),
        ).vagas.size,
      ).toBe(0);
    });
    it("uma atualização malformada preserva a configuração anterior e a nova tentativa pode atualizá-la", async () => {
      let modelos: unknown[] = [{ modelo_id: "m1", nome: "Original" }],
        configs: unknown[] = [
          { edital_id: "e1", modelo_id: "m1", padrao_imediata: 2 },
        ];
      const toast = vi.fn();
      const rpc = vi.fn(async (nome: string) => ({
        data: nome === "listar_modelos_convocacao" ? modelos : configs,
        error: null,
      }));
      const estado = criarEstadoDaListaDeAprovados({
        supabase: clienteDosAprovados(rpc),
        toast,
      });
      await estado.carregarConfiguracoes();
      const anterior = estado.obter();
      modelos = [{ modelo_id: "m2", nome: "Novo" }];
      configs = [{ edital_id: "e1", vagas: [null] }];
      await estado.carregarConfiguracoes();
      expect(estado.obter().modelos).toBe(anterior.modelos);
      expect(estado.obter().configs).toBe(anterior.configs);
      expect(toast).toHaveBeenCalledWith(
        expect.stringMatching(/Configuração de convocação inválida/),
        "warn",
      );
      configs = [{ edital_id: "e1", modelo_id: "m2", padrao_imediata: 3 }];
      await estado.carregarConfiguracoes();
      expect(estado.obter().modelos.has("m2")).toBe(true);
      expect(estado.obter().configs.get("e1")?.padraoImediata).toBe(3);
    });
  });
});

bloco("lib/contratado-em-outra-lista", () => {
  /*
  "Contratado em outra lista" (migration 20261024120000): o status explícito
  (fixado pela equipe) e a situação que o job Python decide e o pacote da
  Lista de aprovados traz no dicionário `contratacao`. Dados fictícios.
*/
  const linha = (
    extra: Partial<CandidatoDasRegrasDeAprovados>,
  ): CandidatoDasRegrasDeAprovados => ({
    candidato_id: "c",
    edital_id: "e1",
    status: "Contratado",
    matricula: "M-1",
    ...extra,
  });

  describe("o pacote traz a situação decidida pelo job", () => {
    it("dicionário contratacao vira contratacao_situacao e contratacao_motivo só nas linhas decididas", () => {
      const pacote = {
        colunas: ["candidato_id", "lista_id", "status"],
        colunas_da_lista: ["lista_id", "edital_id"],
        listas: [["L1", "e1"]],
        dicionarios: {
          status: ["Contratado"],
          contratacao: { b: ["OUTRA_LISTA", "Motivo."] },
        },
        linhas: [
          ["a", 0, 0],
          ["b", 0, 0],
        ],
      };
      const [a, b] = expandirCandidatosCompactos(pacote);
      expect(a).not.toHaveProperty("contratacao_situacao");
      expect(b).toMatchObject({
        status: "Contratado",
        contratacao_situacao: "OUTRA_LISTA",
        contratacao_motivo: "Motivo.",
      });
    });
  });

  describe("regras da tela", () => {
    it("o status efetivo: explícito, decidido pelo sistema ou o gravado", () => {
      expect(
        statusEfetivo(linha({ status: "Contratado em outra lista" })),
      ).toBe("Contratado em outra lista");
      expect(
        statusEfetivo(linha({ contratacao_situacao: "OUTRA_LISTA" })),
      ).toBe("Contratado em outra lista");
      expect(statusEfetivo(linha({ contratacao_situacao: "AMBIGUO" }))).toBe(
        "Contratado",
      );
      // Só vale sobre Contratado: com outro status gravado, a decisão antiga não pesa.
      expect(
        statusEfetivo(
          linha({ status: "Desistente", contratacao_situacao: "OUTRA_LISTA" }),
        ),
      ).toBe("Desistente");
    });

    it("não conta nos contratados: tem contagem própria", () => {
      const resumo = summarizeApprovedCandidates([
        linha({ candidato_id: "1" }),
        linha({ candidato_id: "2", contratacao_situacao: "OUTRA_LISTA" }),
        linha({ candidato_id: "3", status: "Contratado em outra lista" }),
      ]);
      expect(resumo).toMatchObject({
        total: 3,
        contratado: 1,
        contratadoEmOutraLista: 2,
      });
    });

    it("o status novo é opção da tela, guarda a matrícula sem exigi-la e tem tom neutro", () => {
      expect(STATUS_DO_CANDIDATO).toContain("Contratado em outra lista");
      expect(statusGuardaMatricula("Contratado em outra lista")).toBe(true);
      expect(tomDoStatus("Contratado em outra lista")).toBe("neutro");
    });

    it("a sugestão acha a mesma matrícula Contratado em outra linha do edital", () => {
      expect(matriculaNormalizada(" 00.12-3a ")).toBe("123A");
      const atual = linha({ candidato_id: "a", status: "" });
      const outras = outrasLinhasContratadasDaMatricula(
        [
          atual,
          linha({ candidato_id: "b", matricula: "0123a" }),
          linha({ candidato_id: "c", matricula: "123A", edital_id: "e2" }),
          linha({ candidato_id: "d", matricula: "123A", status: "Desistente" }),
          linha({
            candidato_id: "e",
            matricula: "123A",
            contratacao_situacao: "OUTRA_LISTA",
          }),
        ],
        atual,
        "123-a",
      );
      expect(outras.map((o) => o.candidato_id)).toEqual(["b"]);
      expect(outrasLinhasContratadasDaMatricula([atual], atual, "")).toEqual(
        [],
      );
    });
  });

  describe("convocação: não ocupa vaga", () => {
    it("repetido no edital ou decidido pelo sistema, sai da fila; contratado em outro edital, não", () => {
      const explicito = linha({ status: "Contratado em outra lista" });
      const sistema = linha({ contratacao_situacao: "OUTRA_LISTA" });
      for (const candidato of [explicito, sistema]) {
        expect(statusNaFila(candidato)).toBe("Contratado em outra lista");
        expect(jaFoiChamado(candidato)).toBe(false);
      }
      expect(estaForaDaFila(sistema)).toBe(true);
      expect(estaForaDaFila(explicito, true)).toBe(true);
      expect(estaForaDaFila(explicito)).toBe(false);
      const contratacao = linha({ contratacao_situacao: "CONTRATACAO" });
      expect(estaForaDaFila(contratacao)).toBe(false);
      expect(jaFoiChamado(contratacao)).toBe(true);
    });
  });
});

bloco("lib/convocacao-fila-unica-de-vagas", () => {
  /*
    Lista dividida por modalidade (FCC: ampla, PCD e PPIQ em vagas separadas):
    a vaga que entra na fila de outra é chamada junto, pela regra do edital, e
    quem está nas duas listas vira uma linha só. Dados fictícios.
  */
  const modelo = normalizarModelo({
    nome: "Posições do edital",
    distribuicao: "posicao_fixa",
    cotaMultipla: "maior_percentual",
    categorias: [
      {
        id: "ampla",
        rotulo: "Ampla",
        sigla: "AC",
        ampla: true,
        termos: ["ampla*"],
      },
      {
        id: "er",
        rotulo: "Étnico-racial",
        sigla: "ER",
        percentual: 20,
        termos: ["ppiq"],
        posicoes: [3, 8],
        intervalo: 5,
        cascata: [],
      },
    ],
  });
  const pessoa = (
    id: string,
    codigo: string,
    nota: number,
    modalidade: string,
    extra: Partial<CandidatoDaConvocacao> = {},
  ): CandidatoDaConvocacao => ({
    candidato_id: id,
    edital_id: "e1",
    edital: "FCC",
    cargo: codigo === "A" ? "Médico" : "Médico PPIQ",
    codigo_vaga: codigo,
    nome: id.replace(/-.*/, ""),
    nota,
    modalidade,
    lista_ativa: true,
    ...extra,
  });
  const lista = [
    pessoa("r1", "R", 60, "PPIQ"),
    pessoa("dup-r", "R", 94, "PPIQ", { status: "Contratado" }),
    pessoa("a1", "A", 100, "Ampla Concorrência"),
    pessoa("a2", "A", 99, "Ampla Concorrência"),
    pessoa("a3", "A", 98, "Ampla Concorrência"),
    pessoa("a4", "A", 97, "Ampla Concorrência"),
    pessoa("a5", "A", 96, "Ampla Concorrência"),
    pessoa("dup-a", "A", 94, "Ampla Concorrência"),
  ];
  const calcular = (fila: Record<string, string>) =>
    montarListaDeConvocacao(lista, (_edital, codigo) => ({
      modelo,
      // Posições do edital: a série corre a partir das imediatas (sem elas, tudo é ampla).
      quadro: { ampla: 4, er: 1 },
      fila: fila[codigo] ?? "",
    }));

  it("sem junção, cada vaga é uma fila", () => {
    expect(calcular({}).map((g) => g.codigoVaga)).toEqual(["A", "R"]);
  });

  it("com junção, as vagas viram uma fila com o cargo da principal e a cota na posição do edital", () => {
    const grupos = calcular({ R: "A" });
    expect(grupos).toHaveLength(1);
    const grupo = definido(grupos[0]);
    expect(grupo.codigoVaga).toBe("A");
    expect(grupo.cargo).toBe("Médico");
    expect(grupo.linhas.map((l) => l.candidato.candidato_id)).toEqual([
      "a1",
      "a2",
      "dup-r",
      "a3",
      "a4",
      "a5",
      "r1",
    ]);
  });

  it("quem está nas duas listas vira uma linha, com as duas modalidades e o status que já tinha", () => {
    const grupo = definido(calcular({ R: "A" })[0]);
    const dup = grupo.candidatos.filter((c) => c.nome === "dup");
    expect(dup).toHaveLength(1);
    expect(definido(dup[0])).toMatchObject({
      candidato_id: "dup-r",
      status: "Contratado",
      modalidade: "PPIQ; Ampla Concorrência",
    });
  });

  it("homônimo com outra nota não é juntado", () => {
    const grupos = montarListaDeConvocacao(
      [pessoa("x-a", "A", 90, "Ampla"), pessoa("x-r", "R", 50, "PPIQ")],
      (_e, codigo) => ({
        modelo,
        quadro: quadroVazio(modelo),
        fila: codigo === "R" ? "A" : "",
      }),
    );
    expect(definido(grupos[0]).candidatos).toHaveLength(2);
  });

  it("a configuração da vaga juntada é a da principal, e a fila vai e volta do banco", () => {
    const configs = lerConfiguracoesDoBanco([
      {
        edital_id: "e1",
        modelo_id: "",
        padrao_imediata: 0,
        vagas: [
          {
            codigo_vaga: "A",
            cargo: "Médico",
            imediatas: 3,
            manual: false,
            quadro: {},
          },
          {
            codigo_vaga: "R",
            cargo: "Médico PPIQ",
            imediatas: 0,
            manual: false,
            quadro: {},
            fila: "A",
          },
        ],
      },
    ]);
    const juntada = configuracaoDaVaga(configs, new Map(), "e1", "R");
    expect(juntada.fila).toBe("A");
    expect(juntada.quadro).toEqual(
      configuracaoDaVaga(configs, new Map(), "e1", "A").quadro,
    );
    expect(configuracaoDaVaga(configs, new Map(), "e1", "A").fila).toBe("");
    const formulario = rascunhoDoFormulario(
      [
        { edital_id: "e1", codigo_vaga: "A", cargo: "Médico" },
        { edital_id: "e1", codigo_vaga: "R", cargo: "Médico PPIQ" },
      ],
      configs,
      "e1",
    );
    expect(
      argumentosDaConfiguracao(formulario).p_vagas.map((v) => [
        v.codigo_vaga,
        v.fila,
      ]),
    ).toEqual([
      ["A", null],
      ["R", "A"],
    ]);
  });
});

bloco("lib/quadro-do-edital-na-convocacao", () => {
  /*
    Conferência do edital 97/2025 (17/12/2026): o quadro digitado na etapa 5
    diferia do oficial do edital sem aviso. Dados fictícios.
  */
  const modeloDe = (
    reservas: readonly (readonly [
      id: string,
      rotulo: string,
      sigla: string,
      percentual: number,
    ])[],
  ) =>
    normalizarModelo({
      nome: "Teste",
      distribuicao: "proporcional",
      cotaMultipla: "maior_percentual",
      categorias: [
        { id: "ampla", rotulo: "Ampla concorrência", sigla: "AC", ampla: true },
        ...reservas.map(([id, rotulo, sigla, percentual]) => ({
          id,
          rotulo,
          sigla,
          percentual,
        })),
      ],
    });
  const modelo = modeloDe([
    ["pretos_pardos", "Pretos e pardos", "PP", 25],
    ["indigena", "Indígena", "IND", 3],
    ["pcd", "Pessoa com deficiência", "PCD", 5],
  ]);
  const vaga = (
    codigo: string,
    quadro: Record<string, number>,
    extra: Partial<VagaDoFormulario> = {},
  ): VagaDoFormulario => ({
    codigo,
    cargo: "Enfermeiro",
    na_lista: true,
    total: 1,
    imediatas: Object.values(quadro).reduce((s, n) => s + n, 0),
    manual: true,
    quadro,
    fila: "",
    ...extra,
  });
  const linha = (
    id: string,
    total: number,
    modalidades: Record<string, number | null>,
  ) => ({
    id,
    ordem: 1,
    cargo: "Enfermeiro",
    lotacao: "Polo Base Exemplo",
    vagas_imediatas: total,
    modalidades,
    cadastro_reserva: true,
  });
  const vinculo = (
    codigo: string,
    quadro: string,
    situacao = "CONFIRMADO",
  ) => ({
    vaga: codigo,
    cargo: "Enfermeiro",
    quadro,
    situacao,
    origem: "AUTOMATICO",
  });
  const comparar = (
    vagas: readonly VagaDoFormulario[],
    linhas: readonly unknown[],
    vinculos: readonly unknown[],
    doModelo: ModeloDaConvocacao = modelo,
  ) =>
    diferencaDoEdital(
      definido(vagas[0]),
      vagas,
      doModelo,
      lerQuadroOficial({ linhas, vinculos }),
    );

  it("diz os dois valores e o que muda no rascunho", () => {
    expect(
      comparar(
        [vaga("V1", { ampla: 1 })],
        [linha("q1", 1, { "Ampla Concorrência": null, PcD: 1 })],
        [vinculo("V1", "q1")],
      ),
    ).toEqual({
      noEdital: "1 PCD",
      aqui: "1 AC",
      mudanca: {
        imediatas: 1,
        manual: true,
        quadro: { ampla: 0, pretos_pardos: 0, indigena: 0, pcd: 1 },
      },
    });
  });

  it("casa as siglas do edital com as categorias do modelo e fala pela sigla do modelo", () => {
    const linhas = [linha("q1", 3, { AC: 2, PCD: 0, PP: 0, PI: 1, PQ: 0 })];
    expect(
      comparar([vaga("V1", { ampla: 3 })], linhas, [vinculo("V1", "q1")]),
    ).toMatchObject({ noEdital: "2 AC + 1 IND", aqui: "3 AC" });
    expect(
      comparar([vaga("V1", { ampla: 2, indigena: 1 })], linhas, [
        vinculo("V1", "q1"),
      ]),
    ).toBeNull();
  });

  it("compara também o quadro derivado do total, e só vira manual se a conta do modelo não chega lá", () => {
    const derivada = (imediatas: number) => [
      vaga("V1", {}, { imediatas, manual: false }),
    ];
    const linhas = [linha("q1", 4, { AC: 3, PP: 1 })];
    expect(comparar(derivada(4), linhas, [vinculo("V1", "q1")])).toBeNull();
    expect(comparar(derivada(0), linhas, [vinculo("V1", "q1")])).toMatchObject({
      noEdital: "3 AC + 1 PP",
      aqui: "cadastro de reserva",
      mudanca: { imediatas: 4, manual: false },
    });
  });

  it("edital só com cadastro de reserva avisa quem digitou vaga", () => {
    expect(
      comparar(
        [vaga("V1", { ampla: 1 })],
        [linha("q1", 0, { AC: 0, PCD: 0 })],
        [vinculo("V1", "q1")],
      ),
    ).toMatchObject({
      noEdital: "cadastro de reserva",
      aqui: "1 AC",
      mudanca: { imediatas: 0, manual: false },
    });
  });

  it("sem vínculo confirmado ou sem a divisão por modalidade, não avisa", () => {
    const vagas = [vaga("V1", { ampla: 1 })];
    const q = linha("q1", 1, { PCD: 1 });
    expect(
      diferencaDoEdital(definido(vagas[0]), vagas, modelo, null),
    ).toBeNull();
    expect(comparar(vagas, [q], [])).toBeNull();
    expect(comparar(vagas, [q], [vinculo("V1", "q1", "AMBIGUO")])).toBeNull();
    // A linha saiu do quadro.
    expect(comparar(vagas, [], [vinculo("V1", "q1")])).toBeNull();
    for (const semDivisao of [
      linha("q1", 2, {}),
      linha("q1", 2, { AC: null, PCD: null }),
      // A divisão não soma o total: falta modalidade que não se leu.
      linha("q1", 2, { AC: 1, "Outra reserva": 1 }),
    ])
      expect(comparar(vagas, [semDivisao], [vinculo("V1", "q1")])).toBeNull();
    for (const invalido of [null, undefined, "x", { linhas: [null, 1] }])
      expect(lerQuadroOficial(invalido).vagas.size).toBe(0);
  });

  it("a vaga na fila de outra não avisa, e a principal responde pela linha das duas", () => {
    const principal = vaga("V1", { ampla: 2 });
    const juntada = vaga("V2", {}, { fila: "V1" });
    const linhas = [
      linha("q1", 3, { AC: 2, PCD: 1 }),
      linha("q2", 1, { AC: 1 }),
    ];
    const mesma = [vinculo("V1", "q1"), vinculo("V2", "q1")];
    expect(comparar([juntada, principal], linhas, mesma)).toBeNull();
    expect(comparar([principal, juntada], linhas, mesma)).toMatchObject({
      noEdital: "2 AC + 1 PCD",
    });
    // Linhas diferentes na mesma fila: qual delas vale não dá para saber.
    expect(
      comparar([principal, juntada], linhas, [
        vinculo("V1", "q1"),
        vinculo("V2", "q2"),
      ]),
    ).toBeNull();
  });

  it("duas vagas com fila própria na mesma linha do edital não avisam", () => {
    expect(
      comparar(
        [vaga("V1", { ampla: 2 }), vaga("V2", { pcd: 1 })],
        [linha("q1", 3, { AC: 2, PCD: 1 })],
        [vinculo("V1", "q1"), vinculo("V2", "q1")],
      ),
    ).toBeNull();
  });

  it("cota do edital que o modelo não tem avisa, mas não oferece usar", () => {
    expect(
      comparar(
        [vaga("V1", { ampla: 1 })],
        [linha("q1", 1, { AC: 0, TRANS: 1 })],
        [vinculo("V1", "q1")],
      ),
    ).toEqual({ noEdital: "1 TRANS", aqui: "1 AC", mudanca: null });
  });

  it("cota coletiva do modelo (PPIQ) não é comparada com o edital que separa as modalidades", () => {
    const coletivo = modeloDe([
      ["ppiq", "Pretos, pardos, quilombolas e indígenas", "PPIQ", 30],
    ]);
    expect(
      comparar(
        [vaga("V1", { ampla: 2, ppiq: 1 })],
        [linha("q1", 3, { AC: 2, PI: 1 })],
        [vinculo("V1", "q1")],
        coletivo,
      ),
    ).toBeNull();
  });

  it("o nome acha a linha como o banco (FC_TOKENS_VAGA e FC_QUADRO_DA_VAGA, casos guardados do banco)", () => {
    const casos = JSON.parse(
      readFileSync("tests/fixtures/quadro-da-vaga/casos-do-banco.json", "utf8"),
    ) as {
      tokens: Record<string, string[]>;
      quadros: { id: string; cargo: string; lotacao: string | null }[];
      casos: [string, string | null][];
    };
    for (const [texto, esperado] of Object.entries(casos.tokens))
      expect([...tokensDaVaga(texto)].sort(), texto).toEqual(
        [...esperado].sort(),
      );
    expect(tokensDaVaga(null).size).toBe(0);
    const linhas = linhasEmTokens(casos.quadros);
    for (const [nome, esperado] of casos.casos)
      expect(linhaPeloNome(linhas, nome), nome).toBe(esperado);
    expect(linhaPeloNome([], "Enfermeiro")).toBeNull();
  });

  it('"Pará" no nome vira a sigla "pa" e acha a linha do Pará (20261221150000)', () => {
    const { tokens } = JSON.parse(
      readFileSync("tests/fixtures/quadro-da-vaga/casos-do-para.json", "utf8"),
    ) as { tokens: Record<string, string[]> };
    for (const [texto, esperado] of Object.entries(tokens))
      expect([...tokensDaVaga(texto)].sort(), texto).toEqual(
        [...esperado].sort(),
      );
    // Antes, "Regional do Pará" virava só "regional" e servia às duas linhas (AMBÍGUO).
    const regionais = linhasEmTokens([
      { id: "para", cargo: "Enfermeiro", lotacao: "Regional do Pará/PA" },
      { id: "amapa", cargo: "Enfermeiro", lotacao: "Regional do Amapá/AP" },
    ]);
    expect(linhaPeloNome(regionais, "Enfermeiro - Regional do Pará")).toBe(
      "para",
    );
    // A vaga do Cebraspe ("CARGO 1: … - PARÁ"), sem vínculo no banco.
    const estados = linhasEmTokens([
      { id: "para", cargo: "Enfermeiro", lotacao: "Pará" },
      { id: "ceara", cargo: "Enfermeiro", lotacao: "Ceará" },
    ]);
    expect(linhaPeloNome(estados, "CARGO 1: ENFERMEIRO - PARÁ")).toBe("para");
    expect(linhaPeloNome(estados, "CARGO 1: ENFERMEIRO - CEARÁ")).toBe("ceara");
  });

  it("vaga sem vínculo nenhum (código = nome, como no Cebraspe) acha a linha pelo nome", () => {
    /*
      O edital 97/2025 (17/12/2026): nenhuma vaga ligada ao quadro, o código é
      o nome com sobra do PDF. Das vagas abaixo, só as quatro de quadro
      diferente avisam. Cargos e UFs fictícios no formato do de verdade.
    */
    const c1 = "Assistente Administrativo de CCE";
    const c2 = "Analista Técnico de CCE";
    const pdf = " - AMPLA CONCORRÊNCIA NÚMERO DE NOTA CLASSIFICAÇÃO FINAL";
    const nome = (cargo: number, uf: string, sobra = pdf) =>
      `CARGO ${cargo}: ${cargo === 1 ? c1 : c2} - ${uf}${sobra}`.toUpperCase();
    const doEdital = (
      id: string,
      cargo: string,
      lotacao: string,
      modalidades: Record<string, number>,
    ) => ({
      ...linha(
        id,
        Object.values(modalidades).reduce((s, n) => s + n, 0),
        modalidades,
      ),
      cargo,
      lotacao,
    });
    const linhas = [
      doEdital("ce1", c1, "Ceará", { AC: 0, PCD: 1 }),
      doEdital("df1", c1, "Distrito Federal", { AC: 1, PCD: 0 }),
      doEdital("pe1", c1, "Pernambuco", { AC: 0, PCD: 1 }),
      doEdital("mt1", c1, "Mato Grosso", { AC: 1, PCD: 0 }),
      doEdital("ms1", c1, "Mato Grosso do Sul", { AC: 0, PCD: 1 }),
      doEdital("sc2", c2, "Santa Catarina", { AC: 0, PCD: 1 }),
      doEdital("ce2", c2, "Ceará", { AC: 1, PCD: 0 }),
    ];
    const pe = nome(1, "Pernambuco");
    const vagas = [
      vaga(nome(1, "Ceará"), { ampla: 1 }),
      vaga(nome(1, "Distrito Federal", ""), { pcd: 1 }),
      vaga(pe, { ampla: 1 }),
      vaga(nome(1, "Pernambuco", " - PCD NÚMERO DE NOTA"), {}, { fila: pe }),
      vaga(nome(1, "Mato Grosso"), { ampla: 1 }),
      vaga(nome(1, "Mato Grosso do Sul"), { pcd: 1 }),
      vaga(nome(2, "Santa Catarina"), { ampla: 1 }),
      vaga(nome(2, "Ceará"), { ampla: 1 }),
    ];
    const avisos = (vinculos: readonly unknown[] = []) => {
      const oficial = lerQuadroOficial({ linhas, vinculos });
      return vagas.flatMap((v) => {
        const d = diferencaDoEdital(v, vagas, modelo, oficial);
        return d ? [[v.codigo, d.noEdital, d.aqui]] : [];
      });
    };
    expect(avisos()).toEqual([
      [nome(1, "Ceará"), "1 PCD", "1 AC"],
      [nome(1, "Distrito Federal", ""), "1 AC", "1 PCD"],
      [pe, "1 PCD", "1 AC"],
      [nome(2, "Santa Catarina"), "1 PCD", "1 AC"],
    ]);
    // O vínculo do banco, qualquer que seja, manda sobre o nome.
    expect(
      avisos([
        vinculo(nome(1, "Ceará"), "", "AMBIGUO"),
        { ...vinculo(pe, "", "AUSENTE"), origem: "MANUAL" },
        vinculo(nome(2, "Santa Catarina"), "ce2"),
      ]).map(([codigo]) => codigo),
    ).toEqual([nome(1, "Distrito Federal", "")]);
    // Nome que não acha uma linha só (o cargo sem a UF) não avisa.
    const semUf = [vaga(c1.toUpperCase(), { ampla: 1 })];
    expect(
      diferencaDoEdital(
        definido(semUf[0]),
        semUf,
        modelo,
        lerQuadroOficial({ linhas, vinculos: [] }),
      ),
    ).toBeNull();
  });
});

bloco("fila-unica-de-vagas-no-banco", () => {
  /*
    Migration 20261215120000 (juntar vagas numa fila): a coluna
    TB_VAGA_IMEDIATA."CO_VAGA_FILA", gravada por salvar_configuracao_convocacao
    e devolvida por listar_configuracao_convocacao, num Postgres de verdade
    (PGlite). As funções vêm do retrato (esquema-atual.sql, já com a migration
    aplicada em 15/12/2026) e a migration roda por cima; sessão e permissões são
    imitações. Dados fictícios.
  */
  const NOME = "20261215120000_juntar_vagas_numa_fila.sql";
  const ler = (caminho: string) =>
    readFileSync(caminho, "utf8").replace(/\r\n/g, "\n");
  const MIGRATION = ler(`supabase/migrations/${NOME}`);
  const ESQUEMA = ler("supabase/esquema-atual.sql");
  const funcaoDoRetrato = (assinatura: string) => {
    const inicio = ESQUEMA.indexOf(`CREATE FUNCTION public.${assinatura}`);
    const fim = ESQUEMA.indexOf("\n$$;\n", inicio);
    if (inicio < 0 || fim < 0) throw new Error(`sem ${assinatura} no retrato`);
    return ESQUEMA.slice(inicio, fim + 4);
  };
  const EDITAL = "a0000000-0000-0000-0000-0000000000f1";
  const BANCO = `
create role anon;
create role authenticated;
create schema private;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select '11111111-1111-1111-1111-111111111111'::uuid
$$;
create function private.pode_recurso(p_recurso text, p_minimo integer default 1) returns boolean
language sql stable as $$ select true $$;
create function private.monitora_role() returns text language sql stable as $$ select 'admin' $$;
create function private."FC_EXIGIR_AREA_EDITAL"(p_edital_id text) returns void
language sql stable as $$ select $$;
create function private."FC_AREAS_USUARIO"() returns text[] language sql stable as $$
  select array['projetos']
$$;
create function private."FC_EDITAIS_VISIVEIS"() returns uuid[] language sql stable as $$
  select null::uuid[]
$$;
create table public."TB_MONITORAMENTO_INDIGENA" (id uuid primary key, "CO_AREA" text);
create table public."TB_MODELO_CONVOCACAO" ("CO_MODELO" uuid primary key);
create table public."TB_CONVOCACAO_EDITAL" (
  "CO_EDITAL" text primary key,
  "TP_CONVOCACAO" text not null,
  "CO_MODELO" uuid,
  "QT_PADRAO_IMEDIATA" integer default 0 not null,
  "CO_USUARIO_ATUALIZACAO" uuid not null,
  "DT_CRIACAO" timestamp with time zone default now() not null,
  "DT_ATUALIZACAO" timestamp with time zone default now() not null
);
create table public."TB_VAGA_IMEDIATA" (
  "CO_EDITAL" text not null,
  "CO_VAGA" text not null,
  "NO_CARGO" text,
  "QT_VAGA_IMEDIATA" integer default 0 not null,
  "ST_QUADRO_MANUAL" character varying(1) default 'N' not null,
  "DS_QUADRO_MANUAL" jsonb default '{}'::jsonb not null,
  "CO_USUARIO_ATUALIZACAO" uuid not null,
  "DT_CRIACAO" timestamp with time zone default now() not null,
  "DT_ATUALIZACAO" timestamp with time zone default now() not null,
  constraint "PK_VAGA_IMEDIATA" primary key ("CO_EDITAL", "CO_VAGA")
);
insert into public."TB_MONITORAMENTO_INDIGENA" values ('${EDITAL}', 'projetos');
${funcaoDoRetrato("listar_configuracao_convocacao()")}
${funcaoDoRetrato("salvar_configuracao_convocacao(")}
`;
  const antes = moldeDeBanco(async () => {
    const db = await PGlite.create();
    await db.exec(BANCO);
    return db;
  });
  const vaga = (codigo: string, fila?: string) => ({
    codigo_vaga: codigo,
    cargo: `Médico ${codigo}`,
    imediatas: codigo === "A" ? 500 : 0,
    manual: false,
    quadro: {},
    ...(fila === undefined ? {} : { fila }),
  });
  const salvar = (db: PGlite, vagas: unknown[]) =>
    db.query(
      `select public.salvar_configuracao_convocacao($1, true, null, 0, $2::jsonb)`,
      [EDITAL, JSON.stringify(vagas)],
    );
  const lidas = async (db: PGlite) =>
    (
      await db.query<{ vagas: { codigo_vaga: string; fila: string | null }[] }>(
        `select vagas from public.listar_configuracao_convocacao()`,
      )
    ).rows[0]?.vagas.map((v) => [v.codigo_vaga, v.fila]);

  describe("salvar e ler a fila da vaga (PGlite)", () => {
    beforeAll(() => antes(), 60_000);

    it("grava e devolve a vaga principal; a própria e a vazia ficam sem fila", async () => {
      const db = await antes();
      await db.exec(MIGRATION);
      await salvar(db, [
        vaga("A", ""),
        vaga("P", "A"),
        vaga("R", "A"),
        vaga("S", "S"),
      ]);
      expect(await lidas(db)).toEqual([
        ["A", null],
        ["P", "A"],
        ["R", "A"],
        ["S", null],
      ]);
    });

    it.each([
      ["vaga que não existe", [vaga("A"), vaga("R", "X")]],
      ["corrente de filas", [vaga("A"), vaga("P", "A"), vaga("R", "P")]],
    ])("recusa %s (22023) e não grava nada", async (_caso, vagas) => {
      const db = await antes();
      await db.exec(MIGRATION);
      await salvar(db, [vaga("A"), vaga("R", "A")]);
      expect(await erroDe(salvar(db, vagas))).toMatchObject({
        codigo: "22023",
      });
      expect(await lidas(db)).toEqual([
        ["A", null],
        ["R", "A"],
      ]);
    });

    it("a CHECK recusa a vaga na própria fila", async () => {
      const db = await antes();
      await db.exec(MIGRATION);
      await salvar(db, [vaga("A")]);
      expect(
        await erroDe(
          db.query(
            `update public."TB_VAGA_IMEDIATA" set "CO_VAGA_FILA" = "CO_VAGA"`,
          ),
        ),
      ).toMatchObject({ codigo: "23514" });
    });
  });
});

bloco("status-contratado-em-outro-edital", () => {
  /*
    Migration 20261216150000 (aplicada em 16/12/2026): quem já trabalha na AgSUS por outro edital tem
    status próprio e continua na fila. O banco de antes são as funções do
    rollback (copiadas do retrato); a migration roda por cima, num Postgres de
    verdade (PGlite); sessão e permissões são imitações. Dados fictícios.
  */
  const NOVO = "Contratado em outro edital";
  const NOME = "20261216150000_status_contratado_em_outro_edital.sql";
  const ler = (pasta: string) =>
    readFileSync(`supabase/${pasta}/${NOME}`, "utf8").replace(/\r\n/g, "\n");
  const MIGRATION = ler("migrations");
  const ROLLBACK = ler("rollback");
  const ENSAIO = ler("ensaios");
  const funcoes = (sql: string) =>
    [
      ...sql.matchAll(
        /create or replace function public\.(\w+)\([\s\S]*?AS (\$_?\$)\n[\s\S]*?\n\2;\n/g,
      ),
    ].map((achado) => achado[0]);
  const FUNCOES_DE_ANTES = funcoes(ROLLBACK);
  const id = (n: number) => `c0000000-0000-4000-8000-00000000000${n}`;
  const LISTA = "a0000000-0000-4000-8000-000000000001";
  const EDITAL = "e0000000-0000-4000-8000-000000000001";
  const BANCO = `
create role anon;
create role authenticated;
create schema private;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select '11111111-1111-1111-1111-111111111111'::uuid
$$;
create table private.papel (nivel integer);
insert into private.papel values (2);
create function private.pode_recurso(p_recurso text, p_minimo integer default 1) returns boolean
language sql stable as $$ select nivel >= p_minimo from private.papel $$;
create function private."FC_EXIGIR_AREA_EDITAL"(p_edital_id text) returns void
language sql stable as $$ select $$;
create function private."FC_ATUALIZAR_CONTRATADOS_DO_EDITAL"(p_edital uuid) returns void
language sql as $$ select $$;
create table public."TB_LISTA_APROVADO" (
  id uuid primary key, edital_id text not null, ativo boolean not null default true,
  vigente boolean not null default true
);
create table public."TB_CANDIDATO_APROVADO" (
  id uuid primary key, lista_id uuid not null, nome text not null, status text,
  processo_sei text, matricula text, "DT_CONVOCACAO" date, removido_em timestamptz,
  updated_by uuid, updated_at timestamptz,
  constraint "CK_CANDIDATO_APROVADO_STATUS" check (status is null or status = any (array[
    'Convocado', 'Contratado', 'Contratado em outra lista', 'Desistente', 'Migração', 'Documentação Rejeitada']))
);
create table public."TH_CANDIDATO_APROVADO" (
  candidato_id uuid not null, lista_id uuid not null, status_anterior text, status_novo text,
  processo_sei text, matricula text, alterado_por uuid not null, "DT_CONVOCACAO" date,
  "CO_CARTA_CONVOCACAO" uuid
);
create table public."TH_CARTA_CONVOCACAO" ("CO_CARTA_CONVOCACAO" uuid primary key);
create table public."RL_CARTA_CANDIDATO" (
  "CO_CARTA_CONVOCACAO" uuid, "CO_CANDIDATO_APROVADO" uuid, "DT_CONVOCACAO_MARCADA" date
);
insert into public."TB_LISTA_APROVADO" (id, edital_id) values ('${LISTA}', '${EDITAL}');
insert into public."TB_CANDIDATO_APROVADO" (id, lista_id, nome, status, matricula) values
  ('${id(1)}', '${LISTA}', 'Pessoa 1', null, null),
  ('${id(2)}', '${LISTA}', 'Pessoa 2', 'Contratado em outra lista', '123'),
  ('${id(3)}', '${LISTA}', 'Pessoa 3', 'Desistente', null);
${FUNCOES_DE_ANTES.join("\n")}
`;
  const antes = moldeDeBanco(async () => {
    const db = await PGlite.create();
    await db.exec(BANCO);
    return db;
  });
  const papel = (db: PGlite, nivel: number) =>
    db.exec(`update private.papel set nivel = ${nivel}`);
  const mudar = (db: PGlite, n: number, status: string | null, m = "") =>
    db.query(
      `select public.alterar_status_candidato_aprovado($1, $2, null, $3)`,
      [id(n), status, m],
    );
  const situacao = async (db: PGlite, n: number) => {
    const { rows } = await db.query<{
      status: string | null;
      matricula: string | null;
    }>(
      `select status, matricula from public."TB_CANDIDATO_APROVADO" where id = $1`,
      [id(n)],
    );
    return [rows[0]?.status ?? null, rows[0]?.matricula ?? null];
  };
  const resposta = async (db: PGlite, sql: string, args: unknown[]) => {
    const { rows } = await db.query<{
      r: { marcados: number; ignorados: { motivo: string }[] };
    }>(`select ${sql} as r`, args);
    return definido(rows[0]).r;
  };
  const retrato = async (db: PGlite) =>
    (
      await db.query(
        `select p.proname, md5(p.prosrc) as corpo, obj_description(p.oid) as comentario
           from pg_proc p where p.pronamespace = 'public'::regnamespace
         union all
         select conname, pg_get_constraintdef(oid), obj_description(oid) from pg_constraint
          where conname = 'CK_CANDIDATO_APROVADO_STATUS'
         order by 1`,
      )
    ).rows;

  describe("o banco (PGlite)", () => {
    beforeAll(() => antes(), 60_000);

    it("antes, o banco recusa o status; depois, aceita e guarda a matrícula opcional", async () => {
      const db = await antes();
      expect(FUNCOES_DE_ANTES).toHaveLength(4);
      expect(await erroDe(mudar(db, 1, NOVO))).toMatchObject({
        codigo: "22023",
      });
      await db.exec(MIGRATION);
      // Nenhuma linha muda de status com a migration.
      expect(await situacao(db, 2)).toEqual([
        "Contratado em outra lista",
        "123",
      ]);
      await mudar(db, 1, NOVO, "77");
      expect(await situacao(db, 1)).toEqual([NOVO, "77"]);
    });

    it("não trava a linha: quem edita segue o fluxo, mas só o admin tira o status", async () => {
      const db = await antes();
      await db.exec(MIGRATION);
      await mudar(db, 1, NOVO);
      expect(await erroDe(mudar(db, 1, null))).toBeTruthy();
      await mudar(db, 1, "Desistente");
      expect(await situacao(db, 1)).toEqual(["Desistente", null]);
      // Os outros status definidos seguem só do admin.
      expect(await erroDe(mudar(db, 1, "Convocado"))).toBeTruthy();
      expect(await erroDe(mudar(db, 2, NOVO))).toBeTruthy();
    });

    it("a carta marca como Convocado quem está contratado em outro edital", async () => {
      const db = await antes();
      const marcar = () =>
        resposta(db, "public.marcar_candidatos_convocados($1::uuid[])", [
          [id(1), id(2)],
        ]);
      await db.exec(MIGRATION);
      await mudar(db, 1, NOVO, "77");
      const r = await marcar();
      expect(r.marcados).toBe(1);
      expect(r.ignorados.map((i) => i.motivo)).toEqual([
        "Já está como Contratado em outra lista",
      ]);
      expect(await situacao(db, 1)).toEqual(["Convocado", null]);
    });

    it("em lote, o admin separa os já marcados e a matrícula fica", async () => {
      const db = await antes();
      await db.exec(MIGRATION);
      await papel(db, 3);
      const r = await resposta(
        db,
        "public.alterar_status_candidatos_aprovados($1::uuid[], $2)",
        [[id(1), id(2)], NOVO],
      );
      expect(r.marcados).toBe(2);
      expect(await situacao(db, 2)).toEqual([NOVO, "123"]);
      const depois = await resposta(
        db,
        "public.alterar_status_candidatos_aprovados($1::uuid[], $2)",
        [[id(2)], "Desistente"],
      );
      expect(depois.marcados).toBe(1);
      expect(await situacao(db, 2)).toEqual(["Desistente", null]);
    });

    it("o ensaio passa e não deixa nada; o rollback volta ao de antes e recusa com gente no status", async () => {
      const db = await antes();
      const original = (await retrato(db)).map((linha) => ({
        ...(linha as object),
        comentario: null,
      }));
      const semComentario = async () =>
        (await retrato(db)).map((linha) => ({
          ...(linha as object),
          comentario: null,
        }));
      await db.exec(ENSAIO);
      expect(await semComentario()).toEqual(original);
      await db.exec(MIGRATION);
      await mudar(db, 1, NOVO);
      expect(await erroDe(db.exec(ROLLBACK))).toMatchObject({
        codigo: "55000",
      });
      await db.exec("rollback");
      await mudar(db, 1, "Desistente");
      await db.exec(ROLLBACK);
      expect(await semComentario()).toEqual(original);
      expect(await erroDe(mudar(db, 1, NOVO))).toBeTruthy();
    });

    it("não roda sobre uma função que mudou depois do retrato", async () => {
      const db = await antes();
      await db.exec(`create or replace function public.marcar_candidatos_convocados(
        p_candidatos uuid[], p_data_convocacao date default null, p_carta uuid default null)
        returns json language sql as $$ select '{}'::json $$`);
      expect(await erroDe(db.exec(MIGRATION))).toMatchObject({
        codigo: "55000",
      });
    });
  });

  describe("as regras da tela", () => {
    const editor = { permissoes: { aprovados: "editor" } };
    const linha = (status: string) => ({
      candidato_id: "1",
      lista_ativa: true,
      status,
    });

    it("é opção da tela, guarda a matrícula e tem contagem própria", () => {
      expect(STATUS_DO_CANDIDATO).toContain(NOVO);
      expect(statusGuardaMatricula(NOVO)).toBe(true);
      expect(
        summarizeApprovedCandidates([linha(NOVO), linha("Contratado")]),
      ).toMatchObject({
        contratado: 1,
        contratadoEmOutraLista: 0,
        contratadoEmOutroEdital: 1,
      });
    });

    it("quem edita segue o fluxo; sem status, só o admin", () => {
      expect(canEditCandidateStatus(editor, linha(NOVO))).toBe(true);
      expect(
        canEditCandidateStatus(editor, linha("Contratado em outra lista")),
      ).toBe(false);
      expect(podeTirarOStatus(editor, linha(NOVO))).toBe(false);
    });

    it.each(["Contratado", "Convocado"])(
      "a pessoa nas duas listas da vaga aparece como %s, não como contratada em outro edital",
      (chamada) => {
        const linhaDa = (modalidade: string, status: string) => ({
          candidato_id: modalidade,
          edital_id: "e1",
          cargo: "Cargo",
          codigo_vaga: modalidade === "Ampla" ? "V1" : "V2",
          nome: "ANA",
          nota: 90,
          modalidade,
          status,
        });
        const [fila] = montarListaDeConvocacao(
          [linhaDa("Ampla", NOVO), linhaDa("PPIQ", chamada)],
          (_edital, vaga) => ({
            modelo: modeloEmBranco(),
            quadro: { ampla: 1 },
            // A vaga da cota entra na fila da ampla (lista dividida).
            fila: vaga === "V2" ? "V1" : "",
          }),
        );
        expect(fila!.linhas).toHaveLength(1);
        expect(fila!.linhas[0]!.candidato.status).toBe(chamada);
      },
    );

    it("continua na fila, com a vaga, mesmo com outra linha contratada no edital", () => {
      const pessoa = (nome: string, nota: number, status: string | null) => ({
        candidato_id: `${nome}-${nota}`,
        edital_id: "e1",
        cargo: "Cargo",
        codigo_vaga: nota === 10 ? "V2" : "V1",
        nome,
        nota,
        modalidade: "ampla",
        status,
      });
      const [fila] = montarListaDeConvocacao(
        [
          pessoa("ANA", 90, NOVO),
          pessoa("BIA", 80, null),
          pessoa("ANA", 10, "Contratado"),
        ],
        () => ({ modelo: modeloEmBranco(), quadro: { ampla: 1 } }),
      );
      expect(fila!.linhas[0]).toMatchObject({ posicao: 1, imediata: true });
      expect(situacaoNaChamada(fila!.linhas[0])).toBe("A convocar");
    });
  });
});

bloco("lib/convocacao-sub-judice-por-edital", () => {
  const calcular = (candidatos: CandidatoDaConvocacao[]) =>
    montarListaDeConvocacao(candidatos, () => ({
      modelo: modeloEmBranco(),
      quadro: { ampla: 1 },
    }));
  const candidato = (
    id: string,
    edital: string,
    codigo: string,
    nota = 90,
  ): CandidatoDaConvocacao => ({
    candidato_id: id,
    edital_id: edital,
    edital,
    cargo: "Enfermeiro",
    codigo_vaga: codigo,
    nome: id,
    nota,
    modalidade: "ampla",
    lista_ativa: true,
  });
  describe("vaga do sub judice no próprio edital", () => {
    it("as vagas de outro edital não tornam ambígua a vaga do cargo", () => {
      const grupos = calcular([
        candidato("a", "e1", "v1"),
        candidato("b", "e2", "v2"),
        candidato("sj", "e1", "", 100),
      ]);
      expect(grupos).toHaveLength(2);
      const e1 = definido(grupos.find((g) => g.editalId === "e1"));
      expect(e1.codigoVaga).toBe("v1");
      expect(e1.linhas.map((l) => l.candidato.candidato_id)).toEqual([
        "sj",
        "a",
      ]);
      expect(definido(e1.linhas[0]).imediata).toBe(true);
      expect(
        definido(grupos.find((g) => g.editalId === "e2")).candidatos.map(
          (c) => c.candidato_id,
        ),
      ).toEqual(["b"]);
    });
    it("uma vaga existente só em outro edital não é atribuída ao sub judice", () => {
      const grupos = calcular([
        candidato("a", "e2", "v2"),
        candidato("sj", "e1", ""),
      ]);
      expect(definido(grupos.find((g) => g.editalId === "e1")).codigoVaga).toBe(
        "",
      );
      expect(definido(grupos.find((g) => g.editalId === "e2")).codigoVaga).toBe(
        "v2",
      );
    });
    it("duas vagas do próprio cargo no edital continuam sem escolha automática", () => {
      const grupos = calcular([
        candidato("a", "e1", "v1"),
        candidato("b", "e1", "v2"),
        candidato("sj", "e1", ""),
      ]);
      expect(grupos).toHaveLength(3);
      expect(
        definido(grupos.find((g) => g.codigoVaga === "")).candidatos.map(
          (c) => c.candidato_id,
        ),
      ).toEqual(["sj"]);
    });
  });
});

bloco("lib/dados-da-agenda", () => {
  const base = {
    edital: { id: "A" },
    regra: { versao: 2, configuracao: {} },
    itens: [],
    bancas: [],
    historico: [],
  };
  describe("Dados tipados da agenda", () => {
    it("permissão é booleana e o registro visto é preservado para controle de concorrência", () => {
      expect(
        dadosDaAgenda({ ...base, pode_editar: "false", ultimo_registro: "h1" }),
      ).toMatchObject({
        pode_editar: false,
        ultimo_registro: "h1",
        regra: { versao: 2 },
      });
      expect(dadosDaAgenda({ ...base, pode_editar: true }).pode_editar).toBe(
        true,
      );
    });
    it.each([
      { itens: [null] },
      { itens: [{ analise_id: "" }] },
      { itens: [{ analise_id: "a1", data: "2026-10-14" }] },
      {
        itens: [
          {
            analise_id: "a1",
            data: "2026-10-14",
            inicio: "08:00",
            fim: "08:30",
            banca: "1",
          },
        ],
      },
      { bancas: {} },
      { regra: { versao: 0 } },
    ])("não usa coleções ou horários incompletos (%j)", (extra) => {
      expect(() => dadosDaAgenda({ ...base, ...extra })).toThrow();
    });
    it("não descarta linhas sem identidade para montar uma convocação parcial", () => {
      expect(() =>
        convocadosDaLista({
          vagas: [
            {
              geral: [
                { analise_id: "a1", nome: "Ana" },
                { nome: "Sem identidade" },
              ],
            },
          ],
        }),
      ).toThrow("identificação");
    });
  });
});

bloco("lib/dados-da-publicacao-de-aprovados", () => {
  const vigente = {
    lista_id: "l1",
    origem: "XLSX",
    candidatos: [
      {
        candidato_id: "c1",
        nome: "Ana",
        classificacao: "2",
        status: "Contratado",
        matricula: "M1",
        sub_judice: true,
      },
    ],
  };
  describe("Dados para a publicação de aprovados", () => {
    it("preserva os campos usados na revisão e aceita posição numérica da planilha", () => {
      expect(
        situacaoDaPublicacao({ vigente }).vigente?.candidatos[0],
      ).toMatchObject({
        candidato_id: "c1",
        classificacao: 2,
        status: "Contratado",
        matricula: "M1",
        sub_judice: true,
      });
      expect(situacaoDaPublicacao({ vigente: null })).toEqual({
        vigente: null,
        pode_substituir: true,
        pode_publicar: true,
      });
      // Quem pode publicar como lista e de que resultado final veio a vigente.
      const lida = situacaoDaPublicacao({
        pode_substituir: true,
        pode_publicar: false,
        vigente: { ...vigente, lista_classificacao_id: "f1" },
      });
      expect(lida.pode_publicar).toBe(false);
      expect(lida.vigente?.lista_classificacao_id).toBe("f1");
      expect(
        situacaoDaPublicacao({ vigente }).vigente?.lista_classificacao_id,
      ).toBeNull();
      // pode_substituir vem do banco (20261030090000); sem ele, quem barra é o banco.
      expect(
        situacaoDaPublicacao({ vigente: null, pode_substituir: false })
          .pode_substituir,
      ).toBe(false);
    });
    it.each([
      {},
      { vigente: { ...vigente, candidatos: [vigente.candidatos[0], null] } },
      {
        vigente: {
          ...vigente,
          candidatos: [vigente.candidatos[0], vigente.candidatos[0]],
        },
      },
      {
        vigente: {
          ...vigente,
          candidatos: [{ candidato_id: "c1", sub_judice: "false" }],
        },
      },
      { vigente: { ...vigente, lista_id: "" } },
    ])(
      "não transforma dados incompletos em uma revisão parcial (%j)",
      (dados) => {
        expect(() => situacaoDaPublicacao(dados)).toThrow("Recarregue a lista");
      },
    );
    it.each([
      { vagas: [{ geral: {}, listas: {} }] },
      { vagas: [{ geral: [], listas: { PP: "inválida" } }] },
      { vagas: [null] },
    ])("recusa coleções malformadas do retrato (%j)", (retrato) => {
      expect(() => candidatosDaListaFinal(retrato)).toThrow(
        "Dados da publicação inválidos",
      );
    });
    it.each([
      null,
      {},
      { ok: false, candidatos: 3, pendencias: [] },
      { ok: true, candidatos: "3", pendencias: [] },
      { ok: true, candidatos: -1, pendencias: [] },
      { ok: true, candidatos: 3, pendencias: {} },
    ])("não confirma uma resposta de publicação inválida (%j)", (dados) => {
      expect(() => resultadoDaPublicacao(dados)).toThrow();
    });
    it("conserva a quantidade publicada e as pendências informadas pelo banco", () => {
      expect(
        resultadoDaPublicacao({
          ok: true,
          candidatos: 3,
          pendencias: [{ candidato_id: "c2", status: "Desistente" }],
        }),
      ).toEqual({
        candidatos: 3,
        pendencias: [{ candidato_id: "c2", status: "Desistente" }],
      });
    });
  });
});

bloco("lib/exportacao-da-lista-de-aprovados", () => {
  /* Dados fictícios. */
  const REGISTRO: RegistroDaExportacao = {
    id: "0f0e0d0c-0b0a-4000-8000-000000000001",
    emitidaEm: "2026-11-10T17:30:00Z",
  };

  const candidato = (
    id: number,
    extra: Partial<CandidatoDaExportacao> = {},
  ): CandidatoDaExportacao => ({
    candidato_id: `c${id}`,
    edital_id: "e1",
    edital: "01/2026",
    unidade: "Unidade A",
    codigo_vaga: "V01",
    cargo: "Enfermeiro",
    classificacao: id,
    nome: `Pessoa ${id}`,
    modalidade: "Ampla concorrência",
    nota: 80.5,
    status: "",
    ...extra,
  });

  const pedido = (
    candidatos: CandidatoDaExportacao[],
    extra: Partial<PedidoDaExportacao> = {},
  ): PedidoDaExportacao => ({
    area: "saude-indigena",
    rotuloDaArea: "Saúde Indígena",
    candidatos,
    totalDoRecorte: candidatos.length,
    editais: [{ id: "e1", rotulo: "01/2026 · Unidade A" }],
    todosOsEditais: true,
    cargos: [],
    modalidades: [],
    situacoes: [],
    recorteDoAviso: false,
    convocacoes: new Map(),
    dadosDe: "2026-11-10T16:00:00Z",
    ...extra,
  });

  const BOM_NO_INICIO = new RegExp(`^${String.fromCharCode(0xfeff)}`);

  /* Lê um CSV de `;` com aspas (o bastante para conferir o que escrevemos). */
  function lerCsv(csv: string): string[][] {
    const linhas: string[][] = [];
    let linha: string[] = [];
    let celula = "";
    let aspas = false;
    const t = csv.replace(BOM_NO_INICIO, "");
    for (let i = 0; i < t.length; i += 1) {
      const c = t[i];
      if (aspas) {
        if (c === '"' && t[i + 1] === '"') {
          celula += '"';
          i += 1;
        } else if (c === '"') aspas = false;
        else celula += c;
      } else if (c === '"') aspas = true;
      else if (c === ";") {
        linha.push(celula);
        celula = "";
      } else if (c === "\r") continue;
      else if (c === "\n") {
        linha.push(celula);
        linhas.push(linha);
        linha = [];
        celula = "";
      } else celula += c;
    }
    return linhas;
  }

  describe("linhasDaExportacao", () => {
    it("uma linha por candidato, sem repetir, na ordem edital → cargo → classificação → nome", () => {
      const linhas = linhasDaExportacao([
        candidato(3, { cargo: "Médico" }),
        candidato(2),
        candidato(2),
        candidato(10),
        candidato(1, { edital: "02/2026" }),
        candidato(9, { classificacao: null }),
      ]);
      expect(linhas.map((l) => [l[0], l[3], l[4]])).toEqual([
        ["01/2026", "Enfermeiro", 2],
        ["01/2026", "Enfermeiro", 10],
        ["01/2026", "Enfermeiro", ""],
        ["01/2026", "Médico", 3],
        ["02/2026", "Enfermeiro", 1],
      ]);
    });

    it("preserva modalidade e classificação, escreve a situação efetiva e o que a decisão judicial mudou", () => {
      const [linha] = linhasDaExportacao(
        [
          candidato(4, {
            modalidade: "Pessoas pretas e pardas",
            status: "Contratado",
            contratacao_situacao: "OUTRA_LISTA",
            sub_judice: true,
            alterado_judicialmente: true,
            nota_original: 70,
            classificacao_original: 9,
            modalidade_original: "Ampla concorrência",
          }),
        ],
        new Map([["c4", { data: "2026-11-03" }]]),
      );
      expect(
        Object.fromEntries(
          COLUNAS_DA_EXPORTACAO.map((c, i) => [c, linha?.[i]]),
        ),
      ).toEqual({
        Edital: "01/2026",
        Unidade: "Unidade A",
        "Código da vaga": "V01",
        Cargo: "Enfermeiro",
        Classificação: 4,
        Nome: "Pessoa 4",
        Modalidade: "Pessoas pretas e pardas",
        Nota: 80.5,
        Situação: "Contratado em outra lista",
        "Data da convocação": "03/11/2026",
        "Sub judice": "Sim",
        "Antes da decisão judicial":
          "Classificação 9; Nota 70; Modalidade Ampla concorrência",
      });
      expect(linhasDaExportacao([candidato(5)])[0]?.[8]).toBe("Sem status");
    });
  });

  describe("identificação, registro e nome do arquivo", () => {
    it("leva área, editais, filtros, registros de quantos, a data dos dados, a emissão e o registro", () => {
      const linhas = Object.fromEntries(
        identificacaoDaExportacao(
          pedido([candidato(1)], {
            totalDoRecorte: 5,
            todosOsEditais: false,
            cargos: ["Enfermeiro"],
            situacoes: ["__sem_status__", "Convocado"],
            recorteDoAviso: true,
          }),
          REGISTRO,
        ),
      );
      expect(linhas).toEqual({
        Documento: "Lista de aprovados",
        Área: "Saúde Indígena",
        Edital: "01/2026 · Unidade A",
        Cargo: "Enfermeiro",
        Modalidade: "Todas",
        Situação: "Sem status; Convocado",
        Recorte: "Só as vagas da pessoa do aviso",
        Registros: "1 de 5 da lista vigente no recorte",
        "Dados da lista de": "10/11/2026, 13:00",
        "Emitida em": "10/11/2026, 14:30",
        "Registro da exportação": REGISTRO.id,
      });
    });

    it("monta os parâmetros da RPC sem id de candidato", () => {
      const args = argumentosDoRegistro(
        pedido([candidato(1), candidato(1), candidato(2)], {
          totalDoRecorte: 7,
          situacoes: ["Contratado"],
        }),
        "PDF",
      );
      expect(args).toEqual({
        p_area: "saude-indigena",
        p_formato: "PDF",
        p_editais: ["e1"],
        p_cargos: [],
        p_modalidades: [],
        p_situacoes: ["Contratado"],
        p_recorte_do_aviso: false,
        p_total_na_tela: 7,
        p_registros: 2,
      });
      expect(JSON.stringify(args)).not.toContain("c1");
    });

    it("só gera com o registro confirmado pelo banco", () => {
      expect(
        registroDaResposta({
          exportacao_id: REGISTRO.id,
          emitida_em: REGISTRO.emitidaEm,
        }),
      ).toEqual(REGISTRO);
      for (const resposta of [
        null,
        {},
        { exportacao_id: "x", emitida_em: REGISTRO.emitidaEm },
        { exportacao_id: REGISTRO.id, emitida_em: "ontem" },
      ])
        expect(() => registroDaResposta(resposta)).toThrow("não confirmou");
    });

    it("nomeia o arquivo pela área, o edital (se um só) e a hora de Brasília", () => {
      const p = pedido([]);
      expect(nomeDoArquivoDaExportacao(p, "XLSX", REGISTRO.emitidaEm)).toBe(
        "lista-de-aprovados-saude-indigena-2026-11-10-1430.xlsx",
      );
      expect(
        nomeDoArquivoDaExportacao(
          { ...p, todosOsEditais: false },
          "CSV",
          REGISTRO.emitidaEm,
        ),
      ).toBe(
        "lista-de-aprovados-saude-indigena-01-2026-unidade-a-2026-11-10-1430.csv",
      );
    });
  });

  describe("CSV", () => {
    it("identificação no topo, cabeçalho, uma linha por candidato, `;`, BOM e CRLF", () => {
      const csv = csvDaExportacao(
        pedido([candidato(1), candidato(2, { nota: 7 })]),
        REGISTRO,
      );
      expect(csv.startsWith(String.fromCharCode(0xfeff))).toBe(true);
      expect(csv).toContain("\r\n");
      const linhas = lerCsv(csv);
      const inicio = linhas.findIndex(
        (l) => l[0] === "Edital" && l[1] === "Unidade",
      );
      expect(linhas[inicio - 1]).toEqual([""]);
      expect(linhas[0]).toEqual(["Documento", "Lista de aprovados"]);
      expect(linhas[inicio]).toEqual([...COLUNAS_DA_EXPORTACAO]);
      expect(linhas.slice(inicio + 1).map((l) => [l[5], l[7]])).toEqual([
        ["Pessoa 1", "80,5"],
        ["Pessoa 2", "7"],
      ]);
    });

    it("protege contra fórmula e mantém `;`, aspas e quebra de linha dentro da célula", () => {
      const csv = csvDaExportacao(
        pedido([
          candidato(1, {
            nome: '=HYPERLINK("http://x")',
            cargo: "Cargo; com ponto e vírgula",
          }),
          candidato(2, { nome: "+55 61", modalidade: '-1 "x"\nlinha' }),
          candidato(3, { nome: "@soma", cargo: "\t=1+1" }),
        ]),
        REGISTRO,
      );
      const porNome = new Map(
        lerCsv(csv)
          .filter((l) => l[0] === "01/2026")
          .map((l) => [l[5], l]),
      );
      expect([...porNome.keys()].sort()).toEqual([
        "'+55 61",
        '\'=HYPERLINK("http://x")',
        "'@soma",
      ]);
      expect(porNome.get('\'=HYPERLINK("http://x")')?.[3]).toBe(
        "Cargo; com ponto e vírgula",
      );
      expect(porNome.get("'+55 61")?.[6]).toBe('\'-1 "x"\nlinha');
      // As pontas em branco saem; a fórmula que sobra continua protegida.
      expect(porNome.get("'@soma")?.[3]).toBe("'=1+1");
    });

    it("zero registros: identificação e cabeçalho", () => {
      const linhas = lerCsv(csvDaExportacao(pedido([]), REGISTRO));
      expect(linhas.at(-1)).toEqual([...COLUNAS_DA_EXPORTACAO]);
      expect(
        Object.fromEntries(
          linhas.filter((l) => l.length === 2).map((l) => [l[0], l[1]]),
        ).Registros,
      ).toBe("0");
    });
  });

  describe("XLSX", () => {
    it("duas planilhas (Aprovados com filtro; Identificação), números como número e texto sem fórmula", () => {
      const bytes = xlsxDaExportacao(
        pedido([candidato(1, { nome: "=1+1" }), candidato(2)]),
        REGISTRO,
        zipSync,
      );
      const arquivos = unzipSync(bytes);
      const livro = strFromU8(arquivos["xl/workbook.xml"] as Uint8Array);
      expect(livro).toContain('name="Aprovados"');
      expect(livro).toContain('name="Identificação"');
      const folha = strFromU8(
        arquivos["xl/worksheets/sheet1.xml"] as Uint8Array,
      );
      expect(folha).toContain('<autoFilter ref="A1:L3"/>');
      expect(folha).toContain('<c r="E2"><v>1</v></c>');
      expect(folha).toContain('<c r="H2"><v>80.5</v></c>');
      // "=1+1" é texto (inlineStr), não fórmula (<f>).
      expect(folha).toContain('<t xml:space="preserve">=1+1</t>');
      expect(folha).not.toContain("<f>");
      const id = strFromU8(arquivos["xl/worksheets/sheet2.xml"] as Uint8Array);
      expect(id).toContain(REGISTRO.id);
      expect(id).toContain("10/11/2026, 14:30");
    });

    it("as planilhas trazem cabeçalho + linhas, também com zero registros", () => {
      const [aprovados, identificacao] = planilhasDaExportacao(
        pedido([]),
        REGISTRO,
      );
      expect(aprovados?.linhas).toEqual([[...COLUNAS_DA_EXPORTACAO]]);
      expect(identificacao?.linhas[0]).toEqual(["Campo", "Valor"]);
    });
  });

  describe("PDF", () => {
    it("tem a identificação, a tabela e o rodapé com a página", async () => {
      const libs = await carregarBibliotecasDoPdf();
      const bytes = await pdfDaExportacao(
        pedido([candidato(1, { nome: "Ana Lúcia" }), candidato(2)]),
        REGISTRO,
        libs,
        { comprimir: false },
        { ceder: async () => {} },
      );
      const texto = new TextDecoder("latin1").decode(bytes);
      expect(texto.startsWith("%PDF-")).toBe(true);
      for (const trecho of [
        "Lista de aprovados",
        "Ana L",
        "Pessoa 2",
        "Registro da exporta",
        REGISTRO.id,
        "gina 1 de 1",
      ])
        expect(texto).toContain(trecho);
    });
  });

  /*
  Os limites do navegador: a maior área tem 12.796 candidatos vigentes (issue
  #583). Com 13 mil, os três formatos saem em poucos segundos e o arquivo fica
  de tamanho razoável; o teste falha se algum passar do teto.
*/
  describe("13 mil registros", () => {
    const MUITOS = Array.from({ length: 13_000 }, (_, i) =>
      candidato(i + 1, {
        edital: `${String((i % 40) + 1).padStart(2, "0")}/2026`,
        cargo: [
          "Enfermeiro",
          "Médico",
          "Técnico de enfermagem",
          "Agente indígena de saúde",
        ][i % 4],
        modalidade: i % 3 ? "Ampla concorrência" : "Pessoas pretas e pardas",
        status: ["", "Convocado", "Contratado", "Desistente"][i % 4],
      }),
    );
    const p = pedido(MUITOS, {
      editais: Array.from({ length: 40 }, (_, i) => ({
        id: `e${i + 1}`,
        rotulo: `${String(i + 1).padStart(2, "0")}/2026 · Unidade ${i + 1}`,
      })),
    });

    it("CSV e XLSX", () => {
      let t = performance.now();
      const csv = csvDaExportacao(p, REGISTRO);
      const tempoCsv = performance.now() - t;
      expect(
        lerCsv(csv).filter((l) => l.length === COLUNAS_DA_EXPORTACAO.length)
          .length,
      ).toBe(13_001);
      t = performance.now();
      const xlsx = xlsxDaExportacao(p, REGISTRO, zipSync);
      const tempoXlsx = performance.now() - t;
      expect(csv.length).toBeLessThan(3_000_000);
      expect(xlsx.length).toBeLessThan(2_000_000);
      expect(tempoCsv).toBeLessThan(5_000);
      expect(tempoXlsx).toBeLessThan(10_000);
    }, 30_000);

    it("PDF", async () => {
      const libs = await carregarBibliotecasDoPdf();
      const t = performance.now();
      const progresso: number[] = [];
      let pausas = 0;
      const pdf = await pdfDaExportacao(
        p,
        REGISTRO,
        libs,
        {},
        {
          aoProgresso: (f) => progresso.push(f),
          ceder: async () => {
            pausas += 1;
          },
        },
      );
      const tempo = performance.now() - t;
      expect(new TextDecoder("latin1").decode(pdf.slice(0, 5))).toBe("%PDF-");
      expect(pdf.length).toBeLessThan(15_000_000);
      expect(tempo).toBeLessThan(45_000);
      // Cede a vez à tela a cada 300 linhas e informa o progresso até 100%.
      expect(pausas).toBe(43);
      expect(progresso.at(-1)).toBe(1);
      expect(progresso).toEqual([...progresso].sort((a, b) => a - b));
      console.info(
        `PDF de 13 mil linhas: ${(pdf.length / 1e6).toFixed(1)} MB em ${(tempo / 1000).toFixed(1)} s`,
      );
    }, 90_000);
  });
});

bloco("lib/exportacao-do-resumo-por-cargo", () => {
  /* Dados fictícios; o arquivo do resumo não leva nome nem id de candidato. */
  const REGISTRO: RegistroDaExportacao = {
    id: "0f0e0d0c-0b0a-4000-8000-000000000002",
    emitidaEm: "2026-11-11T15:00:00Z",
  };

  const vinculo = (
    id: string,
    extra: Partial<CandidatoDoResumo> = {},
  ): CandidatoDoResumo => ({
    candidato_id: id,
    nome: `Pessoa Fictícia ${id}`,
    edital_id: "e1",
    edital: "01/2099",
    cargo: "Cargo Fictício - Teletrabalho - 20h",
    codigo_vaga: "500",
    modalidade: "Ampla",
    lista_ativa: true,
    status: "",
    ...extra,
  });

  const CANDIDATOS = [
    vinculo("1", { status: "Contratado" }),
    vinculo("2", { status: "Desistente" }),
    vinculo("3"),
    vinculo("4", { modalidade: '=HYPERLINK("x")' }),
  ];
  const SITUACOES = new Map([
    ["3", "Cadastro de reserva"],
    ["4", "Cadastro de reserva"],
  ]);
  const resumo = () =>
    montarResumoPorCargoEStatus({
      candidatos: CANDIDATOS,
      situacoes: SITUACOES,
    });

  const pedido = (
    extra: Partial<PedidoDaExportacao> = {},
  ): PedidoDaExportacao => ({
    area: "projetos",
    rotuloDaArea: "Projetos",
    candidatos: CANDIDATOS,
    totalDoRecorte: CANDIDATOS.length,
    editais: [{ id: "e1", rotulo: "01/2099" }],
    todosOsEditais: false,
    cargos: [],
    modalidades: [],
    situacoes: [],
    recorteDoAviso: false,
    dadosDe: "2026-11-11T14:00:00Z",
    ...extra,
  });

  describe("arquivo do resumo", () => {
    it("registra como RESUMO, com os mesmos parâmetros da lista", () => {
      const args = argumentosDoRegistroDoResumo(pedido(), "CSV");
      expect(args.p_conteudo).toBe("RESUMO");
      expect(args.p_total_na_tela).toBe(4);
      expect(args.p_registros).toBe(4);
      expect(args.p_editais).toEqual(["e1"]);
    });

    it("as linhas são as da tela: vaga, subtotal e total; uma coluna só de Desistentes", () => {
      const linhas = linhasDoArquivoDoResumo(resumo());
      expect(linhas.map((l) => l[0])).toEqual([
        "Vaga",
        "Vaga",
        "Subtotal do grupo",
        "Total geral",
      ]);
      const total = linhas.at(-1)!;
      const col = (rotulo: string) =>
        COLUNAS_DO_ARQUIVO_DO_RESUMO.indexOf(rotulo);
      expect(total[col("Aprovados")]).toBe(4);
      expect(total[col("Contratados")]).toBe(1);
      expect(total[col("Desistentes")]).toBe(1);
      expect(COLUNAS_DO_ARQUIVO_DO_RESUMO.join(" ")).not.toMatch(
        /volunt|tácita|subtipo/i,
      );
      expect(total[col("Em reserva")]).toBe(2);
      expect(total[col("Outros")]).toBe(0);
    });

    it("CSV: identificação do resumo, protegido contra fórmula, sem nome de candidato", () => {
      const csv = csvDoResumo(pedido(), REGISTRO, resumo());
      expect(csv).toContain("Documento;Resumo por cargo e status");
      expect(csv).toContain("Unidade de contagem;");
      expect(csv).not.toMatch(/subtipo/i);
      expect(csv).toContain(REGISTRO.id);
      expect(csv).toContain("'=HYPERLINK");
      expect(csv).not.toMatch(/Pessoa Fictícia/);
    });

    it("a identificação avisa quando o filtro de situação restringe a base", () => {
      const linhas = identificacaoDoResumo(
        pedido({ situacoes: ["Contratado"] }),
        REGISTRO,
        resumo(),
      );
      expect(linhas.find(([r]) => r === "Base")?.[1]).toMatch(
        /restrita pelo filtro de situação/,
      );
      expect(linhas.some(([r]) => r === "Registros")).toBe(false);
    });

    it("XLSX com as planilhas Resumo e Identificação", () => {
      const zip = unzipSync(
        xlsxDoResumo(pedido(), REGISTRO, resumo(), zipSync),
      );
      const workbook = strFromU8(zip["xl/workbook.xml"]!);
      expect(workbook).toContain('name="Resumo"');
      expect(workbook).toContain('name="Identificação"');
      const todas = Object.values(zip)
        .map((b) => strFromU8(b))
        .join("");
      expect(todas).not.toMatch(/Pessoa Fictícia/);
    });

    it("nome do arquivo próprio do resumo", () => {
      expect(nomeDoArquivoDoResumo(pedido(), "XLSX", REGISTRO.emitidaEm)).toBe(
        "resumo-por-cargo-e-status-projetos-01-2099-2026-11-11-1200.xlsx",
      );
    });

    it("PDF com título, total e o registro", async () => {
      const libs = await carregarBibliotecasDoPdf();
      const bytes = pdfDoResumo(pedido(), REGISTRO, resumo(), libs, {
        comprimir: false,
      });
      const texto = new TextDecoder("latin1").decode(bytes);
      expect(texto.startsWith("%PDF-")).toBe(true);
      for (const trecho of [
        "Resumo por cargo e status",
        "Total geral",
        REGISTRO.id,
      ])
        expect(texto).toContain(trecho);
      expect(texto).not.toMatch(/Pessoa Fict/);
    });
  });

  describe("exportarResumoPorCargo: registro antes do arquivo", () => {
    it("registra com p_conteudo RESUMO e só então baixa", async () => {
      const { exportarResumoPorCargo } =
        await import("../src/modulos/aprovados/exportacao/exportar-resumo.ts");
      const chamadas: string[] = [];
      const baixados: string[] = [];
      const resultado = await exportarResumoPorCargo(
        pedido(),
        resumo(),
        "CSV",
        {
          supabase: {
            rpc: async (nome: string, args: Record<string, unknown>) => {
              chamadas.push(`${nome}:${String(args.p_conteudo)}`);
              return {
                data: {
                  exportacao_id: REGISTRO.id,
                  emitida_em: REGISTRO.emitidaEm,
                },
                error: null,
              };
            },
          } as never,
          baixar: (_arquivo, nome) => baixados.push(nome),
        },
      );
      expect(chamadas).toEqual(["registrar_exportacao_aprovados:RESUMO"]);
      expect(baixados).toEqual([resultado?.nome]);
    });

    it("banco sem a atualização: diz o que falta e não baixa nada", async () => {
      const { exportarResumoPorCargo } =
        await import("../src/modulos/aprovados/exportacao/exportar-resumo.ts");
      const baixados: string[] = [];
      await expect(
        exportarResumoPorCargo(pedido(), resumo(), "XLSX", {
          supabase: {
            rpc: async () => ({
              data: null,
              error: { code: "PGRST202", message: "x" },
            }),
          } as never,
          baixar: (_a, nome) => baixados.push(nome),
        }),
      ).rejects.toThrow(/exportação do resumo ainda não está disponível/);
      expect(baixados).toEqual([]);
    });
  });
});

bloco("lib/historicos-dos-aprovados", () => {
  type RespostaDaRpc = { data: unknown; error: unknown };

  describe("Históricos de Aprovados", () => {
    it("preserva ordem, nomes e campos adicionais das cartas e publicações", () => {
      const cartas = [
        { carta_id: "b", modelo: "Segunda", candidatos: 2, extra: true },
        { carta_id: "a", modelo: "Primeira", versao: "1" },
      ];
      expect(cartasDoHistorico(cartas)).toEqual([
        expect.objectContaining(cartas[0]),
        expect.objectContaining(cartas[1]),
      ]);
      const dados = definido(
        publicacaoDoEdital({
          resultado_final: { gerada_em: "2026-10-15", extra: true },
          tem_analises: true,
          publicacoes: [
            {
              id: "b",
              candidatos: 2,
              pendencias: [{ nome: "Ana", motivo: "Saiu" }],
            },
            { id: "a", pendencias: [] },
          ],
        }),
      );
      expect(dados.publicacoes.map((p) => p.id)).toEqual(["b", "a"]);
      expect(dados.publicacoes[0]?.pendencias[0]).toEqual({
        nome: "Ana",
        motivo: "Saiu",
      });
      expect(dados.resultado_final?.extra).toBe(true);
    });
    it.each([
      {},
      [null],
      [{ carta_id: "a", modelo: {} }],
      [{ carta_id: "a" }, { modelo: "Sem ID" }],
    ])("não exibe um histórico parcial de cartas: %j", (dados) => {
      expect(() => cartasDoHistorico(dados)).toThrow(/inválid/);
    });
    it.each([
      { publicacoes: {} },
      { publicacoes: [{ id: "a" }, {}] },
      { resultado_final: [] },
      { publicacoes: [{ id: "a", pendencias: [null] }] },
      { publicacoes: [{ id: "a", por: { nome: "Ana" } }] },
    ])(
      "recusa publicações inválidas antes de chegar à interface: %j",
      (dados) => {
        expect(() => publicacaoDoEdital(dados)).toThrow(/inválid/);
      },
    );
    it("aceita histórico vazio e campos opcionais nulos", () => {
      expect(cartasDoHistorico(null)).toEqual([]);
      expect(publicacaoDoEdital(null)).toBeNull();
      expect(
        publicacaoDoEdital({
          resultado_final: null,
          tem_analises: false,
          publicacoes: [],
        }),
      ).toMatchObject({ resultado_final: null, publicacoes: [] });
    });
    it("libera o carregamento após rejeição da RPC e permite tentar de novo", async () => {
      const rpc = vi
        .fn()
        .mockRejectedValueOnce(new Error("Sem rede"))
        .mockResolvedValue({
          data: { cartas: [{ carta_id: "c1", modelo: "Carta padrão" }] },
          error: null,
        });
      const estado = criarEstadoDaCarta({ supabase: { rpc } });
      await estado.carregarHistorico("ana");
      expect(estado.obter().historicos.get("ana")).toMatchObject({
        carregando: false,
        erro: "Sem rede",
        cartas: [],
      });
      await estado.carregarHistorico("ana", { forcar: true });
      expect(estado.obter().historicos.get("ana")).toMatchObject({
        carregando: false,
        erro: "",
        cartas: [expect.objectContaining({ carta_id: "c1" })],
      });
    });
    it("cargas concorrentes mantêm os históricos de ambas as pessoas", async () => {
      let responderAna: ((resposta: RespostaDaRpc) => void) | undefined;
      const rpc = vi.fn(
        (_nome: string, argumentos?: Record<string, unknown>) =>
          definido(argumentos).p_candidato === "ana"
            ? new Promise<RespostaDaRpc>((resolve) => {
                responderAna = resolve;
              })
            : Promise.resolve<RespostaDaRpc>({
                data: { cartas: [{ carta_id: "bia" }] },
                error: null,
              }),
      );
      const estado = criarEstadoDaCarta({ supabase: { rpc } });
      const ana = estado.carregarHistorico("ana");
      await estado.carregarHistorico("bia");
      definido(responderAna)({
        data: { cartas: [{ carta_id: "ana" }] },
        error: null,
      });
      await ana;
      expect(estado.obter().historicos.get("ana")?.cartas[0]?.carta_id).toBe(
        "ana",
      );
      expect(estado.obter().historicos.get("bia")?.cartas[0]?.carta_id).toBe(
        "bia",
      );
    });
  });
});

bloco("lib/localidade-da-vaga", () => {
  /* Textos de cargo como vêm das listas (sem dado pessoal). */
  describe("localidadeDoCargo", () => {
    it.each([
      ["Enfermeiro - Pacaraima/RR", "Pacaraima/RR"],
      ["TÉCNICO DE ENFERMAGEM - PACARAIMA/RR - PPIQ", "PACARAIMA/RR"],
      [
        "Técnico de Enfermagem - Polo Base Brasilândia - DSEI Mato Grosso do Sul - Cadastro Reserva",
        "Polo Base Brasilândia",
      ],
      [
        "Nutricionista - Cadastro Reserva - DSEI GUAMÁ TOCANTINS - CASAI PARAGOMINAS -",
        "CASAI PARAGOMINAS",
      ],
      [
        "Engenheiro Civil - Cadastro Reserva - CAMPO GRANDE/MS - DSEI/SEDE",
        "CAMPO GRANDE/MS",
      ],
      [
        "Auxiliar Administrativo - Abrangência do DSEI - DSEI Manaus - Cadastro Reserva",
        "Abrangência do DSEI",
      ],
      ["Técnico de Enfermagem - Açucena/MG - (1 vaga)", "Açucena/MG"],
      [
        "Auxiliar de Saúde Bucal (ASB) - PB Chapecó - 1 vaga AC + CR",
        "PB Chapecó",
      ],
      [
        "AGENTE DE REGIÃO/DISTRITO - DISTRITAL DE CACOAL - AMPLA CONCORRÊNCIA",
        "DISTRITAL DE CACOAL",
      ],
      [
        "ASSISTENTE DE REGIÃO/DISTRITO - QUALQUER ÁREA DE FORMAÇÃO - DISTRITAL DE ALTAMIRA - PPIQ",
        "DISTRITAL DE ALTAMIRA",
      ],
      ["CARGO 1: ASSISTENTE ADMINISTRATIVO DE CCE - CEARÁ", "CEARÁ"],
      [
        "Cargo 1: Médico - UBS móvel Palhoça/SC - Projeto Agora tem Especialistas - Cadastro Reserva",
        "UBS móvel Palhoça/SC",
      ],
      ["Técnico Químico - BAURU/SP/", "BAURU/SP"],
    ])("%s → %s", (cargo, localidade) => {
      expect(localidadeDoCargo(cargo)).toBe(localidade);
    });

    it.each([
      "Analista Especializado de Saúde Indígena",
      "Analista de Gestão - Área de Formação: Direito",
      "Médico de Família e Comunidade (MFC) - Teletrabalho - 40h - Ampla Concorrência",
      "Agente de Combate a Endemias (ACE) - Cadastro Reserva - DSEI MÉDIO RIO PURUS -",
      "Técnico em Saneamento - DSEI Yanomami 25 vagas - (15 AC + 2 PCD + CR)",
      "",
    ])("sem localidade: %s", (cargo) => {
      expect(localidadeDoCargo(cargo)).toBe("");
    });
  });

  describe("opções e filtro", () => {
    const candidatos = [
      {
        candidato_id: "1",
        edital_id: "e1",
        nome: "A",
        cargo: "Enfermeiro - Pacaraima/RR",
      },
      {
        candidato_id: "2",
        edital_id: "e1",
        nome: "B",
        cargo: "Enfermeiro - Boa Vista/RR",
      },
      {
        candidato_id: "3",
        edital_id: "e2",
        nome: "C",
        cargo: "TÉCNICO DE ENFERMAGEM - PACARAIMA/RR - PPIQ",
      },
      {
        candidato_id: "4",
        edital_id: "e2",
        nome: "D",
        cargo: "Assistente Social",
      },
    ];

    it("uma opção por lugar (sem repetir a grafia), em ordem", () => {
      expect(opcoesDeLocalidade(candidatos)).toEqual([
        "Boa Vista/RR",
        "Pacaraima/RR",
      ]);
      expect(chaveDaLocalidade("PACARAIMA/RR")).toBe(
        chaveDaLocalidade("Pacaraima/RR"),
      );
    });

    it("com uma localidade só não há o que filtrar", () => {
      expect(opcoesDeLocalidade(candidatos, ["e2"])).toEqual([]);
    });

    it("filtra pela chave: as duas grafias de Pacaraima entram, sem localidade fica fora", () => {
      expect(
        filterApprovedCandidates(candidatos, {
          localidade: ["Pacaraima/RR"],
        }).map((c) => c.candidato_id),
      ).toEqual(["1", "3"]);
      expect(naLocalidade("Assistente Social", [])).toBe(true);
      expect(naLocalidade("Assistente Social", ["Pacaraima/RR"])).toBe(false);
    });
  });

  describe("jornada colada ao nome do cargo", () => {
    it.each([
      ["Assistente Social 30h", "Assistente Social", "30h"],
      ["Cirurgião Dentista (40h)", "Cirurgião Dentista", "40h"],
      [
        "Médico 40h - Abrangência do DSEI",
        "Médico - Abrangência do DSEI",
        "40h",
      ],
      ["Médico de Família - Teletrabalho - 20h", "Médico de Família", "20h"],
      ["Enfermeiro", "Enfermeiro", null],
    ])("%s", (cargo, cargoBase, jornada) => {
      const lido = lerRegimeEJornada(cargo);
      expect(lido.cargoBase).toBe(cargoBase);
      expect(lido.jornada).toBe(jornada);
    });
  });
});

bloco("lib/pendencias-do-edital", () => {
  /* As regras puras da aba Pendências (src/lib/aprovados/pendencias-do-edital.ts), com dados fictícios. */

  const linha = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    nome: `Pessoa ${id}`,
    vaga: "100",
    modalidade: '"Ampla Concorrência"',
    posicao: 3,
    status: "",
    lista_ativa: true,
    ...extra,
  });
  const pendencia = (tipo: string, extra: Record<string, unknown> = {}) =>
    definido(
      normalizarPendencia({
        id: `p-${tipo}`,
        tipo,
        situacao: "ABERTA",
        edital_id: "e1",
        edital: "01/2026",
        unidade: "DSEI",
        detalhe: {},
        pode_decidir: true,
        linhas: [linha("a"), linha("b")],
        ...extra,
      }),
    );
  const HOJE = "2026-10-26";

  /* A alteração do histórico; o texto não usa o candidato. */
  type Alteracao = Parameters<typeof textoDaAlteracao>[0];
  const semCandidato = (a: Omit<Alteracao, "candidato">): Alteracao => ({
    candidato: "",
    ...a,
  });

  describe("normalização", () => {
    it("formato desconhecido é erro; tipo desconhecido sai", () => {
      expect(() => normalizarResposta({ pendencias: [] })).toThrow();
      const { pendencias } = normalizarResposta({
        schema_version: 1,
        pendencias: [
          { id: "x", tipo: "OUTRO" },
          { id: "y", tipo: "POSICAO_REPETIDA" },
        ],
      });
      expect(pendencias.map((p) => p.id)).toEqual(["y"]);
    });

    it("limpa as aspas da modalidade e lê os tipos", () => {
      const p = pendencia("POSICAO_REPETIDA");
      expect(p.linhas[0]?.modalidade).toBe("Ampla Concorrência");
      expect(p.linhas[0]?.listaAtiva).toBe(true);
      expect(p.podeDecidir).toBe(true);
    });
  });

  describe("textos, contagens e filtros", () => {
    it("o detalhe de cada tipo", () => {
      expect(
        textoDoDetalhe(
          pendencia("CONTRATADO_DUAS_MATRICULAS", {
            detalhe: { linhas: 3, vinculos: 2 },
          }),
        ),
      ).toBe("2 matrículas em 3 linhas deste edital");
      expect(
        textoDoDetalhe(
          pendencia("CONTRATADO_EM_DUAS_LISTAS", {
            detalhe: { linhas: 2, motivo: "NENHUMA_ALCANCADA" },
          }),
        ),
      ).toBe(
        "Mesma matrícula em 2 listas: nenhuma linha está dentro do que a convocação já chamou",
      );
      expect(
        textoDoDetalhe(
          pendencia("CONVOCADO_SEM_DESFECHO", {
            detalhe: { convocado_em: "2026-09-01", dias: 55 },
          }),
        ),
      ).toBe("Convocado em 01/09/2026, há 55 dias, sem desfecho");
    });

    it("conta e filtra as abertas por edital, tipo e situação", () => {
      const lista = [
        pendencia("POSICAO_REPETIDA"),
        pendencia("PESSOA_REPETIDA", {
          id: "p2",
          edital_id: "e2",
          edital: "02/2026",
        }),
        pendencia("PESSOA_REPETIDA", { id: "p3", situacao: "RESOLVIDA" }),
      ];
      expect(contarAbertas(lista).total).toBe(2);
      expect(contarAbertas(lista, "e1").porTipo.POSICAO_REPETIDA).toBe(1);
      expect(
        filtrarPendencias(lista, { tipo: "PESSOA_REPETIDA" }).map((p) => p.id),
      ).toEqual(["p2"]);
      expect(
        filtrarPendencias(lista, { situacao: "RESOLVIDA" }).map((p) => p.id),
      ).toEqual(["p3"]);
      expect(editaisDasPendencias(lista)).toEqual([
        { valor: "e1", rotulo: "01/2026 · DSEI", abertas: 1 },
        { valor: "e2", rotulo: "02/2026 · DSEI", abertas: 1 },
      ]);
    });

    it("a alteração do histórico em texto", () => {
      expect(
        textoDaAlteracao(
          semCandidato({ campo: "status", antes: "Contratado", depois: null }),
        ),
      ).toBe("Contratado → sem status");
      expect(
        textoDaAlteracao(
          semCandidato({ campo: "posicao", antes: 7, depois: 8 }),
        ),
      ).toBe("posição 7 → 8");
      expect(
        textoDaAlteracao(
          semCandidato({ campo: "removido", antes: false, depois: true }),
        ),
      ).toBe("saiu da lista");
    });
  });

  describe("a decisão vira a chamada certa", () => {
    const contratados = [
      linha("a", { status: "Contratado" }),
      linha("b", { status: "Contratado" }),
    ];

    it("motivo obrigatório em todo tipo", () => {
      for (const tipo of [
        "CONTRATADO_EM_DUAS_LISTAS",
        "POSICAO_REPETIDA",
        "CONVOCADO_SEM_DESFECHO",
      ])
        expect(
          chamadaDaDecisao(pendencia(tipo), { motivo: "  " }, HOJE).erro,
        ).toMatch(/motivo/);
    });

    it("duas matrículas: a linha que vale e o desfecho das outras", () => {
      const p = pendencia("CONTRATADO_DUAS_MATRICULAS", {
        linhas: contratados,
      });
      expect(
        chamadaDaDecisao(p, { motivo: "ok!", linha: "x" }, HOJE).erro,
      ).toMatch(/linha/);
      expect(
        chamadaDaDecisao(
          p,
          { motivo: "ok!", linha: "a", outras: "Desistente" },
          HOJE,
        ).chamada,
      ).toEqual({
        rpc: "escolher_vinculo_do_contratado",
        argumentos: {
          p_pendencia: p.id,
          p_motivo: "ok!",
          p_candidato: "a",
          p_status_das_outras: "Desistente",
        },
      });
      expect(
        chamadaDaDecisao(p, { motivo: "ok!", linha: "a" }, HOJE).chamada
          ?.argumentos.p_status_das_outras,
      ).toBe("Contratado em outra lista");
    });

    it("duas listas: só linha Contratado", () => {
      const p = pendencia("CONTRATADO_EM_DUAS_LISTAS", {
        linhas: [linha("a", { status: "Contratado" }), linha("b")],
      });
      expect(
        chamadaDaDecisao(p, { motivo: "ok!", linha: "b" }, HOJE).erro,
      ).toBeTruthy();
      expect(
        chamadaDaDecisao(p, { motivo: "ok!", linha: "a" }, HOJE).chamada?.rpc,
      ).toBe("escolher_lista_da_contratacao");
    });

    it("pessoa repetida: a linha que fica ou pessoas diferentes", () => {
      const p = pendencia("PESSOA_REPETIDA");
      expect(
        chamadaDaDecisao(p, { motivo: "ok!", pessoasDiferentes: true }, HOJE)
          .chamada,
      ).toEqual({
        rpc: "manter_linha_da_pessoa_repetida",
        argumentos: { p_pendencia: p.id, p_motivo: "ok!", p_candidato: null },
      });
      expect(
        chamadaDaDecisao(p, { motivo: "ok!", linha: "b" }, HOJE).chamada
          ?.argumentos.p_candidato,
      ).toBe("b");
    });

    it("posição: empate ou correção com número válido e diferente", () => {
      const p = pendencia("POSICAO_REPETIDA");
      expect(chamadaDaDecisao(p, { motivo: "ok!" }, HOJE).erro).toMatch(
        /empate/,
      );
      expect(
        chamadaDaDecisao(p, { motivo: "ok!", acao: "empate" }, HOJE).chamada
          ?.rpc,
      ).toBe("confirmar_empate_da_posicao");
      expect(
        chamadaDaDecisao(
          p,
          { motivo: "ok!", acao: "corrigir", linha: "a", posicao: "0" },
          HOJE,
        ).erro,
      ).toMatch(/posição/);
      expect(
        chamadaDaDecisao(
          p,
          { motivo: "ok!", acao: "corrigir", linha: "a", posicao: "3" },
          HOJE,
        ).erro,
      ).toMatch(/igual/);
      expect(
        chamadaDaDecisao(
          p,
          { motivo: "ok!", acao: "corrigir", linha: "a", posicao: "4" },
          HOJE,
        ).chamada,
      ).toEqual({
        rpc: "corrigir_posicao_da_pendencia",
        argumentos: {
          p_pendencia: p.id,
          p_motivo: "ok!",
          p_candidato: "a",
          p_posicao: 4,
        },
      });
    });

    it("convocado: matrícula no Contratado; nova data não futura nem igual", () => {
      const p = pendencia("CONVOCADO_SEM_DESFECHO", {
        linhas: [
          linha("c", { status: "Convocado", convocado_em: "2026-09-01" }),
        ],
      });
      expect(
        chamadaDaDecisao(p, { motivo: "ok!", status: "Contratado" }, HOJE).erro,
      ).toMatch(/matrícula/);
      expect(
        chamadaDaDecisao(
          p,
          { motivo: "ok!", status: "Convocado", data: "2026-09-01" },
          HOJE,
        ).erro,
      ).toMatch(/igual/);
      expect(
        chamadaDaDecisao(
          p,
          { motivo: "ok!", status: "Convocado", data: "2026-10-27" },
          HOJE,
        ).erro,
      ).toMatch(/futura/);
      expect(
        chamadaDaDecisao(
          p,
          { motivo: "ok!", status: "Desistente", data: "2026-10-01" },
          HOJE,
        ).chamada?.argumentos,
      ).toEqual({
        p_pendencia: p.id,
        p_motivo: "ok!",
        p_status: "Desistente",
        p_matricula: null,
        p_data_convocacao: null,
      });
    });
  });
});

bloco("lib/publicacao-de-aprovados", () => {
  const retrato = {
    tipo: "FINAL",
    modalidades: [{ codigo: "PP", nome: "Pretos e pardos" }],
    vagas: [
      {
        chave: "V1",
        codigo: "V1",
        cargo: "Enfermeiro",
        geral: [
          {
            posicao: 1,
            analise_id: "a1",
            nome: "Ana Souza",
            nota: 90,
            situacao: "VAGA",
            modalidades: ["AC"],
          },
          {
            posicao: 2,
            analise_id: "a2",
            nome: "Bruno Lima",
            nota: 80,
            situacao: "VAGA",
            modalidades: ["AC", "PP"],
          },
          {
            posicao: 3,
            analise_id: "a3",
            nome: "Carla Dias",
            nota: 70,
            situacao: "CR",
            modalidades: ["AC"],
          },
        ],
        listas: {
          PP: [
            {
              posicao: 1,
              analise_id: "a2",
              nome: "Bruno Lima",
              nota: 80,
              situacao: "VAGA",
              modalidades: ["AC", "PP"],
            },
            {
              posicao: 2,
              analise_id: "a4",
              nome: "Davi Rocha",
              nota: 60,
              situacao: "CR",
              modalidades: ["PP"],
            },
          ],
        },
      },
      {
        chave: "quadro:9",
        codigo: "",
        cargo: "Técnico",
        geral: [
          {
            posicao: 1,
            analise_id: "a5",
            nome: "Élio Nunes",
            nota: 75,
            situacao: "VAGA",
            modalidades: ["AC"],
          },
          {
            posicao: 2,
            analise_id: "a1",
            nome: "Ana Souza",
            nota: 70,
            situacao: "CR",
            modalidades: ["AC"],
          },
        ],
        listas: {},
      },
    ],
  };

  describe("candidatosDaListaFinal", () => {
    it("um por análise, com a posição da geral e a da modalidade para quem só está nela", () => {
      const linhas = candidatosDaListaFinal(retrato, {
        analises: new Map([["a5", { vaga: "T-01", cargo: "Técnico" }]]),
      });
      expect(
        linhas.map((l) => [l.analise_id, l.posicao, l.codigo_vaga]),
      ).toEqual([
        ["a1", 1, "V1"],
        ["a2", 2, "V1"],
        ["a3", 3, "V1"],
        ["a4", 2, "V1"],
        ["a5", 1, "T-01"],
      ]);
      expect(linhas[0]).toMatchObject({
        nome: "Ana Souza",
        nota: 90,
        situacao: "VAGA",
        cargo: "Enfermeiro",
      });
      expect(linhas[2]?.situacao).toBe("CR");
    });

    it("vaga sem código e sem análise conhecida usa a chave da vaga", () => {
      const [, , , , tecnico] = candidatosDaListaFinal(retrato);
      expect(tecnico?.codigo_vaga).toBe("quadro:9");
    });

    it("retrato vazio não quebra", () => {
      expect(candidatosDaListaFinal(null)).toEqual([]);
    });
  });

  describe("motivo", () => {
    it("motivo entre 3 e 500 caracteres", () => {
      expect(motivoValido("ok")).toBe(false);
      expect(motivoValido("Edital sem análise no sistema")).toBe(true);
      expect(motivoValido("x".repeat(501))).toBe(false);
    });
  });

  describe("origem da lista", () => {
    it("publicada da Classificação traz a data; planilha é manual", () => {
      expect(
        origemDaLista({
          origem: "CLASSIFICACAO",
          importado_em: "2026-10-05T15:00:00Z",
        }),
      ).toEqual({
        tipo: "CLASSIFICACAO",
        texto: "Publicada da Classificação em 05/10",
      });
      expect(origemDaLista({ origem: "XLSX" })?.texto).toBe(
        "Lista manual (planilha)",
      );
      expect(origemDaLista({})?.tipo).toBe("XLSX");
      expect(origemDaLista(null)).toBeNull();
    });

    it("várias listas: quantas de cada origem", () => {
      expect(resumoDasOrigens([])).toBe("");
      expect(resumoDasOrigens([{ origem: "XLSX" }])).toBe(
        "Lista manual (planilha)",
      );
      expect(
        resumoDasOrigens([
          { origem: "CLASSIFICACAO" },
          { origem: "XLSX" },
          { origem: "XLSX" },
        ]),
      ).toBe("Listas: 1 publicada da Classificação · 2 manuais (planilha)");
    });
  });
});

bloco("lib/resultado-final-na-lista", () => {
  const FINAL = { id: "f2", publicada: false };
  const situacao = (
    pode_publicar: boolean,
    lista_classificacao_id: string | null = null,
  ) => ({ pode_publicar, lista_classificacao_id });

  describe("o passo do resultado final na Classificação", () => {
    it("quem pode publicar como lista tem um botão só", () => {
      expect(
        passoDoResultadoFinal({
          lista: FINAL,
          podeEditar: true,
          situacao: situacao(true),
        }),
      ).toMatchObject({ comoLista: true, marcar: false, foraDaLista: false });
    });
    it("quem só pode marcar continua com Publicar e a frase", () => {
      expect(
        passoDoResultadoFinal({
          lista: FINAL,
          podeEditar: true,
          situacao: situacao(false),
        }),
      ).toMatchObject({ comoLista: false, marcar: true, soMarca: true });
    });
    it("publicado e fora da lista: destaque, com o botão para quem pode", () => {
      const publicada = { ...FINAL, publicada: true };
      expect(
        passoDoResultadoFinal({
          lista: publicada,
          podeEditar: true,
          situacao: situacao(true, "f1"),
        }),
      ).toMatchObject({ foraDaLista: true, comoLista: true, marcar: false });
      expect(
        passoDoResultadoFinal({
          lista: publicada,
          podeEditar: true,
          situacao: situacao(false),
        }),
      ).toMatchObject({ foraDaLista: true, comoLista: false, marcar: false });
      // Quem só lê vê o destaque, sem botão.
      expect(
        passoDoResultadoFinal({
          lista: publicada,
          podeEditar: false,
          situacao: situacao(false),
        }),
      ).toMatchObject({ foraDaLista: true, comoLista: false, soMarca: false });
    });
    it("a lista vigente veio dele: nada a publicar como lista", () => {
      expect(
        passoDoResultadoFinal({
          lista: { ...FINAL, publicada: true },
          podeEditar: true,
          situacao: situacao(true, "f2"),
        }),
      ).toMatchObject({ naLista: true, comoLista: false, marcar: false });
      // Virou lista sem ficar marcado: sobra só o Publicar.
      expect(
        passoDoResultadoFinal({
          lista: FINAL,
          podeEditar: true,
          situacao: situacao(true, "f2"),
        }),
      ).toMatchObject({ naLista: true, comoLista: false, marcar: true });
    });
    it("lendo a situação, o botão espera; sem ela, os dois de antes", () => {
      expect(
        passoDoResultadoFinal({
          lista: FINAL,
          podeEditar: true,
          situacao: undefined,
        }),
      ).toMatchObject({ carregando: true, comoLista: true, marcar: false });
      expect(
        passoDoResultadoFinal({
          lista: FINAL,
          podeEditar: true,
          situacao: null,
        }),
      ).toMatchObject({ comoLista: true, marcar: true, foraDaLista: false });
      expect(
        passoDoResultadoFinal({
          lista: null,
          podeEditar: true,
          situacao: null,
        }),
      ).toMatchObject({ comoLista: false, marcar: false });
    });
  });

  describe("os editais com resultado final fora da Lista de aprovados", () => {
    const edital = (
      id: string,
      numero: string,
      ultima: Record<string, unknown> | null,
      extra: Record<string, unknown> = {},
    ) => ({
      id,
      edital: numero,
      unidade: "Unidade",
      ativo: true,
      treinamento: false,
      ultima_lista: ultima,
      ...extra,
    });
    const final = (publicada: boolean, em = "2026-11-17T12:00:00Z") => ({
      tipo: "FINAL",
      em,
      publicada,
    });

    it("publicado sem lista, ou com a planilha, entra no aviso", () => {
      expect(
        resultadosFinaisForaDaLista(
          [
            edital("e114", "114/2026", final(true)),
            edital("e93", "93/2026", final(true)),
            edital("e10", "10/2026", final(true)),
          ],
          [{ edital_id: "e10", origem: "XLSX", lista_classificacao_id: null }],
        ).map((e) => e.edital),
      ).toEqual(["114/2026", "93/2026", "10/2026"]);
    });
    it("o que não é resultado final publicado fica fora", () => {
      expect(
        resultadosFinaisForaDaLista(
          [
            edital("a", "1/2026", final(false)),
            edital("b", "2/2026", {
              tipo: "PRELIMINAR",
              em: "2026-11-24T12:00:00Z",
              publicada: true,
            }),
            edital("c", "3/2026", null),
            edital("d", "4/2026", final(true), { treinamento: true }),
            edital("e", "5/2026", final(true), { ativo: false }),
          ],
          [],
        ),
      ).toEqual([]);
    });
    it("lista vinda da Classificação depois da geração veio dele; antes, não", () => {
      const listas = [
        {
          edital_id: "e1",
          origem: "CLASSIFICACAO",
          lista_classificacao_id: "f1",
          importado_em: "2026-11-18T09:00:00Z",
        },
        {
          edital_id: "e2",
          origem: "CLASSIFICACAO",
          lista_classificacao_id: "f0",
          importado_em: "2026-11-10T09:00:00Z",
        },
      ];
      expect(
        resultadosFinaisForaDaLista(
          [
            edital("e1", "1/2026", final(true)),
            edital("e2", "2/2026", final(true)),
          ],
          listas,
        ),
      ).toEqual([{ id: "e2", edital: "2/2026", unidade: "Unidade" }]);
    });
    it("dados que não vieram não viram aviso", () => {
      expect(resultadosFinaisForaDaLista(null, null)).toEqual([]);
      expect(resultadosFinaisForaDaLista([null, "x", {}], [null])).toEqual([]);
    });
  });
});

bloco("lib/resumo-por-cargo-e-status", () => {
  /*
  Dados fictícios. A fixture grande reproduz os SUBTOTAIS da imagem de
  referência da CORES (Edital 05/2026) com cargo e edital inventados: só para
  conferir a conta, nada disso fica no produto.
*/

  const EDITAL = "ed-1";
  const RESERVA = "Cadastro de reserva";

  let proximoId = 1;
  function vinculos(
    cargo: string,
    codigoVaga: string,
    modalidade: string,
    q: {
      contratado?: number;
      voluntaria?: number;
      tacita?: number;
      reserva?: number;
    },
    situacoes: Map<string, string>,
  ): CandidatoDoResumo[] {
    const linhas: CandidatoDoResumo[] = [];
    const mais = (
      n: number,
      extra: Partial<CandidatoDoResumo>,
      fila?: string,
    ) => {
      for (let i = 0; i < n; i += 1) {
        const id = `c-${proximoId++}`;
        if (fila) situacoes.set(id, fila);
        linhas.push({
          candidato_id: id,
          edital_id: EDITAL,
          edital: "Edital fictício 01/2099",
          cargo,
          codigo_vaga: codigoVaga,
          modalidade,
          lista_ativa: true,
          status: "",
          ...extra,
        });
      }
    };
    mais(q.contratado ?? 0, { status: "Contratado" }, "Já chamado");
    // Desistência é uma coluna só (16/11/2026): voluntária e tácita do quadro somam.
    mais((q.voluntaria ?? 0) + (q.tacita ?? 0), { status: "Desistente" });
    mais(q.reserva ?? 0, {}, RESERVA);
    return linhas;
  }

  function fixtureDaImagem() {
    const situacoes = new Map<string, string>();
    const AC = "Ampla Concorrência";
    const PCD = "Exclusiva p/ PcD";
    const PPIQ = "Exclusiva p/ PPIQ";
    const cargo = (resto: string) => `Cargo Fictício (CF) - ${resto}`;
    const candidatos = [
      ...vinculos(
        cargo("Presencial - 40h"),
        "901",
        AC,
        { contratado: 3, voluntaria: 7, tacita: 1, reserva: 9 },
        situacoes,
      ),
      ...vinculos(
        cargo("Presencial - 40h"),
        "901",
        PCD,
        { reserva: 1 },
        situacoes,
      ),
      ...vinculos(
        cargo("Presencial - 40h"),
        "901",
        PPIQ,
        { contratado: 2, voluntaria: 2 },
        situacoes,
      ),
      ...vinculos(
        cargo("Teletrabalho - 20h"),
        "902",
        PCD,
        { contratado: 1, reserva: 26 },
        situacoes,
      ),
      ...vinculos(
        cargo("Teletrabalho - 20h"),
        "902",
        AC,
        { contratado: 7, voluntaria: 2, reserva: 943 },
        situacoes,
      ),
      ...vinculos(
        cargo("Teletrabalho - 20h"),
        "902",
        PPIQ,
        { contratado: 3, voluntaria: 2, reserva: 95 },
        situacoes,
      ),
      ...vinculos(
        cargo("Teletrabalho - 30h"),
        "903",
        PCD,
        { reserva: 3 },
        situacoes,
      ),
      ...vinculos(
        cargo("Teletrabalho - 30h"),
        "903",
        AC,
        { reserva: 78 },
        situacoes,
      ),
      ...vinculos(
        cargo("Teletrabalho - 30h"),
        "903",
        PPIQ,
        { reserva: 5 },
        situacoes,
      ),
      ...vinculos(
        cargo("Teletrabalho - 40h"),
        "904",
        PCD,
        { contratado: 3, reserva: 12 },
        situacoes,
      ),
      ...vinculos(
        cargo("Teletrabalho - 40h"),
        "904",
        AC,
        { contratado: 25, voluntaria: 6, reserva: 283 },
        situacoes,
      ),
      ...vinculos(
        cargo("Teletrabalho - 40h"),
        "904",
        PPIQ,
        { contratado: 13, voluntaria: 3, reserva: 37 },
        situacoes,
      ),
    ];
    return { candidatos, situacoes };
  }

  const numeros = (c: ContagemDoResumo) => [
    c.aprovados,
    c.contratado,
    c.desistencia,
    c.reserva,
  ];

  describe("lerRegimeEJornada: regra explícita sobre o texto do cargo", () => {
    it("tira regime e jornada dos trechos separados por hífen", () => {
      expect(
        lerRegimeEJornada("Médico de Família - Teletrabalho - 20h"),
      ).toEqual({
        cargoBase: "Médico de Família",
        regime: "Teletrabalho",
        jornada: "20h",
      });
    });
    it("aceita meia-risca, 'horas', 'Híbrido' sem acento e ordem trocada", () => {
      expect(
        lerRegimeEJornada("Analista – 40 horas semanais – hibrido"),
      ).toEqual({
        cargoBase: "Analista",
        regime: "Híbrido",
        jornada: "40h",
      });
    });
    it("não arranca regime de dentro de um nome (só trecho inteiro)", () => {
      expect(lerRegimeEJornada("Apoio presencial ao DSEI")).toEqual({
        cargoBase: "Apoio presencial ao DSEI",
        regime: null,
        jornada: null,
      });
    });
    it("cargo vazio fica vazio, sem regime nem jornada", () => {
      expect(lerRegimeEJornada("")).toEqual({
        cargoBase: "",
        regime: null,
        jornada: null,
      });
    });
  });

  describe("categoriaDoVinculo", () => {
    const base: CandidatoDoResumo = { candidato_id: "x", status: "" };
    it("Contratado e Migração são contratados; Contratado em outra lista não", () => {
      expect(
        categoriaDoVinculo({ ...base, status: "Contratado" }, undefined)
          .categoria,
      ).toBe("contratado");
      expect(
        categoriaDoVinculo({ ...base, status: "Migração" }, undefined)
          .categoria,
      ).toBe("contratado");
      expect(
        categoriaDoVinculo(
          {
            ...base,
            status: "Contratado",
            contratacao_situacao: "OUTRA_LISTA",
          },
          undefined,
        ),
      ).toEqual({ categoria: "outras", motivo: "contratadoEmOutraLista" });
      expect(
        categoriaDoVinculo(
          { ...base, status: "Contratado em outro edital" },
          undefined,
        ),
      ).toEqual({ categoria: "outras", motivo: "contratadoEmOutroEdital" });
    });
    it("desistente cai em Desistentes, uma coluna só", () => {
      expect(
        categoriaDoVinculo({ ...base, status: "Desistente" }, RESERVA)
          .categoria,
      ).toBe("desistencia");
    });
    it("reserva vem da fila, nunca de 'sem status'", () => {
      expect(categoriaDoVinculo(base, RESERVA).categoria).toBe("reserva");
      expect(categoriaDoVinculo(base, "A convocar")).toEqual({
        categoria: "outras",
        motivo: "aConvocar",
      });
      expect(categoriaDoVinculo(base, undefined)).toEqual({
        categoria: "outras",
        motivo: "naoClassificado",
      });
      expect(
        categoriaDoVinculo({ ...base, status: "Convocado" }, RESERVA),
      ).toEqual({
        categoria: "outras",
        motivo: "convocado",
      });
      expect(
        categoriaDoVinculo(
          { ...base, status: "Documentação Rejeitada" },
          undefined,
        ),
      ).toEqual({
        categoria: "outras",
        motivo: "documentacaoRejeitada",
      });
    });
  });

  describe("montarResumoPorCargoEStatus", () => {
    it("reproduz os subtotais e o total da imagem de referência", () => {
      const { candidatos, situacoes } = fixtureDaImagem();
      const resumo = montarResumoPorCargoEStatus({ candidatos, situacoes });
      expect(resumo.editais).toHaveLength(1);
      const grupos = resumo.editais[0]!.grupos;
      expect(grupos.map((g) => g.rotulo)).toEqual([
        "Cargo Fictício (CF) · Presencial · 40h",
        "Cargo Fictício (CF) · Teletrabalho · 20h",
        "Cargo Fictício (CF) · Teletrabalho · 30h",
        "Cargo Fictício (CF) · Teletrabalho · 40h",
      ]);
      expect(grupos.map((g) => numeros(g.subtotal))).toEqual([
        [25, 5, 10, 10],
        [1079, 11, 4, 1064],
        [86, 0, 0, 86],
        [382, 41, 9, 332],
      ]);
      expect(numeros(resumo.total)).toEqual([1572, 57, 23, 1492]);
      expect(grupos.every((g) => g.linhas.length === 3)).toBe(true);
      expect(reconcilia(resumo.total)).toBe(true);
      expect(resumo.faltas).toEqual({
        semRegime: 0,
        semJornada: 0,
        semCodigoDaVaga: 0,
        semModalidade: 0,
      });
    });

    it("vagas distintas do mesmo cargo e modalidade ficam em linhas separadas (A)", () => {
      const situacoes = new Map<string, string>();
      const candidatos = [
        ...vinculos(
          "Enfermeiro - Presencial - 40h",
          "11",
          "Ampla",
          { reserva: 2 },
          situacoes,
        ),
        ...vinculos(
          "Enfermeiro - Presencial - 40h",
          "12",
          "Ampla",
          { reserva: 3 },
          situacoes,
        ),
      ];
      const resumo = montarResumoPorCargoEStatus({ candidatos, situacoes });
      const grupo = resumo.editais[0]!.grupos[0]!;
      expect(
        grupo.linhas.map((l) => [l.codigoVaga, l.contagem.aprovados]),
      ).toEqual([
        ["11", 2],
        ["12", 3],
      ]);
      expect(grupo.subtotal.aprovados).toBe(5);
    });

    it("não conta duas vezes o mesmo vínculo nem junta pessoas por nome (C)", () => {
      const comum = {
        edital_id: EDITAL,
        cargo: "Agente - 40h",
        codigo_vaga: "1",
        modalidade: "AC",
        lista_ativa: true,
      };
      const candidatos: CandidatoDoResumo[] = [
        {
          ...comum,
          candidato_id: "a",
          nome: "Pessoa Fictícia",
          status: "Contratado",
        },
        {
          ...comum,
          candidato_id: "a",
          nome: "Pessoa Fictícia",
          status: "Contratado",
        },
        {
          ...comum,
          candidato_id: "b",
          nome: "Pessoa Fictícia",
          status: "Contratado",
        },
      ];
      const resumo = montarResumoPorCargoEStatus({
        candidatos,
        situacoes: new Map(),
      });
      expect(resumo.total.aprovados).toBe(2);
      expect(resumo.total.contratado).toBe(2);
    });

    it("cota e ampla da mesma pessoa: contratada por uma linha, a outra vai a Outras (C, E)", () => {
      const comum = {
        edital_id: EDITAL,
        cargo: "Agente - 40h",
        codigo_vaga: "1",
        lista_ativa: true,
      };
      const candidatos: CandidatoDoResumo[] = [
        {
          ...comum,
          candidato_id: "a1",
          modalidade: "AC",
          status: "Contratado",
        },
        {
          ...comum,
          candidato_id: "a2",
          modalidade: "PcD",
          status: "Contratado",
          contratacao_situacao: "OUTRA_LISTA",
        },
      ];
      const resumo = montarResumoPorCargoEStatus({
        candidatos,
        situacoes: new Map(),
      });
      expect(resumo.total.aprovados).toBe(2);
      expect(resumo.total.contratado).toBe(1);
      expect(resumo.total.motivos.contratadoEmOutraLista).toBe(1);
      expect(reconcilia(resumo.total)).toBe(true);
    });

    it("lista inativa fica fora e é contada à parte; Migração conta e vai à parte", () => {
      const comum = {
        edital_id: EDITAL,
        cargo: "Agente",
        codigo_vaga: "",
        modalidade: "",
        status: "",
      };
      const candidatos: CandidatoDoResumo[] = [
        { ...comum, candidato_id: "1", lista_ativa: false },
        {
          ...comum,
          candidato_id: "2",
          lista_ativa: true,
          status: "Migração",
          sub_judice: true,
        },
        {
          ...comum,
          candidato_id: "3",
          lista_ativa: true,
          status: "Desistente",
        },
      ];
      const resumo = montarResumoPorCargoEStatus({
        candidatos,
        situacoes: new Map(),
      });
      expect(resumo.foraDaListaAtiva).toBe(1);
      expect(resumo.total.aprovados).toBe(2);
      expect(resumo.total.contratado).toBe(1);
      expect(resumo.total.migracao).toBe(1);
      expect(resumo.total.subJudice).toBe(1);
      expect(resumo.total.desistencia).toBe(1);
      expect(resumo.faltas).toEqual({
        semRegime: 2,
        semJornada: 2,
        semCodigoDaVaga: 2,
        semModalidade: 2,
      });
      expect(resumo.editais[0]!.grupos[0]!.rotulo).toBe("Agente");
    });

    it("os ids de cada coluna abrem o mesmo recorte do número (F)", () => {
      const { candidatos, situacoes } = fixtureDaImagem();
      const resumo = montarResumoPorCargoEStatus({ candidatos, situacoes });
      for (const edital of resumo.editais)
        for (const grupo of edital.grupos) {
          expect(grupo.ids.reserva).toHaveLength(grupo.subtotal.reserva);
          for (const linha of grupo.linhas)
            expect(linha.ids.contratado).toHaveLength(
              linha.contagem.contratado,
            );
        }
      expect(resumo.ids.aprovados).toHaveLength(resumo.total.aprovados);
    });

    it("linhas planas: vagas, subtotal por grupo, edital (com mais de um) e total", () => {
      const situacoes = new Map<string, string>();
      const candidatos = [
        ...vinculos("A - 20h", "1", "AC", { reserva: 1 }, situacoes),
        ...vinculos("A - 20h", "1", "AC", { reserva: 1 }, situacoes).map(
          (c) => ({
            ...c,
            edital_id: "ed-2",
          }),
        ),
      ];
      const resumo = montarResumoPorCargoEStatus({
        candidatos,
        situacoes,
        rotulosDosEditais: new Map([
          [EDITAL, "Edital 01"],
          ["ed-2", "Edital 02"],
        ]),
      });
      expect(
        linhasPlanasDoResumo(resumo).map((l) => `${l.nivel}:${l.edital}`),
      ).toEqual([
        "Vaga:Edital 01",
        "Subtotal:Edital 01",
        "Edital:Edital 01",
        "Vaga:Edital 02",
        "Subtotal:Edital 02",
        "Edital:Edital 02",
        "Total:",
      ]);
    });
  });

  describe("situacoesNaFila: a mesma conta da aba Convocação", () => {
    it("sem vagas imediatas, quem não tem status fica no cadastro de reserva", () => {
      const modelo = normalizarModelo(null);
      const candidatos = [1, 2, 3].map((i) => ({
        candidato_id: String(i),
        edital_id: EDITAL,
        cargo: "Agente - 40h",
        codigo_vaga: "7",
        modalidade: "Ampla Concorrência",
        classificacao: i,
        nota: 10 - i,
        status: i === 1 ? "Contratado" : i === 2 ? "Desistente" : "",
        lista_ativa: true,
      }));
      const situacoes = situacoesNaFila(candidatos, () => ({
        proporcionalidade: true,
        quadro: quadroVazio(modelo),
        modelo,
      }));
      expect(situacoes.get("3")).toBe(RESERVA);
      expect(situacoes.get("2")).toBe("Fora da fila");
      expect(situacoes.get("1")).toBe("Já chamado");
    });
  });

  describe("resumoAteOLimite: a tela desenha 50 linhas de vaga por vez", () => {
    // Edital 1: cargos A, B e C com 30 vagas cada; edital 2: cargo D com 10.
    const candidatos = [
      ...["A", "B", "C"].flatMap((cargo) =>
        Array.from({ length: 30 }, (_, i) => ({
          candidato_id: `1-${cargo}-${i}`,
          edital_id: "e1",
          edital: "Edital fictício 01/2099",
          cargo: `Cargo ${cargo}`,
          codigo_vaga: `${cargo}${i}`,
          modalidade: "Ampla Concorrência",
          lista_ativa: true,
          status: "",
        })),
      ),
      ...Array.from({ length: 10 }, (_, i) => ({
        candidato_id: `2-D-${i}`,
        edital_id: "e2",
        edital: "Edital fictício 02/2099",
        cargo: "Cargo D",
        codigo_vaga: `D${i}`,
        modalidade: "Ampla Concorrência",
        lista_ativa: true,
        status: "",
      })),
    ];
    const resumo = montarResumoPorCargoEStatus({
      candidatos,
      situacoes: new Map(),
      rotulosDosEditais: new Map([
        ["e1", "01/2099"],
        ["e2", "02/2099"],
      ]),
    });

    it("corta em grupos inteiros, e o edital só fecha quando todos os grupos entram", () => {
      const primeiras = resumoAteOLimite(resumo, 50);
      expect(primeiras.total).toBe(100);
      expect(primeiras.mostradas).toBe(60);
      expect(primeiras.editais).toHaveLength(1);
      expect(primeiras.editais[0]?.grupos.map((g) => g.linhas.length)).toEqual([
        30, 30,
      ]);
      expect(primeiras.editais[0]?.completo).toBe(false);

      const todas = resumoAteOLimite(resumo, 100);
      expect(todas.mostradas).toBe(100);
      expect(todas.editais.map((e) => e.completo)).toEqual([true, true]);
    });

    it("mostra pelo menos um grupo, mesmo maior que o limite", () => {
      const um = resumoAteOLimite(resumo, 10);
      expect(um.mostradas).toBe(30);
      expect(um.editais[0]?.grupos).toHaveLength(1);
    });
  });
});

bloco("modulos/conducao-nao-volta-ao-edital-antigo", () => {
  /*
  Gravar no edital A e trocar para o B enquanto a gravação corre (o seletor
  não trava durante a ação): quando a resposta de A chega, a tela fica no B.
  Antes, "Classificar etapa" e o conflito de versão do "Convocar" chamavam
  abrirEdital(A) e a tela pulava de volta para o edital anterior.
*/

  type Resposta = { data: unknown; error: unknown };
  type Pendente = {
    nome: string;
    argumentos: Record<string, unknown> | undefined;
    responder: (r: Resposta) => void;
  };

  function bancoControlado() {
    const pendentes: Pendente[] = [];
    const cliente: ClienteDaConducao = {
      rpc: (nome, argumentos) =>
        new Promise<Resposta>((responder) =>
          pendentes.push({ nome, argumentos, responder }),
        ),
    };
    return { cliente, pendentes };
  }

  const esperar = () => new Promise((r) => setTimeout(r, 0));

  const edital = (id: string) => ({
    edital: { id },
    pode_editar: true,
    lista_convocacao: { lista: { id: `lista-${id}` } },
    convocados: [],
  });
  const previsao = {
    situacao: "NAO_INFORMADA",
    motivo: null,
    pode_alterar: true,
  };

  /* Responde as leituras de abrir um edital (as escritas ficam na fila). */
  async function responderLeituras(pendentes: Pendente[]) {
    for (let volta = 0; volta < 5; volta += 1) {
      await esperar();
      for (const p of [...pendentes]) {
        const id = String(p.argumentos?.p_edital ?? "");
        const resposta =
          p.nome === "obter_entrevistas_do_edital"
            ? edital(id)
            : p.nome === "obter_previsao_entrevista_edital"
              ? previsao
              : p.nome === "obter_agenda_entrevista"
                ? null
                : undefined;
        if (resposta === undefined) continue;
        pendentes.splice(pendentes.indexOf(p), 1);
        p.responder({ data: resposta, error: null });
      }
    }
  }

  async function abrirNoEditalA() {
    const { cliente, pendentes } = bancoControlado();
    const conducao = criarEstadoDaConducao({
      supabase: cliente,
      toast: () => {},
      tempoLimiteMs: 10_000,
    });
    const abrindo = conducao.abrirEdital("A");
    await responderLeituras(pendentes);
    await abrindo;
    expect(conducao.obter().editalId).toBe("A");
    return { conducao, pendentes };
  }

  async function trocarParaB(
    conducao: ReturnType<typeof criarEstadoDaConducao>,
    pendentes: Pendente[],
  ) {
    const abrindo = conducao.abrirEdital("B");
    await responderLeituras(pendentes);
    await abrindo;
    expect(conducao.obter().editalId).toBe("B");
  }

  function gravacao(pendentes: Pendente[], nome: string) {
    const p = pendentes.find((x) => x.nome === nome);
    if (!p) throw new Error(`sem a chamada ${nome}`);
    pendentes.splice(pendentes.indexOf(p), 1);
    return p;
  }

  describe("Condução: gravar no edital A e trocar para o B no meio", () => {
    it("Classificar etapa: a resposta de A não reabre A", async () => {
      const { conducao, pendentes } = await abrirNoEditalA();
      const salvando = conducao.definirPrevisao("PREVISTA", "conferido");
      await esperar();
      const escrita = gravacao(pendentes, "definir_previsao_entrevista_edital");
      expect(escrita.argumentos?.p_edital).toBe("A");

      await trocarParaB(conducao, pendentes);
      escrita.responder({ data: null, error: null });
      await responderLeituras(pendentes);
      await salvando;

      expect(conducao.obter().editalId).toBe("B");
      expect(conducao.obter().edital?.edital?.id).toBe("B");
      expect(
        pendentes.filter((p) => p.argumentos?.p_edital === "A"),
      ).toHaveLength(0);
    });

    it("Convocar com conflito de versão: relê só se A ainda está na tela", async () => {
      const { conducao, pendentes } = await abrirNoEditalA();
      const convocando = conducao.convocar(["analise-1"]);
      await esperar();
      const escrita = gravacao(pendentes, "convocar_para_entrevista");

      await trocarParaB(conducao, pendentes);
      escrita.responder({
        data: null,
        error: { code: CONFLITO_DE_VERSAO, message: "lista mudou" },
      });
      await responderLeituras(pendentes);
      await convocando;

      expect(conducao.obter().editalId).toBe("B");
      expect(conducao.obter().edital?.edital?.id).toBe("B");
    });

    it("Classificar etapa sem trocar de edital continua relendo A", async () => {
      const { conducao, pendentes } = await abrirNoEditalA();
      const salvando = conducao.definirPrevisao("PREVISTA", "conferido");
      await esperar();
      gravacao(pendentes, "definir_previsao_entrevista_edital").responder({
        data: null,
        error: null,
      });
      await responderLeituras(pendentes);
      expect(await salvando).toEqual({ ok: true });
      expect(conducao.obter().editalId).toBe("A");
    });
  });
});

bloco("modulos/conducao-sem-rede-abre-a-copia", () => {
  /*
  Fila do dia e ficha sem rede: a cada leitura com rede, a lista de editais e o
  edital aberto (convocados, agenda, previsão) ficam no aparelho; sem rede, a
  condução abre dessa cópia, só para consulta, com a data dela (`copiaDe`).
  Outro erro (banco, permissão) continua erro: a cópia é só para a rede caída.
*/

  const SEM_REDE = { message: "TypeError: Failed to fetch", code: "" };
  const GUARDADO_EM = Date.UTC(2026, 10, 17, 13, 14);

  const EDITAIS = {
    admin_global: false,
    editais: [{ id: "E1", edital: "101/2026", unidade: "DSEI Xingu" }],
  };
  const EDITAL = {
    edital: { id: "E1", edital: "101/2026" },
    pode_editar: true,
    lista_convocacao: { lista: { id: "lista-E1" } },
    convocados: [{ id: "c1", candidato: "Ana Teste", banca: 1 }],
  };
  const PREVISAO = { situacao: "PREVISTA", motivo: null, pode_alterar: false };
  const AGENDA = { itens: [] };

  function banco(respostas: Record<string, unknown> | null, erro = SEM_REDE) {
    const cliente: ClienteDaConducao = {
      rpc: vi.fn(async (nome: string) =>
        respostas && nome in respostas
          ? { data: respostas[nome], error: null }
          : { data: null, error: respostas ? { code: "PGRST202" } : erro },
      ),
    };
    return cliente;
  }

  function copiasEmMemoria() {
    const dados = new Map<string, unknown>();
    const copias: CopiasDaConducao = {
      ler: async (chave) =>
        dados.has(chave)
          ? {
              payload: structuredClone(dados.get(chave)),
              guardadoEm: GUARDADO_EM,
            }
          : null,
      guardar: async (chave, payload) => {
        dados.set(chave, structuredClone(payload));
      },
    };
    return { dados, copias };
  }

  const COM_REDE = {
    listar_editais_entrevista: EDITAIS,
    obter_entrevistas_do_edital: EDITAL,
    obter_previsao_entrevista_edital: PREVISAO,
    obter_agenda_entrevista: AGENDA,
  };

  async function guardarComRede(copias: CopiasDaConducao) {
    const conducao = criarEstadoDaConducao({
      supabase: banco(COM_REDE),
      copias,
      toast: () => {},
    });
    await conducao.carregarEditais("saude-indigena");
    expect(await conducao.abrirEdital("E1")).toBe(true);
    expect(conducao.obter().copiaDe).toBeNull();
    await new Promise((r) => setTimeout(r, 0));
  }

  describe("condução de entrevistas sem rede", () => {
    it("com rede guarda a lista e o edital; sem rede abre deles, com a data", async () => {
      const { dados, copias } = copiasEmMemoria();
      await guardarComRede(copias);
      expect([...dados.keys()].sort()).toEqual([
        "editais:saude-indigena:janela",
        "edital:E1",
      ]);

      const toast = vi.fn();
      const semRede = criarEstadoDaConducao({
        supabase: banco(null),
        copias,
        toast,
      });
      const lista = await semRede.carregarEditais("saude-indigena");
      expect(lista.map((e) => e.id)).toEqual(["E1"]);
      expect(semRede.obter().editais.erro).toBe("");
      expect(semRede.obter().copiaDe).toBe(GUARDADO_EM);

      expect(await semRede.abrirEdital("E1")).toBe(true);
      const e = semRede.obter();
      expect(e.erroDoEdital).toBe("");
      expect(e.carregandoEdital).toBe(false);
      expect(e.copiaDe).toBe(GUARDADO_EM);
      expect(e.edital?.convocados?.[0]?.candidato).toBe("Ana Teste");
      expect(e.previsao?.situacao).toBe("PREVISTA");
      // A ficha abre do edital guardado.
      semRede.abrirFicha("c1");
      expect(semRede.obter().fichaAberta).toBe("c1");
      expect(toast).not.toHaveBeenCalled();
    });

    it("sem rede e sem cópia, o erro de sempre", async () => {
      const semRede = criarEstadoDaConducao({
        supabase: banco(null),
        copias: copiasEmMemoria().copias,
        toast: () => {},
      });
      expect(await semRede.carregarEditais("saude-indigena")).toEqual([]);
      expect(semRede.obter().editais.erro).toMatch(
        /^Não foi possível carregar os editais/,
      );
      expect(await semRede.abrirEdital("E1")).toBe(false);
      expect(semRede.obter().erroDoEdital).not.toBe("");
      expect(semRede.obter().copiaDe).toBeNull();
    });

    it("erro do banco (não de rede) não abre a cópia", async () => {
      const { copias } = copiasEmMemoria();
      await guardarComRede(copias);
      const comErro = criarEstadoDaConducao({
        supabase: banco(null, { message: "falhou", code: "P0001" }),
        copias,
        toast: () => {},
      });
      expect(await comErro.abrirEdital("E1")).toBe(false);
      expect(comErro.obter().edital).toBeNull();
      expect(comErro.obter().copiaDe).toBeNull();
    });

    it("Levar para o campo: relê com rede, guarda só a banca de quem avalia e confirma", async () => {
      const { dados, copias } = copiasEmMemoria();
      const EDITAL_COM_BANCAS = {
        ...EDITAL,
        meu_perfil: "perfil-ana",
        avaliadores: [
          { id: "a1", perfil: "perfil-ana", banca: 2, ativo: true },
          { id: "a2", perfil: "outro", banca: 1, ativo: true },
        ],
        convocados: [
          { id: "c1", candidato: "Pessoa da banca 1", banca: 1 },
          { id: "c2", candidato: "Pessoa da banca 2", banca: 2 },
        ],
      };
      const toast = vi.fn();
      const conducao = criarEstadoDaConducao({
        supabase: banco({
          ...COM_REDE,
          obter_entrevistas_do_edital: EDITAL_COM_BANCAS,
          obter_agenda_entrevista: {
            itens: [
              { analise_id: "x1", banca: 1 },
              { analise_id: "x2", banca: 2 },
            ],
          },
        }),
        copias,
        toast,
      });
      await conducao.abrirEdital("E1");
      // Na tela, o edital inteiro; no aparelho, só a banca 2.
      expect(conducao.obter().edital?.convocados).toHaveLength(2);
      expect(await conducao.levarParaOCampo()).toEqual({ ok: true });
      const guardado = dados.get("edital:E1") as {
        resposta: { convocados: { id: string }[] };
        agenda: { itens: { analise_id: string }[] };
        calculo: unknown;
      };
      expect(guardado.resposta.convocados.map((c) => c.id)).toEqual(["c2"]);
      expect(guardado.agenda.itens.map((i) => i.analise_id)).toEqual(["x2"]);
      expect(guardado.calculo).toBeNull();
      expect(toast).toHaveBeenLastCalledWith(
        expect.stringMatching(
          /^Pronto para o campo: a fila e as fichas da sua banca ficam neste aparelho até \d{2}\/\d{2}, \d{2}:\d{2}\.$/,
        ),
        "ok",
      );
    });

    it("Levar para o campo sem rede avisa que precisa de internet", async () => {
      const { copias } = copiasEmMemoria();
      await guardarComRede(copias);
      const toast = vi.fn();
      const semRede = criarEstadoDaConducao({
        supabase: banco(null),
        copias,
        toast,
      });
      await semRede.abrirEdital("E1");
      expect(semRede.obter().copiaDe).toBe(GUARDADO_EM);
      expect(await semRede.levarParaOCampo()).toEqual({
        erro: "Sem conexão: abra o edital com internet para levar ao campo.",
      });
      expect(toast).toHaveBeenCalledWith(
        "Sem conexão: abra o edital com internet para levar ao campo.",
        "warn",
      );
    });
  });
});

bloco("reabertura-da-entrevista", () => {
  /*
  Concluir e reabrir a entrevista (20261117050000): a lista de motivos da
  tela é a mesma do banco (private."FC_MOTIVO_REABERTURA_ENTREVISTA", lida no
  retrato de produção), as regras do texto são as da Avaliação documental e o
  Concluir só aparece com o resultado definido e tudo salvo.
*/

  const RETRATO = "supabase/esquema-atual.sql";

  describe("motivos da reabertura da entrevista", () => {
    it("a lista da tela é a do banco (códigos, rótulos e ordem)", () => {
      const sql = readFileSync(RETRATO, "utf8");
      const corpo = sql.slice(
        sql.indexOf(
          'CREATE FUNCTION private."FC_MOTIVO_REABERTURA_ENTREVISTA"',
        ),
      );
      const doBanco = [
        ...corpo
          .slice(0, corpo.indexOf("end;"))
          .matchAll(/when '([A-Z_]+)' then '([^']+)'/g),
      ].map(([, codigo, rotulo]) => ({ codigo, rotulo }));
      expect(doBanco.length).toBeGreaterThan(0);
      expect(
        MOTIVOS_DA_REABERTURA_DA_ENTREVISTA.map(({ codigo, rotulo }) => ({
          codigo,
          rotulo,
        })),
      ).toEqual(doBanco);
    });

    it("motivo obrigatório; complemento opcional; Outro pede a descrição", () => {
      expect(validarReaberturaDaEntrevista("", "")).toMatchObject({
        ok: false,
        campo: "motivo",
      });
      expect(validarReaberturaDaEntrevista("DOCUMENTO_NOVO", "")).toMatchObject(
        {
          ok: false,
          campo: "motivo",
        },
      );
      expect(validarReaberturaDaEntrevista("NOTA", "")).toEqual({
        ok: true,
        argumentos: { p_motivo: "NOTA", p_complemento: null },
        texto: "Correção de nota",
      });
      expect(
        validarReaberturaDaEntrevista("RECURSO", " recurso 12 deferido "),
      ).toEqual({
        ok: true,
        argumentos: {
          p_motivo: "RECURSO",
          p_complemento: "recurso 12 deferido",
        },
        texto: "Recurso deferido — recurso 12 deferido",
      });
      expect(validarReaberturaDaEntrevista("OUTRO", "curto")).toMatchObject({
        ok: false,
        campo: "complemento",
      });
      expect(
        validarReaberturaDaEntrevista("OUTRO", "pedido da banca para revisar"),
      ).toMatchObject({
        ok: true,
        texto: "Outro — pedido da banca para revisar",
      });
    });
  });

  describe("concluir a entrevista", () => {
    const pronta = {
      podeEditar: true,
      concluida: false,
      sujo: false,
      pendencia: "",
      compareceu: "S",
    };

    it("só com o resultado definido, tudo salvo e quem edita", () => {
      expect(podeConcluirAEntrevista(pronta)).toBe(true);
      expect(podeConcluirAEntrevista({ ...pronta, compareceu: "N" })).toBe(
        true,
      );
      expect(podeConcluirAEntrevista({ ...pronta, podeEditar: false })).toBe(
        false,
      );
      expect(podeConcluirAEntrevista({ ...pronta, concluida: true })).toBe(
        false,
      );
      expect(podeConcluirAEntrevista({ ...pronta, sujo: true })).toBe(false);
      expect(
        podeConcluirAEntrevista({ ...pronta, pendencia: "falta 1 nota" }),
      ).toBe(false);
      expect(podeConcluirAEntrevista({ ...pronta, compareceu: null })).toBe(
        false,
      );
    });

    it("concluída é quem tem a data da conclusão", () => {
      expect(
        entrevistaConcluida({ concluida_em: "2026-11-17T12:00:00Z" }),
      ).toBe(true);
      expect(entrevistaConcluida({ concluida_em: null })).toBe(false);
      expect(entrevistaConcluida(null)).toBe(false);
    });
  });
});

bloco("status-em-lote-dos-aprovados", () => {
  /*
  Status em lote na aba Aprovados (11/11/2026): quem muda e quem fica de fora
  segue as regras da mudança de um candidato (e o banco as repete).
*/

  const editor = { perfil: "usuario", permissoes: { aprovados: "editor" } };
  const admin = { perfil: "usuario", permissoes: { aprovados: "admin" } };
  const leitor = { perfil: "usuario", permissoes: { aprovados: "leitor" } };

  const c = (id: string, status: string | null, extra = {}) => ({
    candidato_id: id,
    nome: `Pessoa ${id}`,
    edital: "93/2026",
    status,
    lista_ativa: true,
    ...extra,
  });

  describe("status que cada perfil escolhe no lote", () => {
    it("editor: os que não pedem nada de cada pessoa; admin também sem status", () => {
      expect(statusDoLotePara(editor)).toEqual([
        "Convocado",
        "Contratado em outro edital",
        "Desistente",
        "Documentação Rejeitada",
      ]);
      expect(statusDoLotePara(admin)).toContain(SEM_STATUS_EM_LOTE);
      expect(statusDoLotePara(leitor)).toEqual([]);
    });

    it("Contratado e Migração nunca entram (pedem a matrícula de cada um)", () => {
      expect(statusDoLotePara(admin)).not.toContain("Contratado");
      expect(statusDoLotePara(admin)).not.toContain("Migração");
    });
  });

  describe("planejarStatusEmLote", () => {
    const selecao = [
      c("1", null),
      c("2", "Convocado"),
      c("3", "Desistente"),
      c("4", "Contratado"),
      c("5", null, { lista_ativa: false }),
    ];

    it("editor: muda quem está sem status ou Convocado; o resto fica de fora com o motivo", () => {
      const plano = planejarStatusEmLote(editor, selecao, "Desistente");
      expect(plano.alterar.map((x) => x.candidato_id)).toEqual(["1", "2"]);
      expect(plano.fora).toEqual([
        {
          candidato_id: "3",
          nome: "Pessoa 3",
          motivo: "Já está como Desistente",
        },
        {
          candidato_id: "4",
          nome: "Pessoa 4",
          motivo: "Status já definido (Contratado): só o admin muda",
        },
        {
          candidato_id: "5",
          nome: "Pessoa 5",
          motivo: "Lista inativa ou substituída",
        },
      ]);
    });

    it("admin muda status já definido; só não muda quem já está no status ou em lista inativa", () => {
      const plano = planejarStatusEmLote(admin, selecao, "Desistente");
      expect(plano.alterar.map((x) => x.candidato_id)).toEqual(["1", "2", "4"]);
      expect(plano.fora.map((f) => f.candidato_id)).toEqual(["3", "5"]);
    });

    it("editor muda quem está Contratado em outro edital: ele segue na fila", () => {
      const plano = planejarStatusEmLote(
        editor,
        [
          c("1", "Contratado em outro edital"),
          c("2", "Contratado em outra lista"),
        ],
        "Desistente",
      );
      expect(plano.alterar.map((x) => x.candidato_id)).toEqual(["1"]);
      expect(plano.fora.map((x) => x.candidato_id)).toEqual(["2"]);
    });

    it("sem status: só o admin, e quem já está sem status fica de fora", () => {
      expect(
        planejarStatusEmLote(editor, selecao, SEM_STATUS_EM_LOTE).alterar,
      ).toEqual([]);
      const plano = planejarStatusEmLote(admin, selecao, SEM_STATUS_EM_LOTE);
      expect(plano.alterar.map((x) => x.candidato_id)).toEqual(["2", "3", "4"]);
      expect(plano.fora[0]?.motivo).toBe("Já está sem status");
    });

    it("leitor: ninguém muda", () => {
      const plano = planejarStatusEmLote(leitor, selecao, "Convocado");
      expect(plano.alterar).toEqual([]);
      expect(
        plano.fora.every((f) => f.motivo.startsWith("Sem permissão")),
      ).toBe(true);
    });
  });

  describe("textos da confirmação", () => {
    it("resume o status de hoje e os motivos de fora", () => {
      expect(
        resumoDoStatusAtual([c("1", null), c("2", null), c("3", "Convocado")]),
      ).toBe("2 sem status · 1 Convocado");
      expect(
        motivosDeFora([
          { candidato_id: "1", nome: "", motivo: "Já está como Desistente" },
          { candidato_id: "2", nome: "", motivo: "Já está como Desistente" },
        ]),
      ).toEqual(["Já está como Desistente (2)"]);
    });

    it("o botão diz quantos e para onde; os editais da seleção", () => {
      expect(textoDaConfirmacaoDoLote(37, "Desistente")).toBe(
        "Mudar 37 candidatos para Desistente",
      );
      expect(textoDaConfirmacaoDoLote(1, "Convocado")).toBe(
        "Mudar 1 candidato para Convocado",
      );
      expect(textoDaConfirmacaoDoLote(1200, "")).toBe(
        "Deixar 1.200 candidatos sem status",
      );
      expect(editaisDoLote([c("1", null)])).toBe("Edital 93/2026");
      expect(
        editaisDoLote([c("1", null), c("2", null, { edital: "94/2026" })]),
      ).toBe("2 editais");
    });

    it("o teto é o do banco", () => {
      expect(LIMITE_DO_LOTE).toBe(500);
    });
  });
});

bloco("lib/aprovados/documentos-para-publicacao", async () => {
  /*
    Os documentos da Lista de aprovados para o SEI e a publicação (lista de
    aprovados e lista de convocados), montados no modelo do documento da
    Classificação. Dados fictícios.
  */
  const documentos =
    await import("../src/lib/aprovados/documentos/documentos-para-publicacao.ts");
  const sei = await import("../src/lib/classificacao/documento-sei.ts");
  const { gerarDocxOficial } =
    await import("../src/lib/classificacao/documento-docx.ts");
  type Candidato =
    import("../src/lib/aprovados/documentos/documentos-para-publicacao.ts").CandidatoDoDocumento;

  const modelo = normalizarModelo({
    nome: "Teste",
    distribuicao: "proporcional",
    cotaMultipla: "maior_percentual",
    categorias: [
      {
        id: "ampla",
        rotulo: "Ampla concorrência",
        sigla: "AC",
        ampla: true,
        termos: ["ampla*", "ac"],
      },
      {
        id: "pp",
        rotulo: "Pretos e Pardos",
        sigla: "PP",
        percentual: 25,
        termos: ["pp", "pret*", "pard*"],
      },
    ],
  });
  const configuracao = {
    proporcionalidade: true,
    quadro: { ampla: 1, pp: 1 },
    modelo,
  };
  const obter = () => configuracao;
  const edital = {
    nome: "Edital 999/2026 - DSEI Xingu",
    unidade: "DSEI Xingu",
  };
  const base = {
    edital_id: "e1",
    codigo_vaga: "40101",
    cargo: "Enfermeiro",
    lista_ativa: true,
  };
  const vaga: Candidato[] = [
    {
      ...base,
      candidato_id: "1",
      nome: "Ana Exemplo",
      classificacao: 1,
      nota: 42.5,
      modalidade: "AC",
    },
    {
      ...base,
      candidato_id: "2",
      nome: "Bruno Ficticio",
      classificacao: 2,
      nota: 40,
      modalidade: "PP",
    },
    {
      ...base,
      candidato_id: "3",
      nome: "Carla Modelo",
      classificacao: 3,
      nota: 38.75,
      modalidade: "AC",
    },
    {
      ...base,
      candidato_id: "4",
      nome: "Diego Teste",
      classificacao: 4,
      nota: 36,
      modalidade: "AC",
      sub_judice: true,
    },
    {
      ...base,
      candidato_id: "5",
      nome: "Elisa Amostra",
      classificacao: 5,
      nota: 35.25,
      modalidade: "PP",
    },
  ];
  const aprovados = (candidatos: Candidato[], extra = {}) =>
    documentos.documentoDosAprovados({
      edital,
      candidatos,
      obterConfiguracao: obter,
      hoje: "2026-12-14",
      ...extra,
    });

  describe("lista de aprovados", () => {
    it("uma vaga: a geral com a modalidade, a tabela da cota e a situação do resultado", () => {
      const doc = aprovados(vaga);
      expect(doc.blocos).toHaveLength(1);
      const [bloco] = doc.blocos;
      expect(bloco?.cabecalho).toBe(
        "VAGA 40101 - ENFERMEIRO - 2 VAGAS (1 AC, 1 PP)",
      );
      const [geral, pp] = bloco?.tabelas ?? [];
      expect(geral?.titulo).toBe("Classificação Geral");
      expect(geral?.colunas.map((c) => c.rotulo)).toEqual([
        "CLASSIFICAÇÃO",
        "NOME",
        "MODALIDADE",
        "NOTA FINAL",
        "SITUAÇÃO",
      ]);
      expect(geral?.linhas).toEqual([
        ["1º", "Ana Exemplo", "AC", "42,50", "Vagas imediatas"],
        ["2º", "Bruno Ficticio", "PP", "40,00", "Vagas imediatas"],
        ["3º", "Carla Modelo", "AC", "38,75", "Cadastro reserva"],
        ["4º", "Diego Teste *", "AC", "36,00", "Cadastro reserva"],
        ["5º", "Elisa Amostra", "PP", "35,25", "Cadastro reserva"],
      ]);
      expect(geral?.notas).toEqual([documentos.NOTA_DO_SUB_JUDICE]);
      expect(pp?.titulo).toBe("Pretos e Pardos (PP)");
      expect(pp?.linhas).toEqual([
        ["1º", "Bruno Ficticio", "40,00", "Vagas imediatas"],
        ["2º", "Elisa Amostra", "35,25", "Cadastro reserva"],
      ]);
      expect(pp?.notas).toBeUndefined();
      expect(
        geral?.colunas.reduce((s, c) => s + c.largura, 0),
      ).toBeLessThanOrEqual(100);
    });

    it("o status de hoje não muda a situação publicada (quem saiu continua nas vagas imediatas)", () => {
      const comStatus = vaga.map((c) =>
        c.candidato_id === "1" ? { ...c, status: "Desistente" } : c,
      );
      const linhas = aprovados(comStatus).blocos[0]?.tabelas[0]?.linhas;
      expect(linhas?.[0]?.[4]).toBe("Vagas imediatas");
      expect(linhas?.[2]?.[4]).toBe("Cadastro reserva");
    });

    it("a mesma pessoa em duas linhas (planilha: ampla e cota) aparece uma vez na geral", () => {
      const planilha: Candidato[] = [
        {
          ...base,
          candidato_id: "a",
          nome: "Ana Exemplo",
          classificacao: 1,
          nota: 42.5,
          modalidade: "AC",
        },
        {
          ...base,
          candidato_id: "b1",
          nome: "Bruno Fictício",
          classificacao: 2,
          nota: 40,
          modalidade: "AC",
        },
        {
          ...base,
          candidato_id: "b2",
          nome: "bruno  ficticio",
          classificacao: 1,
          nota: 40,
          modalidade: "PP",
        },
      ];
      const [geral, pp] = aprovados(planilha).blocos[0]?.tabelas ?? [];
      expect(geral?.linhas.map((l) => l.slice(0, 3))).toEqual([
        ["1º", "Ana Exemplo", "AC"],
        ["2º", "Bruno Fictício", "PP"],
      ]);
      expect(pp?.linhas.map((l) => l[1])).toEqual(["Bruno Fictício"]);
    });

    it("vaga sem cota: só a geral, sem a coluna de modalidade; sem quadro é cadastro reserva", () => {
      const doc = documentos.documentoDosAprovados({
        edital,
        candidatos: vaga.filter((c) => c.modalidade === "AC"),
        obterConfiguracao: () => ({
          proporcionalidade: true,
          quadro: {},
          modelo,
        }),
        hoje: "2026-12-14",
      });
      const [bloco] = doc.blocos;
      expect(bloco?.cabecalho).toBe(
        "VAGA 40101 - ENFERMEIRO - CADASTRO RESERVA",
      );
      expect(bloco?.tabelas).toHaveLength(1);
      expect(bloco?.tabelas[0]?.colunas.map((c) => c.rotulo)).not.toContain(
        "MODALIDADE",
      );
      expect(
        bloco?.tabelas[0]?.linhas.every((l) => l.at(-1) === "Cadastro reserva"),
      ).toBe(true);
    });

    it("textos com os campos do edital; data, autoridade e treinamento", () => {
      const doc = aprovados(vaga);
      expect(doc.titulo).toEqual([
        "LISTA DE APROVADOS - PROCESSO SELETIVO SIMPLIFICADO",
        "**EDITAL Nº 999/2026 – DSEI Xingu**",
      ]);
      expect(doc.preliminares[0]?.texto).toContain(
        "destinado ao **Distrito Sanitário Especial Indígena Xingu (DSEI Xingu)**",
      );
      expect(doc.preliminares[0]?.texto).toContain(
        "(AgSUS)**, em conformidade",
      );
      expect(doc.localData).toBe("Brasília, na data da assinatura digital.");
      expect(doc.localDataPorExtenso).toBe("Brasília, 14 de dezembro de 2026.");
      expect(doc.nome).toBe("Lista de Aprovados - Edital 999-2026");

      const ajustado = aprovados(vaga, {
        campos: {
          ...documentos.CAMPOS_VAZIOS,
          edital: "12/2027",
          processo: " AGSUS.000123/2027-01 ",
          autoridade: "por intermédio da Diretoria",
          local: "Manaus",
          data: "2027-01-01",
        },
        edital: { ...edital, treinamento: true },
      });
      expect(ajustado.processo).toBe("AGSUS.000123/2027-01");
      expect(ajustado.titulo[0]).toContain("TREINAMENTO");
      expect(ajustado.titulo[2]).toContain("12/2027");
      expect(ajustado.preliminares[0]?.texto).toContain(
        "(AgSUS)**, por intermédio da Diretoria, em",
      );
      expect(ajustado.localData).toBe("Manaus, 1º de janeiro de 2027.");
      expect(ajustado.nome).toBe(
        "TREINAMENTO - Lista de Aprovados - Edital 12-2027",
      );
    });

    it("sai pelo gerador da Classificação: SEI, texto e DOCX, só com o nome", () => {
      const doc = aprovados(vaga);
      const html = sei.htmlParaSei(doc);
      expect(html).toContain("<strong>Classificação Geral</strong>");
      expect(html).toContain("Diego Teste *");
      expect(html).toContain(documentos.NOTA_DO_SUB_JUDICE);
      const textoPuro = sei.textoParaSei(doc);
      expect(textoPuro).toContain("1. DISPOSIÇÕES PRELIMINARES");
      expect(textoPuro).toContain(
        "1º\tAna Exemplo\tAC\t42,50\tVagas imediatas",
      );
      expect(textoPuro).not.toMatch(/\d{3}\.\d{3}\.\d{3}-\d{2}/);
      const bytes = gerarDocxOficial(doc, {
        quando: new Date("2026-12-14T12:00:00Z"),
      });
      expect(bytes.byteLength).toBeGreaterThan(1000);
    });
  });

  describe("colunas escolhidas (aba Colunas)", () => {
    it("as colunas de cada documento, com as obrigatórias da Classificação", () => {
      expect(
        documentos
          .colunasDoDocumento("APROVADOS")
          .map((c) => [c.id, c.rotulo, c.obrigatoria]),
      ).toEqual([
        ["CLASSIFICACAO", "CLASSIFICAÇÃO", true],
        ["NOME", "NOME", true],
        ["MODALIDADE", "MODALIDADE", false],
        ["NOTA", "NOTA FINAL", false],
        ["SITUACAO", "SITUAÇÃO", false],
      ]);
      expect(
        documentos.colunasDoDocumento("CONVOCADOS").map((c) => c.rotulo),
      ).toEqual([
        "Nº",
        "NOME",
        "VAGA",
        "MODALIDADE",
        "CLASSIFICAÇÃO",
        "DATA LIMITE",
      ]);
    });

    it("aprovados: a ordem escolhida em todas as tabelas; a modalidade só na geral", () => {
      const doc = aprovados(vaga, {
        colunas: ["NOME", "SITUACAO", "MODALIDADE", "CLASSIFICACAO"],
      });
      const [geral, pp] = doc.blocos[0]?.tabelas ?? [];
      expect(geral?.colunas.map((c) => c.rotulo)).toEqual([
        "NOME",
        "SITUAÇÃO",
        "MODALIDADE",
        "CLASSIFICAÇÃO",
      ]);
      expect(geral?.linhas[0]).toEqual([
        "Ana Exemplo",
        "Vagas imediatas",
        "AC",
        "1º",
      ]);
      expect(pp?.linhas).toEqual([
        ["Bruno Ficticio", "Vagas imediatas", "1º"],
        ["Elisa Amostra", "Cadastro reserva", "2º"],
      ]);
      expect(geral?.colunas[0]?.alinhamento).toBe("esquerda");
    });

    it("a Classificação e o Nome não saem, mesmo tirados", () => {
      const [geral] =
        aprovados(vaga, { colunas: ["NOTA"] }).blocos[0]?.tabelas ?? [];
      expect(geral?.colunas.map((c) => c.rotulo)).toEqual([
        "CLASSIFICAÇÃO",
        "NOME",
        "NOTA FINAL",
      ]);
    });

    it("convocados: sem a data limite e com a vaga por último", () => {
      const doc = documentos.documentoDosConvocados({
        edital,
        candidatos: [vaga[0]!],
        obterConfiguracao: obter,
        dataLimite: "2026-12-21",
        colunas: ["NUMERO", "NOME", "CLASSIFICACAO", "VAGA"],
        hoje: "2026-12-14",
      });
      const [tabela] = doc.blocos[0]?.tabelas ?? [];
      expect(tabela?.colunas.map((c) => c.rotulo)).toEqual([
        "Nº",
        "NOME",
        "CLASSIFICAÇÃO",
        "VAGA",
      ]);
      expect(tabela?.linhas).toEqual([
        ["1", "Ana Exemplo", "1º", "40101 - Enfermeiro"],
      ]);
      expect(
        tabela?.colunas.reduce((s, c) => s + c.largura, 0),
      ).toBeLessThanOrEqual(100);
    });
  });

  describe("vaga e cargo sem repetir", () => {
    it("o título da vaga na Convocação não repete o cargo e diz o que falta", () => {
      const titulo = "CARGO 1: ASSISTENTE DE PROJETO – SEDE AGSUS";
      expect(tituloDaVaga(titulo, titulo)).toBe(titulo);
      expect(tituloDaVaga("40101", "Enfermeiro")).toBe("40101 · Enfermeiro");
      expect(tituloDaVaga("", "Enfermeiro")).toBe(
        "Sem código de vaga · Enfermeiro",
      );
      expect(tituloDaVaga("40101", "")).toBe("40101 · Cargo não informado");
    });

    it("o código que já é o título do cargo (SEDE, Projetos) sai uma vez", () => {
      const titulo =
        "CARGO 31: ASSISTENTE DE PROJETO – UINFRA – ENGENHEIRO – SEDE AGSUS";
      expect(vagaECargo(titulo, titulo)).toEqual([titulo]);
      expect(vagaECargo("Cargo 31", titulo)).toEqual([titulo]);
      expect(vagaECargo("40101", "Enfermeiro")).toEqual([
        "40101",
        "Enfermeiro",
      ]);
      expect(vagaECargo("", "Enfermeiro")).toEqual(["Enfermeiro"]);

      const daSede = { ...base, codigo_vaga: titulo, cargo: titulo };
      const convocados = documentos.documentoDosConvocados({
        edital,
        candidatos: [{ ...vaga[0]!, ...daSede }],
        obterConfiguracao: obter,
        dataLimite: "",
        hoje: "2026-12-14",
      });
      expect(convocados.blocos[0]?.tabelas[0]?.linhas[0]?.[2]).toBe(titulo);
      const aprovadosDaSede = aprovados(vaga.map((c) => ({ ...c, ...daSede })));
      expect(aprovadosDaSede.blocos[0]?.cabecalho).toBe(
        `${titulo} - 2 VAGAS (1 AC, 1 PP)`,
      );
    });
  });

  describe("salvar no edital", () => {
    it("lê o salvo, parte dele e manda só o que difere do padrão", () => {
      const salvo = documentos.lerDocumentoSalvo({
        tem_regra: true,
        versao: 7,
        documento: {
          processo: " AGSUS.1 ",
          modelos: { APROVADOS: { titulo: "OUTRO TÍTULO", finais: "" } },
          colunas: { CONVOCADOS: ["NUMERO", "NOME"], FINAL_FINAL: ["NOME"] },
        },
      });
      expect(salvo).toEqual({
        temRegra: true,
        versao: 7,
        campos: {
          edital: "",
          processo: "AGSUS.1",
          unidade: "",
          autoridade: "",
          local: "",
        },
        textos: { APROVADOS: { titulo: "OUTRO TÍTULO" } },
        colunas: { CONVOCADOS: ["NUMERO", "NOME"] },
      });
      const aprovadosSalvos = documentos.ajustesSalvos(salvo, "APROVADOS");
      expect(aprovadosSalvos.textos.titulo).toBe("OUTRO TÍTULO");
      expect(aprovadosSalvos.textos.finais).toBe(
        documentos.textosPadrao("APROVADOS").finais,
      );
      expect(aprovadosSalvos.colunas).toBeNull();
      expect(documentos.pedidoParaSalvar("APROVADOS", aprovadosSalvos)).toEqual(
        {
          p_tipo: "APROVADOS",
          p_campos: {
            edital: "",
            processo: "AGSUS.1",
            unidade: "",
            autoridade: "",
            local: "",
          },
          p_textos: { titulo: "OUTRO TÍTULO" },
          p_colunas: null,
        },
      );
      // As colunas do padrão (mesmo escolhidas uma a uma) se salvam como "padrão".
      const padrao = documentos.ajustesSalvos(null, "CONVOCADOS");
      expect(
        documentos.pedidoParaSalvar("CONVOCADOS", {
          ...padrao,
          colunas: [
            "NUMERO",
            "NOME",
            "VAGA",
            "MODALIDADE",
            "CLASSIFICACAO",
            "DATA_LIMITE",
          ],
        }),
      ).toMatchObject({ p_textos: null, p_colunas: null });
      // A data não conta: não se salva.
      expect(
        documentos.mesmosAjustes("CONVOCADOS", padrao, {
          ...padrao,
          campos: { ...padrao.campos, data: "2026-12-20" },
        }),
      ).toBe(true);
      expect(documentos.lerDocumentoSalvo(null)).toMatchObject({
        temRegra: false,
        versao: 0,
      });
    });

    it("outra pessoa salvou no meio: só o que esta janela mudou fica por cima", () => {
      const antes = documentos.ajustesSalvos(null, "CONVOCADOS");
      const com = (
        campos: Partial<typeof antes.campos>,
        titulo = antes.textos.titulo,
      ) => ({
        ...antes,
        campos: { ...antes.campos, ...campos },
        textos: { ...antes.textos, titulo },
      });
      const meus = { ...com({ local: "Cidade A" }), colunas: ["NOME"] };
      const dela = com({ autoridade: "Autoridade nova" }, "TÍTULO DELA");
      const junto = documentos.juntarComOSalvo(antes, meus, dela);
      expect(junto.disputa).toBeNull();
      expect(junto.ajustes).toEqual({
        ...dela,
        campos: { ...dela.campos, local: "Cidade A" },
        colunas: ["NOME"],
      });

      // As duas mudaram o local: vale o salvo, e o meu fica à mão.
      const disputado = documentos.juntarComOSalvo(
        antes,
        meus,
        com({ local: "Cidade B" }),
      );
      expect(disputado.ajustes.campos.local).toBe("Cidade B");
      expect(disputado.ajustes.colunas).toEqual(["NOME"]);
      expect(disputado.disputa).toEqual({ partes: ["local"], meus });
      // O mesmo valor nas duas não é disputa.
      expect(documentos.juntarComOSalvo(antes, meus, meus).disputa).toBeNull();
      // Mexer na parte resolve a disputa dela.
      const { ajustes, disputa } = disputado;
      expect(
        documentos.disputaAberta(disputa, ajustes, com({ local: "Cidade C" })),
      ).toBeNull();
    });
  });

  describe("lista de convocados", () => {
    it("uma tabela por vaga e classificação, com a data limite da leva", () => {
      const outros: Candidato[] = [
        {
          ...base,
          candidato_id: "9",
          codigo_vaga: "40102",
          cargo: "Técnico de Enfermagem",
          nome: "Fábio Hipotético",
          classificacao: 1,
          nota: 33,
          modalidade: "AC",
        },
      ];
      const doc = documentos.documentoDosConvocados({
        edital,
        candidatos: [outros[0]!, vaga[1]!, vaga[3]!, vaga[0]!],
        obterConfiguracao: obter,
        dataLimite: "2026-12-21",
        hoje: "2026-12-14",
      });
      expect(doc.titulo).toEqual([
        "COMUNICADO EXTERNO",
        "**CONVOCAÇÃO PARA CONTRATAÇÃO**",
        "**PROCESSO SELETIVO SIMPLIFICADO – DSEI Xingu – EDITAL Nº 999/2026**",
      ]);
      const [tabela] = doc.blocos[0]?.tabelas ?? [];
      expect(tabela?.colunas.map((c) => c.rotulo)).toEqual([
        "Nº",
        "NOME",
        "VAGA",
        "MODALIDADE",
        "CLASSIFICAÇÃO",
        "DATA LIMITE",
      ]);
      expect(tabela?.linhas).toEqual([
        ["1", "Ana Exemplo", "40101 - Enfermeiro", "AC", "1º", "21/12/2026"],
        ["2", "Bruno Ficticio", "40101 - Enfermeiro", "PP", "2º", "21/12/2026"],
        ["3", "Diego Teste *", "40101 - Enfermeiro", "AC", "4º", "21/12/2026"],
        [
          "4",
          "Fábio Hipotético",
          "40102 - Técnico de Enfermagem",
          "AC",
          "1º",
          "21/12/2026",
        ],
      ]);
      expect(tabela?.notas).toEqual([documentos.NOTA_DO_SUB_JUDICE]);
      expect(doc.nome).toBe("Lista de Convocados - Edital 999-2026");
    });

    /*
      Bug: a lista de convocados saía na ordem da classificação geral. Com a
      lista do edital, sai na ordem de convocação da aba Convocação: a cota
      chamada antes de quem tem classificação melhor vem antes.
    */
    it("com a lista do edital, sai na ordem de convocação, e não na da classificação", () => {
      const fila: Candidato[] = [
        { ...vaga[0]!, classificacao: 1, modalidade: "AC" },
        { ...vaga[2]!, classificacao: 2, modalidade: "AC" },
        { ...vaga[3]!, classificacao: 3, modalidade: "AC", sub_judice: false },
        { ...vaga[4]!, classificacao: 4, modalidade: "PP" },
      ];
      const convocados = [fila[2]!, fila[1]!, fila[3]!, fila[0]!];
      const nomes = (
        doc: ReturnType<typeof documentos.documentoDosConvocados>,
      ) => doc.blocos[0]?.tabelas[0]?.linhas.map((l) => l[1]);
      const comFila = documentos.documentoDosConvocados({
        edital,
        candidatos: convocados,
        obterConfiguracao: obter,
        dataLimite: "",
        fila,
        hoje: "2026-12-14",
      });
      const naAba = montarListaDeConvocacao(fila, obter).flatMap((g) =>
        g.linhas.map((l) => l.candidato.nome),
      );
      expect(nomes(comFila)).toEqual(naAba);
      // A PP (4ª na classificação) é a 2ª chamada, antes da 2ª e da 3ª da ampla.
      expect(nomes(comFila)?.[1]).toBe("Elisa Amostra");
      expect(comFila.blocos[0]?.tabelas[0]?.linhas[1]?.[0]).toBe("2");
      // Sem a lista do edital, continua por vaga e classificação.
      const semFila = documentos.documentoDosConvocados({
        edital,
        candidatos: convocados,
        obterConfiguracao: obter,
        dataLimite: "",
        hoje: "2026-12-14",
      });
      expect(nomes(semFila)).toEqual([
        "Ana Exemplo",
        "Carla Modelo",
        "Diego Teste",
        "Elisa Amostra",
      ]);
    });

    /*
      A escolha "Ordem em que foram chamados" (pedido de 15/12/2026): pelo dia
      da convocação e, no mesmo dia, pela hora da carta; o empate fica na
      ordem de convocação, e quem não tem dia vai para o fim.
    */
    it("na ordem em que foram chamados: dia da convocação, hora da carta e, no empate, a fila", () => {
      const fila: Candidato[] = [
        { ...vaga[0]!, classificacao: 1, modalidade: "AC" },
        { ...vaga[2]!, classificacao: 2, modalidade: "AC" },
        { ...vaga[3]!, classificacao: 3, modalidade: "AC", sub_judice: false },
        { ...vaga[4]!, classificacao: 4, modalidade: "PP" },
      ];
      const id = (i: number) => String(fila[i]!.candidato_id);
      const chamadas = new Map([
        [
          id(0),
          { data: "2026-10-08", ultimaCarta: "2026-10-08T09:00:00+00:00" },
        ],
        [
          id(1),
          { data: "2026-10-07", ultimaCarta: "2026-10-07T15:00:00+00:00" },
        ],
        [
          id(3),
          { data: "2026-10-07", ultimaCarta: "2026-10-07T11:00:00+00:00" },
        ],
      ]);
      const doc = documentos.documentoDosConvocados({
        edital,
        candidatos: [...fila],
        obterConfiguracao: obter,
        dataLimite: "",
        fila,
        chamadas,
        hoje: "2026-12-15",
      });
      const linhas = doc.blocos[0]?.tabelas[0]?.linhas ?? [];
      expect(linhas.map((l) => l[1])).toEqual([
        fila[3]!.nome, // 07/10, carta às 11h
        fila[1]!.nome, // 07/10, carta às 15h
        fila[0]!.nome, // 08/10
        fila[2]!.nome, // sem data
      ]);
      expect(linhas.map((l) => l[0])).toEqual(["1", "2", "3", "4"]);
      // Mesmo dia e sem carta: fica a ordem de convocação.
      const mesmoDia = new Map(
        fila.map((c) => [String(c.candidato_id), { data: "2026-10-07" }]),
      );
      const naFila = documentos.ordenarConvocados(
        fila,
        documentos.ordemDeConvocacao(fila, obter),
      );
      expect(
        documentos
          .ordenarPelaChamada(
            fila,
            mesmoDia,
            documentos.ordemDeConvocacao(fila, obter),
          )
          .map((c) => c.nome),
      ).toEqual(naFila.map((c) => c.nome));
      expect(documentos.chamadasTemOrdem(fila, mesmoDia)).toBe(false);
      expect(documentos.chamadasTemOrdem(fila, chamadas)).toBe(true);

      // À mão: vence as outras; quem não está na escolha fica no fim.
      const naMao = documentos.documentoDosConvocados({
        edital,
        candidatos: [...fila],
        obterConfiguracao: obter,
        dataLimite: "",
        fila,
        chamadas,
        naMao: [id(2), id(0)],
        hoje: "2026-12-15",
      });
      expect(
        (naMao.blocos[0]?.tabelas[0]?.linhas ?? []).map((l) => l[1]),
      ).toEqual([fila[2]!.nome, fila[0]!.nome, fila[3]!.nome, fila[1]!.nome]);
    });

    /*
      Bug: na fila juntada (lista dividida por modalidade), quem estava na
      lista da ampla e na da cota saía "AC" no documento, pela linha da ampla,
      embora a fila o chame com as duas modalidades.
    */
    it("na fila juntada, quem está nas duas listas sai com a modalidade da fila", () => {
      const principal = { ...base, codigo_vaga: "40101" };
      const daCota = { ...base, codigo_vaga: "40102", cargo: "Enfermeiro PP" };
      const fila: Candidato[] = [
        {
          ...principal,
          candidato_id: "a1",
          nome: "Ana Exemplo",
          classificacao: 1,
          nota: 50,
          modalidade: "AC",
        },
        {
          ...principal,
          candidato_id: "a2",
          nome: "Bruno Ficticio",
          classificacao: 2,
          nota: 40,
          modalidade: "AC",
          status: "Contratado",
        },
        {
          ...daCota,
          candidato_id: "c1",
          nome: "Bruno Ficticio",
          classificacao: 1,
          nota: 40,
          modalidade: "PP",
        },
      ];
      const juntada = (_edital: string, codigo: string) => ({
        ...configuracao,
        fila: codigo === "40102" ? "40101" : "",
      });
      const doc = documentos.documentoDosConvocados({
        edital,
        candidatos: [fila[1]!, fila[0]!],
        obterConfiguracao: juntada,
        dataLimite: "",
        colunas: ["NUMERO", "NOME", "MODALIDADE"],
        fila,
        hoje: "2026-12-14",
      });
      expect(doc.blocos[0]?.tabelas[0]?.linhas).toEqual([
        ["1º", "1", "Ana Exemplo", "AC"],
        ["2º", "2", "Bruno Ficticio", "PP"],
      ]);
    });

    it("sem convocados, a tabela diz que não houve; sem data limite, a coluna fica em branco", () => {
      const vazio = documentos.documentoDosConvocados({
        edital,
        candidatos: [],
        obterConfiguracao: obter,
        dataLimite: "",
        hoje: "2026-12-14",
      });
      expect(vazio.blocos[0]?.tabelas[0]?.linhas).toEqual([]);
      expect(vazio.blocos[0]?.tabelas[0]?.vazia).toBe(
        "Não houve candidatos convocados.",
      );
      const semData = documentos.documentoDosConvocados({
        edital,
        candidatos: [vaga[0]!],
        obterConfiguracao: obter,
        dataLimite: "",
        hoje: "2026-12-14",
      });
      expect(semData.blocos[0]?.tabelas[0]?.linhas[0]?.at(-1)).toBe("");
    });

    it("os convocados de um período, pela data da convocação (inclusive, qualquer status)", () => {
      const convocacoes = new Map([
        ["1", { data: "2026-12-01" }],
        ["2", { data: "2026-12-05" }],
        ["3", { data: "2026-12-10" }],
        ["4", { data: "" }],
      ]);
      const ids = (de: string, ate: string) =>
        documentos
          .convocadosNoPeriodo(vaga, convocacoes, { de, ate })
          .map((c) => c.candidato_id);
      expect(ids("2026-12-01", "2026-12-05")).toEqual(["1", "2"]);
      expect(ids("2026-12-05", "")).toEqual(["2", "3"]);
      expect(ids("", "")).toEqual(["1", "2", "3"]);
    });

    it("a data limite sai no formato curto", () => {
      expect(documentos.dataCurta("2026-12-21")).toBe("21/12/2026");
      expect(documentos.dataCurta("")).toBe("");
    });
  });
});

bloco("documentos-de-aprovados-no-banco", () => {
  /*
    Migration 20261214120000 (registro dos documentos da Lista de aprovados para
    o SEI e a publicação) num Postgres de verdade (PGlite). As tabelas são as
    colunas que a RPC lê, e TL_EXPORTACAO_APROVADO como está no banco (esquema
    atual); sessão e permissões são imitações que leem configurações do teste.
    Dados fictícios.
  */
  const MIGRATION = readFileSync(
    "supabase/migrations/20261214120000_documentos_da_lista_de_aprovados.sql",
    "utf8",
  ).replace(/\r\n/g, "\n");
  const USUARIO = "11111111-1111-1111-1111-111111111111";
  const EDITAL = "a0000000-0000-0000-0000-0000000000a1";
  const EDITAL_TREINO = "a0000000-0000-0000-0000-0000000000a9";
  const EDITAL_SEM_LISTA = "a0000000-0000-0000-0000-0000000000a8";
  const EDITAL_SEDE = "b0000000-0000-0000-0000-0000000000b1";
  const ids = (prefixo: string, n: number) =>
    Array.from(
      { length: n },
      (_, i) =>
        `${prefixo}0000000-0000-0000-0000-${String(i + 1).padStart(12, "0")}`,
    );
  const DA_LISTA = ids("c", 5);
  const REMOVIDO = ids("d", 1)[0] ?? "";
  const DA_ANTIGA = ids("e", 1)[0] ?? "";
  const DO_TREINO = ids("f", 2);
  const DA_SEDE = ids("9", 1)[0] ?? "";

  const BANCO = `
create role anon;
create role authenticated;
create schema private;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('teste.uid', true), '')::uuid
$$;
create function private.pode_recurso(p_recurso text, p_minimo integer default 1) returns boolean
language sql stable as $$
  select p_recurso = 'aprovados'
     and coalesce(nullif(current_setting('teste.nivel', true), ''), '0')::integer >= greatest(p_minimo, 1)
$$;
create function private."FC_AREAS_USUARIO"() returns text[] language sql stable as $$
  select string_to_array(coalesce(current_setting('teste.areas', true), ''), ',')
$$;
create function private."FC_EDITAIS_VISIVEIS"() returns uuid[] language sql stable as $$
  select nullif(current_setting('teste.visiveis', true), '')::uuid[]
$$;
create function private."FC_EH_TREINAMENTO"(p_marca text) returns boolean
language sql immutable as $$ select coalesce(p_marca, 'N') = 'S' $$;
create function private.autor_da_sessao(out email text, out nome text) returns record
language sql stable as $$ select 'pessoa@exemplo.org'::text, 'Pessoa de Teste'::text $$;

create table public."TB_AREA" ("CO_AREA" text primary key);
create table public."TB_MONITORAMENTO_INDIGENA" (id uuid primary key, "CO_AREA" text, "ST_TREINAMENTO" text);
create table public."TB_LISTA_APROVADO" (id uuid primary key default gen_random_uuid(), edital_id text, vigente boolean);
create table public."TB_CANDIDATO_APROVADO" (id uuid primary key, lista_id uuid, removido_em timestamptz);
create table public."TL_EXPORTACAO_APROVADO" (
  "CO_EXPORTACAO_APROVADO" uuid default gen_random_uuid() not null,
  "CO_AREA" text not null,
  "TP_FORMATO" character varying(4) not null,
  "DS_FILTRO" jsonb not null,
  "QT_EDITAL" integer not null,
  "QT_RECORTE" integer not null,
  "QT_REGISTRO" integer not null,
  "CO_USUARIO" uuid not null,
  "NO_USUARIO" character varying(255),
  "DS_EMAIL_USUARIO" character varying(320),
  "DT_EMISSAO" timestamp with time zone default now() not null,
  "TP_CONTEUDO" character varying(10) default 'LISTA' not null,
  constraint "CK_EXPAPROV_DSFILTRO" check (jsonb_typeof("DS_FILTRO") = 'object'),
  constraint "CK_EXPAPROV_QUANTIDADES" check ("QT_EDITAL" >= 1 and "QT_RECORTE" >= 0 and "QT_REGISTRO" >= 0 and "QT_REGISTRO" <= "QT_RECORTE"),
  constraint "CK_EXPAPROV_TPCONTEUDO" check ("TP_CONTEUDO"::text = any (array['LISTA', 'RESUMO', 'DIRETORIA'])),
  constraint "CK_EXPAPROV_TPFORMATO" check ("TP_FORMATO"::text = any (array['XLSX', 'CSV', 'PDF']))
);

insert into public."TB_AREA" values ('saude-indigena'), ('sede');
insert into public."TB_MONITORAMENTO_INDIGENA" values
  ('${EDITAL}', 'saude-indigena', 'N'), ('${EDITAL_TREINO}', 'saude-indigena', 'S'),
  ('${EDITAL_SEM_LISTA}', 'saude-indigena', 'N'), ('${EDITAL_SEDE}', 'sede', 'N');
insert into public."TB_LISTA_APROVADO" (id, edital_id, vigente) values
  ('10000000-0000-0000-0000-000000000001', '${EDITAL}', true),
  ('10000000-0000-0000-0000-000000000002', '${EDITAL}', false),
  ('10000000-0000-0000-0000-000000000009', '${EDITAL_TREINO}', true),
  ('10000000-0000-0000-0000-000000000003', '${EDITAL_SEDE}', true);
insert into public."TB_CANDIDATO_APROVADO" (id, lista_id, removido_em)
  select unnest(array['${DA_LISTA.join("','")}']::uuid[]), '10000000-0000-0000-0000-000000000001', null;
insert into public."TB_CANDIDATO_APROVADO" values
  ('${REMOVIDO}', '10000000-0000-0000-0000-000000000001', now()),
  ('${DA_ANTIGA}', '10000000-0000-0000-0000-000000000002', null),
  ('${DO_TREINO[0]}', '10000000-0000-0000-0000-000000000009', null),
  ('${DO_TREINO[1]}', '10000000-0000-0000-0000-000000000009', null),
  ('${DA_SEDE}', '10000000-0000-0000-0000-000000000003', null);
`;
  const molde = moldeDeBanco(async () => {
    const db = await PGlite.create();
    await db.exec(BANCO);
    await db.exec(MIGRATION);
    return db;
  });

  async function como(
    db: PGlite,
    { uid = USUARIO, nivel = 2, areas = "saude-indigena", visiveis = "" } = {},
  ) {
    await db.query(
      `select set_config('teste.uid', $1, false), set_config('teste.nivel', $2, false),
            set_config('teste.areas', $3, false), set_config('teste.visiveis', $4, false)`,
      [uid, String(nivel), areas, visiveis],
    );
  }
  type Pedido = {
    area?: string;
    edital?: string;
    conteudo?: string;
    formato?: string;
    candidatos?: string[];
  };
  const registrar = (db: PGlite, p: Pedido = {}) =>
    db.query<{
      r: {
        exportacao_id: string;
        emitida_em: string;
        registros: number;
        treinamento: boolean;
      };
    }>(
      `select public.registrar_documento_aprovados($1, $2::uuid, $3, $4, $5::uuid[]) as r`,
      [
        p.area ?? "saude-indigena",
        p.edital ?? EDITAL,
        p.conteudo ?? "APROVADOS",
        p.formato ?? "sei",
        p.candidatos ?? DA_LISTA,
      ],
    );

  describe("registrar_documento_aprovados (PGlite)", () => {
    let db: PGlite;
    beforeAll(() => molde(), 60_000);
    beforeEach(async () => {
      db = await molde();
      await como(db);
    });

    it("registra a lista de aprovados inteira, sem dado de candidato", async () => {
      const r = (await registrar(db)).rows[0]?.r;
      expect(r?.exportacao_id).toMatch(/^[0-9a-f-]{36}$/);
      expect(r?.registros).toBe(5);
      expect(r?.treinamento).toBe(false);
      const linha = await uma<Record<string, unknown>>(
        db,
        `select "CO_AREA", "TP_FORMATO", "TP_CONTEUDO", "DS_FILTRO", "QT_EDITAL", "QT_RECORTE",
                "QT_REGISTRO", "CO_USUARIO" from public."TL_EXPORTACAO_APROVADO"`,
      );
      expect(linha).toEqual({
        CO_AREA: "saude-indigena",
        TP_FORMATO: "SEI",
        TP_CONTEUDO: "APROVADOS",
        DS_FILTRO: { editais: [EDITAL], documento: "APROVADOS" },
        QT_EDITAL: 1,
        QT_RECORTE: 5,
        QT_REGISTRO: 5,
        CO_USUARIO: USUARIO,
      });
    });

    it("a lista de convocados leva parte da lista; a de aprovados, só a lista inteira", async () => {
      const r = (
        await registrar(db, {
          conteudo: "convocados",
          formato: "DOCX",
          candidatos: DA_LISTA.slice(0, 2),
        })
      ).rows[0]?.r;
      expect(r?.registros).toBe(2);
      const erro = await erroDe(
        registrar(db, { candidatos: DA_LISTA.slice(0, 4) }),
      );
      expect(erro?.codigo).toBe("40001");
      expect(erro?.mensagem).toContain("4 no documento, 5 no banco");
    });

    it("recusa candidato removido, de lista antiga ou de outro edital", async () => {
      for (const intruso of [REMOVIDO, DA_ANTIGA, DA_SEDE]) {
        const erro = await erroDe(
          registrar(db, {
            conteudo: "CONVOCADOS",
            candidatos: [DA_LISTA[0] ?? "", intruso],
          }),
        );
        expect(erro?.codigo).toBe("40001");
      }
      expect(
        (
          await erroDe(
            registrar(db, { conteudo: "CONVOCADOS", candidatos: [] }),
          )
        )?.codigo,
      ).toBe("22023");
    });

    it("o edital de treinamento gera, e o banco avisa para marcar", async () => {
      const r = (
        await registrar(db, { edital: EDITAL_TREINO, candidatos: DO_TREINO })
      ).rows[0]?.r;
      expect(r?.treinamento).toBe(true);
    });

    it("confere sessão, Editor em Aprovados, área, edital e o que se pede", async () => {
      await como(db, { uid: "" });
      expect((await erroDe(registrar(db)))?.codigo).toBe("28000");
      await como(db, { nivel: 1 });
      expect((await erroDe(registrar(db)))?.codigo).toBe("42501");
      await como(db, { areas: "sede" });
      expect((await erroDe(registrar(db)))?.codigo).toBe("42501");
      await como(db, { visiveis: `{${EDITAL_TREINO}}` });
      expect((await erroDe(registrar(db)))?.codigo).toBe("42501");
      await como(db);
      for (const pedido of [
        { edital: EDITAL_SEM_LISTA },
        { edital: EDITAL_SEDE, candidatos: [DA_SEDE] },
      ])
        expect((await erroDe(registrar(db, pedido)))?.codigo).toBe("42501");
      for (const pedido of [
        { area: "nao-existe" },
        { conteudo: "LISTA" },
        { formato: "XLSX" },
      ])
        expect((await erroDe(registrar(db, pedido)))?.codigo).toBe("22023");
      expect(
        (
          await uma<{ n: number }>(
            db,
            `select count(*)::int n from public."TL_EXPORTACAO_APROVADO"`,
          )
        )?.n,
      ).toBe(0);
    });

    it("só authenticated executa; as exportações de antes seguem valendo", async () => {
      const p = await uma<Record<string, boolean>>(
        db,
        `select has_function_privilege('anon', 'public.registrar_documento_aprovados(text, uuid, text, text, uuid[])', 'execute') as anon,
                has_function_privilege('authenticated', 'public.registrar_documento_aprovados(text, uuid, text, text, uuid[])', 'execute') as autenticado`,
      );
      expect(p).toEqual({ anon: false, autenticado: true });
      await db.query(
        `insert into public."TL_EXPORTACAO_APROVADO" ("CO_AREA", "TP_FORMATO", "TP_CONTEUDO", "DS_FILTRO", "QT_EDITAL", "QT_RECORTE", "QT_REGISTRO", "CO_USUARIO")
         values ('sede', 'XLSX', 'DIRETORIA', '{}', 1, 1, 1, $1)`,
        [USUARIO],
      );
      expect(
        await erroDe(
          db.query(
            `insert into public."TL_EXPORTACAO_APROVADO" ("CO_AREA", "TP_FORMATO", "TP_CONTEUDO", "DS_FILTRO", "QT_EDITAL", "QT_RECORTE", "QT_REGISTRO", "CO_USUARIO")
             values ('sede', 'ODT', 'APROVADOS', '{}', 1, 1, 1, $1)`,
            [USUARIO],
          ),
        ),
      ).toMatchObject({ codigo: "23514" });
    });
  });
});

bloco("documentos-de-aprovados-salvos-no-banco", () => {
  /*
    Migration 20261214160000 ("Salvar no edital" dos documentos da Lista de
    aprovados): obter_documento_aprovados e salvar_documento_aprovados num
    Postgres de verdade (PGlite). As tabelas da regra de classificação são as
    do esquema atual (só as colunas que as RPCs usam); sessão, permissões e o
    validador da regra são imitações. Dados fictícios.
  */
  const MIGRATION = readFileSync(
    "supabase/migrations/20261214160000_salvar_documentos_da_lista_de_aprovados.sql",
    "utf8",
  ).replace(/\r\n/g, "\n");
  const USUARIO = "11111111-1111-1111-1111-111111111111";
  const EDITAL = "a0000000-0000-0000-0000-0000000000a1";
  const SEM_REGRA = "a0000000-0000-0000-0000-0000000000a2";
  const DA_SEDE = "b0000000-0000-0000-0000-0000000000b1";
  const REGRA = "20000000-0000-0000-0000-000000000001";
  const CONFIGURACAO = {
    schema: 3,
    empate_final: { metodo: "SORTEIO" },
    documento: {
      edital: "83/2026",
      local: "Manaus",
      data: "2026-11-30",
      modelos: { FINAL_FINAL: { titulo: "RESULTADO FINAL" } },
      colunas: { FINAL_FINAL: ["CLASSIFICACAO", "NOME", "NOTA"] },
    },
  };

  const BANCO = `
create role anon;
create role authenticated;
create schema private;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('teste.uid', true), '')::uuid
$$;
create function private.pode_recurso(p_recurso text, p_minimo integer default 1) returns boolean
language sql stable as $$
  select p_recurso = 'aprovados'
     and coalesce(nullif(current_setting('teste.nivel', true), ''), '0')::integer >= greatest(p_minimo, 1)
$$;
create function private."FC_AREAS_USUARIO"() returns text[] language sql stable as $$
  select string_to_array(coalesce(current_setting('teste.areas', true), ''), ',')
$$;
create function private."FC_EDITAIS_VISIVEIS"() returns uuid[] language sql stable as $$
  select nullif(current_setting('teste.visiveis', true), '')::uuid[]
$$;
create function private."FC_VALIDAR_REGRA_CLASSIFICACAO"(p_regra jsonb) returns void
language plpgsql stable as $$
begin
  if jsonb_typeof(p_regra -> 'empate_final') is distinct from 'object' then
    raise exception 'Regra inválida.' using errcode = '22023';
  end if;
end;
$$;

create table public."TB_MONITORAMENTO_INDIGENA" (id uuid primary key, "CO_AREA" text);
create table public."TB_REGRA_CLASSIFICACAO" (
  "CO_REGRA_CLASSIFICACAO" uuid default gen_random_uuid() not null primary key,
  "CO_MONITORAMENTO" uuid not null,
  "NU_VERSAO_VIGENTE" integer not null,
  "CO_USUARIO_ATUALIZACAO" uuid,
  "DT_CRIACAO" timestamp with time zone default now() not null,
  "DT_ATUALIZACAO" timestamp with time zone default now() not null
);
create table public."TH_REGRA_CLASSIFICACAO" (
  "CO_REGRA_CLASSIFICACAO" uuid not null,
  "NU_VERSAO" integer not null,
  "DS_CONFIGURACAO" jsonb not null,
  "TP_EMPATE_FINAL" character varying(20) not null,
  "DS_MOTIVO" character varying(500),
  "CO_USUARIO" uuid,
  "DT_CRIACAO" timestamp with time zone default now() not null,
  "NO_VERSAO" character varying(80),
  primary key ("CO_REGRA_CLASSIFICACAO", "NU_VERSAO"),
  constraint "CK_HISTREGRACLASSIF_MOTIVO" check ("DS_MOTIVO" is null or length("DS_MOTIVO") between 3 and 500)
);
create table public."RL_REGRA_CRITERIO_DESEMPATE" (
  "CO_REGRA_CLASSIFICACAO" uuid not null,
  "NU_VERSAO" integer not null,
  "NU_ORDEM" smallint not null,
  "CO_CRITERIO" character varying(40) not null,
  "TP_DIRECAO" character varying(20) not null
);

insert into public."TB_MONITORAMENTO_INDIGENA" values
  ('${EDITAL}', 'saude-indigena'), ('${SEM_REGRA}', 'saude-indigena'), ('${DA_SEDE}', 'sede');
insert into public."TB_REGRA_CLASSIFICACAO" ("CO_REGRA_CLASSIFICACAO", "CO_MONITORAMENTO", "NU_VERSAO_VIGENTE")
  values ('${REGRA}', '${EDITAL}', 1);
insert into public."TH_REGRA_CLASSIFICACAO" ("CO_REGRA_CLASSIFICACAO", "NU_VERSAO", "DS_CONFIGURACAO", "TP_EMPATE_FINAL", "DS_MOTIVO")
  values ('${REGRA}', 1, '${JSON.stringify(CONFIGURACAO)}', 'SORTEIO', null);
insert into public."RL_REGRA_CRITERIO_DESEMPATE" values
  ('${REGRA}', 1, 1, 'IDADE', 'MAIOR_PRIMEIRO'), ('${REGRA}', 1, 2, 'PCD', 'SIM_PRIMEIRO');
`;
  const molde = moldeDeBanco(async () => {
    const db = await PGlite.create();
    await db.exec(BANCO);
    await db.exec(MIGRATION);
    return db;
  });

  async function como(
    db: PGlite,
    { uid = USUARIO, nivel = 2, areas = "saude-indigena", visiveis = "" } = {},
  ) {
    await db.query(
      `select set_config('teste.uid', $1, false), set_config('teste.nivel', $2, false),
            set_config('teste.areas', $3, false), set_config('teste.visiveis', $4, false)`,
      [uid, String(nivel), areas, visiveis],
    );
  }
  type Salvo = {
    tem_regra: boolean;
    versao: number;
    documento: {
      edital: string;
      processo: string;
      unidade: string;
      autoridade: string;
      local: string;
      modelos: Record<string, Record<string, string>>;
      colunas: Record<string, string[]>;
    };
  };
  const obter = async (db: PGlite, edital = EDITAL) =>
    (
      await db.query<{ r: Salvo }>(
        `select public.obter_documento_aprovados($1::uuid) as r`,
        [edital],
      )
    ).rows[0]?.r;
  type Pedido = {
    edital?: string;
    tipo?: string;
    campos?: unknown;
    textos?: unknown;
    colunas?: unknown;
    versao?: number;
  };
  const salvar = (db: PGlite, p: Pedido = {}) =>
    db.query<{ r: Salvo }>(
      `select public.salvar_documento_aprovados($1::uuid, $2, $3::jsonb, $4::jsonb, $5::jsonb, $6) as r`,
      [
        p.edital ?? EDITAL,
        p.tipo ?? "APROVADOS",
        JSON.stringify(p.campos ?? {}),
        p.textos === undefined ? null : JSON.stringify(p.textos),
        p.colunas === undefined ? null : JSON.stringify(p.colunas),
        p.versao ?? 1,
      ],
    );
  const vigente = (db: PGlite) =>
    uma<{
      versao: number;
      config: typeof CONFIGURACAO & {
        documento: Record<string, unknown> & {
          modelos: Record<string, unknown>;
          colunas: Record<string, unknown>;
        };
      };
      empate: string;
      motivo: string;
      criterios: number;
    }>(
      db,
      `select r."NU_VERSAO_VIGENTE" versao, v."DS_CONFIGURACAO" config, v."TP_EMPATE_FINAL" empate,
              v."DS_MOTIVO" motivo,
              (select count(*)::int from public."RL_REGRA_CRITERIO_DESEMPATE" c
                where c."CO_REGRA_CLASSIFICACAO" = r."CO_REGRA_CLASSIFICACAO" and c."NU_VERSAO" = r."NU_VERSAO_VIGENTE") criterios
         from public."TB_REGRA_CLASSIFICACAO" r
         join public."TH_REGRA_CLASSIFICACAO" v
           on v."CO_REGRA_CLASSIFICACAO" = r."CO_REGRA_CLASSIFICACAO" and v."NU_VERSAO" = r."NU_VERSAO_VIGENTE"`,
    );

  describe("obter e salvar o documento (PGlite)", () => {
    let db: PGlite;
    beforeAll(() => molde(), 60_000);
    beforeEach(async () => {
      db = await molde();
      await como(db);
    });

    it("lê os campos do edital e só os modelos e colunas de APROVADOS e CONVOCADOS", async () => {
      expect(await obter(db)).toEqual({
        tem_regra: true,
        versao: 1,
        documento: {
          edital: "83/2026",
          processo: "",
          unidade: "",
          autoridade: "",
          local: "Manaus",
          modelos: {},
          colunas: {},
        },
      });
      expect(await obter(db, SEM_REGRA)).toMatchObject({
        tem_regra: false,
        versao: 0,
      });
    });

    it("salva como versão nova da regra, sem mexer no resto da regra", async () => {
      const r = (
        await salvar(db, {
          campos: { processo: " AGSUS.000123/2026-01 ", local: "" },
          textos: { titulo: "LISTA DE APROVADOS", finais: "" },
          colunas: ["NOME", "CLASSIFICACAO", "SITUACAO"],
        })
      ).rows[0]?.r;
      expect(r?.versao).toBe(2);
      expect(r?.documento).toEqual({
        edital: "83/2026",
        processo: "AGSUS.000123/2026-01",
        unidade: "",
        autoridade: "",
        local: "",
        modelos: { APROVADOS: { titulo: "LISTA DE APROVADOS" } },
        colunas: { APROVADOS: ["NOME", "CLASSIFICACAO", "SITUACAO"] },
      });
      const v = await vigente(db);
      expect(v?.versao).toBe(2);
      expect(v?.empate).toBe("SORTEIO");
      expect(v?.criterios).toBe(2);
      expect(v?.motivo).toBe("Documento da lista de aprovados (SEI)");
      // A data e as publicações da Classificação ficam como estavam.
      expect(v?.config.documento.data).toBe("2026-11-30");
      expect(v?.config.documento.modelos.FINAL_FINAL).toEqual({
        titulo: "RESULTADO FINAL",
      });
      expect(v?.config.documento.colunas.FINAL_FINAL).toEqual([
        "CLASSIFICACAO",
        "NOME",
        "NOTA",
      ]);
      expect(v?.config.empate_final).toEqual({ metodo: "SORTEIO" });
    });

    it("textos e colunas sem ajuste voltam ao padrão; cada documento tem os seus", async () => {
      await salvar(db, {
        tipo: "convocados",
        textos: { titulo: "CONVOCAÇÃO" },
        colunas: ["NUMERO", "NOME"],
      });
      await salvar(db, {
        versao: 2,
        textos: { titulo: "APROVADOS" },
        colunas: ["NOME"],
      });
      const r = (await salvar(db, { versao: 3 })).rows[0]?.r;
      expect(r?.documento.modelos).toEqual({
        CONVOCADOS: { titulo: "CONVOCAÇÃO" },
      });
      expect(r?.documento.colunas).toEqual({ CONVOCADOS: ["NUMERO", "NOME"] });
      expect((await vigente(db))?.motivo).toBe(
        "Documento da lista de aprovados (SEI)",
      );
    });

    it("recusa versão desatualizada, edital sem regra e pedido inválido, sem gravar", async () => {
      expect((await erroDe(salvar(db, { versao: 0 })))?.codigo).toBe("PT409");
      expect((await erroDe(salvar(db, { edital: SEM_REGRA })))?.codigo).toBe(
        "22023",
      );
      for (const pedido of [
        { tipo: "LISTA" },
        { colunas: [] },
        { colunas: ["nome"] },
        { colunas: ["NOME", "NOME"] },
        { campos: { processo: 12 } },
        { campos: { processo: "x".repeat(301) } },
        { textos: { titulo: "x".repeat(10001) } },
      ])
        expect((await erroDe(salvar(db, pedido)))?.codigo).toBe("22023");
      expect((await vigente(db))?.versao).toBe(1);
    });

    it("confere sessão, Aprovados (ler: leitor; salvar: editor), área e recorte", async () => {
      await como(db, { uid: "" });
      expect((await erroDe(obter(db)))?.codigo).toBe("28000");
      await como(db, { nivel: 0 });
      expect((await erroDe(obter(db)))?.codigo).toBe("42501");
      await como(db, { nivel: 1 });
      expect((await obter(db))?.versao).toBe(1);
      expect((await erroDe(salvar(db)))?.codigo).toBe("42501");
      await como(db, { areas: "sede" });
      expect((await erroDe(obter(db)))?.codigo).toBe("42501");
      await como(db, { visiveis: `{${SEM_REGRA}}` });
      expect((await erroDe(salvar(db)))?.codigo).toBe("42501");
      await como(db);
      expect((await erroDe(obter(db, DA_SEDE)))?.codigo).toBe("42501");
      expect((await vigente(db))?.versao).toBe(1);
    });

    it("só authenticated executa; as funções internas, ninguém", async () => {
      const p = await uma<Record<string, boolean>>(
        db,
        `select has_function_privilege('anon', 'public.obter_documento_aprovados(uuid)', 'execute') as anon_obter,
                has_function_privilege('anon', 'public.salvar_documento_aprovados(uuid, text, jsonb, jsonb, jsonb, integer)', 'execute') as anon_salvar,
                has_function_privilege('authenticated', 'public.obter_documento_aprovados(uuid)', 'execute') as obter,
                has_function_privilege('authenticated', 'public.salvar_documento_aprovados(uuid, text, jsonb, jsonb, jsonb, integer)', 'execute') as salvar,
                has_function_privilege('authenticated', 'private."FC_DOCUMENTO_APROVADOS_JSON"(uuid)', 'execute') as interna`,
      );
      expect(p).toEqual({
        anon_obter: false,
        anon_salvar: false,
        obter: true,
        salvar: true,
        interna: false,
      });
    });
  });
});
