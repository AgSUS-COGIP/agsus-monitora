# Documentação

O índice é o [docs/README.md](../README.md). Cada assunto é uma nota curta em `docs/biblioteca/`.

- **Uma nota por assunto**, de preferência até 180 linhas. Assunto que cabe numa nota existente vira
  seção dela.
- **O documento descreve o código.** Quando divergirem, corrija o documento, no mesmo merge request.
- Nome em português, com hífens: `banco-e-migrations.md`. Tela nova ganha `modulo-<nome>.md`.
- Nota nova entra no índice e é citada pela nota do assunto vizinho, com link relativo.
- A nota de uma tela diz o que ela faz, a pasta, as regras e os contratos, e onde estão os testes.
- `README.md` numa pasta traz só a regra local dela.
- `docs/aya/` é compilada por `npm run aya:conhecimento`, e os testes leem os arquivos: não
  reorganize.
