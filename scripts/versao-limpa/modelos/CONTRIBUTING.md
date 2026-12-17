# Guia do desenvolvedor

O que saber antes de mexer no Yeendé. O mapa das pastas está em [[mapa-do-repositorio]] e o índice
das notas, em [docs/](docs/README.md).

## De onde vêm as versões

O desenvolvimento acontece hoje no repositório de origem da COGIP, e este projeto recebe as versões
de lá. **Combine com a COGIP antes de alterar a `main` daqui**: a mudança feita só aqui se perde no
próximo envio.

## Fluxo

1. Crie um ramo a partir da `main` e trate um assunto por merge request.
2. Escreva em **português**: arquivos, funções, commits e descrição.
3. Bug corrigido ganha um teste que falharia antes.
4. Mudou o comportamento, muda a nota do assunto no mesmo merge request.
5. O job `conferir` precisa passar.

## Regras

**Dados e segurança**

- Dados só por **RPC do Supabase**. Mudou a assinatura, muda `src/lib/rpc-contrato.ts`
  ([[rpc-e-contrato]]).
- Login e sessão só pelos módulos de `src/lib/sessao/` ([[seguranca]]).
- HTML dinâmico só por `src/lib/seguranca/sanitize.ts` ou `html-security.ts`; nunca `innerHTML` cru.
- Nunca no repositório: senha, chave, `.env` ou dado real de candidato ([[dados-pessoais]]).
- A chave `service_role` nunca vai para variável `VITE_*`: tudo com esse prefixo chega ao navegador.

**Front**

- Tela nova é React em `src/modulos/<nome>/`, com rota em `src/app/telas.tsx` e visual de `src/ui/`
  ([[nova-tela-e-legado]]).
- Regra de negócio é lógica pura em `src/lib/<assunto>/`, com teste ([[regras-do-codigo]]).
- Nada novo em `src/modules/`: é o legado, que só encolhe.
- Cor, espaço e fonte por token, sem `!important` nem seletor por `#id` ([[design-e-tokens]]).
- A tela não traz texto explicativo: quem explica é a Aya, a assistente do sistema
  ([[textos-da-interface]]).
- Sem `MutationObserver` novo e sem arquivo de remendo (`*-fix`): corrija a origem.

**Banco**

- Nomes no Padrão Institucional de Nomenclatura da AgSUS ([[banco-e-migrations]]).
- Migration se aplica à mão e se registra. **Nunca** `supabase db push` nem edição de uma já aplicada.
- O código em vigor está em `supabase/esquema-atual.sql`, que é um retrato: não se aplica.
- Nenhum script roda contra a produção sem pedido de quem cuida do sistema.

**Arquivos gerados**

- Edite a fonte e rode o script que gera. Exemplo: `docs/aya/` e `npm run aya:conhecimento`.
- Não edite `dist/`. O que está em `public/` é publicado no site.

## Comandos

| Comando                                               | Para quê                                         |
| ----------------------------------------------------- | ------------------------------------------------ |
| `npm run dev:frontend`                                | editar telas com recarga instantânea             |
| `npx vitest run tests/<assunto>.test.ts -t "<bloco>"` | um bloco de testes, o normal ao editar           |
| `npm test`                                            | todos os testes de unidade                       |
| `npm run typecheck`                                   | tipos do front, do servidor e dos testes         |
| `npm run lint` e `npm run format:check`               | só os arquivos alterados em relação à `main`     |
| `npm run check:architecture`                          | as regras acima que o computador sabe conferir   |
| `npm run build`                                       | checagens e build de produção, antes de entregar |
| `npm run test:e2e`                                    | testes no navegador (Playwright)                 |
| `python -m pytest`                                    | testes do Python                                 |

Mais em [[testes]] e [[ci-e-qualidade]].
