/*
  GERA A CÓPIA ANÔNIMA DO BANCO

  Lê cada tabela de LEVA, troca a identidade, confere que nada escapou e devolve
  SQL para o banco novo. Recebe quem lê (`consultar`) e quem guarda (`escrever`),
  para o teste rodar o caminho inteiro num banco em memória.

  Duas passadas: a primeira só conhece todas as identidades; a segunda grava. Com uma
  só, um nome citado antes de a pessoa aparecer passaria sem ser reconhecido.
*/
import { criarAnonimizador } from "./anonimizar.mjs";
import { destinoDaTabela, LEVA } from "./regras.mjs";

export const CONSULTA_DAS_COLUNAS = `
  select n.nspname || '.' || c.relname as tabela, a.attname as nome,
         pg_catalog.format_type(a.atttypid, null) as tipo,
         case when a.atttypid = 'varchar'::regtype and a.atttypmod > 4 then a.atttypmod - 4 end as limite,
         a.attgenerated <> '' as gerada
    from pg_catalog.pg_attribute a
    join pg_catalog.pg_class c on c.oid = a.attrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where n.nspname in ('public', 'private', 'arquivo', 'painel')
     and c.relkind in ('r', 'p') and a.attnum > 0 and not a.attisdropped
   order by 1, a.attnum`;

const aspas = (nome) => `"${nome.replaceAll('"', '""')}"`;
export const nomeSql = (tabela) => tabela.split(".").map(aspas).join(".");
const literal = (texto) => `'${texto.replaceAll("'", "''")}'`;

const LINHAS_POR_COMANDO = 200;

const ANTES = `-- CÓPIA ANÔNIMA: identidades trocadas, sem caminho de volta.
-- Aplicar com psql num banco que já recebeu a estrutura (docs/biblioteca/ambiente-da-agsus.md).
begin;
set local session_replication_role = replica;
set local standard_conforming_strings = on;
`;

const DEPOIS = `
-- Os contadores seguem do maior número carregado.
do $$
declare r record; v_maior bigint;
begin
  for r in
    select n.nspname, c.relname, a.attname,
           pg_get_serial_sequence(format('%I.%I', n.nspname, c.relname), a.attname) as contador
      from pg_catalog.pg_attribute a
      join pg_catalog.pg_class c on c.oid = a.attrelid and c.relkind = 'r'
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace
     where n.nspname in ('public', 'private') and a.attnum > 0 and not a.attisdropped
       and pg_get_serial_sequence(format('%I.%I', n.nspname, c.relname), a.attname) is not null
  loop
    execute format('select max(%I) from %I.%I', r.attname, r.nspname, r.relname) into v_maior;
    if v_maior is not null then perform setval(r.contador, v_maior); end if;
  end loop;
end;
$$;
commit;
analyze;
`;

/** As contas de login que a cópia cita, sem senha e com e-mail fictício. */
function contaDeLogin(id, email) {
  // Os campos vazios são texto, não nulo: o login do Supabase não lê nulo neles.
  return `insert into auth.users (instance_id, id, aud, role, email, confirmation_token, recovery_token, email_change_token_new, email_change)
values ('00000000-0000-0000-0000-000000000000', ${literal(id)}, 'authenticated', 'authenticated', ${literal(email)}, '', '', '', '') on conflict (id) do nothing;\n`;
}

/**
 * `consultar(sql)` devolve um iterável assíncrono de linhas (objetos).
 * `acessos`: e-mails que entram de verdade na cópia, como administradores.
 *
 * @param {{
 *   consultar: (sql: string) => AsyncIterable<any>,
 *   escrever: (texto: string) => Promise<void>,
 *   acessos?: string[],
 *   anonimizador?: ReturnType<typeof criarAnonimizador>,
 *   avisar?: (texto: string) => void,
 * }} opcoes
 */
export async function gerarCopia({
  consultar,
  escrever,
  acessos = [],
  anonimizador = criarAnonimizador(),
  avisar = () => {},
}) {
  const colunas = new Map();
  for await (const c of consultar(CONSULTA_DAS_COLUNAS)) {
    if (!colunas.has(c.tabela)) colunas.set(c.tabela, []);
    colunas.get(c.tabela).push(c);
  }
  const semDecisao = [...colunas.keys()].filter((t) => !destinoDaTabela(t));
  if (semDecisao.length)
    throw new Error(
      `Tabela sem decisão em scripts/copia-anonima/regras.mjs: ${semDecisao.join(", ")}`,
    );
  const tabelas = LEVA.filter((t) => colunas.has(t));
  const ler = (tabela) => consultar(`select * from ${nomeSql(tabela)}`);

  avisar("Primeira leitura: conhecendo as identidades.");
  for (const tabela of tabelas)
    for await (const original of ler(tabela))
      anonimizador.linha(tabela, colunas.get(tabela), original);

  await escrever(ANTES);
  const totais = {};
  // Todos os pontos de uma vez: ler o banco de novo a cada achado custa minutos.
  const vazamentos = new Map();
  for (const tabela of tabelas) {
    const vao = colunas.get(tabela).filter((c) => !c.gerada);
    const lista = vao.map((c) => aspas(c.nome)).join(", ");
    let lote = [];
    let total = 0;
    const despejar = async () => {
      if (!lote.length) return;
      await escrever(
        `insert into ${nomeSql(tabela)} (${lista}) overriding system value\n` +
          `select ${lista} from json_populate_recordset(null::${nomeSql(tabela)}, ${literal(`[${lote.join(",\n")}]`)});\n`,
      );
      lote = [];
    };
    for await (const original of ler(tabela)) {
      const nova = anonimizador.linha(tabela, colunas.get(tabela), original);
      const texto = JSON.stringify(nova);
      const vazou = anonimizador.vazamento(
        Object.values(nova)
          .map((v) => (typeof v === "string" ? v : JSON.stringify(v)))
          .join(" | "),
      );
      if (vazou) {
        const coluna =
          Object.keys(nova).find((c) =>
            anonimizador.vazamento(
              typeof nova[c] === "string" ? nova[c] : JSON.stringify(nova[c]),
            ),
          ) ?? "colunas vizinhas";
        const ponto = `${tabela}.${coluna} (${vazou})`;
        vazamentos.set(ponto, (vazamentos.get(ponto) ?? 0) + 1);
      }
      total += 1;
      if (vazamentos.size) continue;
      if (tabela === "public.TB_PERFIL_USUARIO" && nova.user_id)
        await escrever(contaDeLogin(nova.user_id, nova.email));
      lote.push(texto);
      if (lote.length >= LINHAS_POR_COMANDO) await despejar();
    }
    await despejar();
    totais[tabela] = total;
    avisar(`${tabela}: ${total}`);
  }

  if (vazamentos.size)
    throw new Error(
      `Parei: ainda há identidade de verdade. Reveja scripts/copia-anonima/regras.mjs.\n${[
        ...vazamentos,
      ]
        .map(([ponto, linhas]) => `- ${ponto}: ${linhas} linha(s)`)
        .join("\n")}`,
    );

  for (const email of acessos)
    await escrever(`insert into public."TB_PERFIL_USUARIO" (email, nome, perfil, ativo)
select ${literal(email.trim().toLowerCase())}, 'Acesso de desenvolvimento', g."CO_GRUPO_ACESSO", true
  from public."TB_GRUPO_ACESSO" g where g."ST_ADMIN_GLOBAL" order by g."NU_ORDEM" limit 1;
insert into public."RL_PERFIL_USUARIO_AREA" ("CO_PERFIL_USUARIO", "CO_AREA")
select p.id, a."CO_AREA" from public."TB_PERFIL_USUARIO" p cross join public."TB_AREA" a
 where p.email = ${literal(email.trim().toLowerCase())};
`);
  await escrever(DEPOIS);
  return totais;
}
