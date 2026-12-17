/*
  O que muda entre a `main` daqui e a versão limpa que vai para o GitLab da AgSUS
  (scripts/gerar-versao-limpa.mjs). O código do sistema vai idêntico: só mudam notas,
  testes de arquivos que não vão e o que cita ferramenta de uso interno.
*/

/** Caminhos que não vão (pasta termina em `/`). */
export const NAO_VAI = Object.freeze([
  ".claude/",
  ".obsidian/",
  ".github/",
  "prototipos/",
  "src/modulos/recursos/parecer-em-blocos/prototipo.tsx",
  "docs/_arquivo/",
  "docs/_templates/",
  "docs/propostas/",
  "docs/biblioteca.base",
  "CLAUDE.md",
  "README.md",
  "docs/CLAUDE.md",
  "scripts/checar-links-da-biblioteca.mjs",
  "scripts/check-workflow-uniqueness.mjs",
  "scripts/gerar-versao-limpa.mjs",
  "scripts/versao-limpa/",
  "tests/fixtures/sql-do-banco/20261124150000_observacao_do_cronograma_sem_codex.sql",
]);

/** Arquivos escritos para o GitLab: modelo → destino. */
export const MODELOS = Object.freeze({
  "README.md": "README.md",
  "CONTRIBUTING.md": "CONTRIBUTING.md",
  "docs.md": "docs/README.md",
  "documentacao.md": "docs/biblioteca/documentacao.md",
});

/** Título no índice e nos links, quando o da nota não basta. */
export const TITULOS = Object.freeze({
  documentacao: "Documentação",
  "mapa-saude-indigena-contratos": "Mapa da Saúde Indígena: contratos",
});

/** Testes do que não vai: arquivo → nomes de `bloco(…)`, `describe(…)` ou `it(…)`. */
export const TESTES_QUE_SAEM = Object.freeze({
  "tests/repositorio-e-banco.test.ts": [
    "cronograma-sem-codex-no-banco",
    "actions-por-sha",
    "links-da-biblioteca",
    "versao-limpa-do-gitlab",
  ],
  "tests/repositorio-e-banco.test.js": [
    "%s roda os mesmos programas do GitHub",
  ],
  "tests/editais-cargas-e-paineis.test.js": [
    "workflows-dos-robos",
    "os modos são os options de cada workflow",
  ],
  "tests/editais-cargas-e-paineis.test.ts": [
    "todo workflow que o banco pede ou deixa registrar existe em .github/workflows",
  ],
});

/** Scripts do package.json que saem (também de dentro dos outros comandos). */
export const COMANDOS_QUE_SAEM = Object.freeze([
  "check:docs",
  "check:workflows",
]);

/** Trocas pontuais. Trecho que sumiu da fonte para o gerador: reveja a regra. */
export const TROCAS = Object.freeze({
  "DESIGN.md": [
    ["validada com o validador da skill `dataviz`:", "validada por:"],
  ],
  "docs/arquitetura-react.md": [
    [
      "Complementa a proposta de 25/09/2026 (banco, áreas e permissões), arquivada em\n`docs/_arquivo/arquitetura.md`; as decisões que valem estão em `docs/biblioteca/arquitetura-do-front.md`.",
      "As decisões sobre banco, áreas e permissões estão em `docs/biblioteca/arquitetura-do-front.md`.",
    ],
  ],
  "docs/biblioteca/arquitetura-do-front.md": [
    [
      "A proposta completa, com o que ainda era plano na época, está em\n[docs/_arquivo/arquitetura.md](../_arquivo/arquitetura.md); a parte do banco, em\n",
      "A parte do banco está em\n",
    ],
  ],
  "docs/biblioteca/banco-e-migrations.md": [
    [
      "O PDF fica fora do repositório (saiu em 25/09/2026; está no histórico do git). **Use a\nskill `mad-ddl-review`** para revisar o DDL antes de virar migration.",
      "O PDF fica fora do repositório.\nRevise o DDL contra o padrão antes de virar migration.",
    ],
    [
      "em 18/09/2026. O mapa nome antigo → novo e os pontos de código alterados estão em\n  [padronizacao_nomenclatura_mapa](../_arquivo/padronizacao_nomenclatura_mapa.md) e\n  [padronizacao_nomenclatura_ajustes_frontend](../_arquivo/padronizacao_nomenclatura_ajustes_frontend.md)\n  (registro aplicado; útil para ler código ou dado antigo).",
      "em 18/09/2026.",
    ],
  ],
  "docs/biblioteca/ambiente-da-agsus.md": [
    [
      "Endereços, portas e\ncredenciais não entram aqui: este repositório é público.",
      "Credenciais\nnão entram aqui.",
    ],
    [
      /- \*\*Toda mudança nasce no repositório atual\*\*[\s\S]*?(?=\n- \*\*Dado real)/,
      "- **As versões vêm do repositório de origem da COGIP.** Combine antes de alterar a `main` daqui\n  ([guia do desenvolvedor](../../CONTRIBUTING.md)).",
    ],
    [/## Enviar ao GitLab\n[\s\S]*?(?=\n## Relacionadas)/, ""],
  ],
  "docs/biblioteca/ci-e-qualidade.md": [
    [
      "npm run check:docs                       # links e notas órfãs da biblioteca\n",
      "",
    ],
    [
      "uso no comentário do topo: leia só as primeiras ~30 linhas (`sed -n '1,30p'`) antes de rodar.",
      "uso no comentário do topo.",
    ],
    [
      "`check-workflow-uniqueness.mjs`, `check-migrations-timestamp-unico.mjs`",
      "`check-migrations-timestamp-unico.mjs`",
    ],
    [
      "`check-changed-format.mjs`, `checar-links-da-biblioteca.mjs`",
      "`check-changed-format.mjs`",
    ],
    [
      "`check:rpc-contract`, `check:docs` (`checar-links-da-biblioteca.mjs`: todo `[[link]]` do\n`CLAUDE.md` da raiz, dos `CLAUDE.md` das pastas e de `docs/biblioteca/` aponta para uma nota que\nexiste; nenhuma nota fica sem ser ligada; nenhuma nota repete o nome de outro `.md` do vault;\n[[documentacao]]) e `check:lib-por-assunto`.",
      "`check:rpc-contract` e `check:lib-por-assunto`.",
    ],
  ],
  "docs/biblioteca/css.md": [["(110 KB, **não ler inteiro**)", "(110 KB)"]],
  "docs/biblioteca/coordenadas.md": [
    [
      "caminho. Histórico, em `docs/_arquivo/`:\n[auditoria-geografica](../_arquivo/auditoria-geografica.md) (o método do período com pontos no\nbanco: casamento Polo Base × CNES, desempilhar, modelo de confiança),\n[auditoria-sedes-dsei-2026-09-16](../_arquivo/auditoria-sedes-dsei-2026-09-16.md) (as 34 sedes) e\n[handoff-codex-mapas](../_arquivo/handoff-codex-mapas.md) (a passagem do trabalho dos mapas).",
      "caminho.",
    ],
  ],
  "docs/biblioteca/comandos-e-ambiente.md": [
    [
      "git clone https://github.com/AgSUS-COGIP/agsus-monitora.git\ncd agsus-monitora",
      "git clone ENDERECO_DO_PROJETO\ncd monitora",
    ],
    ["remendos + legado + docs", "remendos + legado"],
    [
      "npm run check:docs                       # links da biblioteca de documentação\n",
      "",
    ],
  ],
  "docs/biblioteca/design-e-tokens.md": [
    [
      "validadas com a skill `dataviz`\n(luminosidade, croma, daltonismo, contraste ≥ 3:1)",
      "validadas por\nluminosidade, croma, daltonismo e contraste ≥ 3:1",
    ],
    [
      "- [Desenho do acabamento visual](../_arquivo/planos/2026-11-11-acabamento-visual-design.md) e [plano dos lotes 0 e 1](../_arquivo/planos/2026-11-11-acabamento-lotes-0-e-1.md) — feito no #797\n",
      "",
    ],
  ],
  "docs/biblioteca/mapa-do-repositorio.md": [
    [
      "Onde fica cada coisa. Não rode `find`/`ls`/`tree` para descobrir a estrutura: ela está aqui, e\ncada pasta com regra própria tem um `CLAUDE.md` curto.",
      "Onde fica cada coisa. Cada pasta com regra própria tem um `README.md` curto.",
    ],
    [
      "prototipos/             protótipos estáticos (ex.: parecer em blocos)\n",
      "",
    ],
    [
      ".github/workflows/      CI e robôs",
      ".gitlab-ci.yml          conferência do código e robôs",
    ],
    [
      "Os testes ainda não seguem este desenho (`tests/` tem centenas de arquivos soltos); as próximas\netapas da organização, em `docs/_arquivo/planos/2026-11-17-organizacao-por-assunto-design.md`, os\nlevam para `tests/lib/<assunto>/` e `tests/modulos/<nome>/`, e agrupam `scripts/` e `src/styles/`.\n\n",
      "",
    ],
    [
      "## Não ler por inteiro (grep -n → sed -n 'A,Bp')",
      "## Arquivos grandes ou gerados",
    ],
    [
      "| `package-lock.json`, `dist/`, `node_modules/` |            | nunca                                        |\n",
      "",
    ],
  ],
  "docs/biblioteca/modulo-paineis-de-dados.md": [
    [
      "; desenho em\n  `docs/_arquivo/planos/2026-11-16-paineis-carregamento-e-tabela-design.md`)",
      ")",
    ],
    [
      "; desenho em\n  `docs/_arquivo/planos/2026-11-13-fontes-das-colunas-dos-paineis-design.md`)",
      ")",
    ],
    [
      "- [Desenho das fontes das colunas](../_arquivo/planos/2026-11-13-fontes-das-colunas-dos-paineis-design.md) e [plano](../_arquivo/planos/2026-11-13-fontes-das-colunas-dos-paineis.md) — feito no #829\n- [Desenho do carregamento rápido](../_arquivo/planos/2026-11-16-paineis-carregamento-e-tabela-design.md) e [plano](../_arquivo/planos/2026-11-16-paineis-carregamento-e-tabela.md) — feito no #836\n",
      "",
    ],
  ],
  "docs/biblioteca/nova-tela-e-legado.md": [
    [
      "`docs/biblioteca/modulo-<nome>.md`, a partir de `docs/_templates/modulo.md` ([[documentacao]]).",
      "`docs/biblioteca/modulo-<nome>.md` ([[documentacao]]).",
    ],
    [
      "Quando o usuário confirmar que uma mudança está ok",
      "Quando a equipe confirmar que uma mudança está ok",
    ],
    [" (vem do antigo\n`src/componentes/CLAUDE.md`)", ""],
  ],
  "docs/biblioteca/regras-do-codigo.md": [
    [
      "importantes estão resumidas no `CLAUDE.md` da raiz;",
      "importantes estão resumidas no `CONTRIBUTING.md`;",
    ],
    ["padrão MAD; skill `mad-ddl-review` (", "padrão MAD ("],
    [
      " O inventário da migração, módulo a módulo, ficou como histórico em\n[typescript-no-frontend](../_arquivo/typescript-no-frontend.md).",
      "",
    ],
  ],
  "docs/biblioteca/testes.md": [
    [
      "\n  (lote 3 da [auditoria de 23/11/2026](../_arquivo/auditoria-responsividade-e-harmonia-2026-11-23.md))",
      "",
    ],
  ],
  "docs/recursos/parecer-em-blocos.md": [
    [/\n\| `prototipos\/parecer-em-blocos\/`[^\n]*/, ""],
    [/\nPara a página avulsa:\n\n```bash\n[\s\S]*?```\n/, ""],
  ],
  "scripts/rodar-auditoria-visual.mjs": [
    [
      /\n *Relatório e plano: docs\/_arquivo\/auditoria-responsividade-e-harmonia-2026-11-23\.md\./,
      "",
    ],
  ],
  "scripts/CLAUDE.md": [
    [
      "\nCada script documenta o próprio uso no comentário do topo: leia só as primeiras ~30 linhas\n(`sed -n '1,30p'`) antes de rodar.",
      "\nCada script documenta o próprio uso no comentário do topo.",
    ],
    ["(`check-*`, `checar-links-da-biblioteca.mjs`)", "(`check-*`)"],
  ],
  "src/CLAUDE.md": [
    [
      "nota `docs/biblioteca/modulo-<nome>.md` (modelo em `docs/_templates/`), não\n  README na pasta",
      "nota `docs/biblioteca/modulo-<nome>.md`",
    ],
  ],
  "src/modules/CLAUDE.md": [
    ["- Não ler por inteiro: ", "- Arquivos grandes: "],
  ],
  "supabase/CLAUDE.md": [
    [
      "- Nomes no padrão MAD; a skill `mad-ddl-review` revisa o DDL (",
      "- Nomes no padrão MAD (",
    ],
  ],
  "supabase/esquema-atual.sql": [
    ['antes de tirar "Codex" do texto', "antes da revisão do texto"],
  ],
  "tests/auditoria-visual.spec.js": [
    [
      /\n *Relatório e plano: docs\/_arquivo\/auditoria-responsividade-e-harmonia-2026-11-23\.md\./,
      "",
    ],
  ],
  "tests/fixtures/cores-literais-permitidas.json": [
    ["; módulo em migração pelo Codex", ""],
  ],
  "tests/repositorio-e-banco.test.js": [
    ["A paleta validada com a skill `dataviz` (", "A paleta validada ("],
    [
      'const doGithub = readdirSync(".github/workflows")\n    .map((arquivo) => arquivo.replace(/\\.yml$/, ""))\n    .filter((nome) => !["build-and-smoke", "fumaca-do-site"].includes(nome));',
      'const robos = Object.keys(ci).filter(\n    (nome) => ci[nome].resource_group && nome !== "pre-classificacao-apos-robo",\n  );',
    ],
    [
      'it.each(doGithub)("%s existe e só roda ligado',
      'it.each(robos)("%s existe e só roda ligado',
    ],
  ],
  "tests/repositorio-e-banco.test.ts": [
    [" Proposta: docs/_arquivo/consultas-lentas-2026-11-26.md.", ""],
  ],
  "tests/python/test_robos_mais_robustos.py": [
    [
      '        for nome in disparo_externo.WORKFLOWS:\n            self.assertTrue((_RAIZ / ".github" / "workflows" / nome).exists(), nome)\n',
      "",
    ],
  ],
  ".dockerignore": [
    [".claude\n.obsidian\n", ""],
    [".github\n", ""],
    ["prototipos\n", ""],
  ],
  ".gitignore": [[/# Obsidian: [\s\S]*?!\.obsidian\/snippets\/\n\n/, ""]],
});

/** Trocas em todo arquivo de texto, depois das pontuais. */
export const TROCAS_GERAIS = Object.freeze([
  [/\s*\(docs\/_arquivo\/[\w./-]+\)/g, ""],
  [/CLAUDE\.md/g, "README.md"],
]);

/** Palavra que, se sobrar em qualquer arquivo, para o gerador. */
export const NAO_PODE_SOBRAR =
  /claude|anthropic|chatgpt|copilot|(?<![a-z])codex(?![a-z])|obsidian|wikilink|\bskills?\b|_arquivo\/|_templates\//i;

/** O mesmo, só nos documentos. */
export const NAO_PODE_SOBRAR_NO_MARKDOWN = /\[\[[a-z][a-z0-9-]+[\]#|]/;
