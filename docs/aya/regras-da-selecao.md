# Regras da Seleção

Como a tela de Seleção (funil por vaga) calcula os números. Estas explicações ficavam em dicas e
textos da própria tela; saíram da interface quando a Seleção virou módulo do app (Etapa 2) e
ficam aqui, com a Aya. Fontes: `src/modulos/selecao/`, `src/lib/selecao/selecao-do-painel.ts`,
`src/lib/selecao/selecao-da-planilha.ts`, `.github/workflows/sincronizar-selecao.yml` e as migrations
`20261001090000_selecao.sql`, `20261001100000_selecao_area_pelos_editais.sql` e
`20261001130000_selecao_aprovados_outras_bancas.sql`.

## Tela de Seleção

**perguntas:** tela de selecao | aba selecao | funil por vaga | painel de selecao | como funciona a tela de selecao | para que serve selecao | para que serve a tela de selecao | para que serve painel da selecao
**resposta:** O Painel da Seleção do Yeendé mostra o funil de cada vaga, a partir da planilha Auditoria carregada de hora em hora no banco. Os sete indicadores são inscritos, aptos, triados, convocados, aprovados, contratados e a taxa de contratação. Ela é só de consulta e mostra a área escolhida no menu. Os quatro filtros (DSEI ou unidade, edital, cargo e vaga) aceitam vários valores, e as opções de cada um seguem os outros já escolhidos. Clicar numa barra do ranking de unidades filtra a tela por aquela unidade; clicar de novo tira o filtro. A busca da tabela vale só para a tabela.
**fonte:** src/modulos/selecao/; src/lib/selecao/selecao-do-painel.ts
**abrir:** selecao

## Atualização da Seleção

**perguntas:** quando a selecao e atualizada | carga da selecao | planilha auditoria | atualizacao da selecao
**resposta:** A Seleção é carregada pelo GitHub Actions a partir da aba Resultado da planilha Auditoria, quando alguém clica em "Rodar agora" (a agenda automática está desligada desde 16/10/2026). Uma carga com menos da metade das vagas ativas é recusada e nada é desativado. A vaga que sai da planilha fica inativa, guardada para histórico. Na Saúde Indígena só entram as vagas de DSEI e CASAI, e cada uma só conta no edital de mesmo número e da mesma unidade: se a planilha trouxer o número do edital de outro DSEI, a vaga fica sem edital em vez de somar no edital errado. As de outras unidades vão para SEDE ou Projetos pelo edital achado.
**fonte:** .github/workflows/sincronizar-selecao.yml; supabase/migrations/20261001090000_selecao.sql; supabase/migrations/20261001100000_selecao_area_pelos_editais.sql; supabase/migrations/20261113120000_ligar_selecao_so_ao_edital_da_mesma_unidade.sql

## Convocados para entrevista

**perguntas:** convocados entrevista | convocados para entrevista | origem dos convocados | de onde vem os convocados para entrevista
**resposta:** Na Seleção, os convocados para entrevista vêm das entrevistas registradas no Yeendé quando o edital as tem (a vaga sem nenhuma entrevista fica com 0); quando o edital não tem, vêm da planilha Auditoria, que é o dado antigo. A planilha exportada ("Exportar em Excel") e o PDF ("Salvar em PDF") trazem a origem de cada vaga na coluna "Origem dos convocados".
**fonte:** supabase/migrations/20261001130000_selecao_aprovados_outras_bancas.sql; src/lib/selecao/selecao-do-painel.ts

## Aprovados e contratados na Seleção

**perguntas:** aprovados na selecao | contratados na selecao | nao contratados
**resposta:** Na Seleção, os aprovados vêm da lista de aprovados vigente de cada edital, inclusive a lista vencida dos editais concluídos. Edital desativado, cancelado ou de treinamento não entra no painel (nem as vagas, nem os inscritos, aprovados e contratados). Os contratados são os candidatos dessa lista com a situação Contratado ou Migração, e os não contratados são aprovados menos contratados. Quem foi contratado pela outra linha do mesmo edital (ampla concorrência e cota) é a mesma pessoa e conta uma vez só: a linha "Contratado em outra lista" não entra nem nos aprovados nem nos contratados. Sem lista de aprovados, a vaga não soma aprovados nem contratados. Nas vagas de outras bancas (sem código da vaga), a ligação com a lista é pelo nome do cargo, sem diferenciar acento, maiúsculas ou pontuação.
**fonte:** supabase/migrations/20261001090000_selecao.sql; supabase/migrations/20261001130000_selecao_aprovados_outras_bancas.sql; supabase/migrations/20261110203000_selecao_conta_uma_vez_quem_esta_em_outra_lista.sql; supabase/migrations/20261215180000_selecao_sem_editais_invalidos.sql

## Taxa de contratação

**perguntas:** taxa de contratacao | taxa contratacao | percentual de contratados | como e calculada a taxa de contratacao
**resposta:** Na Seleção, a taxa de contratação é o número de contratados dividido pelo número de aprovados, em porcentagem. Sem aprovados no recorte, a taxa aparece como 0%. O medidor "Contratados" mostra a mesma conta, com quantos foram contratados de quantos aprovados.
**fonte:** src/lib/selecao/selecao-do-painel.ts

## Eliminados antes da análise

**perguntas:** eliminados antes da analise | questionario nao finalizado | eliminados por nota
**resposta:** Na Seleção, os eliminados antes da análise são a soma de três grupos: os cancelados, os reprovados por não finalizar o questionário e os eliminados por nota. O gráfico "Aptos na análise e eliminados" compara os aptos para análise com o total de eliminados, e "Triados e reprovados na análise" mostra o resultado da análise curricular.
**fonte:** src/lib/selecao/selecao-do-painel.ts

## Alertas da coluna Observação

**perguntas:** alertas identificados no recorte | observacao da selecao | alertas da selecao
**resposta:** Na Seleção, os alertas identificados no recorte vêm da coluna Observação da planilha Auditoria. A tela mostra só o tipo do alerta (remanejados, interessados, candidato retirado da aba de aptos, nota mínima que mudou e outros), sem o texto da planilha, porque ele traz nomes de candidatos; o que não se reconhece aparece como "Observação na planilha". Cada tipo aparece uma vez, com quantas vagas o têm e em quais unidades e editais.
**fonte:** src/lib/selecao/selecao-do-painel.ts

## Quem vê a Seleção

**perguntas:** quem pode ver a selecao | nao vejo a aba selecao | permissao selecao | posso editar a selecao
**resposta:** A Seleção usa a permissão "Seleção" (Leitor basta, em Configurações › Acessos) e é só de consulta: nenhum número se edita ali. Os números vêm da planilha Auditoria, das entrevistas registradas e da lista de aprovados vigente; para mudar, corrija a fonte. A tela mostra só a área escolhida no menu.
**fonte:** src/lib/acessos/access-roles.ts (canViewSelecao); supabase/migrations/20261001090000_selecao.sql
**abrir:** selecao

## Vaga ou número que não bate na Seleção

**perguntas:** por que a vaga nao aparece na selecao | numero da selecao nao bate | vaga sumiu da selecao | contratados da selecao diferente | selecao desatualizada
**resposta:** A vaga que saiu da planilha Auditoria fica inativa e some da tela; na Saúde Indígena só entram as vagas de DSEI e CASAI (as outras vão para SEDE ou Projetos pelo edital). Aprovados e contratados vêm da lista de aprovados vigente — contratado é Contratado ou Migração, e Convocado não conta —, e sem lista a vaga não soma nenhum dos dois. A carga roda pelo "Rodar agora" (a agenda automática está desligada desde 16/10/2026) e o topo mostra "Atualizado às …". Confira também os quatro filtros e a barra do ranking de unidades que estiver clicada.
**fonte:** supabase/migrations/20261001090000_selecao.sql; supabase/migrations/20261001100000_selecao_area_pelos_editais.sql; src/lib/selecao/selecao-do-painel.ts; .github/workflows/sincronizar-selecao.yml
**abrir:** selecao
