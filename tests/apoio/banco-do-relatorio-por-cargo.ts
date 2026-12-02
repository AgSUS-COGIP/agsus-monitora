/*
  Banco de teste da migration 20261202180000 (o relatório "editais por cargo" sem tokenizar o
  quadro a cada vaga), num Postgres de verdade (PGlite).

  O que é de verdade: as tabelas, as chaves e as funções que o relatório usa, como estão em
  produção (tests/fixtures/banco-antes-do-relatorio-por-cargo.sql, copiadas do retrato de
  02/12/2026), e a migration, o rollback e o ensaio de supabase/ (lidos sem mudança).

  O que é imitação (o Supabase tem, o PGlite não, ou é de outro assunto): os papéis, a tabela
  das áreas (o ensaio a percorre) e a escolha das fontes do painel
  (private."FC_APLICAR_FONTES_DO_PAINEL" devolve as linhas como vieram).
*/
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { moldeDeBanco } from "./molde-de-banco.ts";

export type Banco = PGlite;

export const MIGRATION_DO_RELATORIO =
  "20261202180000_relatorio_por_cargo_sem_tokenizar_o_quadro_a_cada_vaga.sql";

const ler = (caminho: string) =>
  readFileSync(caminho, "utf8").replace(/\r\n/g, "\n");
export const migracaoDoRelatorio = () =>
  ler(`supabase/migrations/${MIGRATION_DO_RELATORIO}`);
export const rollbackDoRelatorio = () =>
  ler(`supabase/rollback/${MIGRATION_DO_RELATORIO}`);
export const ensaioDoRelatorio = () =>
  ler(`supabase/ensaios/${MIGRATION_DO_RELATORIO}`);

const INFRAESTRUTURA = `
create role anon;
create role authenticated;
create role service_role;
create schema private;
create table public."TB_AREA" ("CO_AREA" text primary key);
insert into public."TB_AREA" values ('saude-indigena'), ('sede');
create function private."FC_APLICAR_FONTES_DO_PAINEL"(p_area text, p_relatorio text, p_linhas jsonb)
returns jsonb language sql stable as $$
  select jsonb_build_object('linhas', p_linhas, 'fontes', '{}'::jsonb, 'avisos', '[]'::jsonb)
$$;
`;

async function montarAntes(): Promise<Banco> {
  const db = await PGlite.create();
  await db.exec(INFRAESTRUTURA);
  await db.exec(ler("tests/fixtures/banco-antes-do-relatorio-por-cargo.sql"));
  return db;
}

/** Um clone limpo do banco de antes da migration (fechado pelo bloco que o pede). */
export const bancoAntesDoRelatorio = moldeDeBanco(montarAntes);

/** O md5 do prosrc (sem \r) de uma função, como na guarda da migration. */
export async function md5DaFuncaoDoRelatorio(db: Banco, assinatura: string) {
  const { rows } = await db.query<{ md5: string | null }>(
    `select md5(replace(prosrc, E'\\r', '')) as md5 from pg_proc where oid = to_regprocedure($1)`,
    [assinatura],
  );
  return rows[0]?.md5 ?? null;
}
