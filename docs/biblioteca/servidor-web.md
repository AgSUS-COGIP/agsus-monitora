---
tipo: referencia
area: operacao
atualizado: 2026-12-17
---

# Servidor web (`server/servidor.ts`)

`server/servidor.ts` entrega o build do Vite em container. Substituiu o servidor
Laravel/PHP em 22/09/2026, com o mesmo contrato e sem regra de negócio: os dados continuam indo do
navegador ao Supabase, sob RLS. As rotas `/api/*` (as de `api/`) leem os segredos do ambiente. A Vercel continua sendo o
caminho estático e não usa este servidor ([[deploy-e-vercel]]).

## O que ele faz

| Pedido                                                                                                                         | Resposta                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| `/`, `/index.html`, `/auth/callback`, `/auth/callback.html` e as rotas das telas                                               | a página do `dist/`, idêntica byte a byte ao build, com `Cache-Control: no-store` |
| `/up`                                                                                                                          | `200 ok` — saúde para Docker e CI                                                 |
| `/assets/*`, `/icons/*`, `/data/*`, `/fonts/*`, `manifest.webmanifest`, `offline.html`, `sw.js`, `sw-policy.js`, `versao.json` | o arquivo estático, com ETag e gzip para texto e JSON                             |
| `/api/<nome>`                                                                                                                  | a rota de `api/`, montada em `dist-api/`; sem essa pasta, `404`                   |
| qualquer outra coisa (`/.env`, pastas, arquivos com ponto, `..`, `/CLAUDE.md`)                                                 | `404`                                                                             |
| método diferente de GET/HEAD numa rota conhecida                                                                               | `405`                                                                             |

- **Cabeçalhos de segurança** lidos do `vercel.json`: uma fonte só; para mudar a política, mude lá.
  O HSTS só sai por HTTPS (TLS ou `X-Forwarded-Proto: https`).
- **Cache:** arquivo com hash do Vite no nome vai com `immutable` por um ano; o resto é `no-cache`,
  revalidado por ETag.
- **Páginas lidas do disco a cada requisição**, o que permite o `npm run dev` sem reiniciar.
- Novo estático público: acrescente a pasta em `PASTAS_ESTATICAS` ou o arquivo em
  `ARQUIVOS_ESTATICOS_DA_RAIZ`. O que não está na lista é 404, de propósito.

## As rotas `/api`

- `npm run build:api` monta cada `api/<nome>.ts` em `dist-api/<nome>.mjs`, com o que importa de `src/`
  junto. `server/rotas-da-api.ts` as carrega na partida e acrescenta `query` e `status()`, que a
  Vercel dá às funções. Rota nova em `api/` entra sozinha.
- `/api/anexos-do-edital` é Python: o servidor repassa o pedido a `server/anexos.py` (serviço
  `anexos` do `compose.yaml`), no endereço de `ANEXOS_URL`. Sem ele, `503`.
- Atrás de proxy, repasse o `Host` original: os proxies da FUNAI comparam a origem com ele.

## Rodar

```sh
npm run dev          # vite build --watch + servidor, em http://127.0.0.1:8000
npm start            # serve o dist/ existente (node server/servidor.ts)
docker compose up --build -d   # PORTA=... muda a porta na máquina
```

Variáveis: `HOST` (padrão `127.0.0.1`; o container usa `0.0.0.0`), `PORT` (padrão `8000`), `DIST`
(padrão `dist`), `DIST_API` (padrão `dist-api`) e `ANEXOS_URL`.

## TypeScript sem compilação

- O Node 24 remove os tipos ao executar: não há build nem pasta de saída. A checagem é o
  `npm run typecheck` (roda dentro do `npm run build`).
- **Só sintaxe apagável** (`erasableSyntaxOnly`): nada de `enum`, `namespace`, parâmetro de
  construtor com `private`/`readonly`. Import de tipo com `import type`.
- **Só módulos nativos do Node.** Não adicionar dependência: a imagem Docker não tem `node_modules`.

## Testes e implantação

- `tests/repositorio-e-banco.test.js` (bloco `servidor`) sobe o servidor numa porta aleatória, sobre um `dist` de teste, e fixa o
  contrato acima (herdou os casos do antigo `MonitoraRoutesTest.php`). `npm run test:smoke:servidor`
  roda o smoke do Playwright contra ele; o CI roda o smoke também contra a imagem Docker
  ([[testes]]). Após editar: `npm run typecheck` e
  `npx vitest run tests/repositorio-e-banco.test.js -t "servidor".
- Imagem autossuficiente: `docker build --build-arg VITE_SUPABASE_URL --build-arg
VITE_SUPABASE_PUBLISHABLE_KEY -t monitora .` e `docker run -p 8000:8000 monitora`. Em produção,
  ponha um proxy HTTPS na frente e preserve o domínio atual, para manter os endereços de retorno do
  OAuth já autorizados.

## Relacionadas

- [[comandos-e-ambiente]] — rodar na máquina
- [[ambiente-da-agsus]] — a cópia no servidor da AgSUS
- [[seguranca]] — cabeçalhos e o que não se serve
- [[pwa-e-modo-offline]] — o que o service worker (`sw.js`) guarda e o que abre sem rede
