/*
  Banco de teste do cancelamento de edital (migration 20261209120000), num Postgres de verdade
  (PGlite).

  O que é de verdade: a migration, como está em supabase/migrations/ (enquanto pendente; aplicada,
  ela vai sem mudança para tests/fixtures/sql-do-banco/), a tabela do histórico do cronograma e as
  funções de que ela depende, como estão em produção (supabase/esquema-atual.sql):
  FC_EH_TREINAMENTO e FC_TEXTO_SEGURO_DO_AVISO.

  O que é imitação: os papéis; a sessão (auth.uid() lê teste.uid, auth.jwt() devolve o e-mail de
  teste.email); o nível em nucleo (private.pode_recurso lê teste.nivel: 0 sem acesso, 1 leitor, 2
  editor); quem substitui listas (FC_PODE_SUBSTITUIR_LISTA lê teste.substitui); a área do edital
  (FC_PODE_VER_EDITAL esconde o id de teste.esconder); o autor da sessão; o retrato do cronograma
  (vazio) e os contratados (contados da lista vigente); as tabelas do edital, das listas, dos
  candidatos e dos pedidos, só com as colunas lidas. Dados fictícios, exceto o id do 88/2026, que a
  migration conhece pelo id.
*/
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { moldeDeBanco } from "./molde-de-banco.ts";
import { lembrarBanco } from "./bancos-abertos.ts";

export type Banco = PGlite;

export const NOME_DA_MIGRATION = "20261209120000_cancelar_edital.sql";

const ler = (caminho: string) =>
  readFileSync(caminho, "utf8").replace(/\r\n/g, "\n");
export const migration = () => ler(`supabase/migrations/${NOME_DA_MIGRATION}`);
export const rollback = () => ler(`supabase/rollback/${NOME_DA_MIGRATION}`);

const RETRATO = ler("supabase/esquema-atual.sql");

function doRetrato(cabecalho: string, fim: string): string {
  const inicio = RETRATO.indexOf(cabecalho);
  if (inicio < 0) throw new Error(`Sem ${cabecalho} no retrato`);
  const ate = RETRATO.indexOf(fim, inicio);
  return RETRATO.slice(inicio, ate + fim.length);
}
const funcao = (nome: string) => doRetrato(`CREATE FUNCTION ${nome}(`, "\n$$;");

export const USUARIO = "22222222-2222-4222-8222-222222222222";

/** Os editais fictícios (o primeiro tem o id do 88/2026, que a migration confere). */
export const E = {
  /** Cancelado pelo status excepcional, com lista vigente de 3 candidatos: o caso do 88. */
  oitentaEOito: "8db4e70a-e4fa-48e5-a1f8-1f914deca6b2",
  /** Cancelado pelo status excepcional, sem lista. */
  canceladoSemLista: "bbbbbbbb-0000-4000-8000-000000000002",
  /** Em andamento, com lista vigente e ativa, sem status: cancelável por quem edita. */
  emAndamento: "bbbbbbbb-0000-4000-8000-000000000003",
  /** Em andamento, com lista que tem um Contratado: exige quem substitui listas. */
  comContratado: "bbbbbbbb-0000-4000-8000-000000000004",
  /** Suspenso (status excepcional), sem lista: cancelar e desfazer devolvem o Suspenso. */
  suspenso: "bbbbbbbb-0000-4000-8000-000000000005",
  /** Edital de treinamento: não se cancela. */
  treinamento: "bbbbbbbb-0000-4000-8000-000000000006",
} as const;

export const LISTA = {
  oitentaEOito: "cccccccc-0000-4000-8000-000000000001",
  emAndamento: "cccccccc-0000-4000-8000-000000000003",
  comContratado: "cccccccc-0000-4000-8000-000000000004",
} as const;

const INFRAESTRUTURA = String.raw`
create role anon;
create role authenticated;
create role service_role;
create schema private;
create schema auth;

create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('teste.uid', true), '')::uuid
$$;
create function auth.jwt() returns jsonb language sql stable as $$
  select jsonb_build_object('email', nullif(current_setting('teste.email', true), ''))
$$;
create function private.pode_recurso(p_recurso text, p_minimo integer default 1)
returns boolean language sql stable as $$
  select p_recurso = 'nucleo'
     and coalesce(nullif(current_setting('teste.nivel', true), ''), '0')::integer >= greatest(1, p_minimo)
$$;
create function private."FC_PODE_VER_EDITAL"(p_edital uuid) returns boolean language sql stable as $$
  select p_edital::text is distinct from nullif(current_setting('teste.esconder', true), '')
$$;
create function private."FC_PODE_SUBSTITUIR_LISTA"() returns boolean language sql stable as $$
  select coalesce(nullif(current_setting('teste.substitui', true), ''), 'nao') = 'sim'
$$;
create function private.autor_da_sessao(out email text, out nome text) language sql stable as $$
  select nullif(current_setting('teste.email', true), ''), 'Pessoa de teste'
$$;
create function private.snapshot_monitoramento_cronograma(p_monitoramento_id uuid)
returns jsonb language sql stable as $$ select '[]'::jsonb $$;

create table public."TB_MONITORAMENTO_INDIGENA" (
  id uuid primary key, edital text not null, status text, etapa text,
  status_override text, etapa_override text, status_override_motivo text,
  status_override_data date, status_override_previsao_retomada date,
  contratados integer not null default 0, ativo boolean not null default true,
  "ST_TREINAMENTO" character varying(1) default 'N' not null,
  updated_by uuid, updated_at timestamptz not null default now());
create table public."TB_LISTA_APROVADO" (
  id uuid primary key default gen_random_uuid(), edital_id text not null,
  ativo boolean not null default true, vigente boolean not null default true,
  "TP_ORIGEM" character varying(15) not null default 'XLSX',
  importado_em timestamptz not null default now(),
  substituido_por uuid, substituido_em timestamptz, updated_at timestamptz not null default now(),
  "DS_EMAIL_SUBSTITUICAO" character varying(320), "NO_USUARIO_SUBSTITUICAO" character varying(255));
create unique index listas_aprovados_edital_vigente_uidx
  on public."TB_LISTA_APROVADO" (edital_id) where (vigente is true);
create table public."TB_CANDIDATO_APROVADO" (
  id uuid primary key default gen_random_uuid(), lista_id uuid not null, nome text not null,
  status text, matricula text, sub_judice boolean not null default false, removido_em timestamptz);
create table public."TB_PEDIDO_CASAMENTO_LISTA" (
  "CO_PEDIDO" uuid primary key default gen_random_uuid(), "CO_MONITORAMENTO" uuid not null,
  "TP_ORIGEM" character varying(15) not null);

create function private."FC_ATUALIZAR_CONTRATADOS_DO_EDITAL"(p_edital uuid)
returns integer language plpgsql as $$
begin
  update public."TB_MONITORAMENTO_INDIGENA" m
     set contratados = (select count(*) from public."TB_LISTA_APROVADO" l
                          join public."TB_CANDIDATO_APROVADO" c on c.lista_id = l.id and c.removido_em is null
                         where l.edital_id = p_edital::text and l.vigente
                           and c.status in ('Contratado', 'Migração'))
   where m.id = p_edital;
  return 1;
end;
$$;
`;

async function montar(): Promise<Banco> {
  const db = lembrarBanco(await PGlite.create());
  await db.exec(INFRAESTRUTURA);
  await db.exec(
    doRetrato('CREATE TABLE public."TH_CRONOGRAMA_MONIT_INDIG" (', "\n);"),
  );
  for (const nome of [
    'private."FC_EH_TREINAMENTO"',
    'private."FC_TEXTO_SEGURO_DO_AVISO"',
  ])
    await db.exec(funcao(nome));

  const cancelado = {
    status: "Cancelado",
    status_override: "Cancelado",
    status_override_motivo:
      "Decisão do conselho distrital, por ofício fictício.",
    status_override_data: "2026-10-22",
  };
  const editais: [string, string, Record<string, string | null>][] = [
    [E.oitentaEOito, "88/2026", cancelado],
    [E.canceladoSemLista, "61/2099", cancelado],
    [E.emAndamento, "62/2099", {}],
    [E.comContratado, "63/2099", {}],
    [
      E.suspenso,
      "64/2099",
      {
        status: "Suspenso",
        status_override: "Suspenso",
        status_override_motivo: "Suspenso por decisão fictícia.",
        status_override_data: "2026-09-01",
      },
    ],
    [E.treinamento, "991/2099", { ST_TREINAMENTO: "S" }],
  ];
  for (const [id, edital, extra] of editais)
    await db.query(
      `insert into public."TB_MONITORAMENTO_INDIGENA"
         (id, edital, status, etapa, status_override, status_override_motivo, status_override_data, "ST_TREINAMENTO")
       values ($1, $2, $3, 'Período de inscrição', $4, $5, $6::date, $7)`,
      [
        id,
        edital,
        extra.status ?? "Em andamento",
        extra.status_override ?? null,
        extra.status_override_motivo ?? null,
        extra.status_override_data ?? null,
        extra.ST_TREINAMENTO ?? "N",
      ],
    );
  await db.query(
    `insert into public."TB_LISTA_APROVADO" (id, edital_id) values
       ($1, $2), ($3, $4), ($5, $6)`,
    [
      LISTA.oitentaEOito,
      E.oitentaEOito,
      LISTA.emAndamento,
      E.emAndamento,
      LISTA.comContratado,
      E.comContratado,
    ],
  );
  await db.query(
    `insert into public."TB_CANDIDATO_APROVADO" (lista_id, nome, status, matricula) values
       ($1, 'Candidata A', null, null), ($1, 'Candidato B', null, null), ($1, 'Candidata C', null, null),
       ($2, 'Candidato D', null, null), ($2, 'Candidata E', null, null),
       ($3, 'Candidato F', 'Contratado', 'M-1'), ($3, 'Candidata G', null, null)`,
    [LISTA.oitentaEOito, LISTA.emAndamento, LISTA.comContratado],
  );
  await db.exec(
    `update public."TB_MONITORAMENTO_INDIGENA" set contratados = 1 where id = '${E.comContratado}'`,
  );
  return db;
}

/** O banco de hoje, sem a migration (clone de um molde por arquivo). */
export const bancoDeHoje = moldeDeBanco(montar);

/** O banco com a migration aplicada. */
export async function bancoMigrado(): Promise<Banco> {
  const db = await bancoDeHoje();
  await db.exec(migration());
  return db;
}

/** Entra como a pessoa de teste. */
export async function entrar(
  db: Banco,
  {
    nivel = 2,
    esconder = "",
    substitui = false,
  }: { nivel?: number; esconder?: string; substitui?: boolean } = {},
): Promise<void> {
  await db.exec(`
    select set_config('teste.uid', '${USUARIO}', false),
           set_config('teste.email', 'equipe@teste', false),
           set_config('teste.nivel', '${nivel}', false),
           set_config('teste.esconder', '${esconder}', false),
           set_config('teste.substitui', '${substitui ? "sim" : "nao"}', false);
  `);
}

/** Uma chamada que devolve json (a primeira coluna da primeira linha). */
export async function valor<T = Record<string, unknown>>(
  db: Banco,
  sql: string,
  parametros: unknown[] = [],
): Promise<T> {
  const r = await db.query<{ r: T }>(`select ${sql} as r`, parametros);
  return r.rows[0]?.r as T;
}

export const obter = (db: Banco, edital: string) =>
  valor<Record<string, unknown>>(
    db,
    "public.obter_cancelamento_do_edital($1::uuid)",
    [edital],
  );

export const cancelar = (
  db: Banco,
  edital: string,
  data: string,
  motivo: string,
  documento: string | null = null,
) =>
  valor<Record<string, unknown>>(
    db,
    "public.cancelar_edital($1::uuid, $2::date, $3, $4)",
    [edital, data, motivo, documento],
  );

export const desfazer = (db: Banco, edital: string, motivo: string) =>
  valor<Record<string, unknown>>(
    db,
    "public.desfazer_cancelamento_edital($1::uuid, $2)",
    [edital, motivo],
  );

/** O erro (código e mensagem) de uma chamada que deve falhar. */
export async function erroDe(
  promessa: Promise<unknown>,
): Promise<{ code?: string; message: string }> {
  try {
    await promessa;
  } catch (erro) {
    return erro as { code?: string; message: string };
  }
  throw new Error("A chamada devia falhar");
}
