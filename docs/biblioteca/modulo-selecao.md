---
tipo: modulo
area: modulo
atualizado: 2026-12-23
---

# Módulo: Seleção

A tela `#page-selecao` (view `selecao`, rota `/<área>/selecao`), em `src/modulos/selecao/`, módulo
do app desde a Etapa 2, sem iframe: `criarSelecao()` devolve o conteúdo e o controlador; a rota
(`src/app/telas.tsx`) desenha na própria `<section>` e chama `render()` a cada abertura. Área = a
atual do app; sessão, tema, aviso e tela cheia = os do app. Funil por vaga (inscritos, aptos,
eliminados), da aba Resultado da Auditoria da planilha; só leitura (`get_selecao_da_area`).
Desde 15/12/2026 (migration `20261215180000`), edital desativado, cancelado ou de treinamento
sai do painel; a lista vencida dos editais concluídos continua contando aprovados e contratados.

**Pacote pronto** (migration `20261223180000`): quem vê a área inteira recebe o json já montado em
`private."TA_PAINEL_SELECAO"`, só enquanto a versão das tabelas de origem
(`FC_VERSAO_DAS_FONTES('selecao_pacote')`) for a mesma da montagem. Mudou qualquer uma, a leitura
monta na hora: o painel nunca mostra dado velho. A tarefa `agsus_selecao_cache_do_painel` (a cada
5 min, chave "Pacotes dos painéis") refaz o que mudou. Recorte por coordenação: sempre na hora. A
consulta é `private."FC_MONTAR_SELECAO_AREA"`; **migration que mudar essa função ou uma que ela use
esvazia `TA_PAINEL_SELECAO`** (a versão conta mudança de dado, não de código).

## Arquivos

```
selecao.tsx     <TelaDeSelecao> e criarSelecao() (área atual, troca de área, controlador)
estado.ts       store tipado sem React: carga da área (cópia guardada), sessão, exportação
tipos.ts        contratos do cliente, snapshot, dados normalizados e armazenamento
paineis.tsx     topo (status e ações), filtros de escolha múltipla, KPIs, recorte, gráficos,
                alertas da coluna Observação
tabela.tsx      base operacional consolidada (TabelaInfinita)
selecao.css     só o que é desta tela (tokens); o resto vem de src/ui/
```

Clicar numa barra do ranking de unidades (ou Enter na barra em destaque, ou o rótulo na tabela do
gráfico) filtra a unidade; clicar de novo tira. O filtro que veio do gráfico mostra, no card, o
selo "Filtro de gráfico ativo: … — clique para remover" (`SeloDoFiltroDoGrafico`), que some quando
o filtro de unidade muda por outro caminho. Os outros gráficos contam o recorte e não filtram.

Regras puras em `src/lib/selecao/selecao-do-painel.ts`. A carga: `src/lib/selecao/selecao-da-planilha.ts` e
`scripts/sincronizar-selecao.mjs` (`npm run sync:selecao`, diária pelo GitHub Actions; banco em
`supabase/migrations/20261001090000_selecao.sql`; operação em
[sincronizacao-das-planilhas.md](../sincronizacao-das-planilhas.md)). Explicações das regras para a
Aya: `docs/aya/regras-da-selecao.md`.

## TypeScript

Estado, componentes e regras puras foram migrados. Filtros têm quatro campos conhecidos com listas
de texto; indicadores, observações, linhas da tabela e callbacks são tipados. As opções e os plugins
dos gráficos usam os contratos do Chart.js instalado. O cliente real do Supabase é compatível com o
contrato de leitura do módulo; os testes de tipos também rejeitam nomes de RPC e argumentos
incorretos. Nenhuma permissão ou RPC mudou.

Respostas da RPC e do cache entram como `unknown`. O normalizador verifica objetos e a lista de
vagas antes de ler campos; entradas sem identificação são descartadas. Contagens normalizadas são
`number | null`, mantendo as conversões existentes. Datas e `edital_id` são preservados da origem,
continuam `unknown` e não recebem validação de formato.

## Testes

`tests/telas-com-modulo-simulado-na-tela.test.js` (bloco `modulos/selecao`) e `tests/casca-sessao-e-interface.test.js` (bloco `selecao-do-painel`) (filtros, sessão, troca de
área, cache, falhas e exportação, entradas malformadas e callbacks dos gráficos).
`npm run typecheck:frontend` inclui `tests/tipos/selecao.tsx`.

## Relacionadas

- [[planilhas]] — a carga diária da planilha Auditoria e onde fica o endereço dela
- [[robos-e-agenda]] — quem dispara a carga e a chave "Seleção"
- [[componentes-padrao]] — TabelaInfinita, Kpi, filtros
- [regras-da-selecao](../aya/regras-da-selecao.md) — o que a Aya responde sobre a tela (a explicação mora lá, não na interface)
