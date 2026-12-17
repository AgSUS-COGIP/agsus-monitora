/* A parte pura de scripts/gerar-versao-limpa.mjs: textos entram, textos saem. */
import { posix } from "node:path";
import ts from "typescript";

const { dirname, join, normalize, relative } = posix;
const LINK = /\[\[([a-z0-9][a-z0-9-]*)(#[^\]|]*)?(?:\|([^\]]*))?\]\]/g;

/** O caminho está na lista do que não vai? */
export const naoVai = (caminho, lista) =>
  lista.some((regra) =>
    regra.endsWith("/") ? caminho.startsWith(regra) : caminho === regra,
  );

/** "# Módulo: Acessos, perfis e permissões" → "Acessos, perfis e permissões"; o longo perde o fim. */
export function tituloDaNota(texto) {
  const titulo = (/^# (.+)$/m.exec(texto)?.[1] ?? "")
    .replace(/^Módulo: /, "")
    .replace(/\s*\([^)]*\)$/, "")
    .trim();
  return titulo.length > 40 ? titulo.replace(/:.*$/, "") : titulo;
}

export const semCabecalhoYaml = (texto) =>
  texto.replace(/^---\n[\s\S]*?\n---\n+/, "");

/** `[[nota]]` vira link comum no Markdown e caminho no resto (comentário de código). */
export function converterLinks(texto, caminho, notas) {
  return texto.replace(LINK, (tudo, nome, _secao, apelido) => {
    if (!notas.has(nome)) return tudo;
    const destino = `docs/biblioteca/${nome}.md`;
    if (!caminho.endsWith(".md")) return destino;
    return `[${apelido || notas.get(nome).titulo}](${relative(dirname(caminho), destino)})`;
  });
}

/**
 * Tira do teste os `bloco`, `describe` e `it` com estes nomes, e o import do que não vai.
 * Nome ausente é erro.
 * @param {string} texto
 * @param {string} caminho
 * @param {readonly string[]} nomes
 * @param {(alvo: string) => boolean} [saiDoProjeto]
 */
export function tirarTestes(texto, caminho, nomes, saiDoProjeto = () => false) {
  const fonte = ts.createSourceFile(
    caminho,
    texto,
    ts.ScriptTarget.Latest,
    true,
  );
  const faltam = new Set(nomes);
  const cortes = [];
  const visitar = (no) => {
    if (ts.isImportDeclaration(no)) {
      const alvo = no.moduleSpecifier.text;
      if (
        alvo.startsWith(".") &&
        saiDoProjeto(normalize(join(dirname(caminho), alvo)))
      )
        cortes.push([no.getFullStart(), no.getEnd()]);
      return;
    }
    if (ts.isExpressionStatement(no) && ts.isCallExpression(no.expression)) {
      const nome = no.expression.arguments[0];
      if (nome && ts.isStringLiteralLike(nome) && nomes.includes(nome.text)) {
        faltam.delete(nome.text);
        cortes.push([no.getFullStart(), no.getEnd()]);
        return;
      }
    }
    ts.forEachChild(no, visitar);
  };
  visitar(fonte);
  if (faltam.size)
    throw new Error(`${caminho}: teste não encontrado: ${[...faltam]}`);
  return cortes.reduceRight(
    (saida, [de, ate]) => saida.slice(0, de) + saida.slice(ate),
    texto,
  );
}

export function tirarComandos(textoDoPacote, nomes) {
  const pacote = JSON.parse(textoDoPacote);
  for (const nome of nomes) delete pacote.scripts[nome];
  for (const [chave, comando] of Object.entries(pacote.scripts))
    pacote.scripts[chave] = comando
      .split(" && ")
      .filter((parte) => !nomes.some((nome) => parte === `npm run ${nome}`))
      .join(" && ");
  return `${JSON.stringify(pacote, null, 2)}\n`;
}

const AREAS = [
  ["front", "Front"],
  ["banco", "Banco"],
  ["seguranca", "Segurança"],
  ["testes", "Testes e qualidade"],
  ["operacao", "Operação"],
  ["modulo", "Telas e módulos"],
];

/** O índice das notas, por área, para o docs/README.md. */
export function indiceDasNotas(notas) {
  const areas = new Set(AREAS.map(([area]) => area));
  const soltas = [...notas].filter(([, nota]) => !areas.has(nota.area));
  if (soltas.length)
    throw new Error(`Nota sem área conhecida: ${soltas.map(([n]) => n)}`);
  return AREAS.map(([area, rotulo]) => {
    const linhas = [...notas]
      .filter(([, nota]) => nota.area === area)
      .sort((a, b) => a[1].titulo.localeCompare(b[1].titulo, "pt-BR"))
      .map(([nome, nota]) => `- [${nota.titulo}](biblioteca/${nome}.md)`);
    return `### ${rotulo}\n\n${linhas.join("\n")}`;
  }).join("\n\n");
}

/** Links relativos de um `.md` que não chegam a lugar nenhum. */
export function linksQuebrados(texto, caminho, existe) {
  const quebrados = [];
  const semCodigo = texto
    .replace(/```[\s\S]*?```/g, "")
    .replace(/`[^`\n]*`/g, "");
  for (const [, alvo] of semCodigo.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^(?:[a-z]+:|#|\/)/i.test(alvo)) continue;
    const destino = normalize(
      join(dirname(caminho), decodeURI(alvo.split("#")[0])),
    );
    if (!existe(destino)) quebrados.push(`${caminho} → ${alvo}`);
  }
  return quebrados;
}

/**
 * `origem`: caminho → Buffer (a árvore do commit). Devolve { arquivos, avisos }
 * da versão limpa, ou lança com a lista do que precisa de decisão.
 */
export function gerarVersaoLimpa(
  origem,
  modelos,
  regras,
  endereco = "<endereço do projeto>",
) {
  const problemas = [];
  const texto = (caminho) => origem.get(caminho).toString("utf8");
  const notas = new Map();
  for (const caminho of origem.keys()) {
    const nome = /^docs\/biblioteca\/([^/]+)\.md$/.exec(caminho)?.[1];
    if (!nome) continue;
    notas.set(nome, {
      titulo: regras.TITULOS[nome] ?? tituloDaNota(texto(caminho)),
      area: /^area: *(\S+)/m.exec(texto(caminho))?.[1] ?? "",
    });
  }

  const titulos = [...notas.values()].map((nota) => nota.titulo);
  for (const repetido of titulos.filter((x, i) => titulos.indexOf(x) !== i))
    problemas.push(`duas notas com o título "${repetido}" (TITULOS)`);

  const saida = new Map();
  for (const [caminho, conteudo] of origem) {
    if (naoVai(caminho, regras.NAO_VAI)) continue;
    const destino = caminho.replace(/(^|\/)CLAUDE\.md$/, "$1README.md");
    if (conteudo.includes(0)) {
      saida.set(destino, conteudo);
      continue;
    }
    let t = conteudo.toString("utf8");
    for (const [de, para] of regras.TROCAS[caminho] ?? []) {
      const nova = t.replace(de, () => para);
      if (nova === t) problemas.push(`${caminho}: trecho sumiu: ${de}`);
      t = nova;
    }
    if (regras.TESTES_QUE_SAEM[caminho])
      t = tirarTestes(t, caminho, regras.TESTES_QUE_SAEM[caminho], (alvo) =>
        naoVai(alvo, regras.NAO_VAI),
      );
    if (caminho === "package.json")
      t = tirarComandos(t, regras.COMANDOS_QUE_SAEM);
    if (caminho.startsWith("docs/biblioteca/")) t = semCabecalhoYaml(t);
    if (caminho.endsWith("/CLAUDE.md"))
      t = t.replace(
        /Cada `\[\[nome\]\]` é `docs\/biblioteca\/<nome>\.md`\.(?:\n\n|[ \n])/,
        "",
      );
    t = converterLinks(t, destino, notas);
    for (const [de, para] of regras.TROCAS_GERAIS) t = t.replace(de, para);
    if (caminho.endsWith(".md"))
      t = t.replaceAll("ENDERECO_DO_PROJETO", endereco);
    saida.set(destino, Buffer.from(t));
  }
  for (const caminho of Object.keys(regras.TROCAS))
    if (!origem.has(caminho)) problemas.push(`${caminho}: arquivo sumiu`);

  for (const [modelo, destino] of Object.entries(regras.MODELOS)) {
    const t = modelos
      .get(modelo)
      .replace("<!-- indice-das-notas -->", () => indiceDasNotas(notas))
      .replaceAll("ENDERECO_DO_PROJETO", endereco);
    saida.set(destino, Buffer.from(converterLinks(t, destino, notas)));
  }

  const pastas = new Set();
  for (const caminho of saida.keys())
    for (let p = dirname(caminho); p !== "."; p = dirname(p)) pastas.add(p);
  const existe = (alvo) =>
    saida.has(alvo) || pastas.has(alvo.replace(/\/$/, ""));
  for (const [caminho, conteudo] of saida) {
    if (regras.NAO_PODE_SOBRAR.test(caminho))
      problemas.push(`nome: ${caminho}`);
    if (conteudo.includes(0)) continue;
    const t = conteudo.toString("utf8");
    t.split("\n").forEach((linha, i) => {
      const achado =
        regras.NAO_PODE_SOBRAR.exec(linha)?.[0] ??
        (caminho.endsWith(".md") &&
          regras.NAO_PODE_SOBRAR_NO_MARKDOWN.exec(linha)?.[0]);
      if (achado) problemas.push(`${caminho}:${i + 1}: sobrou "${achado}"`);
    });
    if (caminho.endsWith(".md"))
      for (const q of linksQuebrados(t, caminho, existe))
        problemas.push(`link quebrado: ${q}`);
  }
  if (problemas.length)
    throw new Error(`A versão limpa não saiu:\n- ${problemas.join("\n- ")}`);
  return saida;
}
