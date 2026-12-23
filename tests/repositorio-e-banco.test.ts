// @vitest-environment node
import { bloco } from "./apoio/bloco.ts";
import fs, { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it, beforeAll, vi } from "vitest";
import { deflateRawSync } from "node:zlib";
import { FORMAS_DO_SIMBOLO } from "../src/ui/simbolo-do-yeende.tsx";
import {
  ABA,
  abasDoXlsx,
  dataDaCelula,
  juntarVinculos,
  vinculosDaAba,
} from "../scripts/carregar-admissoes-conciliadas.mjs";
import path, { resolve } from "node:path";
import {
  type Banco,
  bancoDeHoje,
  EDITAL,
  entrar,
  erroDe,
  MIGRATION,
  novaVersaoDaRegra,
  REGRA,
  retratoDaTriagem,
  rpc,
} from "./apoio/banco-do-fundamento.ts";
import {
  bancoAntes as bancoAntesDasConsultasLentas,
  EU,
  migration as migrationDasConsultasLentas,
  MIGRATIONS as MIGRATIONS_DAS_CONSULTAS_LENTAS,
  OUTRA_PESSOA,
} from "./apoio/banco-das-consultas-lentas.ts";
import {
  bancoAntesDaLista,
  migracaoDaLista,
} from "./apoio/banco-da-lista-de-aprovados.ts";
import {
  bancoAntesDaSelecao,
  migration as migracaoDaSelecao,
} from "./apoio/banco-da-selecao.ts";
import {
  bancoAntesDoRelatorio,
  migracaoDoRelatorio,
} from "./apoio/banco-do-relatorio-por-cargo.ts";
import {
  conferirBiblioteca,
  extrairLinks,
  lerCabecalho,
  lerRepositorio,
} from "../scripts/checar-links-da-biblioteca.mjs";
import {
  converterLinks,
  gerarVersaoLimpa,
  linksQuebrados,
  tirarComandos,
  tirarTestes,
  tituloDaNota,
} from "../scripts/versao-limpa/gerar.mjs";
import * as regrasDaVersaoLimpa from "../scripts/versao-limpa/regras.mjs";
import { normalizarPayload as normalizarEntrevistas } from "../src/lib/entrevistas/entrevistas-do-painel.ts";
import { PGlite } from "@electric-sql/pglite";
import { moldeDeBanco } from "./apoio/molde-de-banco.ts";
import { execFileSync } from "node:child_process";
import {
  estruturaDoRetrato,
  lerPartes,
  lerTarefas,
  montarBancoNovo,
  tarefasDoBancoNovo,
} from "../scripts/montar-banco-novo.mjs";
import { criarAnonimizador } from "../scripts/copia-anonima/anonimizar.mjs";
import {
  CONSULTA_DAS_COLUNAS,
  gerarCopia,
} from "../scripts/copia-anonima/gerar.mjs";
import {
  COLUNAS_COM_REGRA,
  destinoDaTabela,
  LEVA,
  tratamentoPeloNome,
} from "../scripts/copia-anonima/regras.mjs";
import {
  PERMISSOES_PADRAO_DO_SUPABASE,
  supabaseVazio,
} from "./apoio/supabase-vazio.ts";
import {
  ACIMA_DO_LIMITE,
  conferirLib,
  LIMITE_POR_PASTA,
  SOLTOS_PERMITIDOS,
} from "../scripts/check-lib-sem-arquivo-solto.mjs";
import { definicoes, resolver, valorDe } from "./apoio/tokens-de-camada.ts";
import { limparTextoDoErro } from "../src/lib/seguranca/registro-de-erros.ts";
import {
  ADMIN,
  ANA,
  BIA,
  CAIO,
  COORDENADOR,
  DANI,
  JUSTIFICATIVA,
  bancoDeHoje as bancoDoPedidoDeAcesso,
  entrar as entrarNoPedido,
  erroDe as erroDoPedido,
  funcaoDoRetrato,
  migration as migrationDoPedido,
  rpc as rpcDoPedido,
  type Banco as BancoDoPedido,
} from "./apoio/banco-do-pedido-de-acesso.ts";

bloco("aba-mapa-no-banco", () => {
  /*
    A migration 20261118160000 (aba Mapa na Saúde Indígena) num Postgres de
    verdade (PGlite), sobre o catálogo de abas de hoje: as tabelas e a função
    do menu copiadas do banco (fixtures/sql-do-banco/catalogo-de-abas-em-18-11.sql)
    e as linhas da resposta real do menu
    (fixtures/listar-abas-do-menu-triagem.json, já com o Mapa: o "hoje" é ela
    sem o Mapa e com as abas uma posição acima).

    hoje × migrada (a resposta da fixture). A migration foi aplicada e registrada
    em 18/11/2026 e saiu de supabase/migrations/; o teste a lê da cópia em
    fixtures/sql-do-banco/ (o rollback e o ensaio saíram com ela).
  */

  const ler = (caminho: string) =>
    readFileSync(caminho, "utf8").replace(/\r\n/g, "\n");
  const NOME = "20261118160000_aba_mapa_na_saude_indigena.sql";
  const migration = () => ler(`tests/fixtures/sql-do-banco/${NOME}`);

  interface AreaDoMenu {
    co_area: string;
    nu_ordem: number;
    co_view: string;
    ds_icone: string;
  }
  interface AbaDoMenu {
    co_aba: string;
    no_aba: string;
    ds_icone: string;
    nu_ordem: number;
    co_view: string;
    co_recurso: string;
    tp_aba: string;
    st_beta: boolean;
    areas: AreaDoMenu[];
  }
  const DEPOIS: AbaDoMenu[] = JSON.parse(
    ler("tests/fixtures/listar-abas-do-menu-triagem.json"),
  );
  /* O catálogo de hoje: sem o Mapa, as abas da ordem 3 em diante uma posição acima. */
  const subir = (n: number) => (n >= 3 ? n - 1 : n);
  const HOJE: AbaDoMenu[] = DEPOIS.filter((a) => a.co_aba !== "mapa").map(
    (a) => ({
      ...a,
      nu_ordem: subir(a.nu_ordem),
      areas: a.areas.map((x) => ({ ...x, nu_ordem: subir(x.nu_ordem) })),
    }),
  );
  const AREAS = ["saude-indigena", "sede", "projetos"];

  const texto = (v: string) => `'${v.replace(/'/g, "''")}'`;
  function semear(abas: readonly AbaDoMenu[]): string {
    const linhas = [
      ...AREAS.map(
        (area, i) =>
          `insert into public."TB_AREA" ("CO_AREA","NO_AREA","NO_GRUPO_PLANILHA","NU_ORDEM") values (${texto(area)}, ${texto(area)}, ${texto(area)}, ${i + 1});`,
      ),
    ];
    for (const a of abas) {
      linhas.push(
        `insert into public."TB_ABA" ("CO_ABA","NO_ABA","DS_ICONE","NU_ORDEM","CO_VIEW","CO_RECURSO","TP_ABA","ST_BETA") values (${texto(a.co_aba)}, ${texto(a.no_aba)}, ${texto(a.ds_icone)}, ${a.nu_ordem}, ${texto(a.co_view)}, ${texto(a.co_recurso)}, ${texto(a.tp_aba)}, ${a.st_beta ? "'S'" : "'N'"});`,
      );
      for (const x of a.areas)
        linhas.push(
          `insert into public."RL_ABA_AREA" ("CO_ABA","CO_AREA","NU_ORDEM") values (${texto(a.co_aba)}, ${texto(x.co_area)}, ${x.nu_ordem === a.nu_ordem ? "null" : x.nu_ordem});`,
        );
    }
    return linhas.join("\n");
  }

  const banco = moldeDeBanco(async () => {
    const db = await PGlite.create();
    await db.exec(
      ler("tests/fixtures/sql-do-banco/catalogo-de-abas-em-18-11.sql"),
    );
    await db.exec(semear(HOJE));
    return db;
  });

  /* O menu como o front o lê: aba, ordem, view, ícone e as áreas com ordem. */
  async function menu(db: PGlite) {
    const { rows } = await db.query<{ menu: AbaDoMenu[] }>(
      "select public.listar_abas_do_menu() as menu",
    );
    return resumo(rows[0]?.menu ?? []);
  }
  const resumo = (abas: readonly AbaDoMenu[]) =>
    abas.map((a) => ({
      aba: a.co_aba,
      ordem: a.nu_ordem,
      view: a.co_view,
      icone: a.ds_icone,
      recurso: a.co_recurso,
      areas: a.areas.map((x) => `${x.co_area}:${x.nu_ordem}`),
    }));

  describe("migration 20261118160000: a aba Mapa no catálogo", () => {
    it("põe o Mapa na ordem 2, só na Saúde Indígena, e empurra as outras", async () => {
      const db = await banco();
      expect(await menu(db)).toEqual(resumo(HOJE));
      await db.exec(migration());
      const depois = await menu(db);
      expect(depois).toEqual(resumo(DEPOIS));
      expect(depois[1]).toEqual({
        aba: "mapa",
        ordem: 2,
        view: "mapa",
        icone: "globe",
        recurso: "dashboard",
        areas: ["saude-indigena:2"],
      });
    });

    it("não aplica duas vezes", async () => {
      const db = await banco();
      await db.exec(migration());
      await expect(db.exec(migration())).rejects.toThrow(/já existe/);
    });
  });
});

bloco("aba-relatorios-no-banco", () => {
  /*
    A migration 20261123180000 (a aba "Painéis" vira "Relatórios") num
    Postgres de verdade (PGlite), sobre o catálogo de abas copiado do banco
    (fixtures/sql-do-banco/catalogo-de-abas-em-18-11.sql) com as linhas da
    resposta real do menu (fixtures/listar-abas-do-menu-triagem.json, que já
    traz o nome novo: o "hoje" é ela com "Painéis"). Aplicada em 23/11/2026:
    o arquivo, como entrou no banco, está em tests/fixtures/sql-do-banco/ (o
    rollback e o ensaio saíram com ela).
  */
  const ler = (caminho: string) =>
    readFileSync(caminho, "utf8").replace(/\r\n/g, "\n");
  const NOME = "20261123180000_aba_paineis_vira_relatorios.sql";
  const migration = () => ler(`tests/fixtures/sql-do-banco/${NOME}`);

  interface AbaDoMenu {
    co_aba: string;
    no_aba: string;
    ds_icone: string;
    nu_ordem: number;
    co_view: string;
    co_recurso: string;
    tp_aba: string;
    st_beta: boolean;
    areas: { co_area: string; nu_ordem: number }[];
  }
  const DEPOIS: AbaDoMenu[] = JSON.parse(
    ler("tests/fixtures/listar-abas-do-menu-triagem.json"),
  );
  const HOJE: AbaDoMenu[] = DEPOIS.map((a) =>
    a.co_aba === "paineis-de-dados" ? { ...a, no_aba: "Painéis" } : a,
  );
  const AREAS = ["saude-indigena", "sede", "projetos"];
  const texto = (v: string) => `'${v.replace(/'/g, "''")}'`;
  const semear = (abas: readonly AbaDoMenu[]) =>
    [
      ...AREAS.map(
        (area, i) =>
          `insert into public."TB_AREA" ("CO_AREA","NO_AREA","NO_GRUPO_PLANILHA","NU_ORDEM") values (${texto(area)}, ${texto(area)}, ${texto(area)}, ${i + 1});`,
      ),
      ...abas.flatMap((a) => [
        `insert into public."TB_ABA" ("CO_ABA","NO_ABA","DS_ICONE","NU_ORDEM","CO_VIEW","CO_RECURSO","TP_ABA","ST_BETA") values (${texto(a.co_aba)}, ${texto(a.no_aba)}, ${texto(a.ds_icone)}, ${a.nu_ordem}, ${texto(a.co_view)}, ${texto(a.co_recurso)}, ${texto(a.tp_aba)}, ${a.st_beta ? "'S'" : "'N'"});`,
        ...a.areas.map(
          (x) =>
            `insert into public."RL_ABA_AREA" ("CO_ABA","CO_AREA","NU_ORDEM") values (${texto(a.co_aba)}, ${texto(x.co_area)}, ${x.nu_ordem === a.nu_ordem ? "null" : x.nu_ordem});`,
        ),
      ]),
    ].join("\n");

  const banco = moldeDeBanco(async () => {
    const db = await PGlite.create();
    await db.exec(
      ler("tests/fixtures/sql-do-banco/catalogo-de-abas-em-18-11.sql"),
    );
    await db.exec(semear(HOJE));
    return db;
  });

  /* O menu como o front o lê: aba, nome, ordem, view, ícone, recurso e áreas. */
  async function menu(db: PGlite) {
    const { rows } = await db.query<{ menu: AbaDoMenu[] }>(
      "select public.listar_abas_do_menu() as menu",
    );
    return resumo(rows[0]?.menu ?? []);
  }
  const resumo = (abas: readonly AbaDoMenu[]) =>
    abas.map((a) => ({
      aba: a.co_aba,
      nome: a.no_aba,
      ordem: a.nu_ordem,
      view: a.co_view,
      icone: a.ds_icone,
      recurso: a.co_recurso,
      areas: a.areas.map((x) => `${x.co_area}:${x.nu_ordem}`),
    }));

  describe("migration 20261123180000: Painéis vira Relatórios", () => {
    it("troca só o nome da aba; view, recurso, ordem e áreas ficam", async () => {
      const db = await banco();
      expect(await menu(db)).toEqual(resumo(HOJE));
      await db.exec(migration());
      expect(await menu(db)).toEqual(resumo(DEPOIS));
      // Idempotente: de novo, nada muda.
      await db.exec(migration());
      expect(await menu(db)).toEqual(resumo(DEPOIS));
    });
  });
});

bloco("cronograma-sem-codex-no-banco", () => {
  /*
    A migration 20261124150000 tira "Conferido por Codex, a pedido de …" das
    observações das etapas do cronograma, num Postgres de verdade (PGlite),
    com os formatos encontrados no banco em 24/11/2026: com vírgulas, sem
    vírgulas, com a fonte por extenso (que tem outra data no meio) e um texto
    sem Codex, que não muda. Aplicada em 24/11/2026 (506 etapas de 33
    editais): o arquivo, como entrou no banco, está em tests/fixtures/sql-do-banco/
    (o rollback e o ensaio saíram com ela; a cópia dos textos de antes ficou em
    arquivo."TB_OBSERVACAO_CRONOGRAMA_ANTES").
  */
  const ler = (caminho: string) =>
    readFileSync(caminho, "utf8").replace(/\r\n/g, "\n");
  const NOME = "20261124150000_observacao_do_cronograma_sem_codex.sql";
  const migration = () => ler(`tests/fixtures/sql-do-banco/${NOME}`);

  const URL =
    "https://www.agenciasus.org.br/trabalhe-na-agsus/saude-indigena/vagas-dsei-xavante/edital-no-15-2025/retificacao.pdf";
  const HOJE: Record<string, string | null> = {
    "00000000-0000-0000-0000-000000000001": `Conferido por Codex, a pedido de Pessoa Teste, em 17/11/2026. Fonte: ${URL} | Datas publicadas: 15/08/2025 057824) SEI AGSUS.001`,
    "00000000-0000-0000-0000-000000000002":
      "Conferido por Codex a pedido de Pessoa Teste em 17/11/2026. Fonte: Anexo I retificado em 01/09/2026; página oficial e edital atualizado até 10/09/2026.",
    "00000000-0000-0000-0000-000000000003":
      "Conferido por Codex a pedido de Pessoa Teste em 17/11/2026.",
    "00000000-0000-0000-0000-000000000004": "Etapa ajustada pela UGP.",
    "00000000-0000-0000-0000-000000000005": null,
  };
  const DEPOIS: Record<string, string | null> = {
    "00000000-0000-0000-0000-000000000001": `Conferido em 17/11/2026. Fonte: ${URL} | Datas publicadas: 15/08/2025 057824) SEI AGSUS.001`,
    "00000000-0000-0000-0000-000000000002":
      "Conferido em 17/11/2026. Fonte: Anexo I retificado em 01/09/2026; página oficial e edital atualizado até 10/09/2026.",
    "00000000-0000-0000-0000-000000000003": "Conferido em 17/11/2026.",
    "00000000-0000-0000-0000-000000000004": "Etapa ajustada pela UGP.",
    "00000000-0000-0000-0000-000000000005": null,
  };
  const texto = (v: string | null) =>
    v === null ? "null" : `'${v.replace(/'/g, "''")}'`;

  const banco = moldeDeBanco(async () => {
    const db = await PGlite.create();
    await db.exec(`
      create schema arquivo;
      create table public."TB_CRONOGRAMA_MONIT_INDIG" (id uuid primary key, observacao text);
      ${Object.entries(HOJE)
        .map(
          ([id, obs]) =>
            `insert into public."TB_CRONOGRAMA_MONIT_INDIG" values ('${id}', ${texto(obs)});`,
        )
        .join("\n")}
    `);
    return db;
  });

  async function observacoes(db: PGlite) {
    const { rows } = await db.query<{ id: string; observacao: string | null }>(
      'select id::text, observacao from public."TB_CRONOGRAMA_MONIT_INDIG" order by id',
    );
    return Object.fromEntries(rows.map((r) => [r.id, r.observacao]));
  }

  describe("migration 20261124150000: observação do cronograma sem Codex", () => {
    it("troca só o começo, guarda o texto de antes e é idempotente", async () => {
      const db = await banco();
      await db.exec(migration());
      expect(await observacoes(db)).toEqual(DEPOIS);
      const { rows } = await db.query<{ n: number }>(
        'select count(*)::int as n from arquivo."TB_OBSERVACAO_CRONOGRAMA_ANTES"',
      );
      expect(rows[0]?.n).toBe(3);
      await db.exec(migration());
      expect(await observacoes(db)).toEqual(DEPOIS);
    });

    it("formato que a troca não cobre: nada é gravado", async () => {
      const db = await banco();
      await db.exec(
        `insert into public."TB_CRONOGRAMA_MONIT_INDIG" values ('00000000-0000-0000-0000-000000000009', 'Revisado com o Codex.')`,
      );
      await expect(db.exec(migration())).rejects.toThrow(/Codex/);
      await db.exec("rollback");
      expect(
        (await observacoes(db))["00000000-0000-0000-0000-000000000001"],
      ).toBe(HOJE["00000000-0000-0000-0000-000000000001"]);
    });
  });
});

bloco("vagas-imediatas-do-fgv-no-banco", () => {
  /*
    A migration 20261124230000 troca as 10.000 vagas imediatas de cada vaga do FGV 2025
    (e o padrão de 10.000) pelas do quadro do edital, 130 no total. Aplicada em 24/11/2026:
    o arquivo, como entrou no banco, está em tests/fixtures/sql-do-banco/ (o rollback e o
    ensaio saíram com ela; a cópia de antes ficou em arquivo."TB_VAGA_IMEDIATA_FGV_ANTES").
  */
  const NOME = "20261124230000_vagas_imediatas_do_fgv_pelo_quadro.sql";
  const migration = () =>
    readFileSync(`tests/fixtures/sql-do-banco/${NOME}`, "utf8").replace(
      /\r\n/g,
      "\n",
    );
  const EDITAL = "65f6f52a-615d-4072-a784-fca9e0f34454";
  const VAGAS = [
    "ANALISTA DE GESTÃO - AGSUS - ADMINISTRATIVO",
    "ANALISTA DE GESTÃO - AGSUS - ADVOGADO",
    "ANALISTA DE GESTÃO - AGSUS - ARQUITETO",
    "ANALISTA DE GESTÃO - AGSUS - COMUNICAÇÃO SOCIAL",
    "ANALISTA DE GESTÃO - AGSUS - CONTABILIDADE",
    "ANALISTA DE GESTÃO - AGSUS - DESIGNER GRÁFICO",
    "ANALISTA DE GESTÃO - AGSUS - ENFERMEIRO DO TRABALHO",
    "ANALISTA DE GESTÃO - AGSUS - ENGENHARIA CIVIL",
    "ANALISTA DE GESTÃO - AGSUS - ENGENHARIA DE SEGURANÇA NO TRABALHO",
    "ANALISTA DE GESTÃO - AGSUS - ENGENHARIA ELÉTRICA",
    "ANALISTA DE GESTÃO - AGSUS - MEDICINA DO TRABALHO",
    "ANALISTA DE GESTÃO - AGSUS - PSICOLOGIA",
    "ANALISTA DE GESTÃO - AGSUS - SAÚDE PÚBLICA",
    "ANALISTA DE GESTÃO - AGSUS - TECNOLOGIA DA INFORMAÇÃO",
    "AUXILIAR DE GESTÃO - AGSUS - AUXILIAR DE GESTÃO",
  ];

  const banco = moldeDeBanco(async () => {
    const db = await PGlite.create();
    await db.exec(`
      create schema arquivo;
      create table public."TB_VAGA_IMEDIATA" ("CO_EDITAL" text not null, "CO_VAGA" text not null,
        "QT_VAGA_IMEDIATA" integer not null default 0, "DT_ATUALIZACAO" timestamptz not null default now(),
        primary key ("CO_EDITAL", "CO_VAGA"));
      create table public."TB_CONVOCACAO_EDITAL" ("CO_EDITAL" text primary key,
        "QT_PADRAO_IMEDIATA" integer not null default 0, "DT_ATUALIZACAO" timestamptz not null default now());
      insert into public."TB_CONVOCACAO_EDITAL" values ('${EDITAL}', 10000, now()), ('outro', 10000, now());
      ${VAGAS.map((v) => `insert into public."TB_VAGA_IMEDIATA" values ('${EDITAL}', '${v}', 10000, now());`).join("\n")}
      insert into public."TB_VAGA_IMEDIATA" values ('outro', 'X', 10000, now());
    `);
    return db;
  });

  async function vagas(db: PGlite, edital: string) {
    const { rows } = await db.query<{ soma: number; padrao: number }>(
      `select (select sum("QT_VAGA_IMEDIATA")::int from public."TB_VAGA_IMEDIATA" where "CO_EDITAL" = $1) as soma,
              (select "QT_PADRAO_IMEDIATA" from public."TB_CONVOCACAO_EDITAL" where "CO_EDITAL" = $1) as padrao`,
      [edital],
    );
    return rows[0];
  }

  describe("migration 20261124230000: vagas imediatas do FGV pelo quadro", () => {
    it("o FGV passa a 130 vagas imediatas e padrão 0; outro edital não muda", async () => {
      const db = await banco();
      await db.exec(migration());
      expect(await vagas(db, EDITAL)).toEqual({ soma: 130, padrao: 0 });
      expect(await vagas(db, "outro")).toEqual({ soma: 10000, padrao: 10000 });
      const { rows } = await db.query<{ n: number }>(
        'select count(*)::int as n from arquivo."TB_VAGA_IMEDIATA_FGV_ANTES"',
      );
      expect(rows[0]?.n).toBe(15);
    });

    it("já aplicada (ou mudada pela tela), para na guarda sem gravar", async () => {
      const db = await banco();
      await db.exec(migration());
      await expect(db.exec(migration())).rejects.toThrow(/não é a esperada/);
      await db.exec("rollback");
      expect(await vagas(db, EDITAL)).toEqual({ soma: 130, padrao: 0 });
    });
  });
});

bloco("actions-por-sha", () => {
  /*
  Auditoria de 09/11/2026 (QA-01): Action de terceiro referenciada por tag
  (`@v7`) pode mudar sem aviso se a tag for movida. Toda Action externa fica
  presa ao SHA completo do commit, com a versão no comentário (`# v7`), o
  formato que o Dependabot (`.github/dependabot.yml`, github-actions) mantém
  atualizado. Workflow reutilizável do próprio repositório (`./…`) fica de fora.
*/
  const PASTA = ".github/workflows";
  const usos = readdirSync(PASTA)
    .filter((nome) => /\.ya?ml$/.test(nome))
    .flatMap((nome) =>
      readFileSync(`${PASTA}/${nome}`, "utf8")
        .split(/\r?\n/)
        .map((linha, i) => ({ onde: `${nome}:${i + 1}`, linha }))
        .filter(({ linha }) => /^\s*(?:-\s*)?uses:/.test(linha)),
    );

  describe("Actions presas ao SHA", () => {
    it("há Actions externas para conferir", () => {
      expect(usos.length).toBeGreaterThan(0);
    });

    it("toda Action externa usa o SHA completo e diz a versão", () => {
      const soltas = usos
        .filter(({ linha }) => !/uses:\s*\.\//.test(linha))
        .filter(
          ({ linha }) =>
            !/uses:\s*[\w.-]+\/[\w./-]+@[0-9a-f]{40}\s+#\s*v\d[\w.-]*\s*$/.test(
              linha,
            ),
        )
        .map(({ onde, linha }) => `${onde}: ${linha.trim()}`);
      expect(soltas).toEqual([]);
    });
  });

  /*
  Revisão de segurança de 16/11/2026: o `actions/checkout` guarda o token do
  job no `.git/config` por padrão, e qualquer passo seguinte (pip, npm, script
  do robô) consegue lê-lo. Nenhum workflow faz `git push`, e o `git fetch` da
  `main` é de repositório público: o token não precisa ficar.
*/
  describe("checkout sem credencial guardada", () => {
    it("todo actions/checkout tem persist-credentials: false", () => {
      const semGuarda = readdirSync(PASTA)
        .filter((nome) => /\.ya?ml$/.test(nome))
        .flatMap((nome) => {
          const linhas = readFileSync(`${PASTA}/${nome}`, "utf8").split(
            /\r?\n/,
          );
          return linhas.flatMap((linha, i) => {
            if (!/uses:\s*actions\/checkout@/.test(linha)) return [];
            const proximas = linhas.slice(i + 1, i + 8);
            const fim = proximas.findIndex((l) => /^\s*-\s/.test(l));
            const bloco = fim < 0 ? proximas : proximas.slice(0, fim);
            return bloco.some((l) =>
              /^\s*persist-credentials:\s*false\s*$/.test(l),
            )
              ? []
              : [`${nome}:${i + 1}`];
          });
        });
      expect(semGuarda).toEqual([]);
    });
  });
});

bloco("ambiente-padrao", () => {
  /*
  O ambiente padrão dos testes é node: montar o jsdom custava 2495 s somados
  numa suíte de 557 arquivos, metade deles sem DOM nenhum. Arquivo que usa DOM
  pede o jsdom na primeira linha (docs/biblioteca/testes.md). Este comentário
  não escreve a anotação por extenso: o Vitest a leria mesmo aqui dentro.
*/
  it("sem anotação, o arquivo roda em node (jsdom só onde é declarado)", () => {
    expect(typeof document).toBe("undefined");
    expect(typeof window).toBe("undefined");
  });
});

bloco("carregar-admissoes-conciliadas", () => {
  /*
  A CARGA DAS ADMISSÕES CONCILIADAS (13/11/2026)

  O script lê a aba "Vínculos conciliados" das planilhas de conciliação com o
  RH (.xlsx) sem dependência nova e manda ao banco um vínculo por linha: token,
  edital, linha da lista de aprovados e as datas. Dados fictícios.
*/

  /* Um .xlsx mínimo: zip com os arquivos dados (comprimidos com deflate). */
  function xlsx(arquivos: Record<string, string>): Buffer {
    const locais: Buffer[] = [];
    const centrais: Buffer[] = [];
    let posicao = 0;
    for (const [nome, texto] of Object.entries(arquivos)) {
      const nomeBuf = Buffer.from(nome, "utf8");
      const dados = deflateRawSync(Buffer.from(texto, "utf8"));
      const local = Buffer.alloc(30);
      local.writeUInt32LE(0x04034b50, 0);
      local.writeUInt16LE(8, 8);
      local.writeUInt32LE(dados.length, 18);
      local.writeUInt16LE(nomeBuf.length, 26);
      const central = Buffer.alloc(46);
      central.writeUInt32LE(0x02014b50, 0);
      central.writeUInt16LE(8, 10);
      central.writeUInt32LE(dados.length, 20);
      central.writeUInt16LE(nomeBuf.length, 28);
      central.writeUInt32LE(posicao, 42);
      locais.push(local, nomeBuf, dados);
      centrais.push(central, nomeBuf);
      posicao += 30 + nomeBuf.length + dados.length;
    }
    const diretorio = Buffer.concat(centrais);
    const fim = Buffer.alloc(22);
    fim.writeUInt32LE(0x06054b50, 0);
    fim.writeUInt16LE(Object.keys(arquivos).length, 10);
    fim.writeUInt32LE(diretorio.length, 12);
    fim.writeUInt32LE(posicao, 16);
    return Buffer.concat([...locais, diretorio, fim]);
  }

  const EDITAL = "11111111-2222-4333-8444-555555555555";
  const LINHA = "66666666-7777-4888-9999-aaaaaaaaaaaa";

  const planilha = xlsx({
    "xl/workbook.xml":
      '<workbook xmlns:r="r"><sheets><sheet name="Resumo" sheetId="1" r:id="rId1"/>' +
      `<sheet name="${ABA}" sheetId="2" r:id="rId2"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels":
      '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/>' +
      '<Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/></Relationships>',
    "xl/sharedStrings.xml":
      "<sst><si><t>Token de vínculo</t></si><si><t>Edital</t></si>" +
      "<si><t>Data de admissão</t></si><si><t>Data de desligamento</t></si>" +
      "<si><t>Processo ID</t></si><si><t>Linha origem ID</t></si>" +
      "<si><r><t>Trilha &amp; </t></r><r><t>vínculos</t></r></si></sst>",
    "xl/worksheets/sheet1.xml": "<worksheet><sheetData/></worksheet>",
    "xl/worksheets/sheet2.xml":
      '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>6</v></c></row>' +
      '<row r="3"><c r="A3" t="s"><v>0</v></c><c r="B3" t="s"><v>1</v></c>' +
      '<c r="D3" t="s"><v>2</v></c><c r="F3" t="s"><v>3</v></c>' +
      '<c r="G3" t="s"><v>4</v></c><c r="H3" t="s"><v>5</v></c></row>' +
      `<row r="4"><c r="A4" t="inlineStr"><is><t>AB12cd34ef56</t></is></c><c r="B4" t="inlineStr"><is><t>01/2025</t></is></c>` +
      `<c r="D4" t="inlineStr"><is><t>2025-05-12</t></is></c><c r="F4"/>` +
      `<c r="G4" t="inlineStr"><is><t>${EDITAL}</t></is></c><c r="H4" t="inlineStr"><is><t>${LINHA}</t></is></c></row>` +
      `<row r="5"><c r="A5" t="inlineStr"><is><t>0011223344</t></is></c><c r="D5"><v>45658</v></c>` +
      `<c r="F5" t="inlineStr"><is><t>31/03/2025</t></is></c><c r="G5" t="inlineStr"><is><t>${EDITAL}</t></is></c></row>` +
      `<row r="6"><c r="A6" t="inlineStr"><is><t>99887766</t></is></c><c r="D6" t="inlineStr"><is><t>sem data</t></is></c>` +
      `<c r="G6" t="inlineStr"><is><t>${EDITAL}</t></is></c></row>` +
      "</sheetData></worksheet>",
  });

  describe("leitura do .xlsx", () => {
    it("acha as abas pelo nome, com texto compartilhado e embutido", () => {
      const abas = abasDoXlsx(planilha);
      expect([...abas.keys()]).toEqual(["Resumo", ABA]);
      expect(abas.get(ABA)?.[0]).toEqual({ A: "Trilha & vínculos" });
    });

    it("data em texto, em DD/MM/AAAA e no número de série do Excel", () => {
      expect(dataDaCelula("2026-09-15")).toBe("2026-09-15");
      expect(dataDaCelula("31/03/2025")).toBe("2025-03-31");
      expect(dataDaCelula("45658")).toBe("2025-01-01");
      expect(dataDaCelula("")).toBe("");
      expect(dataDaCelula("sem data")).toBe("");
    });
  });

  describe("vínculos da aba", () => {
    const { vinculos, ignoradas } = vinculosDaAba(
      abasDoXlsx(planilha).get(ABA) || [],
    );

    it("um vínculo por linha, com o cabeçalho achado pelo nome", () => {
      expect(vinculos).toEqual([
        {
          vinculo: "ab12cd34ef56",
          edital: EDITAL,
          linha: LINHA,
          admissao: "2025-05-12",
          desligamento: null,
        },
        {
          vinculo: "0011223344",
          edital: EDITAL,
          linha: null,
          admissao: "2025-01-01",
          desligamento: "2025-03-31",
        },
      ]);
      expect(ignoradas).toBe(1);
    });

    it("sem a coluna do token, recusa", () => {
      expect(() => vinculosDaAba([{ A: "Outra coisa" }])).toThrow(
        "Token de vínculo",
      );
    });

    it("junta as planilhas; o mesmo token com dados diferentes é erro", () => {
      expect(juntarVinculos([vinculos, [vinculos[0]]])).toHaveLength(2);
      expect(() =>
        juntarVinculos([
          vinculos,
          [{ ...vinculos[0], admissao: "2025-06-01" }],
        ]),
      ).toThrow("dados diferentes");
    });
  });
});

bloco("foco-e-borda-dos-campos", () => {
  /*
  Foco visível e borda de campo com contraste (regras de ouro 6, docs/biblioteca/design-e-tokens.md;
  seção 4, "Formulário").

  1. `--focus-ring` é uma COR (tokens.css), não uma sombra:
     `box-shadow: var(--focus-ring)` é declaração inválida e o navegador a
     descarta em silêncio. Seis regras faziam isso junto com `outline: none`;
     o anel que aparecia era o global de `app.css`, e não o que a regra dizia.
     Quem quiser anel próprio usa `outline: 2px solid var(--focus-ring)`.
  2. Campo (input, select, textarea) tem borda `--border-control` (3:1 sobre o
     cartão); `--border-subtle` (#e0e5ec, 1,3:1) some no branco. Achado na
     Convocação e na ficha de Entrevistas no pente fino de 10/11/2026.
*/

  const RAIZ = path.resolve(import.meta.dirname, "..");

  function cssDe(pasta: string): string[] {
    return fs
      .readdirSync(path.join(RAIZ, pasta), { withFileTypes: true })
      .flatMap((item) => {
        const relativo = `${pasta}/${item.name}`;
        if (item.isDirectory()) return cssDe(relativo);
        return item.name.endsWith(".css") ? [relativo] : [];
      });
  }

  interface Regra {
    arquivo: string;
    seletor: string;
    corpo: string;
  }

  function regras(arquivo: string): Regra[] {
    const texto = fs
      .readFileSync(path.join(RAIZ, arquivo), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, " ");
    return [...texto.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(
      ([, seletor = "", corpo = ""]) => ({
        arquivo,
        seletor: seletor.replace(/\s+/g, " ").trim(),
        corpo,
      }),
    );
  }

  /*
  Campo preenchido da matriz de notas das Entrevistas: a borda some de
  propósito e o fundo (`--surface-hover`) marca a célula.
*/
  const CAMPOS_SEM_BORDA_DE_PROPOSITO = new Set([
    "src/modulos/entrevistas/entrevistas.css .entrevistas-tela .entrevistas-matriz .entrevistas-celula.is-preenchida input.entrevistas-nota",
  ]);

  /* O último seletor simples da lista é um campo de texto ou de escolha? */
  function ehCampo(seletor: string): boolean {
    return seletor.split(",").some((parte) => {
      const ultimo =
        parte
          .trim()
          .split(/[\s>+~]+/)
          .pop() ?? "";
      if (/checkbox|radio|range|:disabled/.test(ultimo)) return false;
      return /^(input|select|textarea)\b|-select$/.test(ultimo);
    });
  }

  describe("foco e borda dos campos", () => {
    const todas = [...cssDe("src/modulos"), ...cssDe("src/ui")].flatMap(regras);

    it("não usa a cor do anel de foco como sombra", () => {
      const invalidas = [...todas, ...cssDe("src/styles").flatMap(regras)]
        .filter((r) =>
          /box-shadow:\s*var\(--focus-ring\)\s*[;}]?/.test(r.corpo),
        )
        .map((r) => `${r.arquivo} ${r.seletor}`);
      expect(invalidas).toEqual([]);
    });

    it("desenha a borda dos campos com --border-control", () => {
      const fracas = todas
        .filter(
          (r) =>
            ehCampo(r.seletor) &&
            /border(-color)?:[^;]*--border-subtle/.test(r.corpo) &&
            !CAMPOS_SEM_BORDA_DE_PROPOSITO.has(`${r.arquivo} ${r.seletor}`),
        )
        .map((r) => `${r.arquivo} ${r.seletor}`);
      expect(fracas).toEqual([]);
    });
  });
});

bloco("fundamento-da-eliminacao-no-banco", () => {
  /*
  Migration 20261110215930 (issue #593, já aplicada; o SQL em
  tests/fixtures/sql-do-banco/): o fundamento normativo das eliminações da
  Triagem é escolhido e conferido SÓ pelo gestor ou coordenador do edital, ou pelo
  administrador global; nada é presumido; a conferência é auditada e imutável; o
  comunicado (conferir_eliminados_pre_classificacao) leva o item só quando conferido; e
  nada da Triagem gravada muda. Postgres de verdade (PGlite), dados fictícios.
*/

  const LONGO = 120_000;
  const FONTE = "Edital nº 114/2026, texto publicado, conferido na íntegra";
  const JUSTIFICATIVA = "Retificação após conferir o texto publicado do edital";

  type Fundamento = {
    situacao: string;
    item_edital: string;
    versao_regra: number;
    fonte: string;
  } | null;
  type Conferencia = {
    ok: boolean;
    sem_mudanca: boolean;
    fundamento: Fundamento;
  };
  type Candidato = {
    codigo: string;
    situacao: string;
    motivo_codigo: string | null;
    fundamento: Fundamento;
  };
  type Quadro = {
    pode_conferir: boolean;
    regra: { versao: number; situacao: string; item_da_nota: string | null };
    motivos: {
      codigo: string;
      eliminados: number;
      item_na_regra: string | null;
      fundamento: Fundamento;
    }[];
    fora_da_regra: { codigo: string; eliminados: number }[];
    fora_do_lote_por_nota: number;
    historico: {
      motivo_codigo: string;
      item_edital: string;
      papel: string;
      por: string;
      justificativa: string | null;
    }[];
  };

  const conferir = (
    db: Banco,
    motivo: string,
    item: string,
    { versao = 1, fonte = FONTE, justificativa = null as string | null } = {},
  ) =>
    rpc<Conferencia>(
      db,
      `public.conferir_fundamento_da_eliminacao($1, $2, $3, $4, $5, $6)`,
      [EDITAL, motivo, versao, item, fonte, justificativa],
    );
  const quadro = (db: Banco) =>
    rpc<Quadro>(db, `public.obter_fundamentos_da_eliminacao($1)`, [EDITAL]);
  const comunicados = async (db: Banco) =>
    (
      await rpc<{ candidatos: Candidato[] }>(
        db,
        `public.conferir_eliminados_pre_classificacao($1, $2)`,
        [
          EDITAL,
          [
            "101|9001",
            "101|9002",
            "101|9003",
            "101|9004",
            "101|9005",
            "101|9006",
          ],
        ],
      )
    ).candidatos;
  const porCodigo = (lista: Candidato[], codigo: string) =>
    lista.find((c) => c.codigo === codigo);

  async function migrado(): Promise<Banco> {
    const db = await bancoDeHoje();
    await db.exec(MIGRATION);
    return db;
  }

  describe("fundamento da eliminação: quem confere", () => {
    let db: Banco;
    beforeAll(async () => {
      db = await migrado();
    }, LONGO);

    it("sem sessão, ninguém confere", async () => {
      await entrar(db, null);
      expect((await erroDe(conferir(db, "QUESTIONARIO", "6.4")))?.codigo).toBe(
        "42501",
      );
    });

    it.each([
      ["analista do edital", "analista"],
      [
        "coordenador só na equipe da avaliação (sem ser gestor)",
        "coordenadorDaEquipe",
      ],
      ["gestor que não vê o edital", "gestorDeOutraArea"],
      [
        "gestor sem nível de administrador na Avaliação documental",
        "gestorSemNivel",
      ],
    ] as const)("%s não confere (42501)", async (_, pessoa) => {
      await entrar(db, pessoa);
      const erro = await erroDe(conferir(db, "QUESTIONARIO", "6.4"));
      expect(erro?.codigo).toBe("42501");
      expect(erro?.mensagem).toMatch(/gestor ou o coordenador do edital/);
    });

    it.each([
      ["gestor do edital", "gestor", "QUESTIONARIO", "EDITAL_GESTOR"],
      ["coordenador do edital", "coordenador", "CANCELADO", "COORDENADOR"],
      ["administrador global", "admin", "REPROVADO_EMPREGARE", "ADMIN_GLOBAL"],
    ] as const)(
      "%s confere, e a auditoria guarda papel, responsável, regra e fonte",
      async (_, pessoa, motivo, papel) => {
        await entrar(db, pessoa);
        const r = await conferir(db, motivo, "6.4");
        expect(r.ok).toBe(true);
        expect(r.fundamento).toMatchObject({
          situacao: "CONFERIDO",
          item_edital: "6.4",
          versao_regra: 1,
          fonte: FONTE,
        });
        const linha = await db.query<Record<string, unknown>>(
          `select "TP_PAPEL", "CO_USUARIO"::text as usuario, "NU_VERSAO_REGRA", "DS_HASH_REGRA", "DS_FONTE",
              "DS_REGRA_MOTIVO" ->> 'codigo' as codigo, "DT_CONFERENCIA" is not null as quando
         from public."TH_FUNDAMENTO_ELIMINACAO" where "CO_MOTIVO_ELIMINACAO" = $1`,
          [motivo],
        );
        expect(linha.rows).toHaveLength(1);
        expect(linha.rows[0]).toMatchObject({
          TP_PAPEL: papel,
          NU_VERSAO_REGRA: 1,
          DS_HASH_REGRA: "1".padStart(64, "0"),
          DS_FONTE: FONTE,
          codigo: motivo,
          quando: true,
        });
      },
    );

    it("o quadro: analista não lê; coordenador da equipe lê sem poder conferir; gestor pode", async () => {
      await entrar(db, "analista");
      expect((await erroDe(quadro(db)))?.codigo).toBe("42501");
      await entrar(db, "coordenadorDaEquipe");
      expect((await quadro(db)).pode_conferir).toBe(false);
      await entrar(db, "gestor");
      const q = await quadro(db);
      expect(q.pode_conferir).toBe(true);
      expect(q.regra).toEqual({
        versao: 1,
        situacao: "CONFERIDA",
        item_da_nota: "8.2.6",
      });
      expect(q.motivos.map((m) => [m.codigo, m.eliminados])).toEqual([
        ["CANCELADO", 1],
        ["QUESTIONARIO", 1],
        ["REPROVADO_EMPREGARE", 1],
        ["TERMO", 0],
      ]);
      expect(q.motivos.find((m) => m.codigo === "TERMO")).toMatchObject({
        item_na_regra: "5.7.5",
        fundamento: null,
      });
      expect(q.fora_da_regra).toEqual([
        {
          codigo: "SAIU_DA_EMPREGARE",
          motivo: "Saiu do arquivo da Empregare",
          eliminados: 1,
        },
      ]);
      // Fora do lote pela nota não é eliminado nem recebe comunicado de eliminação.
      expect(q.fora_do_lote_por_nota).toBe(1);
      expect(q.historico.map((h) => h.papel).sort()).toEqual([
        "ADMIN_GLOBAL",
        "COORDENADOR",
        "EDITAL_GESTOR",
      ]);
      expect(q.historico[0]?.por).toMatch(/^Pessoa /);
    });
  });

  describe("fundamento da eliminação: o que se confere", () => {
    let db: Banco;
    beforeAll(async () => {
      db = await migrado();
      await entrar(db, "gestor");
    }, LONGO);

    it.each([
      [
        "versão da regra diferente da vigente",
        { motivo: "QUESTIONARIO", item: "6.4", versao: 2 },
        "40001",
        /mudou/,
      ],
      [
        "motivo fora da regra (SAIU_DA_EMPREGARE)",
        { motivo: "SAIU_DA_EMPREGARE", item: "6.4" },
        "22023",
        /não está na regra/,
      ],
      [
        "item fora do formato oficial",
        { motivo: "QUESTIONARIO", item: "item 6" },
        "22023",
        /item do edital/,
      ],
      [
        "fonte curta",
        { motivo: "QUESTIONARIO", item: "6.4", fonte: "edital" },
        "22023",
        /fonte/,
      ],
      [
        "item da nota mínima do lote (8.2.6) sem justificativa",
        { motivo: "QUESTIONARIO", item: "8.2.6" },
        "22023",
        /nota mínima do lote/,
      ],
    ] as const)("recusa %s", async (_, c, codigo, mensagem) => {
      const erro = await erroDe(
        conferir(db, c.motivo, c.item, {
          versao: "versao" in c ? c.versao : 1,
          fonte: "fonte" in c ? c.fonte : FONTE,
        }),
      );
      expect(erro?.codigo).toBe(codigo);
      expect(erro?.mensagem).toMatch(mensagem);
    });

    it("o item da nota só com justificativa expressa, registrada", async () => {
      const r = await conferir(db, "TERMO", "8.2.6", {
        justificativa:
          "O texto oficial agrupa o termo no subitem da nota mínima",
      });
      expect(r.fundamento?.item_edital).toBe("8.2.6");
    });

    it("retificar exige justificativa; a conferência anterior fica como estava", async () => {
      await conferir(db, "QUESTIONARIO", "6.4");
      expect((await conferir(db, "QUESTIONARIO", "6.4")).sem_mudanca).toBe(
        true,
      );
      const erro = await erroDe(conferir(db, "QUESTIONARIO", "6.5"));
      expect(erro?.mensagem).toMatch(/Para retificar, justifique/);
      const r = await conferir(db, "QUESTIONARIO", "6.5", {
        justificativa: JUSTIFICATIVA,
      });
      expect(r.fundamento?.item_edital).toBe("6.5");
      const linhas = await db.query<{
        item: string;
        justificativa: string | null;
      }>(
        `select "DS_ITEM_EDITAL" as item, "DS_JUSTIFICATIVA" as justificativa
         from public."TH_FUNDAMENTO_ELIMINACAO" where "CO_MOTIVO_ELIMINACAO" = 'QUESTIONARIO' order by "CO_HISTORICO"`,
      );
      expect(linhas.rows).toEqual([
        { item: "6.4", justificativa: null },
        { item: "6.5", justificativa: JUSTIFICATIVA },
      ]);
    });

    it("a conferência gravada não se altera nem se apaga", async () => {
      for (const sql of [
        `update public."TH_FUNDAMENTO_ELIMINACAO" set "DS_ITEM_EDITAL" = '1.1'`,
        `delete from public."TH_FUNDAMENTO_ELIMINACAO"`,
      ]) {
        const erro = await erroDe(db.query(sql));
        expect(erro?.codigo).toBe("42501");
      }
    });
  });

  describe("fundamento da eliminação: até o comunicado", () => {
    let db: Banco;
    let antes: string;
    beforeAll(async () => {
      db = await migrado();
      antes = await retratoDaTriagem(db);
      await entrar(db, "coordenador");
      await conferir(db, "QUESTIONARIO", "6.4");
    }, LONGO);

    it("só o motivo conferido leva fundamento; fora do lote pela nota e sem conferência, não", async () => {
      const lista = await comunicados(db);
      expect(porCodigo(lista, "9001")?.fundamento).toMatchObject({
        situacao: "CONFERIDO",
        item_edital: "6.4",
        versao_regra: 1,
      });
      expect(porCodigo(lista, "9002")?.fundamento).toBeNull(); // CANCELADO sem conferência
      expect(porCodigo(lista, "9004")).toMatchObject({
        situacao: "RANQUEADO",
        fundamento: null,
      });
      expect(porCodigo(lista, "9006")?.fundamento).toBeNull(); // fora da regra
      expect(await retratoDaTriagem(db)).toBe(antes);
    });

    it("regra nova com o mesmo motivo mantém o fundamento; motivo mudado pede reconferência", async () => {
      await novaVersaoDaRegra(db, 2, {
        ...REGRA,
        lote: { ...REGRA.lote, multiplo: 4 },
      });
      expect(
        porCodigo(await comunicados(db), "9001")?.fundamento?.item_edital,
      ).toBe("6.4");

      const mudada = structuredClone(REGRA);
      const questionario = mudada.requisitos.eliminacao_automatica.find(
        (e) => e.codigo === "QUESTIONARIO",
      );
      if (questionario) questionario.motivo = "Não concluiu o questionário";
      await novaVersaoDaRegra(db, 3, mudada);
      expect(porCodigo(await comunicados(db), "9001")?.fundamento).toBeNull();
      const q = await quadro(db);
      expect(
        q.motivos.find((m) => m.codigo === "QUESTIONARIO")?.fundamento
          ?.situacao,
      ).toBe("RECONFERIR");

      // Reconfere na versão 3: mesmo item, sem justificativa (não é retificação).
      expect(
        (await conferir(db, "QUESTIONARIO", "6.4", { versao: 3 })).fundamento
          ?.situacao,
      ).toBe("CONFERIDO");

      // Regra a conferir: ninguém confere e o comunicado não traz fundamento.
      await novaVersaoDaRegra(db, 4, mudada, "CONFERIR");
      expect(porCodigo(await comunicados(db), "9001")?.fundamento).toBeNull();
      expect(
        (await erroDe(conferir(db, "CANCELADO", "6.4", { versao: 4 })))
          ?.mensagem,
      ).toMatch(/Confira a regra da Triagem/);
      expect(await retratoDaTriagem(db)).toBe(antes);
    });
  });
});

bloco("lib/http-security-headers", () => {
  interface HeaderRule {
    source: string;
    headers?: { key: string; value: string }[];
  }

  interface VercelConfig {
    headers?: HeaderRule[];
  }

  function loadConfig(): VercelConfig {
    const configPath = resolve(process.cwd(), "vercel.json");
    return JSON.parse(readFileSync(configPath, "utf8"));
  }

  function headersForSource(config: VercelConfig, source: string) {
    const rule = config.headers?.find((item) => item.source === source);
    return new Map(
      (rule?.headers || []).map((header) => [header.key, header.value]),
    );
  }

  function effectiveHeaders(config: VercelConfig, pathname: string) {
    return new Map([
      ...headersForSource(config, "/(.*)"),
      ...headersForSource(config, pathname),
    ]);
  }

  describe("cabeçalhos HTTP de segurança", () => {
    it("mantém a linha de base institucional", () => {
      const config = loadConfig();
      const headers = headersForSource(config, "/(.*)");

      expect(headers.get("Strict-Transport-Security")).toMatch(
        /max-age=31536000/,
      );
      expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(headers.get("Referrer-Policy")).toBe(
        "strict-origin-when-cross-origin",
      );
      expect(headers.get("X-Permitted-Cross-Domain-Policies")).toBe("none");
      expect(headers.get("X-XSS-Protection")).toBe("0");
    });

    /*
    Proteção contra clickjacking (verificação de segurança de 21/10/2026): só
    a própria origem embute o MONITORA (o painel em iframe é da mesma origem).
    O X-Frame-Options e o frame-ancestors da CSP (aplicada desde 16/11/2026)
    dizem o mesmo; navegador antigo lê o primeiro.
  */
    it("não deixa outro site embutir o Yeendé em moldura", () => {
      const config = loadConfig();
      const headers = headersForSource(config, "/(.*)");

      expect(headers.get("X-Frame-Options")).toBe("SAMEORIGIN");
      expect(headers.get("Content-Security-Policy")).toContain(
        "frame-ancestors 'self'",
      );
      expect(
        effectiveHeaders(config, "/auth/callback").get("X-Frame-Options"),
      ).toBe("SAMEORIGIN");
    });

    /*
    Revisão de segurança de 16/11/2026: a CSP passou de Report-Only a
    aplicada. Em um mês de relatórios (TL_EVENTO_ACESSO,
    `csp_report_only_violation`) a produção não teve violação; a única, em
    localhost, era `fetch` de `blob:` — por isso `blob:` entra em connect-src
    e em frame-src (PDF gerado no navegador mostrado em quadro).
  */
    it("aplica a CSP e não a deixa só em relatório", () => {
      const config = loadConfig();
      const headers = headersForSource(config, "/(.*)");
      const csp = headers.get("Content-Security-Policy") || "";
      const diretiva = (nome: string) =>
        csp
          .split(";")
          .map((parte) => parte.trim())
          .find((parte) => parte.startsWith(`${nome} `)) || "";

      expect(headers.has("Content-Security-Policy-Report-Only")).toBe(false);
      expect(diretiva("object-src")).toBe("object-src 'none'");
      expect(diretiva("base-uri")).toBe("base-uri 'self'");
      expect(diretiva("form-action")).toBe("form-action 'self'");
      expect(diretiva("connect-src")).toContain("blob:");
      expect(diretiva("frame-src")).toContain("blob:");
      // Script só da própria origem, do Google Analytics e do cdnjs (Leaflet com SRI).
      expect(diretiva("script-src")).toBe(
        "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://cdnjs.cloudflare.com",
      );
      expect(diretiva("script-src")).not.toContain("unsafe-eval");
    });

    it("desabilita recursos de navegador não utilizados", () => {
      const config = loadConfig();
      const permissions =
        headersForSource(config, "/(.*)").get("Permissions-Policy") || "";

      for (const directive of [
        "camera=()",
        "microphone=()",
        "geolocation=()",
        "payment=()",
        "usb=()",
        "browsing-topics=()",
      ]) {
        expect(permissions).toContain(directive);
      }
    });

    it("impede cache do callback OAuth sem perder os cabeçalhos globais", () => {
      const config = loadConfig();
      const headers = effectiveHeaders(config, "/auth/callback");

      expect(headers.get("Cache-Control")).toContain("no-store");
      expect(headers.get("Pragma")).toBe("no-cache");
      expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(headers.get("Referrer-Policy")).toBe(
        "strict-origin-when-cross-origin",
      );
    });
  });

  it("guarda para sempre na Vercel só o que tem hash do Vite no nome", () => {
    /* Os de public/assets (logo, fundo, modelo da planilha) não têm hash e mudam. */
    const regra = loadConfig().headers?.find((r) =>
      r.source.startsWith("/assets/:arquivo("),
    );
    expect(
      new Map((regra?.headers ?? []).map((h) => [h.key, h.value])).get(
        "Cache-Control",
      ),
    ).toBe("public, max-age=31536000, immutable");
    const padrao = new RegExp(
      `^${regra?.source.slice("/assets/:arquivo(".length, -1) ?? "$^"}$`,
    );
    for (const arquivo of ["main-QJvlLklo.js", "jogo-da-aya-C0jxSvDl.css"])
      expect(padrao.test(arquivo), arquivo).toBe(true);
    for (const arquivo of [
      "agsus-logo.webp",
      "access-background-default.svg",
      "modelo-importacao-lista-aprovados.xlsx",
      "sem-hash.js",
    ])
      expect(padrao.test(arquivo), arquivo).toBe(false);
  });
});

bloco("links-da-biblioteca", () => {
  /*
  A biblioteca de documentação (docs/biblioteca/, índice no CLAUDE.md da raiz): todo
  [[link]] aponta para uma nota que existe e toda nota é ligada por outro arquivo.
  O script é scripts/checar-links-da-biblioteca.mjs (npm run check:docs).
*/

  const CABECALHO =
    "---\ntipo: guia\narea: front\natualizado: 2026-11-10\n---\n\n";

  function nota(corpo: string): string {
    return `${CABECALHO}${corpo}\n`;
  }

  describe("extrairLinks", () => {
    it("lê o nome do link, com texto alternativo ou seção", () => {
      expect(
        extrairLinks(
          "Ver [[testes]], [[banco-e-migrations|o banco]] e [[css#Onde colocar]].",
        ),
      ).toEqual(["testes", "banco-e-migrations", "css"]);
    });

    it("não conta link dentro de crase nem de bloco de código", () => {
      const texto = [
        "Cada `[[nome]]` é uma nota.",
        "```",
        "[[exemplo-em-bloco]]",
        "```",
        "Mas [[de-verdade]] conta.",
      ].join("\n");
      expect(extrairLinks(texto)).toEqual(["de-verdade"]);
    });
  });

  describe("lerCabecalho", () => {
    it("lê tipo, area e atualizado", () => {
      expect(lerCabecalho(nota("# Título"))).toEqual({
        tipo: "guia",
        area: "front",
        atualizado: "2026-11-10",
      });
    });

    it("devolve null sem cabeçalho", () => {
      expect(lerCabecalho("# Título\n")).toBeNull();
    });
  });

  describe("conferirBiblioteca", () => {
    const indice = new Map([["CLAUDE.md", "Índice: [[a]] e [[b]]."]]);

    it("passa quando todo link tem nota e toda nota é ligada", () => {
      const notas = new Map([
        ["a", nota("Ver [[b]].")],
        ["b", nota("Ver [[a]].")],
      ]);
      expect(conferirBiblioteca({ notas, fontes: indice })).toEqual([]);
    });

    it("acusa link quebrado, dizendo o arquivo e o destino", () => {
      const notas = new Map([
        ["a", nota("Ver [[nao-existe]].")],
        ["b", nota("")],
      ]);
      expect(conferirBiblioteca({ notas, fontes: indice })).toEqual([
        "docs/biblioteca/a.md: [[nao-existe]] não tem nota em docs/biblioteca/nao-existe.md",
      ]);
    });

    it("acusa link quebrado também num CLAUDE.md de pasta", () => {
      const notas = new Map([
        ["a", nota("")],
        ["b", nota("")],
      ]);
      const fontes = new Map([
        ...indice,
        ["src/lib/CLAUDE.md", "Ver [[logica-que-sumiu]]."],
      ]);
      expect(conferirBiblioteca({ notas, fontes })).toEqual([
        "src/lib/CLAUDE.md: [[logica-que-sumiu]] não tem nota em docs/biblioteca/logica-que-sumiu.md",
      ]);
    });

    it("acusa nota órfã; o link dela para ela mesma não conta", () => {
      const notas = new Map([
        ["a", nota("")],
        ["b", nota("")],
        ["solta", nota("Esta é [[solta]].")],
      ]);
      expect(conferirBiblioteca({ notas, fontes: indice })).toEqual([
        "docs/biblioteca/solta.md: nota órfã (nenhum CLAUDE.md nem outra nota liga para ela)",
      ]);
    });

    it("acusa nota com o nome de outro .md do vault", () => {
      const notas = new Map([
        ["a", nota("")],
        ["b", nota("")],
      ]);
      const outrosNomes = new Map([["b", "docs/b.md"]]);
      expect(
        conferirBiblioteca({ notas, fontes: indice, outrosNomes }),
      ).toEqual([
        "docs/biblioteca/b.md: mesmo nome de docs/b.md (o [[link]] fica ambíguo no Obsidian)",
      ]);
    });

    it("acusa cabeçalho ausente ou com valor fora da lista", () => {
      const notas = new Map([
        ["a", "# Sem cabeçalho\n"],
        ["b", "---\ntipo: rascunho\narea: front\natualizado: ontem\n---\n"],
      ]);
      expect(conferirBiblioteca({ notas, fontes: indice })).toEqual([
        "docs/biblioteca/a.md: sem cabeçalho YAML (tipo, area, atualizado)",
        'docs/biblioteca/b.md: tipo "rascunho" fora de regra, guia, modulo, decisao, referencia',
        'docs/biblioteca/b.md: atualizado "ontem" não é AAAA-MM-DD',
      ]);
    });
  });

  describe("a biblioteca deste repositório", () => {
    it("não tem link quebrado, nota órfã nem nome repetido", () => {
      const entrada = lerRepositorio(process.cwd());
      expect(entrada.notas.size).toBeGreaterThan(0);
      expect(entrada.fontes.has("CLAUDE.md")).toBe(true);
      expect(conferirBiblioteca(entrada)).toEqual([]);
    });
  });
});

bloco("molde-de-banco", () => {
  async function contagem(db: PGlite): Promise<number> {
    const { rows } = await db.query<{ n: number }>(
      "select count(*)::int as n from t",
    );
    return rows[0]?.n ?? -1;
  }

  function bancoComTabela() {
    return vi.fn(async () => {
      const db = await PGlite.create();
      await db.exec("create table t (x int)");
      return db;
    });
  }

  describe("moldeDeBanco", () => {
    it("monta o banco uma vez só", async () => {
      const montar = bancoComTabela();
      const banco = moldeDeBanco(montar);
      await banco();
      await banco();
      expect(montar).toHaveBeenCalledTimes(1);
    });

    it("cada chamada é um banco independente", async () => {
      const banco = moldeDeBanco(bancoComTabela());
      const a = await banco();
      const b = await banco();
      await a.exec("insert into t values (1)");
      expect(await contagem(a)).toBe(1);
      expect(await contagem(b)).toBe(0);
    });

    it("o molde não é alterado pelos clones", async () => {
      const banco = moldeDeBanco(bancoComTabela());
      const a = await banco();
      await a.exec("insert into t values (1)");
      expect(await contagem(await banco())).toBe(0);
    });
  });
});

bloco("paleta-do-rio", () => {
  /*
  A PALETA DO RIO (a arte da tela de acesso), de apoio às cores do manual.

  Floresta, folha, rio, terracota e ocre pintam texto e ícone: nos selos, no
  tile dos indicadores e no título da área. Cada uma, sobre o próprio
  `-suave` e sobre o card, passa de 4,5:1 nos dois temas (regra de ouro 6,
  docs/biblioteca/design-e-tokens.md). O cálculo é sobre os valores de
  `tokens.css`, não sobre uma cópia: mudar um hex lá refaz a conta aqui.
*/

  const RAIZ = path.resolve(import.meta.dirname, "..");
  const tokens = fs.readFileSync(
    path.join(RAIZ, "src/styles/tokens.css"),
    "utf8",
  );
  const ui = fs.readFileSync(path.join(RAIZ, "src/ui/ui.css"), "utf8");
  const app = fs.readFileSync(path.join(RAIZ, "src/styles/app.css"), "utf8");

  /* As declarações `--nome: valor;` de um bloco (o primeiro que abre com `inicio`). */
  function bloco(inicio: string): Map<string, string> {
    const comeco = tokens.indexOf(inicio);
    expect(comeco, inicio).toBeGreaterThan(-1);
    const corpo = tokens.slice(comeco, tokens.indexOf("\n}", comeco));
    const pares = new Map<string, string>();
    for (const [, nome = "", valor = ""] of corpo.matchAll(
      /(--[\w-]+):\s*([^;]+);/g,
    ))
      pares.set(nome, valor.trim());
    return pares;
  }

  const claro = bloco(":root {");
  const escuro = bloco('html[data-theme="dark"] {');

  /* O hex de um token no tema, seguindo `var(--outro)` (no escuro, cai no claro). */
  function hex(nome: string, tema: Map<string, string>): string {
    const valor = tema.get(nome) ?? claro.get(nome) ?? "";
    expect(valor, nome).not.toBe("");
    const apelido = /^var\((--[\w-]+)\)$/.exec(valor)?.[1];
    if (apelido) return hex(apelido, tema);
    expect(valor, nome).toMatch(/^#[0-9a-f]{6}$/i);
    return valor;
  }

  function luminancia(cor: string): number {
    const canal = (i: number) => {
      const c = Number.parseInt(cor.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * canal(1) + 0.7152 * canal(3) + 0.0722 * canal(5);
  }

  function contraste(a: string, b: string): number {
    const [la, lb] = [luminancia(a), luminancia(b)];
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }

  const CORES = ["floresta", "folha", "rio", "terracota", "ocre"];

  describe("paleta do rio: contraste", () => {
    for (const [nomeDoTema, tema, card] of [
      ["claro", claro, "#ffffff"],
      ["escuro", escuro, hex("--color-bg-canvas", escuro)],
    ] as const) {
      for (const cor of CORES) {
        it(`${cor} no tema ${nomeDoTema}: texto sobre o suave e sobre o card`, () => {
          const texto = hex(`--paleta-${cor}`, tema);
          expect(
            contraste(texto, hex(`--paleta-${cor}-suave`, tema)),
          ).toBeGreaterThanOrEqual(4.5);
          expect(contraste(texto, card)).toBeGreaterThanOrEqual(4.5);
        });
      }
    }

    it("os tons claros servem à barra lateral escura (a padrão do manual)", () => {
      const barra = hex("--color-blue-950", claro);
      for (const cor of ["floresta", "ocre", "terracota"]) {
        expect(
          contraste(hex(`--paleta-${cor}-claro`, claro), barra),
        ).toBeGreaterThanOrEqual(3);
      }
    });
  });

  describe("paleta do rio: onde entra", () => {
    it("cada área tem a sua cor", () => {
      expect(tokens).toMatch(
        /html\[data-area="saude-indigena"\] \{\s*--cor-da-area: var\(--paleta-floresta\)/,
      );
      expect(tokens).toMatch(
        /html\[data-area="sede"\] \{\s*--cor-da-area: var\(--paleta-ocre\)/,
      );
      expect(tokens).toMatch(
        /html\[data-area="projetos"\] \{\s*--cor-da-area: var\(--paleta-terracota\)/,
      );
    });

    it("a bolinha do seletor de área usa os tons vivos da paleta", () => {
      const barra = fs.readFileSync(
        path.join(RAIZ, "src/styles/barra-lateral.css"),
        "utf8",
      );
      for (const [area, cor] of [
        ["saude-indigena", "floresta-claro"],
        ["sede", "ocre-vivo"],
        ["projetos", "terracota-claro"],
      ]) {
        expect(barra).toContain(
          `[data-cor-da-area="${area}"] {
  --cor-da-area: var(--paleta-${cor});`,
        );
      }
    });

    it("o título da página segue a área, com o padrão de antes fora dela", () => {
      // O título da casca é do cabeçalho (src/app/casca/topo.css), sem !important.
      const topo = readFileSync("src/app/casca/topo.css", "utf8");
      expect(topo).toContain("color: var(--cor-da-area, var(--text-primary));");
      expect(topo).toContain(
        "color: var(--cor-da-area, var(--color-text-brand));",
      );
    });

    it("selos e indicadores usam a paleta, não o estado genérico", () => {
      for (const [tom, cor] of [
        ["sucesso", "folha"],
        ["perigo", "terracota"],
        ["alerta", "ocre"],
        ["info", "rio"],
      ]) {
        expect(ui).toContain(
          `.ui-selo[data-tom="${tom}"] {\n  background: var(--paleta-${cor}-suave);\n  color: var(--paleta-${cor});`,
        );
      }
      expect(ui).toContain(
        '.ui-kpi[data-tom="destaque"] {\n  --kpi-cor: var(--paleta-floresta);',
      );
      expect(ui).toContain("box-shadow: inset 0 3px 0 var(--kpi-cor);");
    });

    it("o ocre vivo é só preenchimento: nunca vira texto", () => {
      const usos = [ui, app].flatMap((css) =>
        [...css.matchAll(/^\s*color:[^;]*--paleta-ocre-vivo/gm)].map(
          (m) => m[0],
        ),
      );
      expect(usos).toEqual([]);
    });
  });
});

bloco("scripts/check-lib-sem-arquivo-solto", () => {
  /*
  src/lib/ é organizada por assunto (docs/biblioteca/mapa-do-repositorio.md):
  arquivo de lógica vai para a pasta do assunto, nunca solto na raiz, e
  nenhuma pasta passa de 30 arquivos diretos (passou, ganha subpasta).
*/

  const pasta = (caminho: string, quantos: number) =>
    Array.from({ length: quantos }, (_, i) => `${caminho}/arquivo-${i}.ts`);

  describe("conferirLib", () => {
    it("na raiz só podem ficar o CLAUDE.md e o contrato de RPC", () => {
      expect(SOLTOS_PERMITIDOS).toEqual(["CLAUDE.md", "rpc-contrato.ts"]);
      expect(LIMITE_POR_PASTA).toBe(30);
    });

    it("aceita a raiz com os permitidos e arquivos dentro de pastas", () => {
      expect(
        conferirLib([
          "src/lib/CLAUDE.md",
          "src/lib/rpc-contrato.ts",
          "src/lib/aya/busca-da-aya.ts",
        ]),
      ).toEqual([]);
    });

    it("acusa arquivo solto na raiz", () => {
      expect(
        conferirLib(["src/lib/rpc-contrato.ts", "src/lib/formatters.ts"]),
      ).toEqual([
        "src/lib/formatters.ts está solto em src/lib/: coloque na pasta do assunto",
      ]);
    });

    it("acusa pasta com mais de 30 arquivos diretos", () => {
      const problemas = conferirLib(pasta("src/lib/aya", 31));
      expect(problemas).toHaveLength(1);
      expect(problemas[0]).toContain("src/lib/aya/");
      expect(problemas[0]).toContain("31");
    });

    it("conta só os arquivos diretos: subpasta não soma na pasta de cima", () => {
      expect(
        conferirLib([
          ...pasta("src/lib/aya", 30),
          ...pasta("src/lib/aya/tours", 5),
        ]),
      ).toEqual([]);
    });

    it("pasta que já passava do limite antes da organização só pode encolher", () => {
      const [registrada = "", tamanho = 0] =
        Object.entries(ACIMA_DO_LIMITE)[0] ?? [];
      expect(registrada).toBe("src/lib/avaliacao-documental/");
      expect(tamanho).toBeGreaterThan(LIMITE_POR_PASTA);
      expect(conferirLib(pasta(registrada.slice(0, -1), tamanho))).toEqual([]);
      expect(conferirLib(pasta(registrada.slice(0, -1), tamanho - 1))).toEqual(
        [],
      );
      const cresceu = conferirLib(pasta(registrada.slice(0, -1), tamanho + 1));
      expect(cresceu).toHaveLength(1);
      expect(cresceu[0]).toContain(`${tamanho + 1}`);
    });

    /*
    O check:architecture não roda no CI; esta suíte roda. Assim um PR com
    arquivo solto em src/lib/ quebra no CI, não só quando alguém lembra de
    rodar a checagem à mão.
  */
    it("o repositório de verdade: nada solto em src/lib/ e nenhuma pasta acima do limite", () => {
      const arquivos = execFileSync("git", ["ls-files", "-z", "src/lib"], {
        encoding: "utf8",
      })
        .split("\0")
        .filter(Boolean);
      expect(arquivos.length).toBeGreaterThan(0);
      expect(conferirLib(arquivos)).toEqual([]);
    });

    it("ignora o que não está em src/lib/", () => {
      expect(
        conferirLib(["src/modulos/solto.ts", "tests/solto.test.ts"]),
      ).toEqual([]);
    });
  });
});

bloco("tipografia-das-telas", () => {
  /*
  Tipografia das telas React (regras de ouro 7, docs/biblioteca/design-e-tokens.md; Design System AgSUS
  4.1 e 4.3): pesos só até 600, nada abaixo de 12px e sentence case — sem
  `text-transform: uppercase` em rótulos, títulos e botões.

  Por que existe: o pente fino de 10/11/2026 achou rótulos de 9 e 10px na
  Convocação, pesos 700–900 em Conferências, AYA e no seletor múltiplo, e
  sobretítulos em caixa alta na Avaliação documental, Configurações, Mapa da
  Saúde Indígena e no modal institucional — além do título dos grupos da
  barra lateral, que o Design System pede em sentence case.

  Vale para o CSS de `src/modulos/` e `src/ui/`, para o CSS dos componentes
  React que ainda mora em `src/styles/` e para o CSS da casca, que pinta todas
  as telas: cabeçalho, entrada, carregamento, rótulos, chips e cabeçalhos de
  tabela (`app.css`, `platform-shell.css`, `loading-experience.css`,
  `nielsen-shell-ux.css`, `comemoracao.css`). Na segunda passada do pente fino
  (10/11/2026) esses arquivos ainda tinham pesos de 700 a 1000, textos de 8 a
  11px e caixa alta no perfil do cabeçalho, nos rótulos e nas tabelas; e o
  negrito (`<b>`/`<strong>`) herdava `bolder`, que sobe 600 para 900.
*/

  const RAIZ = path.resolve(import.meta.dirname, "..");
  const PASTAS = ["src/modulos", "src/ui"];
  const ARQUIVOS_DE_COMPONENTES = [
    "src/styles/app.css",
    "src/styles/barra-lateral.css",
    "src/styles/comemoracao.css",
    "src/styles/indigenous-territories-layer.css",
    "src/styles/loading-experience.css",
    "src/styles/mobile-table-cards.css",
    "src/styles/multi-select-busca.css",
    "src/styles/nielsen-shell-ux.css",
    "src/styles/platform-shell.css",
    "src/styles/saude-das-cargas.css",
  ];

  /*
  Exceções, por "arquivo seletor": o tamanho é de um ícone (não de texto) ou
  o texto é uma sigla digitada. Rótulo de mapa não é exceção: o de 11px do
  "Mapa DSEIs" e o das Terras Indígenas subiram para 12px (11/11/2026).
*/
  const EXCECOES = new Set([
    // A sigla da cota digitada no campo (PCD, PPI), não um rótulo.
    "src/modulos/aprovados/convocacao.css .convocacao-categoria-sigla",
    // Ícone de "conferido" num círculo de 20px.
    "src/modulos/entrevistas/entrevistas.css .entrevistas-aba-da-ficha-check",
    // Seta do botão do seletor múltiplo (ícone).
    "src/styles/multi-select-busca.css .multi-select-trigger .fa-chevron-down",
  ]);

  function cssDe(pasta: string): string[] {
    return fs
      .readdirSync(path.join(RAIZ, pasta), { withFileTypes: true })
      .flatMap((item) => {
        const relativo = `${pasta}/${item.name}`;
        if (item.isDirectory()) return cssDe(relativo);
        return item.name.endsWith(".css") ? [relativo] : [];
      });
  }

  interface Regra {
    arquivo: string;
    seletor: string;
    corpo: string;
  }

  function regras(arquivo: string): Regra[] {
    const texto = fs
      .readFileSync(path.join(RAIZ, arquivo), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, " ");
    const achadas: Regra[] = [];
    for (const [, seletor = "", corpo = ""] of texto.matchAll(
      /([^{}]+)\{([^{}]*)\}/g,
    )) {
      achadas.push({
        arquivo,
        seletor: seletor.replace(/\s+/g, " ").trim(),
        corpo,
      });
    }
    return achadas;
  }

  const TODAS = [...PASTAS.flatMap((p) => cssDe(p)), ...ARQUIVOS_DE_COMPONENTES]
    .flatMap(regras)
    .filter((r) => !EXCECOES.has(`${r.arquivo} ${r.seletor}`));

  function ondeAparece(teste: (corpo: string) => boolean): string[] {
    return TODAS.filter((r) => teste(r.corpo)).map(
      (r) => `${r.arquivo} ${r.seletor}`,
    );
  }

  describe("tipografia das telas", () => {
    it("dá ao negrito um peso fixo, sem o `bolder` do navegador", () => {
      const base = regras("src/styles/app.css").find((r) =>
        /^b, ?strong$/.test(r.seletor),
      );
      expect(base?.corpo).toMatch(/font-weight:\s*600/);
    });

    it("não usa peso acima de 600", () => {
      expect(
        ondeAparece((c) => /font-weight:\s*(bold|bolder|[7-9]\d\d)\b/.test(c)),
      ).toEqual([]);
    });

    it("não usa texto abaixo de 12px", () => {
      expect(
        ondeAparece((c) => {
          const px = /font-size:\s*(\d+(?:\.\d+)?)px/.exec(c);
          if (px && Number(px[1]) < 12) return true;
          const rem = /font-size:\s*(\d*\.?\d+)rem/.exec(c);
          return Boolean(rem && Number(rem[1]) < 0.75);
        }),
      ).toEqual([]);
    });

    it("escreve rótulos e títulos em sentence case, sem caixa alta", () => {
      expect(ondeAparece((c) => /text-transform:\s*uppercase/.test(c))).toEqual(
        [],
      );
    });
  });
});

bloco("tokens-do-acabamento", () => {
  describe("tokens usados pelo acabamento", () => {
    const nomes = [
      "--z-dropdown",
      "--z-modal",
      "--z-tooltip",
      ...["sm", "md", "lg", "xl", "full"].map((t) => `--radius-${t}`),
      ...["sm", "md", "lg"].map((t) => `--shadow-${t}`),
      ...["fast", "base", "slow"].map((t) => `--duration-${t}`),
      ...["standard", "exit"].map((t) => `--ease-${t}`),
    ];

    it.each(nomes)("%s está definido uma vez só no :root", (nome) => {
      const vezes = definicoes.filter(([n]) => n === nome).length;
      expect(vezes).toBe(1);
    });
  });

  describe("ordem das camadas", () => {
    it("cresce estritamente de sticky até tooltip", () => {
      const ordem = [
        "--z-sticky",
        "--z-header",
        "--z-sidebar",
        "--z-popover",
        "--z-overlay",
        "--z-loader",
        "--z-toast",
        "--z-tooltip",
      ];
      const numeros = ordem.map((n) => resolver(valorDe(n)));
      for (let i = 1; i < numeros.length; i += 1) {
        expect(
          numeros[i],
          `${ordem[i]} acima de ${ordem[i - 1]}`,
        ).toBeGreaterThan(numeros[i - 1] as number);
      }
    });

    it("dropdown vale o popover e modal vale o overlay", () => {
      expect(resolver(valorDe("--z-dropdown"))).toBe(
        resolver(valorDe("--z-popover")),
      );
      expect(resolver(valorDe("--z-modal"))).toBe(
        resolver(valorDe("--z-overlay")),
      );
    });
  });
});

bloco("registro-de-erros-no-banco", () => {
  /*
    A migration 20261123150000 (registro dos erros do navegador, aplicada em
    23/11/2026: o arquivo, do jeito que entrou no banco, está em
    tests/fixtures/sql-do-banco/; o rollback e o ensaio saíram com ela) num
    Postgres de verdade (PGlite).
    Imitações: os papéis, a sessão (auth.uid() lê teste.uid ou, como o
    Supabase, request.jwt.claims), o administrador global
    (FC_ADMIN_GLOBAL_ATIVO lê teste.admin) e as áreas. Dados fictícios.
  */
  const ler = (caminho: string) =>
    readFileSync(caminho, "utf8").replace(/\r\n/g, "\n");
  const NOME = "20261123150000_registro_de_erros_da_aplicacao.sql";
  const MIGRATION = ler(`tests/fixtures/sql-do-banco/${NOME}`);

  const PESSOA = "11111111-1111-4111-8111-111111111111";
  const ADMIN = "22222222-2222-4222-8222-222222222222";

  const INFRAESTRUTURA = `
create role anon;
create role authenticated;
create role service_role;
create schema private;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('teste.uid', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
$$;
create function private."FC_ADMIN_GLOBAL_ATIVO"(p_usuario uuid) returns boolean
language sql stable as $$
  select p_usuario is not null and p_usuario::text = coalesce(current_setting('teste.admin', true), '')
$$;
create table public."TB_AREA" ("CO_AREA" text primary key);
insert into public."TB_AREA" values ('saude-indigena'), ('sede'), ('projetos');
`;

  const bancoAntes = moldeDeBanco(async () => {
    const db = await PGlite.create();
    await db.exec(INFRAESTRUTURA);
    return db;
  });
  const bancoMigrado = moldeDeBanco(async () => {
    const db = await PGlite.create();
    await db.exec(INFRAESTRUTURA);
    await db.exec(MIGRATION);
    return db;
  });

  async function como(db: PGlite, uid: string | null, admin = "") {
    await db.query(
      `select set_config('teste.uid', $1, false), set_config('teste.admin', $2, false)`,
      [uid ?? "", admin],
    );
  }

  type Resposta = {
    registrado: boolean;
    motivo?: string;
    referencia?: string;
  };
  type Pedido = {
    referencia?: string;
    tipo?: string;
    mensagem?: string;
    rota?: string | null;
    contexto?: unknown;
    versao?: string | null;
    area?: string | null;
    status?: number | null;
  };
  async function registrar(db: PGlite, p: Pedido = {}): Promise<Resposta> {
    const { rows } = await db.query<{ r: Resposta }>(
      `select public.registrar_erro_da_aplicacao($1, $2, $3, $4, $5::jsonb, $6, $7, $8) as r`,
      [
        p.referencia ?? "3f2a9c1b-0000-4000-8000-000000000001",
        p.tipo ?? "CLIENTE",
        p.mensagem ?? "Cannot read properties of undefined",
        p.rota === undefined ? "/sede/editais" : p.rota,
        JSON.stringify(p.contexto ?? {}),
        p.versao === undefined ? "abc123" : p.versao,
        p.area === undefined ? "sede" : p.area,
        p.status === undefined ? null : p.status,
      ],
    );
    const r = rows[0]?.r;
    if (!r) throw new Error("sem resposta");
    return r;
  }
  async function codigoDoErro(promessa: Promise<unknown>): Promise<string> {
    try {
      await promessa;
    } catch (erro) {
      return String((erro as { code?: unknown }).code ?? "");
    }
    return "sem erro";
  }
  const linhas = async (db: PGlite) =>
    (
      await db.query<Record<string, unknown>>(
        `select "CO_REFERENCIA", "TP_ERRO", "DS_MENSAGEM", "DS_ROTA", "DS_CONTEXTO",
                "CO_VERSAO_BUILD", "CO_AREA", "NU_STATUS_HTTP", "CO_USUARIO"
           from public."TL_ERRO_APLICACAO" order by "DT_REGISTRO", "CO_REFERENCIA"`,
      )
    ).rows;

  beforeAll(() => Promise.all([bancoAntes(), bancoMigrado()]), 60_000);

  describe("a limpeza do banco é a do navegador", () => {
    const CASOS: Array<[string, number]> = [
      ["Falhou para maria.souza@exemplo.org.br agora", 500],
      ["CPF 123.456.789-09 e 12345678909 na mensagem", 500],
      ["Authorization: Bearer abc.DEF-123_x~y+z/w= ok", 500],
      ["bearer   tok", 500],
      ["token eyJhbGciOi.eyJzdWIiOiIx.c2lnbmF0dXJh fim", 500],
      ["ligue (61) 99999-1234 ou 61 3333-4444", 500],
      ["edital 01/2026 cargo 1234 código 98765", 500],
      ["linha\u0001com\u0007controle\nE quebra de linha", 500],
      ["   espaços nas pontas   ", 500],
      ["id a0000000-0000-0000-0000-0000000000a1", 500],
      ["ação com acentuação e emoji 🙂 no meio do texto", 20],
      ["x".repeat(600), 500],
    ];

    it("cada caso sai igual no SQL e no TypeScript", async () => {
      const db = await bancoMigrado();
      for (const [texto, limite] of CASOS) {
        const { rows } = await db.query<{ t: string }>(
          `select private."FC_LIMPAR_TEXTO_ERRO"($1, $2) as t`,
          [texto, limite],
        );
        expect(rows[0]?.t, texto).toBe(limparTextoDoErro(texto, limite));
      }
    });

    it("não sobra e-mail, CPF, telefone, token nem número longo", async () => {
      const db = await bancoMigrado();
      const { rows } = await db.query<{ t: string }>(
        `select private."FC_LIMPAR_TEXTO_ERRO"($1, 500) as t`,
        [
          "pessoa@exemplo.org 123.456.789-09 (61) 99999-1234 Bearer segredo eyJa.eyJb 1234567",
        ],
      );
      expect(rows[0]?.t).toBe(
        "[e-mail] [número] [número] Bearer [token] [token] [número]",
      );
    });
  });

  describe("registrar_erro_da_aplicacao", () => {
    it("grava limpo: mensagem, rota sem consulta, contexto filtrado; o id, nunca o e-mail", async () => {
      const db = await bancoMigrado();
      await como(db, PESSOA);
      const r = await registrar(db, {
        referencia: "3F2A9C1B-AAAA-4000-8000-000000000001",
        tipo: "banco",
        mensagem: "Erro de maria@exemplo.org com CPF 123.456.789-09",
        rota: "/sede/aprovados?busca=Maria+Souza#linha-3",
        contexto: {
          origem: "promessa",
          linha: 12,
          online: true,
          pilha: "at f (Bearer abc.def) 98765",
          cpf: 12345678909,
          "Chave-Ruim": "x",
          objeto: { a: 1 },
        },
        status: 503,
      });
      expect(r).toEqual({
        registrado: true,
        referencia: "3f2a9c1b-aaaa-4000-8000-000000000001",
      });
      expect(await linhas(db)).toEqual([
        {
          CO_REFERENCIA: "3f2a9c1b-aaaa-4000-8000-000000000001",
          TP_ERRO: "BANCO",
          DS_MENSAGEM: "Erro de [e-mail] com CPF [número]",
          DS_ROTA: "/sede/aprovados",
          DS_CONTEXTO: {
            origem: "promessa",
            linha: 12,
            online: true,
            pilha: "at f (Bearer [token]) [número]",
          },
          CO_VERSAO_BUILD: "abc123",
          CO_AREA: "sede",
          NU_STATUS_HTTP: 503,
          CO_USUARIO: PESSOA,
        },
      ]);
    });

    it("tipo, versão, área e status fora do domínio viram DESCONHECIDO ou nulo; tamanhos cortados", async () => {
      const db = await bancoMigrado();
      await como(db, PESSOA);
      await registrar(db, {
        tipo: "OUTRO",
        mensagem: "m".repeat(900),
        rota: `/${"r".repeat(400)}`,
        versao: "versão com espaço",
        area: "inexistente",
        status: 42,
      });
      const [linha] = await linhas(db);
      expect(linha?.TP_ERRO).toBe("DESCONHECIDO");
      expect(String(linha?.DS_MENSAGEM)).toHaveLength(500);
      expect(String(linha?.DS_ROTA)).toHaveLength(200);
      expect(linha?.CO_VERSAO_BUILD).toBeNull();
      expect(linha?.CO_AREA).toBeNull();
      expect(linha?.NU_STATUS_HTTP).toBeNull();
    });

    it("sem sessão recusa (28000); referência fora do padrão recusa (22023)", async () => {
      const db = await bancoMigrado();
      await como(db, null);
      expect(await codigoDoErro(registrar(db))).toBe("28000");
      await como(db, PESSOA);
      expect(
        await codigoDoErro(registrar(db, { referencia: "<script>" })),
      ).toBe("22023");
      expect(await linhas(db)).toEqual([]);
    });

    it("o mesmo erro da mesma pessoa em 30 s não grava de novo e devolve a referência do primeiro", async () => {
      const db = await bancoMigrado();
      await como(db, PESSOA);
      await registrar(db, { referencia: "aaaaaaaa-0001" });
      expect(await registrar(db, { referencia: "aaaaaaaa-0002" })).toEqual({
        registrado: false,
        motivo: "repetido",
        referencia: "aaaaaaaa-0001",
      });
      // Outra mensagem, ou outra pessoa, grava.
      expect(
        (
          await registrar(db, {
            referencia: "aaaaaaaa-0003",
            mensagem: "outro",
          })
        ).registrado,
      ).toBe(true);
      await como(db, ADMIN);
      expect(
        (await registrar(db, { referencia: "aaaaaaaa-0004" })).registrado,
      ).toBe(true);
      expect(await linhas(db)).toHaveLength(3);
    });

    it("passa a ignorar depois de 30 registros da pessoa no último minuto, sem erro", async () => {
      const db = await bancoMigrado();
      await como(db, PESSOA);
      for (let i = 0; i < 30; i += 1)
        expect(
          (
            await registrar(db, {
              referencia: `bbbbbbbb-${String(i).padStart(4, "0")}`,
              mensagem: `erro ${String.fromCharCode(97 + (i % 26))}${i}`,
            })
          ).registrado,
        ).toBe(true);
      expect(
        await registrar(db, {
          referencia: "bbbbbbbb-9999",
          mensagem: "mais um",
        }),
      ).toEqual({ registrado: false, motivo: "limite" });
      // A conta é por pessoa.
      await como(db, ADMIN);
      expect(
        (
          await registrar(db, {
            referencia: "bbbbbbbb-8888",
            mensagem: "mais um",
          })
        ).registrado,
      ).toBe(true);
      // Passado o minuto, volta a gravar.
      await db.query(
        `update public."TL_ERRO_APLICACAO" set "DT_REGISTRO" = now() - interval '2 minutes'`,
      );
      await como(db, PESSOA);
      expect(
        (
          await registrar(db, {
            referencia: "bbbbbbbb-7777",
            mensagem: "mais um",
          })
        ).registrado,
      ).toBe(true);
    });

    it("apaga aos poucos o que passou de 180 dias", async () => {
      const db = await bancoMigrado();
      await db.query(
        `insert into public."TL_ERRO_APLICACAO" ("CO_REFERENCIA", "TP_ERRO", "DS_MENSAGEM", "CO_USUARIO", "DT_REGISTRO")
         select 'velho-' || lpad(g::text, 4, '0'), 'CLIENTE', 'antigo', $1, now() - interval '200 days'
           from generate_series(1, 60) g`,
        [PESSOA],
      );
      await como(db, PESSOA);
      await registrar(db, { referencia: "cccccccc-0001" });
      const contar = async () =>
        (
          await db.query<{ n: number }>(
            `select count(*)::int as n from public."TL_ERRO_APLICACAO" where "DS_MENSAGEM" = 'antigo'`,
          )
        ).rows[0]?.n;
      expect(await contar()).toBe(10);
      await registrar(db, { referencia: "cccccccc-0002", mensagem: "outro" });
      expect(await contar()).toBe(0);
    });
  });

  describe("ninguém lê direto; a leitura é só do administrador global", () => {
    it("RLS ligada e authenticated/anon sem privilégio na tabela", async () => {
      const db = await bancoMigrado();
      const { rows } = await db.query<{
        rls: boolean;
        anon: boolean;
        autenticado: boolean;
      }>(
        `select c.relrowsecurity as rls,
                has_table_privilege('anon', c.oid, 'select,insert,update,delete') as anon,
                has_table_privilege('authenticated', c.oid, 'select,insert,update,delete') as autenticado
           from pg_class c where c.oid = 'public."TL_ERRO_APLICACAO"'::regclass`,
      );
      expect(rows[0]).toEqual({ rls: true, anon: false, autenticado: false });
      await db.exec(`grant usage on schema public to authenticated`);
      await db.exec(`set role authenticated`);
      expect(
        await codigoDoErro(
          db.query(`select * from public."TL_ERRO_APLICACAO"`),
        ),
      ).toBe("42501");
      await db.exec(`reset role`);
    });

    it("quem não é administrador global recebe 42501; o administrador lê e acha pelo começo da referência", async () => {
      const db = await bancoMigrado();
      await como(db, PESSOA);
      await registrar(db, {
        referencia: "3f2a9c1b-0000-4000-8000-00000000000a",
      });
      await registrar(db, {
        referencia: "77777777-0000-4000-8000-00000000000b",
        tipo: "REDE",
        mensagem: "Failed to fetch",
      });
      expect(
        await codigoDoErro(
          db.query(`select public.listar_erros_da_aplicacao()`),
        ),
      ).toBe("42501");
      await como(db, null);
      expect(
        await codigoDoErro(
          db.query(`select public.listar_erros_da_aplicacao()`),
        ),
      ).toBe("28000");

      await como(db, ADMIN, ADMIN);
      type Item = { referencia: string; tipo: string; usuario: string };
      const listar = async (referencia: string | null, tipo: string | null) =>
        (
          await db.query<{ r: Item[] }>(
            `select public.listar_erros_da_aplicacao($1, $2) as r`,
            [referencia, tipo],
          )
        ).rows[0]?.r ?? [];
      expect(await listar(null, null)).toHaveLength(2);
      const achados = await listar("3F2A9C1B", null);
      expect(achados.map((i) => i.referencia)).toEqual([
        "3f2a9c1b-0000-4000-8000-00000000000a",
      ]);
      expect(achados[0]?.usuario).toBe(PESSOA);
      expect(JSON.stringify(achados)).not.toMatch(/@/);
      expect((await listar(null, "rede")).map((i) => i.tipo)).toEqual(["REDE"]);
      expect(
        await codigoDoErro(
          db.query(`select public.listar_erros_da_aplicacao('3f2a%')`),
        ),
      ).toBe("22023");
    });
  });
});

bloco("pedido-de-mais-acesso-no-banco", () => {
  /*
    A migration 20261124210000 (aplicada em 24/11/2026) amplia o pedido de acesso para quem
    já tem conta: módulo com nível, outra área ou outro grupo. Num Postgres de
    verdade (PGlite), com as tabelas, as RPCs e as funções de permissão do
    retrato (tests/apoio/banco-do-pedido-de-acesso.ts). Confere o pedido, quem
    aprova o quê (admin, coordenador e teto), o que a aprovação concede e
    registra e o caminho de entrada que não muda. O rollback e o ensaio saíram
    com a aplicação; o banco de antes vem dos trechos congelados do retrato.
  */
  const entrar = entrarNoPedido;
  const rpc = rpcDoPedido;
  const erroDe = erroDoPedido;
  type Pedido = {
    id: string;
    status: string;
    tipo: string;
    recurso: string | null;
    nivel: string | null;
    area: string | null;
    grupo_solicitado: string | null;
    observacao_admin: string | null;
  } | null;
  type Linha = Record<string, unknown>;
  type Registro = { id: string; atualizado: boolean };

  async function migrado(): Promise<BancoDoPedido> {
    const db = await bancoDoPedidoDeAcesso();
    await db.exec(migrationDoPedido());
    return db;
  }
  const pedir = (db: BancoDoPedido, args: Record<string, unknown>) =>
    rpc<Registro>(db, "registrar_solicitacao_acesso", {
      p_nome: "",
      p_justificativa: JUSTIFICATIVA,
      ...args,
    });
  const meuPedido = (db: BancoDoPedido) =>
    rpc<Pedido>(db, "obter_minha_solicitacao_acesso");
  const listar = (db: BancoDoPedido) =>
    rpc<Linha[]>(db, "listar_solicitacoes_acesso");
  const aprovar = (db: BancoDoPedido, id: string, extra: Linha = {}) =>
    rpc(db, "aprovar_solicitacao_acesso", {
      p_solicitacao_id: id,
      p_grupo: null,
      ...extra,
    });
  async function nivelEfetivo(
    db: BancoDoPedido,
    idDoPerfil: string,
    recurso: string,
  ) {
    const { rows } = await db.query<{ n: string }>(
      `select private."FC_NIVEL_EFETIVO"(u.id, u.perfil, $2) as n from public."TB_PERFIL_USUARIO" u where u.id = $1`,
      [idDoPerfil, recurso],
    );
    return rows[0]?.n;
  }
  async function perfil(db: BancoDoPedido, id: string) {
    const { rows } = await db.query<{
      perfil: string;
      coordenacao: string | null;
      areas: string[];
    }>(
      `select u.perfil, u."CO_COORDENACAO" as coordenacao, private."FC_AREAS_DO_PERFIL"(u.id) as areas
         from public."TB_PERFIL_USUARIO" u where u.id = $1`,
      [id],
    );
    return rows[0];
  }
  async function historico(db: BancoDoPedido, id: string) {
    const { rows } = await db.query<Linha>(
      `select recurso, nivel_anterior as anterior, nivel_novo as novo, alterado_por::text as por, motivo
         from public."TH_PERMISSAO_RECURSO" where perfil_usuario_id = $1 order by id`,
      [id],
    );
    return rows;
  }

  describe("arquivos", () => {
    it("o pedido de entrada aprovado segue o corpo de hoje (só entra a ida para o pedido de mais acesso)", () => {
      const hoje = funcaoDoRetrato("public.aprovar_solicitacao_acesso");
      const m = migrationDoPedido();
      const de = m.indexOf(
        "create or replace function public.aprovar_solicitacao_acesso",
      );
      const nova = m.slice(m.indexOf("declare", de), m.indexOf("\n$$;", de));
      const ida =
        /\n {2}-- Pedido de mais acesso \(20261124210000\)[^\n]*\n {2}if v_req\."TP_SOLICITACAO" <> 'ACESSO' then\n[^\n]*\n {2}end if;/;
      expect(nova).toMatch(ida);
      expect(hoje).toContain(nova.replace(ida, ""));
    });
  });

  describe("migration aplicada", () => {
    it("aplica no banco de hoje (o md5 dos corpos bate) e não aplica de novo", async () => {
      const db = await migrado();
      expect(await erroDe(db.exec(migrationDoPedido()))).toMatch(/já aplicada/);
    });

    it("só authenticated chama a RPC nova; as internas ficam fechadas", async () => {
      const db = await migrado();
      const { rows } = await db.query<Record<string, boolean>>(`select
        has_function_privilege('authenticated', 'public.registrar_solicitacao_acesso(text,text,text,text,text,text,text,text,text,text,text)', 'execute') as autenticado,
        has_function_privilege('anon', 'public.registrar_solicitacao_acesso(text,text,text,text,text,text,text,text,text,text,text)', 'execute') as anonimo,
        has_function_privilege('authenticated', 'private."FC_APROVAR_AMPLIACAO_ACESSO"(uuid, text)', 'execute') as aprovar_interno`);
      expect(rows[0]).toEqual({
        autenticado: true,
        anonimo: false,
        aprovar_interno: false,
      });
    });
  });

  describe("quem não tem conta: o pedido de entrada não muda", () => {
    it("registra com os argumentos de hoje, vê o pedido e é aprovado como antes", async () => {
      const db = await migrado();
      await entrar(db, DANI);
      await rpc(db, "registrar_solicitacao_acesso", {
        p_nome: "Dani Teste",
        p_area: "sede",
        p_cargo: "APOIO",
        p_lotacao: "Diretoria",
        p_justificativa: JUSTIFICATIVA,
      });
      const pedido = await meuPedido(db);
      expect(pedido).toMatchObject({
        status: "pendente",
        tipo: "ACESSO",
        recurso: null,
      });
      expect(
        await erroDe(
          pedir(db, {
            p_tipo: "MODULO",
            p_recurso: "nucleo",
            p_nivel: "editor",
          }),
        ),
      ).toMatch(/quem já tem acesso ativo/);
      await entrar(db, ADMIN);
      await rpc(db, "aprovar_solicitacao_acesso", {
        p_solicitacao_id: pedido!.id,
        p_grupo: "usuario",
        p_areas: ["sede"],
      });
      const { rows } = await db.query<{ perfil: string }>(
        `select perfil from public."TB_PERFIL_USUARIO" where user_id = $1`,
        [DANI.uid],
      );
      expect(rows).toEqual([{ perfil: "usuario" }]);
    });

    it("conta desativada não vê o pedido de mais acesso que sobrou; a reativação o converte", async () => {
      const db = await migrado();
      await db.query(
        `update public."TB_PERFIL_USUARIO" set ativo = true where id = $1`,
        [CAIO.perfil],
      );
      await entrar(db, CAIO);
      await pedir(db, {
        p_tipo: "MODULO",
        p_recurso: "calendario",
        p_nivel: "leitor",
      });
      await db.query(
        `update public."TB_PERFIL_USUARIO" set ativo = false where id = $1`,
        [CAIO.perfil],
      );
      expect(await meuPedido(db)).toBeNull();
      await rpc(db, "registrar_solicitacao_acesso", {
        p_nome: "Caio Teste",
        p_justificativa: JUSTIFICATIVA,
      });
      expect(await meuPedido(db)).toMatchObject({
        status: "pendente",
        tipo: "ACESSO",
        recurso: null,
        nivel: null,
      });
    });
  });

  describe("quem tem conta pede mais acesso", () => {
    it("as opções trazem os grupos que se podem pedir só para quem tem perfil ativo", async () => {
      const db = await migrado();
      type Opcoes = { grupos: { codigo: string }[]; areas: unknown[] };
      await entrar(db, BIA);
      const opcoes = await rpc<Opcoes>(
        db,
        "listar_opcoes_da_solicitacao_acesso",
      );
      expect(opcoes.grupos.map((g) => g.codigo)).toEqual([
        "usuario",
        "edital_gestor",
        "coordenador",
        "superior",
      ]);
      expect(opcoes.areas).toHaveLength(3);
      await entrar(db, DANI);
      expect(
        (await rpc<Opcoes>(db, "listar_opcoes_da_solicitacao_acesso")).grupos,
      ).toEqual([]);
    });

    it("módulo com nível: fica pendente, aparece na gaveta e pode ser trocado por outro pedido", async () => {
      const db = await migrado();
      await entrar(db, BIA);
      const r = await pedir(db, {
        p_tipo: "MODULO",
        p_recurso: "calendario",
        p_nivel: "editor",
      });
      expect(r).toMatchObject({
        ok: true,
        status: "pendente",
        tipo: "MODULO",
        atualizado: false,
      });
      expect(await meuPedido(db)).toMatchObject({
        tipo: "MODULO",
        recurso: "calendario",
        nivel: "editor",
        status: "pendente",
      });
      const troca = await pedir(db, { p_tipo: "AREA", p_area: "projetos" });
      expect(troca).toMatchObject({ atualizado: true, id: r.id });
      expect(await meuPedido(db)).toMatchObject({
        tipo: "AREA",
        area: "projetos",
        recurso: null,
        nivel: null,
      });
      await rpc(db, "cancelar_minha_solicitacao_acesso");
      expect(await meuPedido(db)).toMatchObject({ status: "cancelado" });
    });

    it("recusa o que não faz sentido pedir", async () => {
      const db = await migrado();
      await entrar(db, BIA);
      const casos: [Record<string, unknown>, RegExp][] = [
        [{}, /Escolha o que pedir/],
        [
          { p_tipo: "MODULO", p_recurso: "nucleo", p_nivel: "leitor" },
          /já tem esse nível/,
        ],
        [
          { p_tipo: "MODULO", p_recurso: "inventado", p_nivel: "editor" },
          /Módulo inválido/,
        ],
        [
          { p_tipo: "MODULO", p_recurso: "configuracoes", p_nivel: "leitor" },
          /Configurações exige/,
        ],
        [
          { p_tipo: "MODULO", p_recurso: "acessos", p_nivel: "admin" },
          /só tem o nível Editor/,
        ],
        [{ p_tipo: "AREA", p_area: "sede" }, /já tem acesso a esta área/],
        [
          { p_tipo: "GRUPO", p_grupo: "admin_global" },
          /administrador global não se pede/,
        ],
        [{ p_tipo: "GRUPO", p_grupo: "usuario" }, /já está neste grupo/],
        [
          {
            p_tipo: "MODULO",
            p_recurso: "calendario",
            p_nivel: "editor",
            p_justificativa: "quero",
          },
          /20 a 2\.000/,
        ],
      ];
      for (const [args, erro] of casos)
        expect(await erroDe(pedir(db, args)), JSON.stringify(args)).toMatch(
          erro,
        );
      await entrar(db, ANA);
      expect(
        await erroDe(pedir(db, { p_tipo: "AREA", p_area: "projetos" })),
      ).toMatch(/vem da sua coordenação/);
      await entrar(db, ADMIN);
      expect(
        await erroDe(
          pedir(db, {
            p_tipo: "MODULO",
            p_recurso: "nucleo",
            p_nivel: "admin",
          }),
        ),
      ).toMatch(/administrador global já tem acesso a tudo/);
    });
  });

  describe("quem aprova e o que a aprovação concede", () => {
    it("admin aprova a área: só ela entra, com quem aprovou no pedido e no histórico", async () => {
      const db = await migrado();
      await entrar(db, BIA);
      const { id } = await pedir(db, { p_tipo: "AREA", p_area: "projetos" });
      await entrar(db, COORDENADOR);
      expect(await listar(db)).toEqual([]);
      await entrar(db, ADMIN);
      const lista = await listar(db);
      expect(lista).toHaveLength(1);
      expect(lista[0]).toMatchObject({
        tipo: "AREA",
        area: "projetos",
        grupo_atual: "usuario",
        areas_atuais: ["sede"],
        reativacao: false,
      });
      // p_grupo, p_coordenacao e p_areas não valem para o pedido de mais acesso.
      await aprovar(db, id, {
        p_grupo: "admin_global",
        p_areas: ["saude-indigena"],
      });
      expect(await perfil(db, BIA.perfil)).toEqual({
        perfil: "usuario",
        coordenacao: null,
        areas: ["sede", "projetos"],
      });
      expect(await historico(db, BIA.perfil)).toEqual([
        {
          recurso: "area:projetos",
          anterior: "sem_acesso",
          novo: "leitor",
          por: ADMIN.uid,
          motivo: "Pedido de mais acesso aprovado",
        },
      ]);
      const { rows } = await db.query<Linha>(
        `select status, avaliado_por::text as por, avaliado_em is not null as em from public."TB_SOLICITACAO_ACESSO" where id = $1`,
        [id],
      );
      expect(rows[0]).toEqual({ status: "aprovado", por: ADMIN.uid, em: true });
      await entrar(db, BIA);
      expect(await meuPedido(db)).toMatchObject({
        status: "aprovado",
        tipo: "AREA",
      });
    });

    it("coordenador aprova módulo e grupo da própria coordenação, dentro do teto", async () => {
      const db = await migrado();
      await entrar(db, ANA);
      let { id } = await pedir(db, {
        p_tipo: "MODULO",
        p_recurso: "calendario",
        p_nivel: "editor",
      });
      await entrar(db, COORDENADOR);
      const lista = await listar(db);
      expect(lista.map((l) => l.id)).toEqual([id]);
      expect(lista[0]).toMatchObject({
        nivel_atual: "sem_acesso",
        recurso: "calendario",
        nivel: "editor",
      });
      await aprovar(db, id, { p_observacao_admin: "Conferido com a chefia" });
      expect(await nivelEfetivo(db, ANA.perfil, "calendario")).toBe("editor");
      expect((await historico(db, ANA.perfil)).at(-1)).toEqual({
        recurso: "calendario",
        anterior: "sem_acesso",
        novo: "editor",
        por: COORDENADOR.uid,
        motivo: "Conferido com a chefia",
      });

      await entrar(db, ANA);
      ({ id } = await pedir(db, {
        p_tipo: "MODULO",
        p_recurso: "nucleo",
        p_nivel: "admin",
      }));
      await entrar(db, COORDENADOR);
      expect(await erroDe(aprovar(db, id))).toMatch(
        /mais do que o seu próprio nível/,
      );
      await entrar(db, ADMIN);
      await aprovar(db, id);
      expect(await nivelEfetivo(db, ANA.perfil, "nucleo")).toBe("admin");

      await entrar(db, ANA);
      ({ id } = await pedir(db, { p_tipo: "GRUPO", p_grupo: "superior" }));
      await entrar(db, COORDENADOR);
      expect(await erroDe(aprovar(db, id))).toMatch(
        /dá mais acesso do que você tem/,
      );
      await entrar(db, ANA);
      ({ id } = await pedir(db, { p_tipo: "GRUPO", p_grupo: "edital_gestor" }));
      await entrar(db, COORDENADOR);
      await aprovar(db, id);
      expect(await perfil(db, ANA.perfil)).toEqual({
        perfil: "edital_gestor",
        coordenacao: "coord-sede",
        areas: ["sede"],
      });

      await entrar(db, ANA);
      ({ id } = await pedir(db, {
        p_tipo: "MODULO",
        p_recurso: "acessos",
        p_nivel: "editor",
      }));
      await entrar(db, COORDENADOR);
      expect(await erroDe(aprovar(db, id))).toMatch(
        /Só o administrador concede Acessos/,
      );
    });

    it("ninguém aprova o próprio pedido, nem o vê na lista", async () => {
      const db = await migrado();
      await entrar(db, COORDENADOR);
      const { id } = await pedir(db, {
        p_tipo: "MODULO",
        p_recurso: "calendario",
        p_nivel: "admin",
      });
      expect(await listar(db)).toEqual([]);
      expect(await erroDe(aprovar(db, id))).toMatch(
        /Outra pessoa deve aprovar/,
      );
      await entrar(db, ADMIN);
      expect((await listar(db)).map((l) => l.id)).toEqual([id]);
    });

    it("as travas da matriz: Gestão de acessos sem coordenação não passa, e nada muda", async () => {
      const db = await migrado();
      await entrar(db, BIA);
      const { id } = await pedir(db, {
        p_tipo: "MODULO",
        p_recurso: "acessos",
        p_nivel: "editor",
      });
      await entrar(db, ADMIN);
      expect(await erroDe(aprovar(db, id))).toMatch(
        /gerenciaria acessos sem coordenação/,
      );
      expect(await nivelEfetivo(db, BIA.perfil, "acessos")).toBe("sem_acesso");
      expect(await historico(db, BIA.perfil)).toEqual([]);
    });

    it("recusar: a pessoa vê o motivo na gaveta", async () => {
      const db = await migrado();
      await entrar(db, BIA);
      const { id } = await pedir(db, {
        p_tipo: "GRUPO",
        p_grupo: "edital_gestor",
      });
      await entrar(db, ADMIN);
      await rpc(db, "recusar_solicitacao_acesso", {
        p_solicitacao_id: id,
        p_motivo: "JUSTIFICATIVA_INSUFICIENTE",
      });
      await entrar(db, BIA);
      expect(await meuPedido(db)).toMatchObject({
        status: "recusado",
        tipo: "GRUPO",
        grupo_solicitado: "edital_gestor",
        observacao_admin: "Justificativa insuficiente",
      });
      expect((await perfil(db, BIA.perfil))?.perfil).toBe("usuario");
    });
  });
});

/*
  A marca do Yeendé (25/11/2026) tem um desenho só: as formas do componente
  React são as do SVG do favicon e as do cartão provisório do index.html. Os
  ícones do PWA saem desse SVG (scripts/gerar-icones-da-marca.mjs).
*/
bloco("marca-do-yeende", () => {
  const formas = [
    FORMAS_DO_SIMBOLO.asaEsquerda,
    FORMAS_DO_SIMBOLO.asaDireita,
    FORMAS_DO_SIMBOLO.cabeca,
  ];
  const { corpo } = FORMAS_DO_SIMBOLO;
  const corpoNoSvg = `x="${corpo.x}" y="${corpo.y}" width="${corpo.largura}" height="${corpo.altura}" rx="${corpo.raio}"`;

  it("o símbolo do React é o desenho de icons/yeende.svg, sem fundo", () => {
    const svg = readFileSync("icons/yeende.svg", "utf8");
    for (const d of formas) expect(svg).toContain(`d="${d}"`);
    expect(svg).toContain(corpoNoSvg);
    expect(svg).not.toMatch(/<rect(?![^>]*class="corpo")/);
  });

  it("as versões com o nome usam o mesmo símbolo", () => {
    for (const arquivo of ["yeende-marca.svg", "yeende-marca-negativa.svg"]) {
      const svg = readFileSync(`icons/${arquivo}`, "utf8");
      for (const d of formas) expect(svg, arquivo).toContain(`d="${d}"`);
    }
  });

  it("o cartão provisório do index.html desenha o mesmo símbolo", () => {
    const indice = readFileSync("index.html", "utf8");
    for (const d of formas) expect(indice).toContain(`d="${d}"`);
  });

  it("o manifest e as tags de ícone apontam para arquivos que existem", () => {
    const manifest = JSON.parse(readFileSync("manifest.webmanifest", "utf8"));
    const icones: string[] = [
      ...manifest.icons.map((i: { src: string }) => i.src),
      "/icons/yeende-apple-180.png",
    ];
    expect(icones).toContain("/icons/yeende-maskable-512.png");
    for (const src of icones)
      expect(fs.existsSync(src.slice(1)), src).toBe(true);
    expect(readdirSync("icons").filter((f) => f.startsWith("agsus-"))).toEqual(
      [],
    );
  });
});

bloco("consultas-lentas-no-banco", () => {
  /*
    As migrations das consultas lentas (26/11/2026; aplicadas em 27/11/2026) num Postgres de
    verdade (PGlite): o banco de antes (as funções de produção copiadas do retrato de 26/11) × com
    a migration, guardada sem mudança em tests/fixtures/sql-do-banco/. A guarda, o ensaio e o
    rollback saíram com elas (regra do #712). Proposta: docs/_arquivo/consultas-lentas-2026-11-26.md.
  */
  type BancoDasConsultas = Awaited<
    ReturnType<typeof bancoAntesDasConsultasLentas>
  >;
  const { classificacao, vagas, marca } = MIGRATIONS_DAS_CONSULTAS_LENTAS;
  const EDITAL_6 = "aaaaaaaa-0000-4000-8000-000000000006";
  const EDITAL_7 = "aaaaaaaa-0000-4000-8000-000000000007";
  const EDITAL_8 = "aaaaaaaa-0000-4000-8000-000000000008";
  const SEM_NUMERO = "aaaaaaaa-0000-4000-8000-000000000009";
  const EDITAL_6_SI = "bbbbbbbb-0000-4000-8000-000000000006";

  async function comEditaisEAnalises() {
    const db = await bancoAntesDasConsultasLentas();
    await db.exec(`
      set teste.uid = '${EU}';
      insert into public."TB_MONITORAMENTO_INDIGENA" (id, edital, unidade, "CO_AREA", status) values
        ('${EDITAL_6}', '6/2026', 'Unidade A', 'sede', 'Em andamento'),
        ('${EDITAL_7}', 'Edital 07/2026', 'Unidade B', 'sede', 'Concluído'),
        ('${EDITAL_8}', '8/2026', 'Unidade C', 'sede', null),
        ('${SEM_NUMERO}', 'Chamada interna', 'Unidade D', 'sede', null),
        ('${EDITAL_6_SI}', '6/2026', 'DSEI X', 'saude-indigena', null);
      insert into public."TB_ANALISE_CURRICULAR" (unidade, edital, chave_natural, "CO_PLANILHA", "CO_AREA", ativo)
      select 'Unidade', e.edital, 'chave-' || e.edital || '-' || g, 'planilha', e.area, e.ativo
        from (values ('06/2026', 'sede', true, 3), ('7/2026 (sanitarista)', 'sede', true, 2),
                     ('8/2026', 'sede', false, 1), ('99/2026', 'sede', true, 4),
                     ('6/2026', 'saude-indigena', true, 5)) e(edital, area, ativo, quantas),
             generate_series(1, e.quantas) g;
    `);
    return db;
  }

  const editaisDaClassificacao = async (db: BancoDasConsultas) =>
    (
      await db.query<{ r: string }>(
        `select public.listar_editais_classificacao('sede')::text as r`,
      )
    ).rows[0]?.r;

  describe("editais da Classificação sem função por análise", () => {
    it("com a migration, a mesma resposta de antes", async () => {
      const db = await comEditaisEAnalises();
      const antes = await editaisDaClassificacao(db);
      const editais = (
        JSON.parse(antes ?? "{}") as {
          editais: { edital: string; candidatos: number }[];
        }
      ).editais;
      // Inativa, de outro edital, de outra área ou sem número não conta; sem análise, sai.
      expect(
        Object.fromEntries(editais.map((e) => [e.edital, e.candidatos])),
      ).toEqual({
        "6/2026": 3,
        "Edital 07/2026": 2,
      });

      await db.exec(migrationDasConsultasLentas(classificacao));
      expect(await editaisDaClassificacao(db)).toBe(antes);
    });
  });

  describe("editais da Classificação contados por edital (20261222120000)", () => {
    const NOME =
      "20261222120000_editais_da_classificacao_contam_por_edital.sql";
    const ler = (arquivo: string) =>
      readFileSync(arquivo, "utf8").replace(/\r\n/g, "\n");
    const md5 = async (db: BancoDasConsultas) =>
      (
        await db.query<{ m: string }>(
          `select md5(prosrc) as m from pg_proc where oid = 'public.listar_editais_classificacao(text)'::regprocedure`,
        )
      ).rows[0]?.m;

    async function comAFuncaoDeHoje() {
      const db = await comEditaisEAnalises();
      await db.exec(migrationDasConsultasLentas(classificacao));
      // Duas grafias do mesmo número somam no mesmo edital.
      await db.exec(`
        insert into public."TB_ANALISE_CURRICULAR" (unidade, edital, chave_natural, "CO_PLANILHA", "CO_AREA", ativo)
        select 'Unidade', 'Edital nº 6/2026', 'chave-grafia-' || g, 'planilha', 'sede', true
          from generate_series(1, 2) g;
      `);
      return db;
    }

    it("a mesma resposta da função de hoje, e o rollback volta a ela", async () => {
      const db = await comAFuncaoDeHoje();
      const antes = await editaisDaClassificacao(db);
      const editais = (
        JSON.parse(antes ?? "{}") as {
          editais: { edital: string; candidatos: number }[];
        }
      ).editais;
      expect(
        Object.fromEntries(editais.map((e) => [e.edital, e.candidatos])),
      ).toEqual({ "6/2026": 5, "Edital 07/2026": 2 });
      const md5DeHoje = await md5(db);

      await db.exec(ler(`supabase/migrations/${NOME}`));
      expect(await md5(db)).toBe("293f521d577fe3a6b3027717eff436c9");
      expect(await editaisDaClassificacao(db)).toBe(antes);

      await db.exec(ler(`supabase/rollback/${NOME}`));
      expect(await md5(db)).toBe(md5DeHoje);
      expect(await editaisDaClassificacao(db)).toBe(antes);
    });

    it("a guarda recusa um corpo diferente do retrato", async () => {
      const db = await comEditaisEAnalises();
      await expect(db.exec(ler(`supabase/migrations/${NOME}`))).rejects.toThrow(
        /mudou desde o retrato/,
      );
    });
  });

  describe("índice da contagem da Classificação (20261223120000)", () => {
    const ANTERIOR =
      "20261222120000_editais_da_classificacao_contam_por_edital.sql";
    const NOME = "20261223120000_indice_da_contagem_da_classificacao.sql";
    const ler = (arquivo: string) =>
      readFileSync(arquivo, "utf8").replace(/\r\n/g, "\n");
    const estado = async (db: BancoDasConsultas) =>
      (
        await db.query<{
          md5: string;
          indice: boolean;
          limpeza: string[] | null;
        }>(`
          select md5(p.prosrc) as md5,
                 to_regclass('public."IN_ANALISECURR_AREAEDITAL"') is not null as indice,
                 (select c.reloptions from pg_class c
                   where c.oid = 'public."TB_ANALISE_CURRICULAR"'::regclass) as limpeza
            from pg_proc p where p.oid = 'public.listar_editais_classificacao(text)'::regprocedure
        `)
      ).rows[0];

    async function comAFuncaoPorEdital() {
      const db = await comEditaisEAnalises();
      await db.exec(migrationDasConsultasLentas(classificacao));
      await db.exec(ler(`supabase/migrations/${ANTERIOR}`));
      return db;
    }

    it("a mesma resposta, contando só pelo índice, e o rollback desfaz tudo", async () => {
      const db = await comAFuncaoPorEdital();
      const resposta = await editaisDaClassificacao(db);
      const antes = await estado(db);
      expect(antes).toMatchObject({ indice: false, limpeza: null });

      await db.exec(ler(`supabase/migrations/${NOME}`));
      expect(await editaisDaClassificacao(db)).toBe(resposta);
      expect(await estado(db)).toMatchObject({
        indice: true,
        limpeza: ["autovacuum_vacuum_scale_factor=0.02"],
      });

      // Depois do vacuum, a contagem não abre a tabela.
      await db.exec('vacuum public."TB_ANALISE_CURRICULAR"');
      await db.exec("set enable_seqscan = off; set enable_bitmapscan = off;");
      const plano = (
        await db.query<{ "QUERY PLAN": string }>(`
          explain (analyze, costs off, timing off)
          select a.edital, count(*) from public."TB_ANALISE_CURRICULAR" a
           where a."CO_AREA" = 'sede' and a.ativo group by a.edital
        `)
      ).rows
        .map((l) => l["QUERY PLAN"])
        .join("\n");
      expect(plano).toMatch(
        /Index Only Scan using "IN_ANALISECURR_AREAEDITAL"/,
      );
      expect(plano).toMatch(/Heap Fetches: 0/);

      await db.exec(ler(`supabase/rollback/${NOME}`));
      expect(await estado(db)).toEqual(antes);
      expect(await editaisDaClassificacao(db)).toBe(resposta);
    });

    it("a guarda recusa a função de antes da contagem por edital", async () => {
      const db = await comEditaisEAnalises();
      await expect(db.exec(ler(`supabase/migrations/${NOME}`))).rejects.toThrow(
        /mudou desde o retrato/,
      );
    });
  });

  describe("vagas por cargo sem função por linha", () => {
    const vagasPorCargo = async (db: BancoDasConsultas) =>
      (
        await db.query<{ r: string }>(
          `select public.listar_vagas_por_cargo_da_visao_geral('sede', array['${EDITAL_6}', '${EDITAL_7}']::uuid[])::text as r`,
        )
      ).rows[0]?.r;

    async function comCargosEVagas() {
      const db = await comEditaisEAnalises();
      await db.exec(`
        insert into public."TD_CARGO" ("CO_CARGO", "NO_CARGO", "CO_AREA", "ST_REGISTRO_ATIVO") values
          (1, 'Enfermeiro 40h', 'sede', 'S'), (2, 'Técnico de Enfermagem', 'sede', 'S'),
          (3, 'Médico', 'sede', 'S'), (4, 'Nutricionista', 'projetos', 'S'),
          (5, 'Cargo Antigo', 'sede', 'N');
        insert into public."TD_CARGO_APELIDO" ("CO_AREA", "DS_GRAFIA_NORMALIZADA", "CO_CARGO", "TP_ORIGEM", "ST_CONFIRMADO", "DT_CONFIRMACAO") values
          ('sede', 'ENF 40H', 1, 'MANUAL', 'S', now()),
          ('sede', 'MEDICO CLINICO', 3, 'MANUAL', 'N', null),
          ('sede', 'MEDICO', 2, 'MANUAL', 'S', now());
        insert into public."TB_SELECAO_VAGA" ("CO_AREA", "DS_EDITAL", "DS_VAGA_PLANILHA", "DS_CHAVE_ORIGEM", "CO_MONITORAMENTO", "NO_CARGO", "QT_INSCRITO")
        select 'sede', '6/2026', 'Vaga ' || n, 'chave-' || n, '${EDITAL_6}', n, 10
          from unnest(array['enfermeiro   40h', 'Enf 40h', 'Médico', 'Médico clínico', 'Cargo Antigo',
                            'Nutricionista', 'Desconhecido']) n;
        insert into public."TB_SELECAO_VAGA" ("CO_AREA", "DS_EDITAL", "DS_VAGA_PLANILHA", "DS_CHAVE_ORIGEM", "CO_MONITORAMENTO", "NO_CARGO")
        values ('sede', '8/2026', 'Fora do pedido', 'chave-fora', '${EDITAL_8}', 'Enfermeiro 40h');
        insert into public."TB_QUADRO_VAGA_EDITAL" ("CO_MONITORAMENTO", "NU_ORDEM", "NO_CARGO") values
          ('${EDITAL_7}', 1, 'Técnico de enfermagem'), ('${EDITAL_7}', 2, 'ENFERMEIRO 40H');
      `);
      return db;
    }

    it("com a migration, os mesmos cargos de antes", async () => {
      const db = await comCargosEVagas();
      const antes = await vagasPorCargo(db);
      const resposta = JSON.parse(antes ?? "{}") as {
        vagas: { cargo: string; co_cargo: number | null }[];
        quadro: { cargo: string; co_cargo: number | null }[];
      };
      // Pelo nome, pelo apelido confirmado; ambíguo (nome de um, apelido de outro), apelido sem
      // confirmação, cargo inativo, de outra área ou sem cadastro: nulo.
      expect(
        Object.fromEntries(resposta.vagas.map((v) => [v.cargo, v.co_cargo])),
      ).toEqual({
        "enfermeiro   40h": 1,
        "Enf 40h": 1,
        Médico: null,
        "Médico clínico": null,
        "Cargo Antigo": null,
        Nutricionista: null,
        Desconhecido: null,
      });
      expect(resposta.quadro.map((q) => q.co_cargo)).toEqual([2, 1]);

      await db.exec(migrationDasConsultasLentas(vagas));
      expect(await vagasPorCargo(db)).toBe(antes);
    });

    describe("com versão (20261201160000)", () => {
      const caminhoDaVersao =
        "tests/fixtures/sql-do-banco/20261201160000_vagas_por_cargo_com_versao.sql";
      type Resposta = Record<string, unknown> & {
        versao?: string;
        inalterado?: boolean;
      };

      async function comAVersao() {
        const db = await comCargosEVagas();
        await db.exec(migrationDasConsultasLentas(vagas));
        await db.exec(migrationDasConsultasLentas(marca));
        await db.exec(
          readFileSync(caminhoDaVersao, "utf8").replace(/\r\n/g, "\n"),
        );
        return db;
      }
      const seMudou = async (
        db: BancoDasConsultas,
        versao: string | null,
        editais = [EDITAL_6, EDITAL_7],
      ) =>
        (
          await db.query<{ r: Resposta }>(
            `select public.listar_vagas_por_cargo_da_visao_geral_se_mudou('sede', $1::uuid[], $2) as r`,
            [`{${editais.join(",")}}`, versao],
          )
        ).rows[0]!.r;

      it("cheia é a resposta de sempre com versão; a mesma versão, só inalterado", async () => {
        const db = await comAVersao();
        const cheia = await seMudou(db, null);
        const { versao, schema_version, ...resto } = cheia;
        expect(versao).toMatch(/^m1:/);
        expect(schema_version).toBe(1);
        expect(resto).toEqual(JSON.parse((await vagasPorCargo(db)) ?? "{}"));
        expect(await seMudou(db, versao!)).toEqual({
          inalterado: true,
          versao,
        });
        // Os mesmos editais, em outra ordem e repetidos: a mesma marca.
        expect(
          await seMudou(db, versao!, [EDITAL_7, EDITAL_6, EDITAL_7]),
        ).toEqual({ inalterado: true, versao });
        // Outros editais: outra marca.
        expect((await seMudou(db, versao!, [EDITAL_6])).versao).not.toBe(
          versao,
        );
        // As fontes saem do código; o perfil só pela permissão de quem chama.
        const fontes = (
          await db.query<{ f: string }>(
            `select "NO_FONTE" as f from private."TD_FONTE_DA_LEITURA" where "NO_LEITURA" = 'vagas_por_cargo_visao_geral'`,
          )
        ).rows.map((l) => l.f);
        expect(fontes).toEqual(
          expect.arrayContaining([
            "public.TB_SELECAO_VAGA",
            "public.TB_QUADRO_VAGA_EDITAL",
            "public.TD_CARGO",
            "public.TD_CARGO_APELIDO",
          ]),
        );
        expect(fontes).not.toContain("public.TB_PERFIL_USUARIO");
      });

      it("vaga nova ou outro recorte mudam a marca; o perfil de outra pessoa, não", async () => {
        const db = await comAVersao();
        const versao = (await seMudou(db, null)).versao!;
        await db.exec(
          `update public."TB_PERFIL_USUARIO" set nome = 'Outro nome' where user_id = '${OUTRA_PESSOA}'`,
        );
        expect(await seMudou(db, versao)).toEqual({ inalterado: true, versao });
        await db.exec(`set teste.visiveis = '{${EDITAL_6}}'`);
        expect((await seMudou(db, versao)).inalterado).toBeUndefined();
        await db.exec(`reset teste.visiveis`);
        await db.exec(`
          insert into public."TB_SELECAO_VAGA" ("CO_AREA", "DS_EDITAL", "DS_VAGA_PLANILHA", "DS_CHAVE_ORIGEM", "CO_MONITORAMENTO", "NO_CARGO")
          values ('sede', '6/2026', 'Vaga nova', 'chave-nova', '${EDITAL_6}', 'Médico');
        `);
        const depois = await seMudou(db, versao);
        expect(depois.inalterado).toBeUndefined();
        expect(depois.versao).not.toBe(versao);
      });

      it("sem sessão ou sem permissão, recusa antes de qualquer inalterado", async () => {
        const db = await comAVersao();
        const versao = (await seMudou(db, null)).versao!;
        const codigo = (promessa: Promise<unknown>) =>
          promessa.then(
            () => "",
            (e: { code?: string }) => e.code ?? "sem código",
          );
        await db.exec(`set teste.uid = ''`);
        expect(await codigo(seMudou(db, versao))).toBe("28000");
        await db.exec(`set teste.uid = '${OUTRA_PESSOA}'`);
        await db.exec(
          `update public."TB_PERFIL_USUARIO" set ativo = false where user_id = '${OUTRA_PESSOA}'`,
        );
        expect(await codigo(seMudou(db, versao))).toBe("42501");
      });

      describe("com aptos e código sem .0 (20261202150000)", () => {
        const caminhoDosAptos =
          "tests/fixtures/sql-do-banco/20261202150000_vagas_por_cargo_com_aptos.sql";
        const LISTA = "99999999-9999-4999-8999-999999999999";
        const candidato = (codigo: string, nome: string) =>
          `('${LISTA}', '${codigo}', 'Enfermeiro 40h', 8, '${nome}', 1, 'Ampla', '${EU}', '${EU}')`;
        const COLUNAS =
          "(lista_id, codigo_vaga, cargo, nota, nome, classificacao, modalidade, created_by, updated_by)";

        async function comAprovados() {
          const db = await comAVersao();
          await db.exec(`
            update public."TB_SELECAO_VAGA" set "CO_VAGA" = '123', "QT_APTO_ANALISE" = 3
             where "DS_VAGA_PLANILHA" = 'Vaga Enf 40h';
            insert into public."TB_LISTA_APROVADO" (id, edital_id, arquivo_nome, arquivo_path, importado_por)
            values ('${LISTA}', '${EDITAL_6}', 'lista.xlsx', 'listas/lista.xlsx', '${EU}');
            insert into public."TB_CANDIDATO_APROVADO" ${COLUNAS}
            values ${candidato("123.0", "Pessoa A")}, ${candidato(" 123 ", "Pessoa B")}, ${candidato("ABC.0", "Pessoa C")};
          `);
          return db;
        }
        const aplicar = (db: BancoDasConsultas, caminho: string) =>
          db.exec(readFileSync(caminho, "utf8").replace(/\r\n/g, "\n"));
        type Cheia = Resposta & {
          vagas: { codigo: string | null; aptos?: number | null }[];
          lista: { codigo_vaga: string; aprovados: number }[];
        };

        it("o código numérico perde o .0; a lista conta pelo código da Seleção; cada vaga traz os aptos", async () => {
          const db = await comAprovados();
          await aplicar(db, caminhoDosAptos);
          const codigos = (
            await db.query<{ c: string }>(
              `select codigo_vaga as c from public."TB_CANDIDATO_APROVADO" order by nome`,
            )
          ).rows.map((l) => l.c);
          // Só número com ".0" no fim muda; o resto fica como veio (a RPC tira os espaços).
          expect(codigos).toEqual(["123", " 123 ", "ABC.0"]);
          // Uma lista importada depois, ainda com ".0": a RPC casa do mesmo jeito.
          await db.exec(
            `insert into public."TB_CANDIDATO_APROVADO" ${COLUNAS}
             values ${candidato("123.00", "Pessoa D")}`,
          );
          const cheia = (await seMudou(db, null)) as Cheia;
          expect(cheia.schema_version).toBe(2);
          expect(
            cheia.lista.find((l) => l.codigo_vaga === "123")?.aprovados,
          ).toBe(3);
          expect(cheia.vagas.every((v) => "aptos" in v)).toBe(true);
          expect(cheia.vagas.find((v) => v.codigo === "123")?.aptos).toBe(3);
          const { versao, schema_version, ...resto } = cheia;
          expect(schema_version).toBe(2);
          expect(resto).toEqual(JSON.parse((await vagasPorCargo(db)) ?? "{}"));
          expect(await seMudou(db, versao!)).toEqual({
            inalterado: true,
            versao,
          });
        });

        it("a versão guardada antes da migration não volta como inalterado", async () => {
          const db = await comAprovados();
          const antiga = (await seMudou(db, null)).versao!;
          await aplicar(db, caminhoDosAptos);
          const depois = await seMudou(db, antiga);
          expect(depois.inalterado).toBeUndefined();
          expect(depois.versao).not.toBe(antiga);
        });

        it("não aplica duas vezes", async () => {
          const db = await comAprovados();
          await aplicar(db, caminhoDosAptos);
          const erro = await aplicar(db, caminhoDosAptos).then(
            () => "",
            (e: { code?: string }) => e.code ?? "sem código",
          );
          expect(erro).toBe("55000");
        });
      });
    });
  });

  describe("marca das leituras sem o perfil dos outros", () => {
    const RPCS = [
      "listar_acompanhamento_da_visao_geral",
      "get_selecao_da_area",
    ];
    const marcaDe = async (db: BancoDasConsultas, rpc: string) =>
      (
        await db.query<{ m: string }>(
          `select private."FC_MARCA_DA_RPC"($1, 'sede') as m`,
          [rpc],
        )
      ).rows[0]?.m;
    const fontes = async (db: BancoDasConsultas, leitura: string) =>
      (
        await db.query<{ f: string }>(
          `select "NO_FONTE" as f from private."TD_FONTE_DA_LEITURA" where "NO_LEITURA" = $1 order by 1`,
          [leitura],
        )
      ).rows.map((l) => l.f);
    const mudarOutroPerfil = (db: BancoDasConsultas, nome: string) =>
      db.exec(
        `update public."TB_PERFIL_USUARIO" set nome = '${nome}' where user_id = '${OUTRA_PESSOA}'`,
      );

    it("antes, mudar o perfil de outra pessoa mudava a marca de todo mundo", async () => {
      const db = await comEditaisEAnalises();
      for (const rpc of RPCS) {
        const antes = await marcaDe(db, rpc);
        await mudarOutroPerfil(db, `Outra ${rpc}`);
        expect(await marcaDe(db, rpc)).not.toBe(antes);
      }
    });

    it("com a migration: o perfil dos outros não muda a marca; o monitoramento e o próprio recorte mudam", async () => {
      const db = await comEditaisEAnalises();
      await db.exec(migrationDasConsultasLentas(marca));
      for (const leitura of ["acompanhamento_visao_geral", "selecao_area"])
        expect(await fontes(db, leitura)).toEqual([
          "public.TB_MONITORAMENTO_INDIGENA",
        ]);
      // A leitura que lê os perfis como conteúdo continua com eles.
      expect(await fontes(db, "perfis_de_teste")).toEqual([
        "public.TB_PERFIL_USUARIO",
      ]);
      for (const rpc of RPCS) {
        const antes = await marcaDe(db, rpc);
        await mudarOutroPerfil(db, `Outra ${rpc}`);
        expect(await marcaDe(db, rpc)).toBe(antes);
        await db.exec(`set teste.visiveis = '{${EDITAL_6}}'`);
        expect(await marcaDe(db, rpc)).not.toBe(antes);
        await db.exec(`reset teste.visiveis`);
        expect(await marcaDe(db, rpc)).toBe(antes);
        await db.exec(
          `update public."TB_MONITORAMENTO_INDIGENA" set status = 'Mudou ${rpc}' where id = '${EDITAL_8}'`,
        );
        expect(await marcaDe(db, rpc)).not.toBe(antes);
      }
    });
  });
});

bloco("cadastrar-cargo-no-banco", () => {
  /*
    A migration 20261201120000 (public.cadastrar_cargo; aplicada em 01/12/2026, guardada sem
    mudança em tests/fixtures/sql-do-banco/) num Postgres de verdade (PGlite), sobre o
    banco das consultas lentas (catálogo de cargos, áreas, normalização da grafia e o índice único
    por área e grafia, copiados do retrato). O resto é imitação: a sessão (teste.uid), a permissão
    (pode_recurso: perfil ativo), FC_PODE_AREA (todas) e is_master (ninguém).
  */
  const caminho =
    "tests/fixtures/sql-do-banco/20261201120000_cadastrar_cargo_no_catalogo.sql";

  async function comACatalogo() {
    const db = await bancoAntesDasConsultasLentas();
    await db.exec(`
      create function private.is_master() returns boolean language sql stable as $$ select false $$;
      alter table public."TD_CARGO" alter column "CO_CARGO" add generated by default as identity (start with 100);
      insert into public."TD_CARGO" ("CO_CARGO", "NO_CARGO", "CO_AREA", "ST_REGISTRO_ATIVO") values
        (1, 'ENFERMEIRO', 'saude-indigena', 'S'), (2, 'CARGO ANTIGO', 'saude-indigena', 'N');
    `);
    await db.exec(readFileSync(caminho, "utf8").replace(/\r\n/g, "\n"));
    return db;
  }
  const cadastrar = async (
    db: Awaited<ReturnType<typeof comACatalogo>>,
    area: string,
    nome: string,
    uid: string | null = EU,
  ) => {
    await db.exec(`set teste.uid = '${uid ?? ""}'`);
    const r = await db.query<{
      r: { codigo: number; nome: string; area: string; novo: boolean };
    }>("select public.cadastrar_cargo($1, $2) as r", [area, nome]);
    return r.rows[0]!.r;
  };
  const erro = (promessa: Promise<unknown>) =>
    promessa.then(
      () => "",
      (e: { code?: string }) => e.code ?? "sem código",
    );

  it("cadastra o cargo novo em maiúsculas, sem código SIP e com quem cadastrou", async () => {
    const db = await comACatalogo();
    const novo = await cadastrar(
      db,
      "saude-indigena",
      "  Monitor de Água,   Saneamento e Higiene ",
    );
    expect(novo).toMatchObject({
      nome: "MONITOR DE ÁGUA, SANEAMENTO E HIGIENE",
      area: "saude-indigena",
      novo: true,
    });
    const linha = (
      await db.query<Record<string, unknown>>(
        `select "CO_CARGO_SIP", "ST_SINTETICO", "ST_REGISTRO_ATIVO", "CO_USUARIO_CRIACAO"
           from public."TD_CARGO" where "CO_CARGO" = $1`,
        [novo.codigo],
      )
    ).rows[0];
    expect(linha).toEqual({
      CO_CARGO_SIP: null,
      ST_SINTETICO: "N",
      ST_REGISTRO_ATIVO: "S",
      CO_USUARIO_CRIACAO: EU,
    });
    // A mesma grafia (sem acento, outra caixa) devolve o que existe; noutra área, é outro cargo.
    expect(
      await cadastrar(
        db,
        "saude-indigena",
        "monitor de agua, saneamento e higiene",
      ),
    ).toEqual({ ...novo, novo: false });
    expect(await cadastrar(db, "saude-indigena", "Enfermeiro")).toMatchObject({
      codigo: 1,
      novo: false,
    });
    const naSede = await cadastrar(
      db,
      "sede",
      "Monitor de Água, Saneamento e Higiene",
    );
    expect(naSede.novo).toBe(true);
    expect(naSede.codigo).not.toBe(novo.codigo);
  });

  it("recusa cargo desativado, nome inválido, área que não existe, sem sessão e sem permissão", async () => {
    const db = await comACatalogo();
    expect(await erro(cadastrar(db, "saude-indigena", "Cargo antigo"))).toBe(
      "22023",
    );
    expect(await erro(cadastrar(db, "saude-indigena", "  "))).toBe("22023");
    expect(await erro(cadastrar(db, "saude-indigena", "x".repeat(151)))).toBe(
      "22023",
    );
    expect(await erro(cadastrar(db, "marte", "Geólogo"))).toBe("22023");
    expect(await erro(cadastrar(db, "saude-indigena", "Geólogo", null))).toBe(
      "28000",
    );
    await db.exec(
      `update public."TB_PERFIL_USUARIO" set ativo = false where user_id = '${EU}'`,
    );
    expect(await erro(cadastrar(db, "saude-indigena", "Geólogo"))).toBe(
      "42501",
    );
    const cargos = await db.query<{ n: number }>(
      `select count(*)::int n from public."TD_CARGO"`,
    );
    expect(cargos.rows[0]!.n).toBe(2);
  });
});

bloco("selecao-sem-funcao-por-candidato", () => {
  /*
    A migration 20261202120000 (a aba Seleção sem função por candidato; aplicada em 03/12/2026)
    num Postgres de verdade (PGlite): o banco de antes (as funções de produção copiadas do retrato
    de 02/12) × com a migration, guardada sem mudança em tests/fixtures/sql-do-banco/. A guarda, o
    ensaio e o rollback saíram com ela (regra do #712). Os dados
    passam por cada ramo da regra de FC_EM_OUTRA_LISTA (decisão da própria linha, da linha
    anterior, nenhuma), pelo status "Contratado em outra lista", pela linha removida, pela vaga
    sem código (por cargo), pela 2ª vaga de mesmo código e pelo edital sem lista.
  */
  const E1 = "cccccccc-0000-4000-8000-000000000001";
  const E2 = "cccccccc-0000-4000-8000-000000000002";
  const E3 = "cccccccc-0000-4000-8000-000000000003";
  const L1 = "dddddddd-0000-4000-8000-000000000001";
  const L2 = "dddddddd-0000-4000-8000-000000000002";
  const LANTIGA = "dddddddd-0000-4000-8000-000000000009";
  const ANT_OUTRA = "eeeeeeee-0000-4000-8000-000000000091";
  const ANT_CONTR = "eeeeeeee-0000-4000-8000-000000000092";
  const C = (n: number) =>
    `eeeeeeee-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
  const PESSOA = "11111111-1111-4111-8111-111111111111";
  const VINCULO = "a".repeat(64);
  const EXECUCAO = "contr-20261202T120000-abcdef12";

  async function comDados() {
    const db = await bancoAntesDaSelecao();
    await db.exec(`
      set teste.uid = '${PESSOA}';
      insert into public."TB_AREA" ("CO_AREA", "NO_AREA", "NO_GRUPO_PLANILHA", "NU_ORDEM") values
        ('sede', 'SEDE', 'SEDE', 1);
      insert into public."TB_MONITORAMENTO_INDIGENA" (id, edital, unidade, "CO_AREA") values
        ('${E1}', '1/2026', 'Unidade A', 'sede'), ('${E2}', '2/2026', 'Unidade B', 'sede'),
        ('${E3}', '3/2026', 'Unidade C', 'sede');
      insert into public."TB_SELECAO_VAGA"
        ("CO_AREA", "DS_EDITAL", "DS_VAGA_PLANILHA", "DS_CHAVE_ORIGEM", "CO_MONITORAMENTO", "CO_VAGA", "NO_CARGO", "QT_INSCRITO", "QT_CONVOCADO_PLANILHA")
      values
        ('sede', '1/2026', 'Vaga 101', 'e1-101', '${E1}', '101', 'Enfermeiro', 30, 4),
        ('sede', '1/2026', 'Vaga 101 (2ª)', 'e1-101#2', '${E1}', '101', 'Enfermeiro', 5, 1),
        ('sede', '1/2026', 'Vaga 102', 'e1-102', '${E1}', '102', 'Médico', 20, 2),
        ('sede', '2/2026', 'Enfermeiro(a) 40h', 'e2-enf', '${E2}', null, 'Enfermeiro', 12, 3),
        ('sede', '2/2026', 'Enfermeiro(a) 40h', 'e2-enf#2', '${E2}', null, 'Enfermeiro', 2, 0),
        ('sede', '3/2026', 'Vaga 301', 'e3-301', '${E3}', '301', 'Dentista', 8, 1),
        ('sede', '9/2026', 'Sem edital', 'sem-edital', null, '901', 'Nutricionista', 3, 0);
      insert into public."TB_LISTA_APROVADO" (id, edital_id, arquivo_nome, arquivo_path, importado_por, vigente) values
        ('${L1}', '${E1}', 'l1.xlsx', 'l1', '${PESSOA}', true),
        ('${L2}', '${E2}', 'l2.xlsx', 'l2', '${PESSOA}', true),
        ('${LANTIGA}', '${E1}', 'antiga.xlsx', 'antiga', '${PESSOA}', false);
      insert into public."TB_CANDIDATO_APROVADO"
        (id, lista_id, cargo, nota, nome, created_by, updated_by, codigo_vaga, classificacao, modalidade, status, matricula, removido_em, "CO_CANDIDATO_ANTERIOR")
      values
        -- Da lista antiga: as linhas anteriores das de hoje.
        ('${ANT_OUTRA}', '${LANTIGA}', 'Enfermeiro', 9, 'Pessoa A0', '${PESSOA}', '${PESSOA}', '101', 1, 'Ampla', null, null, null, null),
        ('${ANT_CONTR}', '${LANTIGA}', 'Enfermeiro', 9, 'Pessoa B0', '${PESSOA}', '${PESSOA}', '101', 2, 'Ampla', null, null, null, null),
        -- Edital 1, por código.
        ('${C(1)}', '${L1}', 'Enfermeiro', 9, 'Pessoa 1', '${PESSOA}', '${PESSOA}', '101', 1, 'Ampla', 'Contratado', 'M1', null, null),
        ('${C(2)}', '${L1}', 'Enfermeiro', 8, 'Pessoa 2', '${PESSOA}', '${PESSOA}', '101', 2, 'Cota', 'Contratado', 'M2', null, null),
        ('${C(3)}', '${L1}', 'Enfermeiro', 7, 'Pessoa 3', '${PESSOA}', '${PESSOA}', '101', 3, 'Ampla', 'Migração', 'M3', null, '${ANT_OUTRA}'),
        ('${C(4)}', '${L1}', 'Enfermeiro', 6, 'Pessoa 4', '${PESSOA}', '${PESSOA}', '101', 4, 'Ampla', 'Contratado', 'M4', null, '${ANT_OUTRA}'),
        ('${C(5)}', '${L1}', 'Médico', 9, 'Pessoa 5', '${PESSOA}', '${PESSOA}', '102', 1, 'Ampla', null, null, null, '${ANT_OUTRA}'),
        ('${C(6)}', '${L1}', 'Médico', 8, 'Pessoa 6', '${PESSOA}', '${PESSOA}', '102', 2, 'Ampla', 'Contratado em outra lista', null, null, null),
        ('${C(7)}', '${L1}', 'Médico', 7, 'Pessoa 7', '${PESSOA}', '${PESSOA}', '102', 3, 'Ampla', 'Contratado', 'M7', now(), null),
        ('${C(8)}', '${L1}', 'Médico', 6, 'Pessoa 8', '${PESSOA}', '${PESSOA}', '102', 4, 'Ampla', null, null, null, '${ANT_CONTR}'),
        -- Edital 2, outra banca: o código da lista é o nome do cargo.
        ('${C(11)}', '${L2}', 'Enfermeiro', 9, 'Pessoa 11', '${PESSOA}', '${PESSOA}', 'ENFERMEIRO(A) 40H', 1, 'Ampla', 'Contratado', 'M11', null, null),
        ('${C(12)}', '${L2}', 'Enfermeiro', 8, 'Pessoa 12', '${PESSOA}', '${PESSOA}', 'Enfermeiro(a)  40h', 2, 'Ampla', 'Contratado', 'M12', null, null),
        ('${C(13)}', '${L2}', 'Enfermeiro', 7, 'Pessoa 13', '${PESSOA}', '${PESSOA}', 'Enfermeiro(a) 40h', 3, 'Ampla', null, null, null, null);
      insert into public."TB_CONTRATACAO_APROVADO"
        ("CO_CANDIDATO_APROVADO", "CO_MONITORAMENTO", "DS_VINCULO", "TP_SITUACAO", "CO_CANDIDATO_CONTRATACAO", "TP_MOTIVO", "DS_MOTIVO", "DS_BASE", "NU_VERSAO_REGRA", "CO_EXECUCAO")
      values
        -- A própria linha: contratada por ela, pela outra lista, ambígua.
        ('${C(1)}', '${E1}', '${VINCULO}', 'CONTRATACAO', '${C(1)}', 'UNICA_ALCANCADA', 'Teste', 'Teste', 1, '${EXECUCAO}'),
        ('${C(2)}', '${E1}', '${VINCULO}', 'OUTRA_LISTA', '${C(1)}', 'AMPLA_ALCANCADA', 'Teste', 'Teste', 1, '${EXECUCAO}'),
        ('${C(4)}', '${E1}', '${VINCULO}', 'AMBIGUO', null, 'NENHUMA_AMPLA', 'Teste', 'Teste', 1, '${EXECUCAO}'),
        ('${C(12)}', '${E2}', '${VINCULO}', 'OUTRA_LISTA', '${C(11)}', 'AMPLA_ALCANCADA', 'Teste', 'Teste', 1, '${EXECUCAO}'),
        -- As linhas anteriores: uma pela outra lista, outra contratada por ela.
        ('${ANT_OUTRA}', '${E1}', '${VINCULO}', 'OUTRA_LISTA', '${ANT_CONTR}', 'HERDADA', 'Teste', 'Teste', 1, '${EXECUCAO}'),
        ('${ANT_CONTR}', '${E1}', '${VINCULO}', 'CONTRATACAO', '${ANT_CONTR}', 'HERDADA', 'Teste', 'Teste', 1, '${EXECUCAO}');
      insert into public."TB_ENTREVISTA" ("CO_AREA", "NO_UNIDADE", "DS_EDITAL", "CO_VAGA", "NO_CANDIDATO", "DS_CHAVE_ORIGEM", "CO_CANDIDATO", "ST_ATIVO") values
        ('sede', 'Unidade A', '1/2026', '101', 'Pessoa 1', 'ent-1', 'c1', 'S'),
        ('sede', 'Unidade A', '1/2026', '101', 'Pessoa 2', 'ent-2', 'c2', 'S');
      insert into public."TL_SYNC_SELECAO" ("CO_SYNC", "DT_FIM", "QT_LINHA", "TP_SITUACAO") values
        ('carga-teste-1', '2026-12-01T10:00:00Z', 7, 'CONCLUIDA');
    `);
    return db;
  }

  /*
    A resposta sem o instante da leitura (gerado_em muda a cada chamada), com as vagas pelo id:
    vagas que empatam na ordem da função (mesmo edital, unidade, cargo e código) saem em
    qualquer ordem, hoje e depois.
  */
  const selecao = async (db: Awaited<ReturnType<typeof comDados>>) =>
    (
      await db.query<{ r: string }>(
        `select (public.get_selecao_da_area('sede')::jsonb - 'gerado_em' - 'vagas'
                 || jsonb_build_object('vagas', (select jsonb_agg(v order by v ->> 'id')
                    from jsonb_array_elements(public.get_selecao_da_area('sede')::jsonb -> 'vagas') v)))::text as r`,
      )
    ).rows[0]?.r;

  it("hoje: aprovados e contratados por vaga, cada ramo da regra", async () => {
    const db = await comDados();
    const vagas = (
      JSON.parse((await selecao(db)) ?? "{}") as {
        vagas: {
          vaga_planilha: string;
          aprovados: number | null;
          contratados: number | null;
          convocados: number | null;
          origem_convocados: string;
        }[];
      }
    ).vagas;
    const por = Object.fromEntries(
      vagas.map((v) => [
        v.vaga_planilha + "|" + v.aprovados,
        [v.aprovados, v.contratados],
      ]),
    );
    expect(vagas.find((v) => v.vaga_planilha === "Vaga 101")).toMatchObject({
      // 1 (contratada por ela) fica; 2 (ela própria pela outra lista) sai; 3 (sem decisão
      // própria, a anterior pela outra lista) sai; 4 (decisão própria ambígua) fica: a
      // decisão da própria linha vale antes da anterior.
      aprovados: 2,
      contratados: 2,
      convocados: 2,
      origem_convocados: "entrevistas",
    });
    // A 2ª vaga de mesmo código não repete os aprovados.
    expect(
      vagas.find((v) => v.vaga_planilha === "Vaga 101 (2ª)"),
    ).toMatchObject({
      aprovados: 0,
      contratados: 0,
    });
    // 5 (anterior pela outra lista) sai; 6 (status) sai; 7 removida; 8 (anterior contratada) fica.
    expect(vagas.find((v) => v.vaga_planilha === "Vaga 102")).toMatchObject({
      aprovados: 1,
      contratados: 0,
    });
    // Por cargo: 11 contratado, 12 pela outra lista (sai), 13 fica.
    const porCargo = vagas.filter(
      (v) => v.vaga_planilha === "Enfermeiro(a) 40h",
    );
    expect(porCargo.map((v) => [v.aprovados, v.contratados]).sort()).toEqual([
      [0, 0],
      [2, 1],
    ]);
    // Sem lista: aprovados e contratados nulos.
    expect(
      vagas.find((v) => v.vaga_planilha === "Vaga 301")?.aprovados,
    ).toBeNull();
    expect(
      vagas.find((v) => v.vaga_planilha === "Sem edital")?.aprovados,
    ).toBeNull();
    expect(Object.keys(por)).toHaveLength(7);
  });

  it("com a migration, a mesma resposta, com e sem o recorte da coordenação", async () => {
    const db = await comDados();
    const antes = await selecao(db);
    await db.exec(`set teste.visiveis = '{${E1}}'`);
    const antesComRecorte = await selecao(db);
    await db.exec(`reset teste.visiveis`);

    await db.exec(migracaoDaSelecao());
    expect(await selecao(db)).toBe(antes);
    await db.exec(`set teste.visiveis = '{${E1}}'`);
    expect(await selecao(db)).toBe(antesComRecorte);
  });

  /*
    A migration 20261215180000 (Painel da Seleção sem os editais inválidos; auditoria das telas
    de 15/12/2026), ainda não aplicada, lida de supabase/migrations/. Imitação: FC_EH_TREINAMENTO
    (o corpo de produção), TD_COLUNA_SEM_MARCA e FC_ATUALIZAR_FONTES_DAS_LEITURAS (a marca da
    leitura não existe no banco de teste).
  */
  it("20261215180000: edital desativado, cancelado ou de treinamento sai; o resto fica igual", async () => {
    const db = await comDados();
    await db.exec(migracaoDaSelecao());
    const E4 = "cccccccc-0000-4000-8000-000000000004";
    await db.exec(`
      create function private."FC_EH_TREINAMENTO"(p_marca text) returns boolean
        language sql immutable set search_path to '' as $$ select coalesce(p_marca, 'N') = 'S' $$;
      create table private."TD_COLUNA_SEM_MARCA" ("NO_FONTE" text, "NO_COLUNA" text);
      insert into private."TD_COLUNA_SEM_MARCA" values ('public.TB_MONITORAMENTO_INDIGENA', 'status_override');
      create function private."FC_ATUALIZAR_FONTES_DAS_LEITURAS"(p_gatilhos boolean default true)
        returns jsonb language sql as $$ select '{}'::jsonb $$;
      insert into public."TB_MONITORAMENTO_INDIGENA" (id, edital, unidade, "CO_AREA", "ST_TREINAMENTO") values
        ('${E4}', '4/2026', 'Unidade D', 'sede', 'S');
      insert into public."TB_SELECAO_VAGA"
        ("CO_AREA", "DS_EDITAL", "DS_VAGA_PLANILHA", "DS_CHAVE_ORIGEM", "CO_MONITORAMENTO", "CO_VAGA", "NO_CARGO", "QT_INSCRITO")
      values ('sede', '4/2026', 'Vaga 401', 'e4-401', '${E4}', '401', 'Treino', 9);
      update public."TB_MONITORAMENTO_INDIGENA" set ativo = false where id = '${E2}';
      update public."TB_MONITORAMENTO_INDIGENA" set status = 'Em andamento', status_override = 'Cancelado' where id = '${E3}';
    `);
    type Vaga = { edital_id: string | null; vaga_planilha: string };
    const vagas = async () =>
      (JSON.parse((await selecao(db)) ?? "{}") as { vagas: Vaga[] }).vagas;
    const doE1 = async () =>
      JSON.stringify((await vagas()).filter((v) => v.edital_id === E1));
    const antesDoE1 = await doE1();
    expect((await vagas()).map((v) => v.vaga_planilha).sort()).toContain(
      "Vaga 401",
    );

    await db.exec(
      readFileSync(
        "supabase/migrations/20261215180000_selecao_sem_editais_invalidos.sql",
        "utf8",
      ),
    );
    expect((await vagas()).map((v) => v.vaga_planilha).sort()).toEqual([
      "Sem edital",
      "Vaga 101",
      "Vaga 101 (2ª)",
      "Vaga 102",
    ]);
    // O edital válido não muda: aprovados, contratados e convocados iguais.
    expect(await doE1()).toBe(antesDoE1);
    // A coluna lida pela função deixa de ficar fora da marca.
    expect(
      (
        await db.query(
          `select count(*)::int as n from private."TD_COLUNA_SEM_MARCA"`,
        )
      ).rows[0],
    ).toEqual({ n: 0 });
  });
});

bloco("selecao-com-pacote-pronto", () => {
  /*
    A migration 20261223180000 (o Painel da Seleção com pacote pronto) na estrutura inteira de
    produção, montada do retrato do banco num Postgres de verdade (PGlite): os gatilhos de versão,
    a marca da leitura e as permissões são os de verdade. Depois de aplicada, o retrato já traz a
    migration; o banco "de antes" é ele com o rollback.
  */
  const NOME = "20261223180000_pacote_pronto_da_selecao.sql";
  const ler = (pasta: string) =>
    readFileSync(`supabase/${pasta}/${NOME}`, "utf8").replace(/\r\n/g, "\n");
  const ADMIN_GLOBAL = "11111111-1111-4111-8111-111111111111";
  const COORDENA = "22222222-2222-4222-8222-222222222222";
  const SEM_PERFIL = "33333333-3333-4333-8333-333333333333";
  const E1 = "cccccccc-0000-4000-8000-000000000001";
  const E2 = "cccccccc-0000-4000-8000-000000000002";
  const LISTA = "dddddddd-0000-4000-8000-000000000001";
  const CANDIDATO = "eeeeeeee-0000-4000-8000-000000000001";

  const antesDaMigration = moldeDeBanco(async () => {
    const db = await supabaseVazio();
    await db.exec(estruturaDoRetrato(lerPartes().retrato));
    await db.exec("reset search_path");
    // Só os dados de apoio: os gatilhos de versão (ENABLE ALWAYS) contam mesmo assim.
    await db.exec(`
      set session_replication_role = replica;
      insert into public."TB_AREA" ("CO_AREA", "NO_AREA", "NO_GRUPO_PLANILHA", "NU_ORDEM") values
        ('sede', 'SEDE', 'SEDE', 1), ('projetos', 'Projetos', 'PROJETOS', 2);
      insert into public."TB_GRUPO_ACESSO" ("CO_GRUPO_ACESSO", "NO_GRUPO_ACESSO", "ST_SISTEMA", "ST_ADMIN_GLOBAL") values
        ('admin', 'Administrador', true, true), ('leitor', 'Leitor', false, false);
      insert into public."TA_GRUPO_ACESSO_RECURSO" ("CO_GRUPO_ACESSO", "NO_RECURSO", "TP_NIVEL") values
        ('leitor', 'selecao', 'leitor');
      insert into public."TB_MONITORAMENTO_INDIGENA" (id, edital, unidade, "CO_AREA") values
        ('${E1}', '1/2026', 'Unidade A', 'sede'), ('${E2}', '2/2026', 'Unidade B', 'sede');
      insert into public."TB_COORDENACAO" ("CO_COORDENACAO", "NO_COORDENACAO", "CO_AREA") values
        ('teste', 'Coordenação de teste', 'sede');
      insert into public."RL_COORDENACAO_EDITAL" ("CO_COORDENACAO", "CO_EDITAL") values ('teste', '${E1}');
      insert into public."TB_PERFIL_USUARIO" (user_id, email, nome, perfil, "CO_COORDENACAO") values
        ('${ADMIN_GLOBAL}', 'admin@exemplo.test', 'Pessoa Um', 'admin', null),
        ('${COORDENA}', 'coordena@exemplo.test', 'Pessoa Dois', 'leitor', 'teste');
      insert into public."TB_SELECAO_VAGA"
        ("CO_AREA", "DS_EDITAL", "DS_VAGA_PLANILHA", "DS_CHAVE_ORIGEM", "CO_MONITORAMENTO", "CO_VAGA", "NO_CARGO", "QT_INSCRITO")
      values
        ('sede', '1/2026', 'Vaga 101', 'e1-101', '${E1}', '101', 'Enfermeiro', 30),
        ('sede', '2/2026', 'Vaga 201', 'e2-201', '${E2}', '201', 'Médico', 20);
      insert into public."TB_LISTA_APROVADO" (id, edital_id, arquivo_nome, arquivo_path, importado_por, vigente) values
        ('${LISTA}', '${E1}', 'l1.xlsx', 'l1', '${ADMIN_GLOBAL}', true);
      insert into public."TB_CANDIDATO_APROVADO"
        (id, lista_id, cargo, nota, nome, created_by, updated_by, codigo_vaga, classificacao, modalidade) values
        ('${CANDIDATO}', '${LISTA}', 'Enfermeiro', 9, 'Pessoa Fictícia', '${ADMIN_GLOBAL}', '${ADMIN_GLOBAL}', '101', 1, 'Ampla');
      reset session_replication_role;
    `);
    // As leituras com marca são dado, não estrutura: só a da Seleção, como está em produção.
    await db.exec(`
      insert into private."TD_LEITURA_POR_MARCA" ("NO_LEITURA", "DS_FUNCOES", "DS_LEITURA", "DS_FONTES_PELA_PESSOA") values
        ('selecao_area', '{get_selecao_da_area}', 'Funil da Seleção por vaga da área.', '{public.TB_PERFIL_USUARIO}');
      insert into public."TB_CHAVE_AUTOMACAO" ("CO_CHAVE", "NO_CHAVE", "DS_MOTIVO", "NU_ORDEM") values
        ('paineis', 'Pacotes dos painéis', 'Chave do banco de teste.', 7);
      select private."FC_ATUALIZAR_FONTES_DAS_LEITURAS"();
    `);
    const { rows } = await db.query<{ aplicada: boolean }>(
      `select to_regclass('private."TA_PAINEL_SELECAO"') is not null as aplicada`,
    );
    if (rows[0]?.aplicada) await db.exec(ler("rollback"));
    return db;
  });

  const entrar = (db: PGlite, pessoa: string) =>
    db.exec(`set request.jwt.claim.sub = '${pessoa}'`);
  type Painel = {
    gerado_em: string;
    versao?: string;
    inalterado?: boolean;
    vagas: {
      vaga: string;
      inscritos: number | null;
      aprovados: number | null;
      contratados: number | null;
    }[];
  };
  async function painel(db: PGlite) {
    const { rows } = await db.query<{ r: Painel }>(
      `select public.get_selecao_da_area('sede') as r`,
    );
    return rows[0]!.r;
  }
  async function comVersao(db: PGlite, versao: string | null = null) {
    const { rows } = await db.query<{ r: Painel }>(
      `select public.get_selecao_da_area_se_mudou('sede', $1) as r`,
      [versao],
    );
    return rows[0]!.r;
  }
  const remontar = async (db: PGlite) =>
    (
      await db.query<{ n: number }>(
        `select private."FC_REMONTAR_PAINEL_SELECAO"() as n`,
      )
    ).rows[0]?.n;
  const montagem = async (db: PGlite) =>
    (
      await db.query<{ r: Painel }>(
        `select "DS_PAYLOAD" as r from private."TA_PAINEL_SELECAO" where "CO_AREA" = 'sede'`,
      )
    ).rows[0]!.r.gerado_em;
  /* Tudo o que a migration mexe, para comparar antes × depois do rollback. */
  const estado = async (db: PGlite) =>
    (
      await db.query(`
        select md5(p.prosrc) as corpo, obj_description(p.oid) as comentario, p.proacl::text as acl,
               (select json_agg(f order by f."NO_LEITURA", f."NO_FONTE") from
                 (select "NO_LEITURA", "NO_FONTE" from private."TD_FONTE_DA_LEITURA") f) as fontes,
               (select json_agg(l order by l."NO_LEITURA") from private."TD_LEITURA_POR_MARCA" l) as leituras,
               (select count(*)::int from pg_trigger t where t.tgname like 'TG_VERSAO_FONTE%') as gatilhos,
               (select count(*)::int from cron.job where jobname = 'agsus_selecao_cache_do_painel') as tarefa,
               (select count(*)::int from public."TB_TAREFA_AGENDADA" where "NO_TAREFA" = 'agsus_selecao_cache_do_painel') as catalogo,
               (select count(*)::int from pg_proc x where x.proname in
                 ('FC_MONTAR_SELECAO_AREA', 'FC_VERSAO_DAS_FONTES', 'FC_REMONTAR_PAINEL_SELECAO')) as funcoes,
               to_regclass('private."TA_PAINEL_SELECAO"')::text as tabela
          from pg_proc p where p.oid = 'public.get_selecao_da_area(text)'::regprocedure`)
    ).rows[0];

  it("a mesma resposta de antes, agora do pacote, e a marca da tela não muda", async () => {
    const db = await antesDaMigration();
    await entrar(db, ADMIN_GLOBAL);
    const antes = await painel(db);
    const marca = (await comVersao(db)).versao;
    expect(antes.vagas).toHaveLength(2);

    await db.exec(ler("migrations"));
    const depois = await painel(db);
    expect({ ...depois, gerado_em: null }).toEqual({
      ...antes,
      gerado_em: null,
    });
    // Duas leituras, o mesmo instante de montagem: veio do pacote.
    expect(depois.gerado_em).toBe(await montagem(db));
    expect((await painel(db)).gerado_em).toBe(depois.gerado_em);
    // A cópia guardada no navegador continua valendo, mesmo depois de refazer o pacote.
    expect(await comVersao(db, marca)).toEqual({
      inalterado: true,
      versao: marca,
    });
    await db.exec(`delete from private."TA_PAINEL_SELECAO"`);
    expect(await remontar(db)).toBe(2);
    expect((await comVersao(db, marca)).inalterado).toBe(true);
  });

  it("mudou uma fonte: a tela mostra o dado novo na hora, antes de o pacote ser refeito", async () => {
    const db = await antesDaMigration();
    await entrar(db, ADMIN_GLOBAL);
    await db.exec(ler("migrations"));
    const vaga = async (codigo: string) =>
      (await painel(db)).vagas.find((v) => v.vaga === codigo);
    expect(await vaga("101")).toMatchObject({ aprovados: 1, contratados: 0 });
    expect(await remontar(db)).toBe(0);

    const mudancas: [string, string, object][] = [
      [
        `update public."TB_CANDIDATO_APROVADO" set status = 'Contratado', matricula = 'M1' where id = '${CANDIDATO}'`,
        "101",
        { contratados: 1 },
      ],
      [
        `update public."TB_SELECAO_VAGA" set "QT_INSCRITO" = 31 where "CO_VAGA" = '101'`,
        "101",
        { inscritos: 31 },
      ],
      [
        `update public."TB_LISTA_APROVADO" set vigente = false where id = '${LISTA}'`,
        "101",
        { aprovados: null },
      ],
    ];
    for (const [sql, codigo, esperado] of mudancas) {
      const velho = await montagem(db);
      await db.exec(
        `set session_replication_role = replica; ${sql}; reset session_replication_role;`,
      );
      expect(await vaga(codigo)).toMatchObject(esperado);
      expect(await montagem(db)).toBe(velho);
      // A rodada refaz as áreas; a seguinte, sem mudança, não faz nada.
      expect(await remontar(db)).toBe(2);
      expect(await vaga(codigo)).toMatchObject(esperado);
      expect((await painel(db)).gerado_em).toBe(await montagem(db));
      expect(await remontar(db)).toBe(0);
    }
  });

  it("o recorte da coordenação e a permissão continuam valendo", async () => {
    const db = await antesDaMigration();
    await db.exec(ler("migrations"));
    // Só o edital da coordenação, montado na hora: nunca o pacote da área inteira.
    await entrar(db, COORDENA);
    const recorte = await painel(db);
    expect(recorte.vagas.map((v) => v.vaga)).toEqual(["101"]);
    expect(recorte.gerado_em).not.toBe(await montagem(db));
    await expect(
      db.query(`select public.get_selecao_da_area('projetos')`),
    ).rejects.toThrow(/Sem acesso a esta área/);
    await entrar(db, SEM_PERFIL);
    await expect(painel(db)).rejects.toThrow(/Sem permissão para Seleção/);
    // Ninguém da API lê o pacote nem chama a montagem, que não confere permissão.
    const { rows } = await db.query<{ papel: string; abre: boolean }>(`
      select papel, has_table_privilege(papel, 'private."TA_PAINEL_SELECAO"', 'select')
                 or has_function_privilege(papel, 'private."FC_MONTAR_SELECAO_AREA"(text, uuid[])', 'execute')
                 or has_function_privilege(papel, 'private."FC_REMONTAR_PAINEL_SELECAO"()', 'execute') as abre
        from unnest(array['anon', 'authenticated', 'service_role']) papel`);
    expect(rows.filter((r) => r.abre)).toEqual([]);
  });

  it("o pacote de mais de 24 h é refeito, a guarda recusa repetir e o rollback desfaz tudo", async () => {
    const db = await antesDaMigration();
    const antes = await estado(db);
    expect(antes).toMatchObject({ tarefa: 0, catalogo: 0, funcoes: 0 });
    await db.exec(ler("migrations"));
    expect(await estado(db)).toMatchObject({
      tarefa: 1,
      catalogo: 1,
      funcoes: 3,
    });
    await db.exec(
      `update private."TA_PAINEL_SELECAO" set "DT_GERACAO" = now() - interval '25 hours' where "CO_AREA" = 'sede'`,
    );
    expect(await remontar(db)).toBe(1);

    await expect(db.exec(ler("migrations"))).rejects.toThrow(
      /mudou desde o retrato/,
    );
    await db.exec("rollback");
    await db.exec(ler("rollback"));
    expect(await estado(db)).toEqual(antes);
    await expect(db.exec(ler("rollback"))).rejects.toThrow(/não é a da/);
    await db.exec("rollback");
  });

  it("o ensaio passa e não deixa rastro", async () => {
    const db = await antesDaMigration();
    const antes = await estado(db);
    await db.exec(ler("ensaios"));
    expect(await estado(db)).toEqual(antes);
  });
});

bloco("relatorio-por-cargo-sem-tokenizar-o-quadro", () => {
  /*
    A migration 20261202180000 (aplicada em 03/12/2026) num Postgres de verdade (PGlite): o
    banco de antes (as funções de produção copiadas do retrato de 02/12) × com a migration,
    guardada sem mudança em tests/fixtures/sql-do-banco/. A guarda, o ensaio e o rollback saíram
    com ela (regra do #712). A ligação de cada nome de vaga com
    a linha do quadro (FC_QUADRO_DA_VAGA) e o relatório "editais por cargo" ficam iguais; os nomes
    passam por cada ramo da regra: lotação no nome, cargo mais específico, duas linhas do mesmo
    cargo sem lotação, resto do nome que contradiz a lotação, nome sem cargo, edital sem quadro.
  */
  const E1 = "aaaaaaaa-1000-4000-8000-000000000001";
  const E2 = "aaaaaaaa-1000-4000-8000-000000000002";
  const Q = (n: number) => `bbbbbbbb-1000-4000-8000-00000000000${n}`;
  const NOMES = [
    "Enfermeiro - Polo Base Bauru",
    "Enfermeiro",
    "Enfermeiro Polo Base Lins",
    "Técnico de Enfermagem 40h",
    "Médico Clínico Geral",
    "Médico",
    "Nutricionista",
    "Nutricionista Marília",
    "Dentista",
  ];

  async function comQuadro() {
    const db = await bancoAntesDoRelatorio();
    await db.exec(`
      insert into public."TB_MONITORAMENTO_INDIGENA" (id, edital, unidade, "CO_AREA", inscritos) values
        ('${E1}', '1/2026', 'DSEI A', 'saude-indigena', 100),
        ('${E2}', '2/2026', 'DSEI B', 'saude-indigena', 50);
      insert into public."TB_QUADRO_VAGA_EDITAL"
        ("CO_QUADRO_VAGA", "CO_MONITORAMENTO", "NU_ORDEM", "NO_CARGO", "NO_LOTACAO", "QT_VAGA_IMEDIATA") values
        ('${Q(1)}', '${E1}', 1, 'Enfermeiro', 'Polo Base Bauru', 11),
        ('${Q(2)}', '${E1}', 2, 'Enfermeiro', 'Polo Base Marília', 12),
        ('${Q(3)}', '${E1}', 3, 'Técnico de Enfermagem', null, 13),
        ('${Q(4)}', '${E1}', 4, 'Médico', null, 14),
        ('${Q(5)}', '${E1}', 5, 'Médico Clínico', null, 15),
        ('${Q(6)}', '${E1}', 6, 'Nutricionista', 'Polo Base Bauru', 16);
      insert into public."TB_SELECAO_VAGA"
        ("CO_AREA", "DS_EDITAL", "DS_VAGA_PLANILHA", "DS_CHAVE_ORIGEM", "CO_MONITORAMENTO", "CO_VAGA", "NO_CARGO", "QT_INSCRITO")
      select 'saude-indigena', '1/2026', n.nome, 'e1-' || n.i, '${E1}', (100 + n.i)::text, n.nome, 10 + n.i
        from unnest(array[${NOMES.map((n) => `'${n}'`).join(", ")}]) with ordinality n(nome, i);
      insert into public."TB_SELECAO_VAGA"
        ("CO_AREA", "DS_EDITAL", "DS_VAGA_PLANILHA", "DS_CHAVE_ORIGEM", "CO_MONITORAMENTO", "CO_VAGA", "NO_CARGO", "QT_INSCRITO")
      values ('saude-indigena', '2/2026', 'Enfermeiro', 'e2-1', '${E2}', '201', 'Enfermeiro', 5);
    `);
    return db;
  }

  const ligacoes = async (db: Awaited<ReturnType<typeof comQuadro>>) =>
    (
      await db.query<{ nome: string; e1: string | null; e2: string | null }>(
        `select n.nome, private."FC_QUADRO_DA_VAGA"($1, n.nome) as e1, private."FC_QUADRO_DA_VAGA"($2, n.nome) as e2
           from unnest($3::text[]) n(nome)
         union all
         select '(nulos)', private."FC_QUADRO_DA_VAGA"($1, null), private."FC_QUADRO_DA_VAGA"(null, 'Enfermeiro')
         order by 1`,
        [E1, E2, NOMES],
      )
    ).rows;
  /* As linhas do relatório como conjunto (a ordem empata em linhas iguais). */
  const relatorio = async (db: Awaited<ReturnType<typeof comQuadro>>) =>
    (
      await db.query<{ r: string }>(
        `select jsonb_agg(l order by l::text)::text as r
           from jsonb_array_elements(private."FC_LINHAS_POR_CARGO_DO_PAINEL"('saude-indigena') -> 'linhas') l`,
      )
    ).rows[0]?.r;

  it("antes: cada ramo da regra liga (ou não) o nome à linha do quadro", async () => {
    const db = await comQuadro();
    const porNome = Object.fromEntries(
      (await ligacoes(db)).map((l) => [l.nome, l.e1]),
    );
    expect(porNome).toEqual({
      "(nulos)": null,
      "Enfermeiro - Polo Base Bauru": Q(1),
      Enfermeiro: null,
      "Enfermeiro Polo Base Lins": null,
      "Técnico de Enfermagem 40h": Q(3),
      "Médico Clínico Geral": Q(5),
      Médico: Q(4),
      Nutricionista: Q(6),
      "Nutricionista Marília": null,
      Dentista: null,
    });
    // Sem quadro no edital, nada liga.
    expect((await ligacoes(db)).every((l) => l.e2 === null)).toBe(true);
    // O relatório leva as vagas do quadro às linhas ligadas.
    const linhas = JSON.parse((await relatorio(db)) ?? "[]") as {
      cargo: string;
      vagas_imediatas: number | null;
    }[];
    expect(
      linhas.find((l) => l.cargo === "Médico Clínico Geral")?.vagas_imediatas,
    ).toBe(15);
    expect(
      linhas.find((l) => l.cargo === "Enfermeiro - Polo Base Bauru")
        ?.vagas_imediatas,
    ).toBe(11);
  });

  it("com a migration: as mesmas ligações e o mesmo relatório", async () => {
    const db = await comQuadro();
    const ligacoesDeHoje = await ligacoes(db);
    const relatorioDeHoje = await relatorio(db);

    await db.exec(migracaoDoRelatorio());
    expect(await ligacoes(db)).toEqual(ligacoesDeHoje);
    expect(await relatorio(db)).toBe(relatorioDeHoje);
    // A função nova responde todos os pares de uma vez, como um por um.
    const { rows } = await db.query<{ nome: string; quadro: string | null }>(
      `select v.nome, v.quadro from private."FC_QUADRO_DAS_VAGAS"(
         array_fill($1::uuid, array[cardinality($2::text[])]), $2::text[]) v order by 1`,
      [E1, NOMES],
    );
    expect(Object.fromEntries(rows.map((r) => [r.nome, r.quadro]))).toEqual(
      Object.fromEntries(
        ligacoesDeHoje
          .filter((l) => l.nome !== "(nulos)")
          .map((l) => [l.nome, l.e1]),
      ),
    );
  });
});

bloco("lista-de-aprovados-sem-remontar-na-leitura", () => {
  /*
    A migration 20261203120000 num Postgres de verdade (PGlite), com as funções de produção
    copiadas do retrato: hoje × migrada (aplicada em 03/12/2026). Com o pacote vencido (uma marca em
    TL_ALTERACAO_CACHE), hoje quem abre a lista remonta e grava o pacote; com a migration, a
    resposta é montada na hora, igual, sem gravar, e quem já tem a versão recebe "inalterado".
    Sem pacote nenhum, continua montando e gravando.
  */
  const ADMIN = "11111111-2222-4333-8444-555555555555";
  const EDITAL = "cccccccc-2000-4000-8000-000000000001";
  const LISTA = "dddddddd-2000-4000-8000-000000000001";
  type BancoDaLista = Awaited<ReturnType<typeof bancoAntesDaLista>>;

  async function comLista() {
    const db = await bancoAntesDaLista();
    await db.exec(`
      insert into public."TB_AREA" ("CO_AREA", "NO_AREA", "NO_GRUPO_PLANILHA", "NU_ORDEM") values
        ('saude-indigena', 'Saúde Indígena', 'SI', 1), ('sede', 'SEDE', 'SEDE', 2), ('projetos', 'Projetos', 'PROJ', 3);
      insert into public."TB_PERFIL_USUARIO" (user_id, email, nome, ativo, p_admin) values
        ('${ADMIN}', 'admin@teste', 'Pessoa Admin', true, true);
      insert into public."TB_MONITORAMENTO_INDIGENA" (id, edital, unidade, "CO_AREA") values
        ('${EDITAL}', '5/2026', 'Unidade A', 'sede');
      insert into public."TB_LISTA_APROVADO" (id, edital_id, arquivo_nome, arquivo_path, importado_por, vigente, importado_em) values
        ('${LISTA}', '${EDITAL}', 'lista.xlsx', 'lista', '${ADMIN}', true, '2026-12-01T10:00:00Z');
      insert into public."TB_CANDIDATO_APROVADO"
        (id, lista_id, cargo, nota, nome, created_by, updated_by, codigo_vaga, classificacao, modalidade, status, matricula)
      values
        ('eeeeeeee-2000-4000-8000-000000000001', '${LISTA}', 'Enfermeiro', 9, 'Pessoa 1', '${ADMIN}', '${ADMIN}', '101', 1, 'Ampla', 'Contratado', 'M1'),
        ('eeeeeeee-2000-4000-8000-000000000002', '${LISTA}', 'Enfermeiro', 8, 'Pessoa 2', '${ADMIN}', '${ADMIN}', '101', 2, 'Ampla', null, null),
        ('eeeeeeee-2000-4000-8000-000000000003', '${LISTA}', 'Médico', 7, 'Pessoa 3', '${ADMIN}', '${ADMIN}', '102', 1, 'Cota', null, null);
      select set_config('request.jwt.claims', '{"sub": "${ADMIN}"}', false);
    `);
    return db;
  }

  type Resposta = {
    versao: string;
    inalterado: boolean;
    cache?: { hit: boolean };
    linhas?: unknown[];
    total?: number;
  };
  const abrir = async (db: BancoDaLista, versao: string | null = null) =>
    (
      await db.query<{ r: Resposta }>(
        `select public.listar_candidatos_aprovados_compacto('sede', $1)::jsonb as r`,
        [versao],
      )
    ).rows[0]!.r;
  /* A resposta sem a versão e o "cache" (o que a tela desenha). */
  const conteudo = async (db: BancoDaLista) =>
    (
      await db.query<{ r: string }>(
        `select (public.listar_candidatos_aprovados_compacto('sede', null)::jsonb - 'versao' - 'cache')::text as r`,
      )
    ).rows[0]!.r;
  const pacote = async (db: BancoDaLista) =>
    (
      await db.query<{ versao: string; total: number }>(
        `select "DS_VERSAO_DADOS" as versao, "QT_CANDIDATOS" as total
           from private."TA_CANDIDATO_APROVADO_AREA" where "CO_AREA" = 'sede'`,
      )
    ).rows[0];
  const marcas = async (db: BancoDaLista) =>
    (
      await db.query<{ n: number }>(
        `select count(*)::integer as n from private."TL_ALTERACAO_CACHE" where "TP_CACHE" = 'APROVADOS' and "CO_AREA" = 'sede'`,
      )
    ).rows[0]!.n;
  /* Uma mudança num candidato e a marca que o gatilho de produção deixaria. */
  const mudar = (db: BancoDaLista) =>
    db.exec(`
      update public."TB_CANDIDATO_APROVADO" set nota = 9.5 where nome = 'Pessoa 2';
      insert into private."TL_ALTERACAO_CACHE" ("TP_CACHE", "CO_AREA", "NO_TABELA_ORIGEM")
      values ('APROVADOS', 'sede', 'TB_CANDIDATO_APROVADO');
    `);

  it("hoje: com o pacote vencido, quem abre a lista remonta e grava", async () => {
    const db = await comLista();
    await abrir(db);
    const primeiro = await pacote(db);
    expect(primeiro?.total).toBe(3);
    await mudar(db);
    // A versão do pacote é o instante da montagem: espera o relógio andar.
    await new Promise((r) => setTimeout(r, 5));
    const resposta = await abrir(db);
    expect(resposta.cache?.hit).toBe(true);
    expect(await marcas(db)).toBe(0);
    expect((await pacote(db))?.versao).not.toBe(primeiro?.versao);
  });

  it("migrada: monta na hora sem gravar, a mesma resposta; quem tem a versão recebe inalterado", async () => {
    const hoje = await comLista();
    await abrir(hoje);
    await mudar(hoje);
    const respostaDeHoje = await conteudo(hoje);

    const db = await comLista();
    await db.exec(migracaoDaLista());
    // Sem pacote nenhum: continua montando e gravando.
    await abrir(db);
    const antes = await pacote(db);
    expect(antes?.total).toBe(3);
    await mudar(db);

    const resposta = await abrir(db);
    expect(resposta.inalterado).toBe(false);
    expect(resposta.cache?.hit).toBe(false);
    expect(resposta.versao).toMatch(
      new RegExp(`^${antes!.versao}\\+1\\.\\d+$`),
    );
    // Não gravou: a marca e o pacote ficam para a rodada agendada.
    expect(await marcas(db)).toBe(1);
    expect(await pacote(db)).toEqual(antes);
    // A mesma resposta que hoje (as linhas já com a mudança).
    expect(await conteudo(db)).toBe(respostaDeHoje);
    expect(JSON.stringify(resposta.linhas)).toContain("9.5");
    // Quem já tem essa versão não monta de novo.
    expect((await abrir(db, resposta.versao)).inalterado).toBe(true);

    // Com o pacote remontado (a rodada agendada), volta a ler o pacote.
    await db.query(`select public.atualizar_cache_aprovados('sede')`);
    const depois = await abrir(db);
    expect(depois.cache?.hit).toBe(true);
    expect(await conteudo(db)).toBe(respostaDeHoje);
  });
});

bloco("banco-novo-do-retrato", () => {
  /*
  O SQL que levanta o Yeendé num Supabase vazio (`npm run db:banco-novo`), montado
  do retrato de produção. A armadilha é a permissão: o Supabase novo dá a anon tudo
  o que nasce em public, e o retrato só traz o que a produção deu. Aqui a cópia é
  comparada, permissão por permissão, com a estrutura aplicada sem esse padrão.
*/
  const partes = lerPartes();

  async function permissoes(db: PGlite): Promise<string[]> {
    const { rows } = await db.query<{ linha: string }>(`
      select linha from (
        select 'funcao ' || p.oid::regprocedure || ' ' || papel as linha
          from pg_catalog.pg_proc p
          join pg_catalog.pg_namespace n on n.oid = p.pronamespace,
               unnest(array['anon', 'authenticated', 'service_role']) papel
         where n.nspname in ('public', 'private', 'arquivo', 'painel')
           and has_function_privilege(papel, p.oid, 'execute')
        union all
        select 'tabela ' || c.oid::regclass || ' ' || papel || ' ' || acao
          from pg_catalog.pg_class c
          join pg_catalog.pg_namespace n on n.oid = c.relnamespace,
               unnest(array['anon', 'authenticated', 'service_role']) papel,
               unnest(array['select', 'insert', 'update', 'delete']) acao
         where n.nspname in ('public', 'private', 'arquivo', 'painel')
           and c.relkind in ('r', 'v', 'm', 'p')
           and has_table_privilege(papel, c.oid, acao)
      ) t order by linha`);
    return rows.map((r) => r.linha);
  }

  let novo: PGlite;
  let esperadas: string[];

  beforeAll(async () => {
    const referencia = await supabaseVazio();
    await referencia.exec(estruturaDoRetrato(partes.retrato));
    await referencia.exec("reset search_path");
    esperadas = await permissoes(referencia);

    novo = await supabaseVazio();
    await novo.exec(PERMISSOES_PADRAO_DO_SUPABASE);
    await novo.exec(montarBancoNovo(partes));
  }, 120_000);

  it("dá a cada papel da API só o que a produção dá", async () => {
    expect(esperadas.length).toBeGreaterThan(300);
    expect(await permissoes(novo)).toEqual(esperadas);
  });

  it("sem tirar o padrão do Supabase, a comparação acusaria função aberta", async () => {
    const aberto = await supabaseVazio();
    await aberto.exec(PERMISSOES_PADRAO_DO_SUPABASE);
    await aberto.exec(estruturaDoRetrato(partes.retrato));
    await aberto.exec("reset search_path");
    expect((await permissoes(aberto)).length).toBeGreaterThan(esperadas.length);
  }, 60_000);

  it("liga o login ao perfil, o tempo real e os arquivos", async () => {
    await novo.exec(`
      insert into public."TB_GRUPO_ACESSO" ("CO_GRUPO_ACESSO", "NO_GRUPO_ACESSO")
      values ('leitor', 'Leitor');
      insert into public."TB_PERFIL_USUARIO" (email, nome, perfil)
      values ('pessoa@exemplo.test', 'Pessoa Fictícia', 'leitor');
      insert into auth.users (id, email)
      values ('00000000-0000-4000-8000-000000000001', 'Pessoa@exemplo.test');`);
    const perfil = await novo.query<{ user_id: string }>(
      `select user_id from public."TB_PERFIL_USUARIO" where email = 'pessoa@exemplo.test'`,
    );
    expect(perfil.rows[0]?.user_id).toBe(
      "00000000-0000-4000-8000-000000000001",
    );
    const { rows } = await novo.query<{ tempo_real: number; baldes: number }>(`
      select (select count(*)::int from pg_publication_tables
               where tablename = 'TB_MONITORAMENTO_INDIGENA') as tempo_real,
             (select count(*)::int from storage.buckets) as baldes`);
    expect(rows[0]).toEqual({ tempo_real: 1, baldes: 2 });
  });

  it("recusa banco que já tem o Yeendé", async () => {
    await expect(novo.exec(partes.antes)).rejects.toThrow(/banco vazio/);
  });

  it("cria as tarefas internas ligadas e as dos robôs desligadas", async () => {
    // O banco de teste não tem pg_cron; outra extensão presente faz o papel dele.
    const sql = tarefasDoBancoNovo(lerTarefas(partes.retrato));
    await novo.exec(sql.replace("extname = 'pg_cron'", "extname = 'plpgsql'"));
    const { rows } = await novo.query<{ jobname: string; active: boolean }>(
      `select jobname, active from cron.job order by jobname`,
    );
    const ligadas = rows.filter((r) => r.active).map((r) => r.jobname);
    expect(ligadas).toContain("agsus_paineis_recalcular_relatorios");
    expect(ligadas.filter((nome) => /robo|envios|alinhar/.test(nome))).toEqual(
      [],
    );
    expect(rows.length).toBeGreaterThan(ligadas.length);
  });

  it("não leva opção que só existe no PostgreSQL 17", () => {
    const sql = montarBancoNovo(partes);
    expect(sql).not.toMatch(/^SET transaction_timeout/m);
    expect(sql).not.toMatch(/^(GRANT|ALTER DEFAULT).*MAINTAIN/m);
  });
});

bloco("copia-anonima", () => {
  /*
  A cópia do banco para o ambiente de desenvolvimento da AgSUS: a identidade sai, o
  resto fica. O teste roda o caminho inteiro em dois bancos em memória, com pessoas
  inventadas fazendo o papel das reais.
*/
  const NOME = "Fulana Beltrana de Teste Sicrano";
  const CPF = "12345678909";
  const EMAIL = "fulana.teste@exemplo.test";
  const EDITAL_DA_COPIA = "00000000-0000-4000-8000-0000000000e1";
  const ANALISE = "00000000-0000-4000-8000-0000000000a1";
  const LISTA = "00000000-0000-4000-8000-0000000000b1";
  const APROVADO = "00000000-0000-4000-8000-0000000000c1";
  const CONTA = "00000000-0000-4000-8000-0000000000d1";

  let origem: PGlite;
  let copia: PGlite;
  let sql: string;

  const leitor = (db: PGlite) =>
    async function* (consulta: string) {
      const { rows } = await db.query<{ linha: Record<string, unknown> }>(
        `select row_to_json(t) as linha from (${consulta}) t`,
      );
      for (const { linha } of rows) yield linha;
    };

  async function gerar(db: PGlite, acessos: string[] = []): Promise<string> {
    const partes: string[] = [];
    await gerarCopia({
      consultar: leitor(db),
      escrever: async (texto: string) => {
        partes.push(texto);
      },
      acessos,
    });
    return partes.join("");
  }

  async function um<T>(db: PGlite, consulta: string): Promise<T> {
    const { rows } = await db.query<T>(consulta);
    expect(rows).toHaveLength(1);
    return rows[0]!;
  }

  beforeAll(async () => {
    const estrutura = montarBancoNovo(lerPartes());
    origem = await supabaseVazio();
    await origem.exec(estrutura);
    await origem.exec(`
      set session_replication_role = replica;
      insert into public."TB_AREA" ("CO_AREA", "NO_AREA", "NO_GRUPO_PLANILHA", "NU_ORDEM")
      values ('sede', 'SEDE', 'SEDE', 1);
      insert into public."TB_GRUPO_ACESSO" ("CO_GRUPO_ACESSO", "NO_GRUPO_ACESSO", "ST_SISTEMA", "ST_ADMIN_GLOBAL")
      values ('master', 'Master', true, true);
      insert into public."TB_PERFIL_USUARIO" (user_id, email, nome, perfil)
      values ('${CONTA}', 'analista@exemplo.test', 'Analista Inventado da Silva', 'master');
      insert into public."TB_CHAVE_AUTOMACAO" ("CO_CHAVE", "NO_CHAVE", "ST_LIGADA", "NU_ORDEM", "DS_MOTIVO")
      values ('robo_de_inscricoes', 'Inscrições', 'S', 1, 'Ligada na produção.'), ('paineis', 'Painéis', 'S', 2, 'Ligada na produção.');
      insert into public."TB_CONFIGURACAO" (chave, valor)
      values ('titulo', 'Yeendé'), ('token_externo', 'nao-pode-sair');
      insert into public."TB_MONITORAMENTO_INDIGENA" (id, edital, unidade, "CO_AREA", vagas_total, responsavel, observacoes, raw_json)
      values ('${EDITAL_DA_COPIA}', '10/2026', 'SEDE', 'sede', 7, 'Analista Inventado da Silva',
              'Ligar para ${NOME}', '{"contato": "${EMAIL}"}');
      insert into public."TB_ANALISE_CURRICULAR" (id, grupo, unidade, edital, codigo_vaga, candidato, cpf_hash, data_nascimento, chave_natural, "CO_PLANILHA", analise)
      values ('${ANALISE}', 'SEDE', 'SEDE', '10/2026', '190001', '${NOME.toUpperCase()}', repeat('a', 64),
              '1984-03-17', '10/2026|190001|${NOME}', 'sede', 'Candidata ${NOME} apresentou laudo.');
      insert into public."TB_EMPREGARE_CANDIDATO" ("CO_VAGA", "DS_CHAVE_CANDIDATO", "TP_CHAVE", "CO_CANDIDATO_EMPREGARE", "NO_CANDIDATO", "DS_EMAIL", "NU_CPF", "NU_TELEFONE", "DT_NASCIMENTO", "DS_HASH_LINHA", "DS_COLUNA_ORIGINAL")
      values ('190001', 'cod:998877', 'CODIGO', '998877', '${NOME}', '${EMAIL}', '${CPF}', '61999998888', '1984-03-17', repeat('b', 64),
              '{"É pessoa com deficiência?": "Não", "Anos de experiência": "4", "Endereço": "Rua Inventada, 10", "CPF": "${CPF}"}');
      insert into public."TB_LISTA_APROVADO" (id, edital_id, arquivo_nome, arquivo_path, importado_por)
      values ('${LISTA}', '10/2026', 'lista.xlsx', 'x/lista.xlsx', '${CONTA}');
      insert into public."TB_CANDIDATO_APROVADO" (id, lista_id, codigo_vaga, cargo, nome, modalidade, classificacao, nota, "CO_ANALISE_CURRICULAR", created_by, updated_by)
      values ('${APROVADO}', '${LISTA}', '190001', 'Analista', '${NOME}', 'Ampla', 1, 87.5, '${ANALISE}', '${CONTA}', '${CONTA}');
      insert into public."TB_LISTA_CLASSIFICACAO" ("CO_MONITORAMENTO", "TP_LISTA", "DS_HASH", "DS_RESULTADO", "NU_VERSAO_REGRA", "CO_REGRA_CLASSIFICACAO", "CO_USUARIO", "QT_ELEGIVEL", "QT_ELIMINADO", "QT_AVISO", "QT_PENDENCIA")
      values ('${EDITAL_DA_COPIA}', 'PRELIMINAR', repeat('c', 64),
              '{"linhas": [{"analise": "${ANALISE}", "nome": "${NOME}", "cpf": "${CPF}", "nota": 87.5, "posicao": 1, "situacao": "EM_VAGA", "obs_livre": "Falar com ${NOME}"}]}',
              1, gen_random_uuid(), '${CONTA}', 1, 0, 0, 0);
      insert into public."TB_HORA_NASCIMENTO_CANDIDATO" ("CO_ANALISE_CURRICULAR", "CO_MONITORAMENTO", "HR_NASCIMENTO", "CO_USUARIO_ATUALIZACAO")
      values ('${ANALISE}', '${EDITAL_DA_COPIA}', '08:30', '${CONTA}');
      reset session_replication_role;`);

    sql = await gerar(origem, ["Dev@exemplo.test"]);
    copia = await supabaseVazio();
    await copia.exec(estrutura);
    await copia.exec(sql);
  }, 120_000);

  it("nenhuma identidade, identificador ou segredo de entrada está no arquivo", () => {
    for (const real of [
      "Fulana",
      "FULANA",
      "Inventado",
      CPF,
      EMAIL,
      "analista@exemplo.test",
      "61999998888",
      "998877",
      "1984-03-17",
      "Rua Inventada",
      "laudo",
      "nao-pode-sair",
      EDITAL_DA_COPIA,
      ANALISE,
      CONTA,
    ])
      expect(sql.includes(real), real).toBe(false);
  });

  it("a mesma pessoa continua ligada em todas as tabelas", async () => {
    const p = await um<Record<string, string>>(
      copia,
      `select a.nome as aprovado, e."NO_CANDIDATO" as inscrita, c.candidato as analise,
              l."DS_RESULTADO" #>> '{linhas,0,nome}' as classificada,
              (l."DS_RESULTADO" #>> '{linhas,0,analise}' = c.id::text)::text as ligada,
              e."NU_CPF" as cpf, l."DS_RESULTADO" #>> '{linhas,0,cpf}' as cpf_da_lista
         from public."TB_CANDIDATO_APROVADO" a
         join public."TB_ANALISE_CURRICULAR" c on c.id = a."CO_ANALISE_CURRICULAR"
         join public."TB_EMPREGARE_CANDIDATO" e on e."CO_VAGA" = a.codigo_vaga
        cross join public."TB_LISTA_CLASSIFICACAO" l`,
    );
    expect(p.inscrita).toBe(p.aprovado);
    expect(p.classificada).toBe(p.aprovado);
    expect(p.analise).toBe(p.aprovado?.toUpperCase());
    expect(p.ligada).toBe("true");
    expect(p.cpf_da_lista).toBe(p.cpf);
  });

  it("edital, vaga, nota, posição e resposta fechada seguem os reais", async () => {
    expect(
      await um(
        copia,
        `select m.edital, m.unidade, m.vagas_total, m.edital_do_aprovado, m.cargo, m.nota::float, m.classificacao, m.ano, m.pcd, m.anos, m.endereco
           from (select m.edital, m.unidade, m.vagas_total, '10/2026' as edital_do_aprovado, a.cargo, a.nota, a.classificacao,
                        extract(year from e."DT_NASCIMENTO")::int as ano,
                        e."DS_COLUNA_ORIGINAL" ->> 'É pessoa com deficiência?' as pcd,
                        e."DS_COLUNA_ORIGINAL" ->> 'Anos de experiência' as anos,
                        e."DS_COLUNA_ORIGINAL" ->> 'Endereço' as endereco
                   from public."TB_MONITORAMENTO_INDIGENA" m, public."TB_CANDIDATO_APROVADO" a, public."TB_EMPREGARE_CANDIDATO" e) m`,
      ),
    ).toEqual({
      edital: "10/2026",
      unidade: "SEDE",
      vagas_total: 7,
      edital_do_aprovado: "10/2026",
      cargo: "Analista",
      nota: 87.5,
      classificacao: 1,
      ano: 1984,
      pcd: "Não",
      anos: "4",
      endereco: "Texto fictício para demonstração.",
    });
  });

  it("robôs ficam desligados e o que não vai fica vazio", async () => {
    expect(
      await um(
        copia,
        `select (select string_agg("ST_LIGADA", '' order by "NU_ORDEM") from public."TB_CHAVE_AUTOMACAO") as chaves,
                (select count(*)::int from public."TB_HORA_NASCIMENTO_CANDIDATO") as horas`,
      ),
    ).toEqual({ chaves: "NS", horas: 0 });
  });

  it("quem foi indicado entra como administrador no primeiro login", async () => {
    await copia.exec(
      `insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000f1', 'dev@exemplo.test')`,
    );
    await copia.exec(
      `select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000f1', false)`,
    );
    expect(await um(copia, `select private.is_master() as ok`)).toEqual({
      ok: true,
    });
  });

  it("cada geração troca por outra pessoa: a chave não se repete", async () => {
    const nome = (texto: string) => /"NO_CANDIDATO":"([^"]+)"/.exec(texto)?.[1];
    expect(nome(sql)).toBeTruthy();
    expect(nome(await gerar(origem))).not.toBe(nome(sql));
  });

  it("o CPF fictício tem dígito verificador errado", async () => {
    const { cpf } = await um<{ cpf: string }>(
      copia,
      `select "NU_CPF" as cpf from public."TB_EMPREGARE_CANDIDATO"`,
    );
    const dv = (base: string) =>
      (([...base].reduce(
        (soma, n, i) => soma + Number(n) * (base.length + 1 - i),
        0,
      ) *
        10) %
        11) %
      10;
    expect(cpf).toMatch(/^\d{11}$/);
    expect(Number(cpf[10])).not.toBe(dv(cpf.slice(0, 10)));
  });

  it("para se sobrar identidade num campo que fica", async () => {
    const db = await supabaseVazio();
    await db.exec(montarBancoNovo(lerPartes()));
    await db.exec(`
      set session_replication_role = replica;
      insert into public."TB_MONITORAMENTO_INDIGENA" (edital, unidade, "CO_AREA", cargos)
      values ('11/2026', 'SEDE', 'sede', 'Vaga de ${NOME}');
      insert into public."TB_CANDIDATO_APROVADO" (lista_id, codigo_vaga, cargo, nome, modalidade, classificacao, nota, created_by, updated_by)
      values (gen_random_uuid(), '1', 'Analista', '${NOME}', 'Ampla', 1, 80, gen_random_uuid(), gen_random_uuid());`);
    const falha: unknown = await gerar(db).catch((erro: unknown) => erro);
    expect(String(falha)).toContain(
      "public.TB_MONITORAMENTO_INDIGENA.cargos (nome): 1 linha(s)",
    );
    expect(String(falha)).not.toContain("Fulana");
  }, 60_000);

  it("toda tabela do banco tem decisão, e as regras apontam para coluna que existe", async () => {
    const existentes = new Set<string>();
    const tabelas = new Set<string>();
    for await (const c of leitor(origem)(CONSULTA_DAS_COLUNAS)) {
      tabelas.add(String(c.tabela));
      existentes.add(`${c.tabela}|${c.nome}`);
    }
    expect([...tabelas].filter((t) => !destinoDaTabela(t))).toEqual([]);
    expect(LEVA.filter((t) => !tabelas.has(t))).toEqual([]);
    expect(
      COLUNAS_COM_REGRA.filter(([t, c]) => !existentes.has(`${t}|${c}`)),
    ).toEqual([]);
  });

  it("conta com o nome do setor não é pessoa; coordenação com nome de pessoa é", () => {
    const conferir = (nome: string) => {
      const a = criarAnonimizador();
      a.nome(nome);
      a.linha("public.TB_COORDENACAO", [], { NO_COORDENACAO: nome });
      return a.vazamento(`Edital da ${nome}`);
    };
    expect(conferir("Unidade de Seleção Inventada")).toBeNull();
    expect(conferir("Gestão da Informação Inventada")).toBeNull();
    expect(conferir(NOME)).toBe("nome");
  });

  it("coluna obrigatória que aponta para outra tabela tem a outra tabela na cópia", async () => {
    const { rows } = await origem.query<{ de: string; para: string }>(`
      select distinct n.nspname || '.' || t.relname as de, np.nspname || '.' || p.relname as para
        from pg_constraint c
        join pg_class t on t.oid = c.conrelid join pg_namespace n on n.oid = t.relnamespace
        join pg_class p on p.oid = c.confrelid join pg_namespace np on np.oid = p.relnamespace
        join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey) and a.attnotnull
       where c.contype = 'f' and n.nspname in ('public', 'private')`);
    expect(rows.length).toBeGreaterThan(50);
    expect(
      rows.filter(
        ({ de, para }) =>
          LEVA.includes(de) && !LEVA.includes(para) && !/^auth\./.test(para),
      ),
    ).toEqual([]);
  });

  it("a data de nascimento nunca sai igual, nem por sorteio", () => {
    const colunas = [
      { nome: "DT_NASCIMENTO", tipo: "date", limite: null, gerada: false },
    ];
    const original = "1984-03-17";
    const iguais = Array.from({ length: 5000 }, () =>
      criarAnonimizador().linha("public.TB_EMPREGARE_CANDIDATO", colunas, {
        DT_NASCIMENTO: original,
      }),
    ).filter(({ DT_NASCIMENTO: nova }) => nova === original);
    expect(iguais).toEqual([]);
  });

  it("o exemplo de CPF no enunciado da pergunta vira zeros; um CPF de verdade para a cópia", () => {
    const a = criarAnonimizador();
    const colunas = [
      {
        nome: "DS_COLUNA_ORIGINAL",
        tipo: "jsonb",
        limite: null,
        gerada: false,
      },
    ];
    const nova = a.linha("public.TB_EMPREGARE_CANDIDATO", colunas, {
      DS_COLUNA_ORIGINAL: {
        "Pergunta 9 - Número do CPF: Ex: 123.456.789-00": "987.654.321-00",
      },
    });
    expect(nova.DS_COLUNA_ORIGINAL).toEqual({
      "Pergunta 9 - Número do CPF: Ex: 000.000.000-00":
        "Texto fictício para demonstração.",
    });
    expect(a.vazamento(JSON.stringify(nova))).toBeNull();
    expect(a.vazamento("CPF 987.654.321-00")).toBe("cpf");
  });

  it("no resultado, modalidade fica, título vira texto e só a pessoa troca de nome", () => {
    const a = criarAnonimizador();
    const colunas = [
      { nome: "DS_RESULTADO", tipo: "jsonb", limite: null, gerada: false },
    ];
    const { DS_RESULTADO: r } = a.linha(
      "public.TB_LISTA_CLASSIFICACAO",
      colunas,
      {
        DS_RESULTADO: {
          modalidades: [{ nome: "Pessoa com deficiência" }],
          titulos: [{ nome: "Especialização em Saúde Inventada" }],
          vagas: [{ listas: { PCD: [{ nome: NOME }] } }],
        },
      },
    );
    expect(r.modalidades[0].nome).toBe("Pessoa com deficiência");
    expect(r.titulos[0].nome).toBe("Texto fictício para demonstração.");
    expect(r.vagas[0].listas.PCD[0].nome).not.toBe(NOME);
    expect(a.vazamento("Vaga para pessoa com deficiência")).toBeNull();
    expect(a.vazamento(NOME)).toBe("nome");
  });

  it("e-mail e CPF de quem nem está no banco também param a cópia", () => {
    const a = criarAnonimizador();
    expect(a.vazamento("fale com outra.pessoa@exemplo.test")).toBe("e-mail");
    expect(a.vazamento("CPF 123.456.789-09")).toBe("cpf");
    expect(a.vazamento(`fale com ${a.email(EMAIL)}`)).toBeNull();
  });

  it("e-mail dentro de configuração é trocado, sem perder a configuração", () => {
    const a = criarAnonimizador();
    const { valor } = a.linha(
      "public.TB_CONFIGURACAO",
      [{ nome: "valor", tipo: "text", limite: null, gerada: false }],
      { chave: "support_email", valor: `Suporte: ${EMAIL}` },
    );
    expect(valor).toMatch(/^Suporte: pessoa\.\w+@exemplo\.invalid$/);
  });

  it("coluna que ninguém conhece vira texto fictício", () => {
    expect(tratamentoPeloNome("DS_NOVIDADE")).toBe("texto");
    expect(tratamentoPeloNome("observacoes")).toBe("texto");
    expect(tratamentoPeloNome("NO_CANDIDATO")).toBe("nome");
    expect(tratamentoPeloNome("NU_CPF")).toBe("cpf");
    const { nome } = criarAnonimizador();
    expect(nome("")).toBe("");
  });
});

bloco("nome-do-responsavel-sem-cadastro", () => {
  /*
    A migration 20261217120000 (aplicada em 17/12/2026) num Postgres de verdade (PGlite): a mesma pessoa escrita de dois
    jeitos na planilha vira um nome só, tenha ou não cadastro. Pessoas inventadas.
  */
  const ARQUIVO = "20261217120000_nome_do_responsavel_sem_cadastro.sql";
  const sql = (pasta: string) =>
    readFileSync(`supabase/${pasta}/${ARQUIVO}`, "utf8").replace(/\r\n/g, "\n");

  const bancoDeAntes = moldeDeBanco(async () => {
    const db = new PGlite();
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema private;
      create table public."TB_AREA" ("CO_AREA" text primary key, "NO_GRUPO_PLANILHA" text);
      insert into public."TB_AREA" values ('saude-indigena', 'Saúde Indígena'), ('projetos', 'Projetos');
      create table public."TB_PERFIL_USUARIO" (id uuid primary key, nome text not null, ativo boolean not null default true);
      insert into public."TB_PERFIL_USUARIO" values
        ('00000000-0000-4000-8000-000000000001', 'Beltrana Inventada dos Santos Souza', true),
        ('00000000-0000-4000-8000-000000000002', 'Ciclana Moura Dias', true),
        ('00000000-0000-4000-8000-000000000003', 'Ciclana Alves Dias', true),
        ('00000000-0000-4000-8000-000000000004', 'Fulano Fictício Rocha', false);
      ${readFileSync("tests/fixtures/banco-antes-do-nome-do-responsavel.sql", "utf8")}
      alter table public."TB_APELIDO_RESPONSAVEL" alter column "CO_APELIDO_RESPONSAVEL" add generated always as identity;
      insert into public."TB_APELIDO_RESPONSAVEL" ("DS_APELIDO", "CO_PERFIL_USUARIO", "CO_AREA")
      values ('Bel', '00000000-0000-4000-8000-000000000001', 'saude-indigena');`);
    return db;
  });

  const nomear = async (db: PGlite, nome: string, grupo = "Saúde Indígena") =>
    (
      await db.query<{ n: string | null }>(
        `select private."FC_NOME_DO_RESPONSAVEL"($1, $2) as n`,
        [nome, grupo],
      )
    ).rows[0]!.n;

  async function comMigration() {
    const db = await bancoDeAntes();
    await db.exec(sql("migrations"));
    await db.exec(`
      insert into public."TB_APELIDO_RESPONSAVEL" ("DS_APELIDO", "NO_RESPONSAVEL", "CO_AREA") values
        ('ZÉLIA T.', 'Zélia Teste', 'saude-indigena'),
        ('RECURSOS XPTO', 'Recurso XPTO', 'saude-indigena');`);
    return db;
  }

  it("antes, a mesma pessoa tinha um nome por grafia", async () => {
    const db = await bancoDeAntes();
    expect(await nomear(db, "BELTRANA  SOUZA")).toBe("BELTRANA  SOUZA");
    expect(await nomear(db, "ZELIA TESTE")).toBe("ZELIA TESTE");
  });

  it.each([
    ["apelido de quem tem cadastro", "BEL", "Beltrana Souza"],
    [
      "nome completo do cadastro",
      "BELTRANA INVENTADA DOS SANTOS SOUZA",
      "Beltrana Souza",
    ],
    ["nome e sobrenome do cadastro", "BELTRANA  SOUZA", "Beltrana Souza"],
    ["apelido de quem não tem cadastro", "Zelia T.", "Zélia Teste"],
    ["equipe com sigla", "RECURSOS XPTO", "Recurso XPTO"],
    [
      "sem cadastro, em maiúsculas",
      "MARIA DAS DORES E SILVA",
      "Maria das Dores e Silva",
    ],
    ["sem cadastro, em minúsculas", "joão teste", "João Teste"],
    ["iniciais soltas", "JOSÉ TESTE S S F", "José Teste S S F"],
    ["já escrito com capricho", "João Victor de Teste", "João Victor de Teste"],
    ["sigla no meio de texto misto", "Equipe UGP", "Equipe UGP"],
    ["perfil inativo não decide", "FULANO ROCHA", "Fulano Rocha"],
    ["duas pessoas de mesmo nome e sobrenome", "CICLANA DIAS", "Ciclana Dias"],
  ])("%s: %s → %s", async (_caso, antes, depois) => {
    const db = await comMigration();
    expect(await nomear(db, antes)).toBe(depois);
    // Passar de novo não muda: recompor duas vezes é inofensivo.
    expect(await nomear(db, depois)).toBe(depois);
  });

  it("o apelido de uma área não vale na outra, e vazio continua vazio", async () => {
    const db = await comMigration();
    expect(await nomear(db, "Bel", "Projetos")).toBe("Bel");
    expect(await nomear(db, "")).toBe("");
  });

  it("o apelido aponta para um perfil ou para um nome, nunca os dois nem nenhum", async () => {
    const db = await comMigration();
    for (const destino of [
      "'00000000-0000-4000-8000-000000000001', 'Outro Nome'",
      "null, null",
      "null, '  '",
    ])
      await expect(
        db.exec(
          `insert into public."TB_APELIDO_RESPONSAVEL" ("DS_APELIDO", "CO_PERFIL_USUARIO", "NO_RESPONSAVEL") values ('x', ${destino})`,
        ),
      ).rejects.toThrow("CK_APELIDORESPONSAVEL_DESTINO");
  });

  it("o rollback devolve a função e a tabela de antes", async () => {
    const db = await comMigration();
    await db.exec(sql("rollback"));
    expect(await nomear(db, "BEL")).toBe("Beltrana Souza");
    expect(await nomear(db, "MARIA TESTE")).toBe("MARIA TESTE");
    await expect(
      db.exec(
        `insert into public."TB_APELIDO_RESPONSAVEL" ("DS_APELIDO") values ('y')`,
      ),
    ).rejects.toThrow("CO_PERFIL_USUARIO");
    // E a migration pode voltar: a guarda reconhece o corpo de antes.
    await db.exec(sql("migrations"));
    expect(await nomear(db, "MARIA TESTE")).toBe("Maria Teste");
  });
});

bloco("versao-limpa-do-gitlab", () => {
  /*
  A versão que vai para o GitLab da AgSUS (scripts/gerar-versao-limpa.mjs): mesmo código, sem
  os arquivos de uso interno. O último teste gera a versão deste repositório inteiro: falha
  quando uma nota nova cita arquivo que não vai ou quando uma regra perde o trecho que trocava.
*/
  const notas = new Map([["css", { titulo: "CSS", area: "front" }]]);

  it("o título da nota vira o texto do link", () => {
    expect(tituloDaNota("# Módulo: Acessos, perfis e permissões\n")).toBe(
      "Acessos, perfis e permissões",
    );
    expect(tituloDaNota("# Planilhas: catálogo e cargas\n")).toBe(
      "Planilhas: catálogo e cargas",
    );
    expect(
      tituloDaNota("# Classificação por dentro: banco, contratos e testes\n"),
    ).toBe("Classificação por dentro");
    expect(tituloDaNota("# Dados pessoais (LGPD)\n")).toBe("Dados pessoais");
  });

  it("[[nota]] vira link no Markdown e caminho no código; nome desconhecido fica", () => {
    expect(converterLinks("Veja [[css]].", "src/ui/README.md", notas)).toBe(
      "Veja [CSS](../../docs/biblioteca/css.md).",
    );
    expect(converterLinks("[[css|estilo]]", "README.md", notas)).toBe(
      "[estilo](docs/biblioteca/css.md)",
    );
    expect(converterLinks("// [[css]]", "src/a.ts", notas)).toBe(
      "// docs/biblioteca/css.md",
    );
    expect(converterLinks("[[sumiu]]", "README.md", notas)).toBe("[[sumiu]]");
  });

  it("tira o teste pelo nome e o import do que não vai; nome que sumiu é erro", () => {
    const fonte = [
      'import { a } from "../scripts/interno.mjs";',
      'import { b } from "../src/b.ts";',
      'bloco("fica", () => { it.each([1])("sai %s", () => {}); it("outro", () => b); });',
      'bloco("sai inteiro", () => a);',
      "",
    ].join("\n");
    const limpo = tirarTestes(
      fonte,
      "tests/x.test.ts",
      ["sai %s", "sai inteiro"],
      (alvo: string) => alvo === "scripts/interno.mjs",
    );
    expect(limpo).not.toMatch(/interno|sai/);
    expect(limpo).toContain('it("outro"');
    expect(() => tirarTestes(fonte, "tests/x.test.ts", ["nada"])).toThrow(
      /nada/,
    );
  });

  it("tira o comando do package.json também de dentro dos outros", () => {
    const pacote = JSON.stringify({
      scripts: { tudo: "npm run a && npm run b && npm run ab", a: "x", b: "y" },
    });
    expect(JSON.parse(tirarComandos(pacote, ["a"])).scripts).toEqual({
      tudo: "npm run b && npm run ab",
      b: "y",
    });
  });

  it("acusa link que não chega a lugar nenhum, fora de bloco de código", () => {
    const existe = (alvo: string) => alvo === "docs/a.md";
    expect(
      linksQuebrados(
        "[a](a.md#x) [b](b.md) [c](https://x.y) `[d](d.md)`",
        "docs/i.md",
        existe,
      ),
    ).toEqual(["docs/i.md → b.md"]);
  });

  it("a versão limpa deste repositório sai inteira, com o código idêntico", () => {
    const origem = new Map(
      execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
        .split("\0")
        .filter((caminho) => caminho && fs.existsSync(caminho))
        .map((caminho) => [caminho, readFileSync(caminho)] as const),
    );
    const modelos = new Map(
      Object.keys(regrasDaVersaoLimpa.MODELOS).map(
        (nome) =>
          [
            nome,
            readFileSync(`scripts/versao-limpa/modelos/${nome}`, "utf8"),
          ] as const,
      ),
    );
    const saida: Map<string, Buffer> = gerarVersaoLimpa(
      origem,
      modelos,
      regrasDaVersaoLimpa,
    );
    const nomes = [...saida.keys()];
    expect(
      nomes.filter((n) => /(^|\/)\.(claude|obsidian|github)\//.test(n)),
    ).toEqual([]);
    expect(nomes).toContain("CONTRIBUTING.md");
    expect(nomes).toContain("src/lib/README.md");
    // Fora comentário que cita nota ou documento, o código do sistema não muda.
    const mudou = nomes.filter(
      (n) =>
        /^(src|api|server|python)\/.*\.(tsx?|js|css|py)$/.test(n) &&
        !saida.get(n)?.equals(origem.get(n) ?? Buffer.alloc(0)),
    );
    const semCitacao = (texto: string) =>
      texto
        .replace(/\[\[([a-z0-9-]+)\]\]/g, "docs/biblioteca/$1.md")
        .replace(/CLAUDE\.md/g, "README.md");
    for (const n of mudou)
      expect(saida.get(n)?.toString(), n).toBe(
        semCitacao(origem.get(n)?.toString() ?? ""),
      );
  });
});

bloco("entrevistas-com-pacote-enxuto", () => {
  /*
    A migration 20261223210000 (o Painel de entrevistas em linhas de valores) na estrutura inteira
    de produção, montada do retrato do banco. O que a tela mostra tem de ser igual ao de antes: os
    dois formatos passam pelo mesmo normalizarPayload. Depois de aplicada, o retrato já traz a
    migration; o banco "de antes" é ele com o rollback.
  */
  const NOME = "20261223210000_pacote_enxuto_das_entrevistas.sql";
  const ler = (pasta: string) =>
    readFileSync(`supabase/${pasta}/${NOME}`, "utf8").replace(/\r\n/g, "\n");
  const ADMIN_GLOBAL = "11111111-1111-4111-8111-111111111111";
  const COORDENA = "22222222-2222-4222-8222-222222222222";
  const SEM_PERFIL = "33333333-3333-4333-8333-333333333333";
  const E1 = "cccccccc-0000-4000-8000-000000000001";
  const E2 = "cccccccc-0000-4000-8000-000000000002";
  const analise = (n: number) => `aaaaaaaa-0000-4000-8000-00000000000${n}`;
  const entrevista = (n: number) => `bbbbbbbb-0000-4000-8000-00000000000${n}`;

  const antesDaMigration = moldeDeBanco(async () => {
    const db = await supabaseVazio();
    await db.exec(estruturaDoRetrato(lerPartes().retrato));
    await db.exec("reset search_path");
    await db.exec(`
      set session_replication_role = replica;
      insert into public."TB_AREA" ("CO_AREA", "NO_AREA", "NO_GRUPO_PLANILHA", "NU_ORDEM") values
        ('sede', 'SEDE', 'SEDE', 1), ('projetos', 'Projetos', 'PROJETOS', 2);
      insert into public."TB_GRUPO_ACESSO" ("CO_GRUPO_ACESSO", "NO_GRUPO_ACESSO", "ST_SISTEMA", "ST_ADMIN_GLOBAL") values
        ('admin', 'Administrador', true, true), ('leitor', 'Leitor', false, false);
      insert into public."TA_GRUPO_ACESSO_RECURSO" ("CO_GRUPO_ACESSO", "NO_RECURSO", "TP_NIVEL") values
        ('leitor', 'entrevistas', 'leitor');
      insert into public."TB_MONITORAMENTO_INDIGENA" (id, edital, unidade, "CO_AREA") values
        ('${E1}', '1/2026', 'Unidade A', 'sede'), ('${E2}', '2/2026', 'Unidade "B" \\ Norte', 'sede');
      insert into public."TB_COORDENACAO" ("CO_COORDENACAO", "NO_COORDENACAO", "CO_AREA") values
        ('teste', 'Coordenação de teste', 'sede');
      insert into public."RL_COORDENACAO_EDITAL" ("CO_COORDENACAO", "CO_EDITAL") values ('teste', '${E1}');
      insert into public."TB_PERFIL_USUARIO" (user_id, email, nome, perfil, "CO_COORDENACAO") values
        ('${ADMIN_GLOBAL}', 'admin@exemplo.test', 'Pessoa Um', 'admin', null),
        ('${COORDENA}', 'coordena@exemplo.test', 'Pessoa Dois', 'leitor', 'teste');
      insert into public."TB_ENTREVISTA"
        ("CO_ENTREVISTA", "CO_AREA", "CO_MONITORAMENTO", "CO_ANALISE_CURRICULAR", "TP_LIGACAO_ANALISE", "NO_UNIDADE",
         "DS_EDITAL", "CO_VAGA", "NO_CANDIDATO", "CO_CANDIDATO", "DS_MODALIDADE", "NO_CARGO", "VL_NOTA_TOTAL",
         "TP_PARECER", "ST_COMPARECEU", "DS_LINK_PLANILHA", "DS_CHAVE_ORIGEM", "DT_ATUALIZACAO")
      values
        ('${entrevista(1)}', 'sede', '${E1}', '${analise(1)}', 'codigo', 'Planilha A', '1/2026', '101', 'Ângela Fictícia', 'C1',
         'Ampla', 'Médico', 9.5, 'APTO', 'S', 'https://exemplo.test/1', 'k1', '2026-12-01T10:00:00Z'),
        ('${entrevista(2)}', 'sede', '${E1}', null, null, 'Planilha A', '1/2026', '101', 'Bento Fictício', 'C2',
         null, 'medico', null, 'SEM_PARECER', null, null, 'k2', '2026-12-01T10:00:00Z'),
        ('${entrevista(3)}', 'sede', '${E2}', '${analise(2)}', 'nome', 'Planilha B', '2/2026', '201', 'Caio Fictício', null,
         'Indígena', 'Área Técnica', 7, 'INAPTO', 'N', null, 'k3', '2026-12-02T10:00:00Z'),
        ('${entrevista(4)}', 'sede', null, null, null, 'Só na planilha', '9/2020', '901', 'Dora Fictícia', 'C4',
         'Ampla', null, 5, 'APTO', 'S', null, 'k4', '2026-12-02T10:00:00Z');
      insert into public."TB_ENTREVISTA_NOTA" ("CO_ENTREVISTA", "NU_ORDEM", "DS_CRITERIO", "VL_NOTA") values
        ('${entrevista(1)}', 1, 'POSTURA (geral)', 5), ('${entrevista(1)}', 2, 'TÉCNICA', 4.5),
        ('${entrevista(3)}', 2, 'TÉCNICA', 3);
      insert into public."TB_ANALISE_CURRICULAR"
        (id, chave_natural, unidade, edital, codigo_vaga, nome_vaga, candidato, id_origem, modalidade_concorrencia,
         status_consolidado, etapa, responsavel_analise, nota_final_ajustada, ativo, "CO_PLANILHA", "CO_AREA")
      values
        ('${analise(1)}', 'n1', 'Unidade A', '1/2026', '101', 'Enfermeiro', 'Ângela Fictícia', 'C1', 'Quilombola', 'Aprovado', 'Final', 'Resp Um', 70, true, 'sede', 'sede'),
        ('${analise(2)}', 'n2', 'Unidade B', '2/2026', '201', null, 'Caio Fictício', null, null, 'Reprovado', null, null, null, false, 'sede', 'sede');
      reset session_replication_role;
    `);
    const { rows } = await db.query<{ aplicada: boolean }>(
      `select to_regprocedure('public.get_entrevistas_enxutas_se_mudou(text, text)') is not null as aplicada`,
    );
    if (rows[0]?.aplicada) await db.exec(ler("rollback"));
    return db;
  });

  const entrar = (db: PGlite, pessoa: string) =>
    db.exec(`set request.jwt.claim.sub = '${pessoa}'`);
  type Resposta = Record<string, unknown> & { versao?: string };
  async function chamar(
    db: PGlite,
    rpc: string,
    versao: string | null = null,
    area = "sede",
  ) {
    const { rows } = await db.query<{ r: Resposta }>(
      `select public.${rpc}($1, $2) as r`,
      [area, versao],
    );
    return rows[0]!.r;
  }
  const antiga = "get_entrevistas_da_area_se_mudou";
  const enxuta = "get_entrevistas_enxutas_se_mudou";
  const naTela = (resposta: Resposta) => ({
    ...normalizarEntrevistas(resposta),
    geradoEm: null,
  });
  const montarPacote = (db: PGlite) =>
    db.exec(
      `insert into private."TL_ALTERACAO_CACHE" ("TP_CACHE", "CO_AREA", "NO_TABELA_ORIGEM") values ('ENTREVISTAS', 'sede', 'TB_ENTREVISTA');
       select public.atualizar_cache_painel_entrevistas()`,
    );

  it("a tela mostra o mesmo de antes, com o pacote pronto e sem ele", async () => {
    const db = await antesDaMigration();
    await entrar(db, ADMIN_GLOBAL);
    await montarPacote(db);
    await db.exec(ler("migrations"));

    const antes = await chamar(db, antiga);
    const depois = await chamar(db, enxuta);
    expect(naTela(antes).entrevistas).toHaveLength(4);
    expect(naTela(depois)).toEqual(naTela(antes));
    // Os textos repetidos vão uma vez, e o código da análise não vai.
    const texto = JSON.stringify(depois);
    expect(texto.split("Quilombola")).toHaveLength(2);
    expect(texto).not.toContain(analise(1));

    // Pacote ainda não montado: na hora, no mesmo formato.
    await db.exec(`delete from private."TA_PAINEL_ENTREVISTA"`);
    expect(naTela(await chamar(db, enxuta))).toEqual(naTela(antes));
  });

  it("traz os aprovados sem entrevista e as listas vazias", async () => {
    const db = await antesDaMigration();
    await db.exec(ler("migrations"));
    const enxugar = async (pacote: object) =>
      (
        await db.query<{ r: unknown }>(
          `select private."FC_ENXUGAR_ENTREVISTAS"($1::json) as r`,
          [JSON.stringify(pacote)],
        )
      ).rows[0]!.r;
    const vazio = {
      schema_version: 1,
      area: "sede",
      gerado_em: "2026-12-01T10:00:00Z",
      ultima_carga: null,
      criterios: [],
      entrevistas: [],
      aprovados_sem_entrevista: [],
    };
    expect(normalizarEntrevistas(await enxugar(vazio))).toEqual(
      normalizarEntrevistas(vazio),
    );
    const aprovado = {
      analise_id: analise(3),
      candidato: "Eva Fictícia",
      codigo: null,
      vaga: "101",
      cargo: "Enfermeiro",
      edital: "1/2026",
      unidade: "Unidade A",
      nota: 80.5,
      modalidade: null,
    };
    const comAprovados = {
      ...vazio,
      aprovados_sem_entrevista: [
        aprovado,
        { ...aprovado, candidato: "Ivo Fictício", codigo: "C7", nota: null },
      ],
    };
    const semCodigo = normalizarEntrevistas(
      comAprovados,
    ).aprovadosSemEntrevista.map((a) => ({ ...a, analise_id: null }));
    expect(
      normalizarEntrevistas(await enxugar(comAprovados)).aprovadosSemEntrevista,
    ).toEqual(semCodigo);
  });

  it("gravar o pacote refaz a versão enxuta, e a marca continua a mesma da leitura de antes", async () => {
    const db = await antesDaMigration();
    await entrar(db, ADMIN_GLOBAL);
    await montarPacote(db);
    await db.exec(ler("migrations"));
    // As leituras com marca são dado, não estrutura: as das entrevistas, como em produção.
    await db.exec(`
      insert into private."TD_LEITURA_POR_MARCA" ("NO_LEITURA", "DS_FUNCOES", "DS_LEITURA") values
        ('entrevistas_pacote', '{get_entrevistas_da_area}', 'Pacote das entrevistas no banco de teste.');
      select private."FC_ATUALIZAR_FONTES_DAS_LEITURAS"();
    `);
    const primeira = await chamar(db, enxuta);
    expect(primeira.versao).toEqual(expect.any(String));
    expect(primeira.versao).toBe((await chamar(db, antiga)).versao);
    expect(await chamar(db, enxuta, primeira.versao)).toEqual({
      inalterado: true,
      versao: primeira.versao,
    });

    await db.exec(
      `update public."TB_ENTREVISTA" set "NO_CARGO" = 'Cargo Novo' where "CO_ENTREVISTA" = '${entrevista(4)}'`,
    );
    await montarPacote(db);
    const segunda = await chamar(db, enxuta, primeira.versao);
    expect(segunda.versao).not.toBe(primeira.versao);
    expect(
      naTela(segunda).entrevistas.find((e) => e.id === entrevista(4))?.cargo,
    ).toBe("Cargo Novo");
  });

  it("a coordenação vê só os editais dela, e sem permissão não vê nada", async () => {
    const db = await antesDaMigration();
    await entrar(db, ADMIN_GLOBAL);
    await montarPacote(db);
    await db.exec(ler("migrations"));

    await entrar(db, COORDENA);
    const dela = naTela(await chamar(db, enxuta));
    expect(dela).toEqual(naTela(await chamar(db, antiga)));
    expect(new Set(dela.entrevistas.map((e) => e.edital))).toEqual(
      new Set(["1/2026"]),
    );

    await expect(chamar(db, enxuta, null, "outra")).rejects.toThrow(
      "Área inválida",
    );
    await entrar(db, SEM_PERFIL);
    await expect(chamar(db, enxuta)).rejects.toThrow("Sem permissão");
    const { rows } = await db.query(`
      select has_function_privilege('anon', 'public.${enxuta}(text, text)', 'execute') as anon,
             has_function_privilege('authenticated', 'public.${enxuta}(text, text)', 'execute') as logado,
             has_function_privilege('authenticated', 'private."FC_ENXUGAR_ENTREVISTAS"(json)', 'execute') as interna`);
    expect(rows[0]).toEqual({ anon: false, logado: true, interna: false });
  });

  it("o ensaio passa e desfaz tudo, e o rollback volta ao que era", async () => {
    const db = await antesDaMigration();
    const sobras = async () =>
      (
        await db.query(`
          select (select count(*)::int from pg_proc where proname in ('FC_ENXUGAR_ENTREVISTAS', '${enxuta}')) as funcoes,
                 (select count(*)::int from pg_attribute where attrelid = 'private."TA_PAINEL_ENTREVISTA"'::regclass
                    and attname = 'DS_PAYLOAD_ENXUTO' and not attisdropped) as colunas`)
      ).rows[0];
    await montarPacote(db);
    await db.exec(ler("ensaios"));
    expect(await sobras()).toEqual({ funcoes: 0, colunas: 0 });
    await db.exec(ler("migrations"));
    expect(await sobras()).toEqual({ funcoes: 2, colunas: 1 });
    await db.exec(ler("rollback"));
    expect(await sobras()).toEqual({ funcoes: 0, colunas: 0 });
  });
});

bloco("datas-de-convocacao-pelo-indice", () => {
  /*
    A migration 20261223233000 (as datas de convocação sem ler a tabela inteira de candidatos) na
    estrutura inteira de produção, montada do retrato do banco. A resposta tem de ser a de antes,
    com data, com carta, com as duas e com a carta herdada da lista anterior. Depois de aplicada, o
    retrato já traz a migration; o banco "de antes" é ele com o rollback.
  */
  const NOME = "20261223233000_datas_de_convocacao_pelo_indice.sql";
  const ler = (pasta: string) =>
    readFileSync(`supabase/${pasta}/${NOME}`, "utf8").replace(/\r\n/g, "\n");
  const ADMIN_GLOBAL = "11111111-1111-4111-8111-111111111111";
  const COORDENA = "22222222-2222-4222-8222-222222222222";
  const SEM_PERFIL = "33333333-3333-4333-8333-333333333333";
  const edital = (n: number) => `cccccccc-0000-4000-8000-00000000000${n}`;
  const lista = (n: number) => `dddddddd-0000-4000-8000-00000000000${n}`;
  const pessoa = (n: number) => `eeeeeeee-0000-4000-8000-00000000000${n}`;
  const carta = (n: number) => `ffffffff-0000-4000-8000-00000000000${n}`;

  const candidato = (
    n: number,
    daLista: number,
    data: string | null,
    anterior: number | null = null,
    removido = false,
  ) =>
    `('${pessoa(n)}', '${lista(daLista)}', 'Enfermeiro', 9, 'Pessoa Fictícia ${n}', '${ADMIN_GLOBAL}', '${ADMIN_GLOBAL}', '101', ${n}, 'Ampla',
      ${data ? `'Convocado', '${data}'` : "null, null"}, ${anterior ? `'${pessoa(anterior)}'` : "null"}, ${removido ? "now()" : "null"})`;

  const antesDaMigration = moldeDeBanco(async () => {
    const db = await supabaseVazio();
    await db.exec(estruturaDoRetrato(lerPartes().retrato));
    await db.exec("reset search_path");
    await db.exec(`
      set session_replication_role = replica;
      insert into public."TB_AREA" ("CO_AREA", "NO_AREA", "NO_GRUPO_PLANILHA", "NU_ORDEM") values
        ('sede', 'SEDE', 'SEDE', 1), ('projetos', 'Projetos', 'PROJETOS', 2);
      insert into public."TB_GRUPO_ACESSO" ("CO_GRUPO_ACESSO", "NO_GRUPO_ACESSO", "ST_SISTEMA", "ST_ADMIN_GLOBAL") values
        ('admin', 'Administrador', true, true), ('leitor', 'Leitor', false, false);
      insert into public."TA_GRUPO_ACESSO_RECURSO" ("CO_GRUPO_ACESSO", "NO_RECURSO", "TP_NIVEL") values
        ('leitor', 'aprovados', 'leitor');
      insert into public."TB_MONITORAMENTO_INDIGENA" (id, edital, unidade, "CO_AREA") values
        ('${edital(1)}', '1/2026', 'Unidade A', 'sede'), ('${edital(2)}', '2/2026', 'Unidade B', 'sede'),
        ('${edital(3)}', '3/2026', 'Unidade C', 'projetos');
      insert into public."TB_COORDENACAO" ("CO_COORDENACAO", "NO_COORDENACAO", "CO_AREA") values
        ('teste', 'Coordenação de teste', 'sede');
      insert into public."RL_COORDENACAO_EDITAL" ("CO_COORDENACAO", "CO_EDITAL") values ('teste', '${edital(1)}');
      insert into public."TB_PERFIL_USUARIO" (user_id, email, nome, perfil, "CO_COORDENACAO") values
        ('${ADMIN_GLOBAL}', 'admin@exemplo.test', 'Pessoa Um', 'admin', null),
        ('${COORDENA}', 'coordena@exemplo.test', 'Pessoa Dois', 'leitor', 'teste');
      insert into public."TB_LISTA_APROVADO" (id, edital_id, arquivo_nome, arquivo_path, importado_por, vigente) values
        ('${lista(1)}', '${edital(1)}', 'l1.xlsx', 'l1', '${ADMIN_GLOBAL}', true),
        ('${lista(2)}', '${edital(2)}', 'l2.xlsx', 'l2', '${ADMIN_GLOBAL}', true),
        ('${lista(3)}', '${edital(3)}', 'l3.xlsx', 'l3', '${ADMIN_GLOBAL}', true),
        ('${lista(4)}', '${edital(1)}', 'l0.xlsx', 'l0', '${ADMIN_GLOBAL}', false);
      -- 1 só data; 2 só carta; 3 data e carta herdada de 7 (lista anterior); 4 nenhuma das duas;
      -- 5 removida; 6 outro edital; 7 lista que saiu; 8 outra área.
      insert into public."TB_CANDIDATO_APROVADO"
        (id, lista_id, cargo, nota, nome, created_by, updated_by, codigo_vaga, classificacao, modalidade,
         status, "DT_CONVOCACAO", "CO_CANDIDATO_ANTERIOR", removido_em)
      values
        ${[
          candidato(1, 1, "2026-12-01"),
          candidato(2, 1, null),
          candidato(3, 1, "2026-12-02", 7),
          candidato(4, 1, null),
          candidato(5, 1, "2026-12-03", null, true),
          candidato(6, 2, "2026-12-04"),
          candidato(7, 4, "2026-11-01"),
          candidato(8, 3, "2026-12-05"),
        ].join(",\n        ")};
      insert into public."TH_CARTA_CONVOCACAO"
        ("CO_CARTA_CONVOCACAO", "CO_MODELO_CARTA", "NU_VERSAO_MODELO", "CO_AREA", "TP_AGRUPAMENTO", "TP_SAIDA", "QT_CANDIDATO", "CO_USUARIO", "DT_EMISSAO")
      values
        ('${carta(1)}', '${carta(9)}', 1, 'sede', 'UNICO', 'PDF', 1, '${ADMIN_GLOBAL}', '2026-11-05T12:00:00Z'),
        ('${carta(2)}', '${carta(9)}', 1, 'sede', 'UNICO', 'PDF', 2, '${ADMIN_GLOBAL}', '2026-12-06T12:00:00Z');
      insert into public."RL_CARTA_CANDIDATO"
        ("CO_CARTA_CONVOCACAO", "CO_CANDIDATO_APROVADO", "CO_MONITORAMENTO", "NU_ORDEM", "NO_CANDIDATO")
      values
        ('${carta(1)}', '${pessoa(7)}', '${edital(1)}', 1, 'Pessoa Fictícia 7'),
        ('${carta(2)}', '${pessoa(3)}', '${edital(1)}', 1, 'Pessoa Fictícia 3'),
        ('${carta(2)}', '${pessoa(2)}', '${edital(1)}', 2, 'Pessoa Fictícia 2');
      reset session_replication_role;
    `);
    const { rows } = await db.query<{ aplicada: boolean }>(
      `select prosrc like '%chamados as (%' as aplicada from pg_proc where oid = 'public.listar_convocacoes_aprovados(text)'::regprocedure`,
    );
    if (rows[0]?.aplicada) await db.exec(ler("rollback"));
    return db;
  });

  const entrar = (db: PGlite, quem: string) =>
    db.exec(`set request.jwt.claim.sub = '${quem}'`);
  type Convocacao = {
    candidato_id: string;
    data_convocacao: string | null;
    cartas: number;
    ultima_carta: string | null;
  };
  async function convocacoes(db: PGlite, area = "sede") {
    const { rows } = await db.query<{ r: Convocacao[] }>(
      `select public.listar_convocacoes_aprovados($1) as r`,
      [area],
    );
    return rows[0]!.r.toSorted((a, b) =>
      a.candidato_id.localeCompare(b.candidato_id),
    );
  }

  // Com as estatísticas em dia, como em produção: é por elas que o banco escolhe o índice.
  const comMuitosCandidatos = (db: PGlite) =>
    db.exec(`
      set session_replication_role = replica;
      insert into public."TB_CANDIDATO_APROVADO"
        (lista_id, cargo, nota, nome, created_by, updated_by, codigo_vaga, classificacao, modalidade)
      select '${lista(2)}', 'Enfermeiro', 5, 'Pessoa Fictícia ' || g, '${ADMIN_GLOBAL}', '${ADMIN_GLOBAL}', '201', g, 'Ampla'
        from generate_series(10, 8000) g;
      reset session_replication_role;
      analyze;
    `);

  it("traz as mesmas datas e cartas de antes, em cada área e no recorte da coordenação", async () => {
    const db = await antesDaMigration();
    const ler3 = async () => {
      await entrar(db, ADMIN_GLOBAL);
      const admin = [await convocacoes(db), await convocacoes(db, "projetos")];
      await entrar(db, COORDENA);
      return [...admin, await convocacoes(db)];
    };
    const antes = await ler3();
    await db.exec(ler("migrations"));
    const depois = await ler3();
    expect(depois).toEqual(antes);

    const [sede, projetos, dela] = depois;
    expect(
      sede!.map((c) => [c.candidato_id, c.data_convocacao, c.cartas]),
    ).toEqual([
      [pessoa(1), "2026-12-01", 0],
      [pessoa(2), null, 1],
      [pessoa(3), "2026-12-02", 2],
      [pessoa(6), "2026-12-04", 0],
    ]);
    expect(projetos!.map((c) => c.candidato_id)).toEqual([pessoa(8)]);
    expect(dela!.map((c) => c.candidato_id)).toEqual([1, 2, 3].map(pessoa));

    await entrar(db, SEM_PERFIL);
    await expect(convocacoes(db)).rejects.toThrow("Sem permissão");
  });

  it("não lê a tabela inteira de candidatos para achar quem foi convocado", async () => {
    const db = await antesDaMigration();
    await comMuitosCandidatos(db);
    await entrar(db, ADMIN_GLOBAL);
    const paginas = async () => {
      await convocacoes(db);
      const { rows } = await db.query<{
        "QUERY PLAN": { Plan: Record<string, number> }[];
      }>(
        `explain (analyze, buffers, format json) select public.listar_convocacoes_aprovados('sede')`,
      );
      const plano = rows[0]!["QUERY PLAN"][0]!.Plan;
      return (
        (plano["Shared Hit Blocks"] ?? 0) + (plano["Shared Read Blocks"] ?? 0)
      );
    };
    const { rows } = await db.query<{ n: number }>(
      `select (pg_relation_size('public."TB_CANDIDATO_APROVADO"') / 8192)::int as n`,
    );
    const daTabela = rows[0]!.n;
    expect(await paginas()).toBeGreaterThan(daTabela);
    await db.exec(ler("migrations"));
    expect(await paginas()).toBeLessThan(daTabela);
  });

  it("o ensaio passa e desfaz tudo, e o rollback volta ao que era", async () => {
    const db = await antesDaMigration();
    const estado = async () =>
      (
        await db.query(`
          select md5(p.prosrc) as corpo, obj_description(p.oid) as comentario, p.proacl::text as acl, p.prosecdef as definer,
                 (select reloptions::text from pg_class where oid = 'public."TB_CANDIDATO_APROVADO"'::regclass) as limpeza
            from pg_proc p where p.oid = 'public.listar_convocacoes_aprovados(text)'::regprocedure`)
      ).rows[0];
    await comMuitosCandidatos(db);
    const antes = await estado();
    await db.exec(ler("ensaios"));
    expect(await estado()).toEqual(antes);
    await db.exec(ler("migrations"));
    expect(await estado()).toMatchObject({
      limpeza: "{autovacuum_vacuum_scale_factor=0.02}",
    });
    await db.exec(ler("rollback"));
    expect(await estado()).toEqual(antes);
    // Sobre um corpo que mudou, a migration para em vez de passar por cima.
    await db.exec(ler("migrations"));
    await expect(db.exec(ler("migrations"))).rejects.toThrow("mudou desde");
  });
});
