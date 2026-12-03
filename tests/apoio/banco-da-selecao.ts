/*
  Banco de teste da migration 20261202120000 (a aba Seleção sem função por candidato; aplicada
  em 03/12/2026), num Postgres de verdade (PGlite).

  O que é de verdade: as tabelas, as chaves e as funções que get_selecao_da_area usa, como
  estavam em produção antes dela (tests/fixtures/banco-antes-da-selecao.sql, copiadas do retrato
  de 02/12/2026), e a migration, guardada sem mudança em tests/fixtures/sql-do-banco/ (o hash
  registrado é o dela). A guarda, o rollback e o ensaio saíram com ela (regra do #712).

  O que é imitação (o Supabase tem, o PGlite não, ou é de outro assunto): os papéis, a sessão
  (auth.uid() lê teste.uid) e as permissões (private.pode_recurso e FC_PODE_AREA liberam;
  FC_EDITAIS_VISIVEIS é o recorte em teste.visiveis, vazio = área inteira).
*/
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { moldeDeBanco } from "./molde-de-banco.ts";

export type Banco = PGlite;

export const MIGRATION_DA_SELECAO =
  "20261202120000_selecao_sem_funcao_por_candidato.sql";

const ler = (caminho: string) =>
  readFileSync(caminho, "utf8").replace(/\r\n/g, "\n");
export const migration = () =>
  ler(`tests/fixtures/sql-do-banco/${MIGRATION_DA_SELECAO}`);

const INFRAESTRUTURA = `
create role anon;
create role authenticated;
create role service_role;
create schema private;
create schema auth;

create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('teste.uid', true), '')::uuid
$$;
create function private.pode_recurso(p_recurso text, p_minimo integer default 1)
returns boolean language sql stable as $$ select auth.uid() is not null $$;
create function private."FC_PODE_AREA"(p_area text) returns boolean language sql stable as $$ select true $$;
create function private."FC_EDITAIS_VISIVEIS"() returns uuid[] language sql stable as $$
  select nullif(current_setting('teste.visiveis', true), '')::uuid[]
$$;
`;

async function montarAntes(): Promise<Banco> {
  const db = await PGlite.create();
  await db.exec(INFRAESTRUTURA);
  await db.exec(ler("tests/fixtures/banco-antes-da-selecao.sql"));
  return db;
}

/** Um clone limpo do banco de antes da migration (fechado pelo bloco que o pede). */
export const bancoAntesDaSelecao = moldeDeBanco(montarAntes);
