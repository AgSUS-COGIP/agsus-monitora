# Yeendé

Sistema web da Agência Brasileira de Apoio à Gestão do SUS (AgSUS) para acompanhar os processos
seletivos, do edital à contratação: triagem, avaliação documental, recursos, entrevistas,
classificação, lista de aprovados e convocação, com painéis e mapas por área. Chamava-se MONITORA,
nome que ainda aparece em pastas, tabelas e funções.

Cada edital pertence a uma **área** (Saúde Indígena, Projetos ou SEDE), e cada pessoa vê só as
áreas e os módulos que o seu grupo de acesso libera.

- **Começar a desenvolver:** [CONTRIBUTING.md](CONTRIBUTING.md)
- **Documentação:** [docs/](docs/README.md)
- **Subir no ambiente da AgSUS:** [[ambiente-da-agsus|guia do ambiente]]

## Módulos

| Módulo                  | O que faz                                                                                                                                                                                  |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Visão geral e mapas     | editais, terras indígenas, DSEIs e mapa de Projetos                                                                                                                                        |
| Cronograma              | calendário das etapas dos editais, nas vistas Mês, Semana e Lista, com a legenda como filtro de tipo                                                                                       |
| Editais                 | cadastro do edital e do cronograma (importa cronograma e quadro de vagas do PDF de anexos) e **Regras do edital**: uma página por edital com as regras de cada etapa, na ordem do processo |
| Seleção                 | funil por vaga (inscritos, aptos, eliminados)                                                                                                                                              |
| Triagem                 | regras próprias por edital e abas Resumo, Por vaga, Eliminados e Listas oficiais                                                                                                           |
| Avaliação documental    | análise curricular no sistema: equipe, lote, fila de fichas, documentos, pendências, espelho de nota em PDF/ZIP, relatório de motivos e reabertura                                         |
| Painel das análises     | leitura das análises (fichas publicadas e planilhas legadas): filtros, indicadores, ritmo da análise, nota declarada × após a análise                                                      |
| Recursos                | recursos dos candidatos: fila, etapas, parecer, resposta com modelos, anexos e ajuste de pontuação                                                                                         |
| Entrevistas             | painel de resultados e condução (roteiro, convocação, banca, notas e parecer)                                                                                                              |
| Classificação           | listas, desempate e sorteio, agenda das entrevistas, exportação (XLSX, SEI/DOCX) e publicação na Lista de aprovados                                                                        |
| Lista de aprovados      | aprovados, convocação, cartas de convocação e acompanhamento da contratação                                                                                                                |
| Conferências            | avisos diários de inconsistência entre análises, entrevistas, classificação, aprovados e cargas                                                                                            |
| Aya                     | assistente lateral com base de conhecimento local (`docs/aya/`), sem IA externa; abre chamado ao suporte por e-mail                                                                        |
| Acessos e Configurações | convites, solicitações de acesso, grupos, coordenações, contas desativadas; marca, painéis externos, módulos e abas, status das atualizações e robôs                                       |

## Arquitetura

```text
Navegador (Vite + React 19 + TypeScript, PWA)
   │  login Google (Supabase Auth) · dados só por RPC, sob RLS
   ▼
Servidor web (server/, Node 24): páginas e rotas /api   ── Docker, ver compose.yaml
   │
   ▼
Supabase: PostgreSQL + RLS + RPCs SECURITY DEFINER
   ▲
   │  gravam por RPC
Cálculo em lote em Python e robôs em Node               ── .gitlab-ci.yml, desligados por padrão
```

A versão em produção hoje usa as mesmas peças em outra hospedagem: páginas e `/api` na Vercel,
Supabase na nuvem e robôs no GitHub Actions. Por isso algumas notas citam esses serviços.

| Pasta             | O que é                                                  |
| ----------------- | -------------------------------------------------------- |
| `src/`            | front em React e TypeScript                              |
| `api/`, `server/` | rotas `/api` e servidor web                              |
| `python/`         | cálculo em lote                                          |
| `scripts/`        | robôs, checagens e geradores                             |
| `supabase/`       | retrato do banco, migrations e montagem de um banco novo |
| `apps-script/`    | código das planilhas do Google ainda em uso              |
| `tests/`          | Vitest, Playwright e pytest                              |
| `docs/`           | documentação                                             |

## Rodar localmente

Requisitos: Git e Node.js **24**. Python 3.12 só para os robôs e os testes Python.

```bash
git clone ENDERECO_DO_PROJETO
cd monitora
npm ci
cp .env.example .env.local   # PowerShell: Copy-Item .env.example .env.local
npm run dev:frontend         # http://localhost:5173
```

Os valores do `.env.local` vêm de quem administra o ambiente. Com Docker, preencha o `.env` e rode
`docker compose up --build -d` (http://127.0.0.1:8000). Detalhes em
[[comandos-e-ambiente]].

## Equipe

COGIP, AgSUS. Desenvolvimento: Yassury Sousa Suira, João Armandes e Larissa Silva.
