/*
  Banco de teste da migration 20261203120000 (a Lista de aprovados sem remontar na leitura), num
  Postgres de verdade (PGlite).

  O que é de verdade: as tabelas, as chaves e as funções da leitura da lista (o pacote da área, a
  montagem na hora, a remontagem gravada), como estão em produção
  (tests/fixtures/banco-antes-da-lista-de-aprovados.sql, copiadas do retrato de 03/12/2026), e a
  migration, o rollback e o ensaio de supabase/ (lidos sem mudança).

  O que é imitação (o Supabase tem, o PGlite não, ou é de outro assunto): os papéis, a sessão
  (auth.uid() lê o "sub" de request.jwt.claims, como no Supabase) e as permissões (quem tem sessão
  lê a lista em todas as áreas; FC_EDITAIS_VISIVEIS é o recorte em teste.visiveis, vazio = área
  inteira).
*/
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { moldeDeBanco } from "./molde-de-banco.ts";

export type Banco = PGlite;

export const MIGRATION_DA_LISTA =
  "20261203120000_lista_de_aprovados_sem_remontar_na_leitura.sql";

const ler = (caminho: string) =>
  readFileSync(caminho, "utf8").replace(/\r\n/g, "\n");
export const migracaoDaLista = () =>
  ler(`supabase/migrations/${MIGRATION_DA_LISTA}`);
export const rollbackDaLista = () =>
  ler(`supabase/rollback/${MIGRATION_DA_LISTA}`);
export const ensaioDaLista = () =>
  ler(`supabase/ensaios/${MIGRATION_DA_LISTA}`);

const INFRAESTRUTURA = `
create role anon;
create role authenticated;
create role service_role;
create schema private;
create schema auth;

create function auth.uid() returns uuid language sql stable as $$
  select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid
$$;
create function private.pode_recurso(p_recurso text, p_minimo integer default 1)
returns boolean language sql stable as $$ select auth.uid() is not null $$;
create function private.papel_recurso(p_recurso text) returns text language sql stable as $$
  select case when auth.uid() is null then '' else 'admin' end
$$;
create function private."FC_AREAS_USUARIO"() returns text[] language sql stable as $$
  select array['saude-indigena', 'sede', 'projetos']
$$;
create function private."FC_EDITAIS_VISIVEIS"() returns uuid[] language sql stable as $$
  select nullif(current_setting('teste.visiveis', true), '')::uuid[]
$$;
`;

async function montarAntes(): Promise<Banco> {
  const db = await PGlite.create();
  await db.exec(INFRAESTRUTURA);
  await db.exec(ler("tests/fixtures/banco-antes-da-lista-de-aprovados.sql"));
  return db;
}

/** Um clone limpo do banco de antes da migration (fechado pelo bloco que o pede). */
export const bancoAntesDaLista = moldeDeBanco(montarAntes);

/** O md5 do prosrc (sem \r) de uma função, como na guarda da migration. */
export async function md5DaFuncaoDaLista(db: Banco, assinatura: string) {
  const { rows } = await db.query<{ md5: string | null }>(
    `select md5(replace(prosrc, E'\\r', '')) as md5 from pg_proc where oid = to_regprocedure($1)`,
    [assinatura],
  );
  return rows[0]?.md5 ?? null;
}
