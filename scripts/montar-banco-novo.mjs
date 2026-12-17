/*
  MONTA O SQL DE UM SUPABASE NOVO E VAZIO

      npm run db:banco-novo

  Junta, em supabase/banco-novo/estrutura-completa.sql (fora do Git):
    1. supabase/banco-novo/antes.sql  — extensões e permissões padrão;
    2. supabase/esquema-atual.sql     — a estrutura, sem o que impede rodar num
       banco novo (schema public já existente, opções só do PostgreSQL 17);
    3. supabase/banco-novo/depois.sql — login, tempo real e arquivos;
    4. as tarefas do pg_cron: as internas ligadas, as dos robôs DESLIGADAS.

  Não lê nem grava banco nenhum, e o arquivo não leva dado. Como aplicar:
  docs/biblioteca/ambiente-da-agsus.md.
*/
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const PASTA = "supabase/banco-novo";
export const DESTINO = `${PASTA}/estrutura-completa.sql`;

const MARCA_DAS_TAREFAS = "-- Tarefas do pg_cron (cron.job)";

/*
  Tarefa que pede robô (e-mail incluído), confere pedidos ou religa as outras pelas
  chaves: nasce desligada. Dois ambientes com robô ligado leriam a Empregare em dobro.
*/
const DO_ROBO =
  /FC_DISPARAR_ROBO|FC_CONFERIR_DISPAROS_ROBO|FC_ALINHAR_TAREFAS_DAS_CHAVES/;

/** As tarefas escritas no fim do retrato (`-- nome | agenda | ativa | comando`). */
export function lerTarefas(retrato) {
  const inicio = retrato.indexOf(MARCA_DAS_TAREFAS);
  if (inicio < 0) throw new Error("O retrato não traz as tarefas do pg_cron.");
  return retrato
    .slice(inicio)
    .split("\n")
    .slice(1)
    .filter((linha) => linha.startsWith("-- "))
    .map((linha) => {
      const partes = linha.slice(3).split(" | ");
      const [nome, agenda, situacao] = partes;
      const comando = partes.slice(3).join(" | ");
      if (!nome || !agenda || !comando)
        throw new Error(`Tarefa do pg_cron ilegível: ${linha}`);
      return {
        nome,
        agenda,
        comando,
        ligada: situacao === "ativa" && !DO_ROBO.test(comando),
      };
    });
}

const literal = (texto) => `'${texto.replaceAll("'", "''")}'`;

export function tarefasDoBancoNovo(tarefas) {
  const linhas = tarefas.map(
    (t) =>
      `    (${literal(t.nome)}, ${literal(t.agenda)}, ${literal(t.comando)}, ${t.ligada})`,
  );
  return `
-- Tarefas agendadas. As dos robôs e a que as religa nascem desligadas.
do $tarefas$
declare
  v_tarefa record;
  v_numero bigint;
begin
  if not exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
    raise notice 'Sem pg_cron: nenhuma tarefa agendada foi criada.';
    return;
  end if;
  for v_tarefa in select * from (values
${linhas.join(",\n")}
  ) as t (nome, agenda, comando, ligada) loop
    v_numero := cron.schedule(v_tarefa.nome, v_tarefa.agenda, v_tarefa.comando);
    if not v_tarefa.ligada then
      perform cron.alter_job(v_numero, active := false);
    end if;
  end loop;
end;
$tarefas$;
`;
}

/** O retrato sem o que só vale na produção; falha se o retrato mudar de forma. */
export function estruturaDoRetrato(retrato) {
  const sql = retrato.slice(0, retrato.indexOf(MARCA_DAS_TAREFAS));
  const semCabecalho = sql.slice(sql.indexOf("SET statement_timeout"));
  if (!semCabecalho.includes("CREATE SCHEMA public;"))
    throw new Error("O retrato mudou: CREATE SCHEMA public não encontrado.");
  return semCabecalho
    .replace("CREATE SCHEMA public;", "CREATE SCHEMA IF NOT EXISTS public;")
    .replace(/^SET transaction_timeout = 0;\n/m, "")
    .replace(/^(GRANT|ALTER DEFAULT PRIVILEGES) .*$/gm, (linha) =>
      linha.replace(/,MAINTAIN\b/g, ""),
    );
}

export function montarBancoNovo({ antes, retrato, depois }) {
  return [
    antes,
    estruturaDoRetrato(retrato),
    depois,
    tarefasDoBancoNovo(lerTarefas(retrato)),
  ].join("\n");
}

export function lerPartes(raiz = process.cwd()) {
  const ler = (arquivo) =>
    readFileSync(resolve(raiz, arquivo), "utf8").replace(/\r\n/g, "\n");
  return {
    antes: ler(`${PASTA}/antes.sql`),
    retrato: ler("supabase/esquema-atual.sql"),
    depois: ler(`${PASTA}/depois.sql`),
  };
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(import.meta.filename)
) {
  const partes = lerPartes();
  writeFileSync(DESTINO, montarBancoNovo(partes));
  const tarefas = lerTarefas(partes.retrato);
  console.log(
    `${DESTINO} montado. Tarefas: ${tarefas.filter((t) => t.ligada).length} ligadas, ${tarefas.filter((t) => !t.ligada).length} desligadas.`,
  );
}
