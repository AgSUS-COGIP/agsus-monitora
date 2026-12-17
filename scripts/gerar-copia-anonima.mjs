/*
  CÓPIA ANÔNIMA DO BANCO, PARA O AMBIENTE DE DESENVOLVIMENTO DA AGSUS

      node --env-file=.env.local scripts/gerar-copia-anonima.mjs --ler-producao \
        --acesso=pessoa@dominio

  LÊ A PRODUÇÃO (só leitura) e grava copia-anonima/dados.sql.gz, fora do Git. Só roda
  com pedido explícito de quem cuida do sistema; sem --ler-producao, não abre conexão.

  A identidade é trocada na memória, antes de qualquer gravação: dado real não
  chega ao disco. A chave da troca é sorteada na hora e morre com o processo. Se
  sobrar um nome, CPF ou e-mail de verdade, para e apaga o arquivo.

  Regras por coluna: scripts/copia-anonima/regras.mjs.
*/
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";
import { createGzip } from "node:zlib";
import { gerarCopia } from "./copia-anonima/gerar.mjs";

const PASTA = "copia-anonima";
const ARQUIVO = join(PASTA, "dados.sql.gz");

const { values: opcoes } = parseArgs({
  options: {
    "ler-producao": { type: "boolean", default: false },
    acesso: { type: "string", multiple: true, default: [] },
  },
});

function acharPsql() {
  const raiz = "C:\\Program Files\\PostgreSQL";
  if (process.platform !== "win32" || !existsSync(raiz)) return "psql";
  const versao = readdirSync(raiz)
    .sort((a, b) => Number(b) - Number(a))
    .find((v) => existsSync(join(raiz, v, "bin", "psql.exe")));
  return versao ? join(raiz, versao, "bin", "psql.exe") : "psql";
}

/** A conexão vai por variável de ambiente: argumento aparece na lista de processos. */
function ambienteDoPsql(endereco) {
  const url = new URL(endereco);
  return {
    ...process.env,
    PGHOST: url.hostname,
    PGPORT: url.port || "5432",
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: url.pathname.slice(1) || "postgres",
    PGSSLMODE: "require",
    PGCLIENTENCODING: "UTF8",
  };
}

/** O texto do COPY escapa a barra invertida; o JSON não tem quebra de linha crua. */
export const linhaDoCopy = (linha) =>
  JSON.parse(linha.replaceAll("\\\\", "\\"));

function criarConsulta(psql, env) {
  return async function* consultar(sql) {
    const processo = spawn(
      psql,
      [
        "-X",
        "-q",
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
        "set default_transaction_read_only = on",
        "-c",
        "set statement_timeout = '10min'",
        "-c",
        `copy (select row_to_json(t) from (${sql}) t) to stdout`,
      ],
      { env, stdio: ["ignore", "pipe", "inherit"] },
    );
    const fim = once(processo, "close");
    for await (const linha of createInterface({ input: processo.stdout }))
      if (linha) yield linhaDoCopy(linha);
    const [codigo] = await fim;
    if (codigo !== 0) throw new Error(`O psql terminou com código ${codigo}.`);
  };
}

async function principal() {
  if (!opcoes["ler-producao"])
    throw new Error(
      "Este roteiro lê o banco de produção. Só com pedido explícito: --ler-producao.",
    );
  const endereco = process.env.SUPABASE_DB_URL;
  if (!endereco) throw new Error("Falta SUPABASE_DB_URL no .env.local.");

  mkdirSync(PASTA, { recursive: true });
  const gzip = createGzip();
  const arquivo = createWriteStream(ARQUIVO);
  gzip.pipe(arquivo);
  try {
    const totais = await gerarCopia({
      consultar: criarConsulta(acharPsql(), ambienteDoPsql(endereco)),
      escrever: async (texto) => {
        if (!gzip.write(texto)) await once(gzip, "drain");
      },
      acessos: opcoes.acesso,
      avisar: console.log,
    });
    gzip.end();
    await once(arquivo, "close");
    const linhas = Object.values(totais).reduce((a, b) => a + b, 0);
    console.log(
      `${ARQUIVO}: ${linhas} linhas. Nenhuma identidade real achada.`,
    );
  } catch (erro) {
    gzip.destroy();
    arquivo.destroy();
    await once(arquivo, "close").catch(() => {});
    rmSync(ARQUIVO, { force: true });
    throw erro;
  }
}

if (import.meta.main)
  principal().catch((erro) => {
    console.error(erro.message);
    process.exit(1);
  });
