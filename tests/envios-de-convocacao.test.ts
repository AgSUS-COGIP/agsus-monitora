import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const NOME = "20261203135744_criar_fila_de_envios_de_convocacoes.sql";
const EDITAL = "00000000-0000-4000-a000-000000000001";
const CANDIDATO = "00000000-0000-4000-a000-000000000002";
const LOTE = "00000000-0000-4000-a000-000000000003";
const ENTREVISTA = "00000000-0000-4000-a000-000000000004";
const SEM_EMAIL = "00000000-0000-4000-a000-000000000005";
const OUTRO_LOTE = "00000000-0000-4000-a000-000000000006";
const ASSUNTO = "Convocação do edital fictício";
const MENSAGEM = "Confira as instruções do teste.";
let db: PGlite;

beforeAll(async () => {
  db = await PGlite.create();
  await db.exec(`
    create schema private; create schema auth;
    create role anon; create role authenticated; create role service_role;
    create function auth.uid() returns uuid language sql stable as $$ select '00000000-0000-4000-a000-000000000099'::uuid $$;
    create table public."TB_LISTA_APROVADO" (id uuid primary key, edital_id text, ativo boolean, vigente boolean);
    create table public."TB_CANDIDATO_APROVADO" (id uuid primary key, lista_id uuid, nome text, "CO_ANALISE_CURRICULAR" uuid, removido_em timestamptz, status text);
    create table public."TB_ENTREVISTA" ("CO_ENTREVISTA" uuid, "NO_CANDIDATO" text, "CO_ANALISE_CURRICULAR" uuid, "CO_MONITORAMENTO" uuid, "ST_ATIVO" text, "TP_ORIGEM" text, "ST_COMPARECEU" text, "DT_CONCLUSAO" timestamptz);
    create table public."TB_ANALISE_CURRICULAR" (id uuid, ativo boolean, codigo_vaga text, id_origem text, "CO_AREA" text);
    create table public."TB_MONITORAMENTO_INDIGENA" (id uuid, "CO_AREA" text);
    create table public."TB_EMPREGARE_CANDIDATO" ("DS_EMAIL" text, "CO_VAGA" text, "CO_CANDIDATO_EMPREGARE" text, "ST_REGISTRO_ATIVO" text);
    create function private.pode_recurso(text, integer) returns boolean language sql stable as $$ select current_setting('teste.autoriza', true) = 'sim' $$;
    create function private."FC_EXIGIR_AREA_EDITAL"(text) returns void language plpgsql stable as $$ begin if $1 <> '${EDITAL}' then raise exception 'Fora do edital' using errcode='42501'; end if; end $$;
    create function private."FC_EXIGIR_ENTREVISTAS_EDITAL"(uuid, integer) returns text language plpgsql stable as $$ begin perform private."FC_EXIGIR_AREA_EDITAL"($1::text); if not coalesce(private.pode_recurso('entrevista', 2), false) then raise exception 'Sem acesso' using errcode='42501'; end if; return 'sede'; end $$;
    create function private."FC_LISTA_CONVOCACAO_VIGENTE"(uuid) returns uuid language sql stable as $$ select $1 $$;
    create function private."FC_CONVOCADOS_DA_LISTA"(uuid) returns setof uuid language sql stable as $$ select '${CANDIDATO}'::uuid where $1 = '${EDITAL}'::uuid $$;
    insert into public."TB_LISTA_APROVADO" values ('${LOTE}', '${EDITAL}', true, true);
    insert into public."TB_CANDIDATO_APROVADO" values ('${CANDIDATO}', '${LOTE}', 'Candidato Teste', '${CANDIDATO}', null, null), ('${SEM_EMAIL}', '${LOTE}', 'Sem contato', null, null, null);
    insert into public."TB_ENTREVISTA" values ('${ENTREVISTA}', 'Candidato Teste', '${CANDIDATO}', '${EDITAL}', 'S', 'sistema', null, null);
    insert into public."TB_MONITORAMENTO_INDIGENA" values ('${EDITAL}', 'sede');
    insert into public."TB_ANALISE_CURRICULAR" values ('${CANDIDATO}', true, 'v1', 'c1', 'sede');
    insert into public."TB_EMPREGARE_CANDIDATO" values ('aviso@example.org', 'v1', 'c1', 'S'), ('outro@example.org', 'v2', 'c1', 'S');
  `);
  await db.exec(readFileSync(`tests/fixtures/sql-do-banco/${NOME}`, "utf8"));
});

afterAll(async () => {
  await db?.close();
});

async function previa(tipo: string, ids: string[]) {
  const r = await db.query<{
    previa: {
      confirmacao: string;
      destinatarios: { email: string | null; motivo: string | null }[];
    };
  }>("select public.prever_envios_convocacao($1,$2,$3,$4,$5) as previa", [
    EDITAL,
    tipo,
    ids,
    ASSUNTO,
    MENSAGEM,
  ]);
  return r.rows[0]!.previa;
}

async function enfileirar(
  lote: string,
  confirmacao: string,
  tipo = "contratacao",
  id = CANDIDATO,
) {
  return db.query<{ lote: string }>(
    "select public.enfileirar_envios_convocacao($1,$2,$3,$4,$5,$6,$7) as lote",
    [lote, EDITAL, tipo, [id], ASSUNTO, MENSAGEM, confirmacao],
  );
}

describe("fila de e-mails de convocações", () => {
  // O que o ensaio conferia (saiu com a migration aplicada, regra do #712): só o robô
  // (service_role) pega e conclui envios; o navegador só prevê e lista.
  it("privilégios: o robô pega e conclui, o navegador só prevê e lista", async () => {
    const pode = async (
      papel: string,
      objeto: string,
      tipo: "function" | "table",
    ) =>
      (
        await db.query<{ p: boolean }>(
          tipo === "function"
            ? "select has_function_privilege($1, $2, 'execute') as p"
            : "select has_table_privilege($1, $2, 'select') as p",
          [papel, objeto],
        )
      ).rows[0]!.p;
    expect(
      await pode(
        "anon",
        "public.prever_envios_convocacao(uuid,text,uuid[],text,text)",
        "function",
      ),
    ).toBe(false);
    expect(
      await pode(
        "authenticated",
        "public.reivindicar_envio_convocacao()",
        "function",
      ),
    ).toBe(false);
    expect(
      await pode(
        "authenticated",
        "public.concluir_envio_convocacao(uuid,uuid,text)",
        "function",
      ),
    ).toBe(false);
    expect(
      await pode("authenticated", 'private."TL_ENVIO_CONVOCACAO"', "table"),
    ).toBe(false);
    expect(
      await pode(
        "service_role",
        "public.reivindicar_envio_convocacao()",
        "function",
      ),
    ).toBe(true);
    expect(
      await pode(
        "authenticated",
        "public.listar_envios_convocacao(uuid,text,integer)",
        "function",
      ),
    ).toBe(true);
  });

  it("valida a autorização e resolve apenas o endereço do cadastro da vaga certa", async () => {
    await expect(previa("contratacao", [CANDIDATO])).rejects.toMatchObject({
      code: "42501",
    });
    await db.exec("set teste.autoriza = 'sim'");
    expect(
      (await previa("contratacao", [CANDIDATO, SEM_EMAIL])).destinatarios,
    ).toEqual([
      expect.objectContaining({ email: "aviso@example.org", motivo: null }),
      expect.objectContaining({
        email: null,
        motivo: "Sem e-mail verificável no Empregare",
      }),
    ]);
    expect(
      (await previa("entrevista", [ENTREVISTA])).destinatarios[0]?.email,
    ).toBe("aviso@example.org");
    await expect(
      db.query("select public.listar_envios_convocacao($1,$2,0)", [
        OUTRO_LOTE,
        "contratacao",
      ]),
    ).rejects.toMatchObject({ code: "42501" });
  });

  it("recusa a prévia alterada, registra um único lote e mostra uma falha confirmada", async () => {
    await db.exec("set teste.autoriza = 'sim'");
    const { confirmacao } = await previa("contratacao", [CANDIDATO]);
    await expect(enfileirar(LOTE, confirmacao)).rejects.toMatchObject({
      code: "PT503",
    });
    await db.exec(
      'update private."TB_CONFIG_ENVIO_CONVOCACAO" set "ST_FILA_ATIVA" = true',
    );
    await db.exec(
      `update public."TB_EMPREGARE_CANDIDATO" set "DS_EMAIL" = 'novo@example.org' where "CO_VAGA" = 'v1'`,
    );
    await expect(enfileirar(LOTE, confirmacao)).rejects.toMatchObject({
      code: "PT409",
    });
    const atual = await previa("contratacao", [CANDIDATO]);
    expect((await enfileirar(LOTE, atual.confirmacao)).rows[0]?.lote).toBe(
      LOTE,
    );
    expect((await enfileirar(LOTE, atual.confirmacao)).rows[0]?.lote).toBe(
      LOTE,
    );
    await expect(
      enfileirar(OUTRO_LOTE, atual.confirmacao),
    ).rejects.toMatchObject({ code: "PT409" });

    const {
      rows: [processamento],
    } = await db.query<{ item: { id: string; token: string; email: string } }>(
      "select public.reivindicar_envio_convocacao() as item",
    );
    expect(processamento?.item.email).toBe("novo@example.org");
    const vazio = await db.query<{ item: unknown }>(
      "select public.reivindicar_envio_convocacao() as item",
    );
    expect(vazio.rows[0]?.item).toBeNull();
    const { id, token } = processamento!.item;
    expect(
      (
        await db.query<{ ok: boolean }>(
          "select public.concluir_envio_convocacao($1,$2,$3) as ok",
          [id, token, "DESTINATARIO_RECUSADO"],
        )
      ).rows[0]?.ok,
    ).toBe(true);
    const { rows } = await db.query<{ itens: unknown[] }>(
      "select public.listar_envios_convocacao($1,$2,0) as itens",
      [EDITAL, "contratacao"],
    );
    expect(rows[0]?.itens).toEqual([
      expect.objectContaining({
        situacao: "FALHOU",
        assunto: ASSUNTO,
        resultado: "DESTINATARIO_RECUSADO",
      }),
    ]);
  });

  it("cancela um envio quando o endereço revisado já não vale", async () => {
    await db.exec("set teste.autoriza = 'sim'");
    const atual = await previa("entrevista", [ENTREVISTA]);
    await enfileirar(OUTRO_LOTE, atual.confirmacao, "entrevista", ENTREVISTA);
    await db.exec(
      `update public."TB_EMPREGARE_CANDIDATO" set "DS_EMAIL" = 'alterado@example.org' where "CO_VAGA" = 'v1'`,
    );
    const { rows } = await db.query<{ item: unknown }>(
      "select public.reivindicar_envio_convocacao() as item",
    );
    expect(rows[0]?.item).toEqual({ cancelado: true });
  });
});
