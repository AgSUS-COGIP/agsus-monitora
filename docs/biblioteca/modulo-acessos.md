---
tipo: modulo
area: modulo
atualizado: 2026-11-24
---

# Módulo: Acessos, perfis e permissões

Cada pessoa vê só as áreas e os módulos que o seu grupo de acesso libera. **A permissão é decidida
no banco** (RLS e RPCs `SECURITY DEFINER`); o front só esconde o que a pessoa não pode usar. Quem
edita isso é Configurações › Acessos: grupos de permissões + permissões individuais, coordenações,
teto do coordenador, "como a pessoa vê" e pedidos de acesso, em React. Pasta
`src/modulos/acessos/`; o legado abre por `window.acessosController`. Explicações para quem usa:
`docs/aya/regras-dos-acessos.md`.

## Perfis e permissões

- `src/lib/acessos/access-roles.ts` — o que cada perfil pode e a **regra única de páginas e seções
  liberadas** (`paginasPermitidas`, `secaoDeConfiguracaoPermitida`), usada pela barra lateral e
  pelo "Ver como".
- `src/lib/acessos/permissoes-recursos.ts` — módulos (recursos de permissão) e níveis.
- O menu por permissão e por área: `src/lib/navegacao/menu-lateral.ts` ([[modulo-barra-lateral]]).
- **O perfil é relido a cada `render()`**: as permissões mudam sem aviso do legado.
- Quem só lê não vê os controles de edição (sem selo "Somente consulta"; [[textos-da-interface]]).
- RLS ligada por padrão; não desligar para "resolver" permissão. Mudar a matriz costuma exigir
  migration junto ([[banco-e-migrations]]).
- Módulos e abas podem ser desligados ou postos em manutenção em Configurações › Módulos e abas,
  sem deploy ([[modulo-configuracoes]]).

## A tela: abas

- **Usuários** — visão simples (uma linha por pessoa: grupo e o que ele deixa fazer, áreas,
  coordenação, situação) ou "Ver permissões por módulo (avançado)": a matriz, com grupo (tag) e um
  select por módulo ("Do grupo" segue o grupo). As duas gravam no mesmo rascunho, só com motivo.
  "Pendentes" (pedidos) e "Desativadas" (só admin global) ficam aqui.
- **Grupos** (só admin global) — lista + detalhe: o nível de cada módulo no grupo; quem segue o
  grupo muda junto. O grupo de administrador global é do sistema e não se edita.
- **Coordenações** (só admin global) — cada uma subdivide uma área. Sem responsável, unidades nem
  editais → a área inteira; só editais → só esses; com responsável e/ou unidades → os editais que
  casam a regra, mais os atribuídos. O banco calcula (`FC_EDITAIS_DA_COORDENACAO`).

O admin global vê as três; o coordenador (módulo "acessos" ≥ editor), só Usuários, recortado pela
coordenação dele (o banco recorta de novo). As abas ficam montadas e escondidas: busca, rascunho e
formulários sobrevivem à troca de aba.

## Peças

- `gaveta-do-usuario.tsx` — o modal da pessoa, o ÚNICO lugar para mudar alguém: grupo, coordenação
  e áreas à esquerda; "como a pessoa vê" à direita (com alteração pendente, "Depois de salvar");
  "Salvar" com motivo e "Desativar acesso". "Avançado": exceções por módulo, painéis externos e,
  só para o admin global, "transformar em coordenação" — DESATIVA a conta, com confirmação escrita
  (em 30/09 foi usada numa conta de pessoa por engano). Nunca aparece para a própria conta.
- `modal-adicionar-pessoa.tsx` — cadastra pelo e-mail antes do primeiro login
  (`adicionar_pessoa_acesso`; no login o banco liga o perfil pelo e-mail). Só domínios
  institucionais (`auth_google_allowed_domains`). Coordenador adiciona na própria coordenação, com
  grupo dentro do teto. Depois vira "Convite pronto" (`convite.tsx`: copiar ou abrir no e-mail; o
  link só leva à entrada, quem dá o acesso é o e-mail cadastrado).
- `solicitacoes.tsx` — pedidos pendentes: admin vê todos; coordenador, os da coordenação dele
  (`private."FC_EXIGIR_GESTOR_DE_ACESSOS"`). Quem aprova escolhe o grupo (sugerido pelo cargo,
  `grupoSugeridoDoPedido`) e a coordenação ou as áreas. Recusa com motivo da lista fixa
  (`MOTIVOS_DE_RECUSA`; "Outro" pede descrição), que a pessoa vê ao entrar de novo. Pedido de conta
  desativada é de REATIVAÇÃO. Pedido de mais acesso (de quem já tem conta) só se aprova ou recusa.
- `contas-desativadas.tsx` — quem, quando, por quem e por quê; "Reativar" com motivo; na entrada
  seguinte, "Bem-vindo(a) de volta" (`src/modules/comemoracao-do-acesso.ts`).
- `estado.ts` — matriz, rascunho, solicitações, gaveta e ações (uma por vez); sem React. O rascunho
  mora aqui porque a guarda de saída (`navigate`) e a troca de seção perguntam (`confirmarSaida`).
- `partes.tsx` (lista mestre, campo de motivo obrigatório em toda gravação, travas da matriz),
  `tipos.ts` (regras e linhas das RPCs em `src/lib/acessos/tipos-dos-acessos.ts`), `acessos.css`.

## Meus acessos (menu da conta)

Clicando na foto, no cabeçalho, "Meus acessos" abre uma gaveta só de leitura com o grupo, as áreas,
a coordenação e o nível efetivo de cada módulo do catálogo (`RESOURCES`), com as exceções da pessoa
já somadas. Lê o perfil que `obter_contexto_monitora` entrega ao entrar (sem RPC nova), pela peça
`perfil` do contexto do app (`src/main.ts`); sem a matriz (contexto antigo), os módulos não
aparecem em vez de "Sem acesso" em tudo. Regra em `src/lib/acessos/meus-acessos.ts`, gaveta em
`src/app/casca/meus-acessos.tsx`. Guardas: `tests/demais-regras.test.ts` (bloco
`lib/meus-acessos`) e `tests/casca-sessao-e-interface-na-tela.test.ts` (bloco `app/meus-acessos`).

**Pedir mais acesso** (item do mesmo menu, ou o botão no fim da gaveta): quem já tem conta pede um
módulo com um nível acima do seu, outra área (sem coordenação; com ela, a área vem da coordenação) ou
outro grupo (nunca o de administrador global), com a justificativa do pedido de entrada. Não é
fluxo paralelo: é o mesmo `TB_SOLICITACAO_ACESSO` e as mesmas RPCs, com `"TP_SOLICITACAO"`
(ACESSO, MODULO, AREA, GRUPO; migration `20261124210000`, **pendente**). Um pedido por vez; a
gaveta mostra o último (aguardando, que se cancela; aprovado; recusado com o motivo). Em
Pendentes ele vem com o selo "Mais acesso", o que pediu ao lado do que tem hoje e só Recusar e
Aprovar: o banco concede exatamente o pedido (permissão individual, área ou grupo), com o teto do
coordenador e as travas da matriz, e registra quem aprovou (`avaliado_por` e
`TH_PERMISSAO_RECURSO`); ninguém vê nem aprova o próprio. Pedido que outra mudança já atendeu
depois de feito (nível igual ou maior, área que já tem, grupo em que já está; `pedidoJaAtendido`)
mostra "Já tem esse acesso" e fica só com Recusar: aprovar daria erro no banco (04/12/2026, a
pessoa pediu Editor como Avaliador e minutos depois mudou para um grupo que já dava Editor). O
administrador global não pede. Regras
em `src/lib/acessos/pedido-de-mais-acesso.ts`, estado em `src/app/casca/pedido-de-mais-acesso.ts`.
Guardas: blocos `lib/pedido-de-mais-acesso` e `app/pedido-de-mais-acesso` (`demais-regras`),
`app/pedir-mais-acesso` (na tela), "Pendentes: pedido de mais acesso" (`modulos/acessos`) e
`pedido-de-mais-acesso-no-banco` (`repositorio-e-banco`, PGlite).

## Regras puras e banco

`src/lib/acessos/matriz-de-acessos.ts` (rascunho; grupo × individual), `acessos/meus-acessos.ts`
(a gaveta do menu da conta), `acessos/teto-de-acessos.ts` (teto do
coordenador), `acessos/grupos-e-coordenacoes.ts`, `acessos/ver-como.ts`, `acessos/solicitacao-de-acesso.ts` (pedido por
área: listas, situação, validação, recusa; ver `src/app/entrada/`). Banco nas migrations
`20260929121000`–`121300`, `190000`–`190200`, `20261021140000`, `20261022140100` e `20261124210000` (pendente: pedido de mais acesso); só as RPCs gravam
o pedido.

## Relacionadas

- [[seguranca]] — RLS, RPCs, login e domínio institucional
- [[arquitetura-do-front]] — a área como dimensão da permissão; áreas e coordenações
- [[modulo-configuracoes]] — a moldura das seções e Módulos e abas
- [[modulo-barra-lateral]] — o menu por permissão
- [[modulo-paineis-externos]] — quais painéis cada perfil vê
- [regras-dos-acessos](../aya/regras-dos-acessos.md) — o que a Aya responde sobre a tela (a explicação mora lá, não na interface)
