/*
  Gera a versão do sistema que vai para o GitLab da AgSUS: o mesmo código, sem os arquivos
  de uso interno deste repositório e com README e guia para quem chega.

      node scripts/gerar-versao-limpa.mjs <pasta vazia> [--ref=origin/main] [--endereco=<URL>]

  `--endereco` é o do projeto no GitLab, para o "git clone" do README.

  Não envia nada e não lê banco. Para se uma regra de scripts/versao-limpa/regras.mjs não
  bater mais com a fonte, se sobrar citação interna ou se algum link ficar quebrado.
  Como enviar: docs/biblioteca/ambiente-da-agsus.md.
*/
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { gerarVersaoLimpa } from "./versao-limpa/gerar.mjs";
import * as regras from "./versao-limpa/regras.mjs";

const git = (...args) =>
  execFileSync("git", args, { maxBuffer: 512 * 1024 * 1024 });

const argumentos = process.argv.slice(2);
const ref =
  argumentos.find((a) => a.startsWith("--ref="))?.slice(6) || "origin/main";
const endereco = argumentos
  .find((a) => a.startsWith("--endereco="))
  ?.slice("--endereco=".length);
const pasta = argumentos.find((a) => !a.startsWith("--"));
if (!pasta) {
  console.error("Diga a pasta de saída (vazia ou nova).");
  process.exit(2);
}
const destino = resolve(pasta);
if (existsSync(destino) && readdirSync(destino).some((n) => n !== ".git")) {
  console.error(`A pasta não está vazia: ${destino}`);
  process.exit(2);
}

const origem = new Map();
for (const linha of git("ls-tree", "-r", "-z", ref).toString().split("\0")) {
  const [, tipo, hash, caminho] =
    /^\d+ (\w+) ([0-9a-f]+)\t(.+)$/s.exec(linha) ?? [];
  if (tipo === "blob") origem.set(caminho, git("cat-file", "blob", hash));
}
const modelos = new Map(
  Object.keys(regras.MODELOS).map((nome) => [
    nome,
    readFileSync(
      new URL(`versao-limpa/modelos/${nome}`, import.meta.url),
      "utf8",
    ),
  ]),
);

let arquivos;
try {
  arquivos = gerarVersaoLimpa(origem, modelos, regras, endereco);
} catch (erro) {
  console.error(erro.message);
  process.exit(1);
}
for (const [caminho, conteudo] of arquivos) {
  const alvo = join(destino, caminho);
  mkdirSync(dirname(alvo), { recursive: true });
  writeFileSync(alvo, conteudo);
}
console.log(
  `Versão limpa de ${ref}: ${arquivos.size} arquivos em ${destino} (na fonte, ${origem.size}).`,
);
