# Regras da Lista de aprovados

A tela Lista de aprovados (view `approved`): status dos candidatos, importação, convocação, sub
judice e anexos. Fontes: `src/modulos/aprovados/`, `src/lib/aprovados/lista-aprovados-rules.ts`,
`src/lib/aprovados/aprovados-import.ts`, `src/lib/aprovados/lista-convocacao-rules.ts`,
`src/lib/aprovados/carta-de-convocacao/modelo-de-convocacao.ts`, `src/lib/aprovados/anexos-do-candidato.ts`, `src/lib/aprovados/carta-de-convocacao/carta-de-convocacao.ts`, `src/lib/aprovados/documentos/documentos-para-publicacao.ts`, `src/lib/acessos/access-roles.ts` e as
migrations `20260928235000_anexos_so_admin.sql`, `20260930200000_aprovados_por_grupo_edital_gestor_edita.sql`,
`20261001150000_sub_judice_alteracao.sql`, `20261005160000_lista_de_aprovados_da_classificacao.sql` (lista
publicada do resultado final da Classificação; `src/lib/aprovados/publicacao-de-aprovados.ts`) e
`20261005180000_convocado_e_carta_de_convocacao.sql` (status Convocado e carta de convocação) e
`20261024120000_contratado_em_outra_lista.sql` (Contratado em outra lista; regra em
`python/monitora/aprovados/contratacao.py`).

## Tela da Lista de aprovados

**perguntas:** tela da lista de aprovados | lista de aprovados | aba lista de aprovados | para que serve lista de aprovados | para que serve a lista de aprovados | status do candidato
**resposta:** A Lista de aprovados mostra a lista vigente de cada edital da área atual, em duas abas: Aprovados (os candidatos e o status) e Convocação (a ordem de chamada, os a convocar e a carta de convocação). Os status do candidato são Convocado, Contratado, Contratado em outra lista, Desistente, Migração e Documentação Rejeitada; Contratado e Migração exigem matrícula e Convocado leva a data da convocação. Status já definido só quem tem Administrador em Aprovados altera (para os demais, "Mudar status" aparece apagado no menu da linha, com o motivo), exceto do Convocado para o status seguinte. A tabela tem colunas próprias para o código da vaga, o cargo, a lotação (o lugar que vem no texto do cargo) e o edital com a unidade, e todas ordenam. Cada linha tem uma ação principal com nome ("Mudar status" para quem pode, "Abrir" para os demais) e o "⋯" (Mais ações) com Ver detalhes, Ver anexos, Carta de convocação, Ver na Classificação e, para o administrador, as ações de decisão judicial e sub judice. Clicar no nome abre a gaveta do candidato, com os dados, a origem da linha (edital, unidade, a lista importada e a data) com "Ver nota e classificação na Classificação", e as cartas de convocação emitidas. Quem tem Editor em Aprovados muda status; o grupo Gestor edita a lista desde que tenha a área e o edital. Quem importou ou substituiu a lista fica registrado.
**fonte:** src/lib/aprovados/lista-aprovados-rules.ts; src/modulos/aprovados/; supabase/migrations/20260930200000_aprovados_por_grupo_edital_gestor_edita.sql
**abrir:** approved

## Lista inativa

**perguntas:** o que acontece com uma lista inativa | lista inativa | listas inativas | ativar lista | inativar lista
**resposta:** Listas inativas continuam consultáveis, mas seus candidatos não podem ser alterados, nem receber anexos. Nas abas Aprovados e Convocação (e no Resumo por cargo e status, em Relatórios), elas ficam no "Histórico", junto com as listas de editais desativados (a de edital cancelado sai da tela: "Cancelar edital", em Editais, a retira, guardada): a vista "Ativos", a que abre, mostra a lista de trabalho (as listas ativas, inclusive as de edital já concluído, que estão em convocação), e os indicadores, os filtros e a exportação contam só a vista escolhida. Ativar ou inativar a lista é de quem pode importar (Editor em Importação, como o grupo Gestor), em Listas do edital ("Aplicar situação"); a lista que a validade inativou só volta com a validade em dia (prorrogue o edital ou use "Reativar edital", em Editais). Substituir ou remover o XLSX de uma lista existente é do Administrador em Importação.
**fonte:** src/lib/aprovados/lista-aprovados-rules.ts; src/lib/acessos/access-roles.ts

## Importar a lista

**perguntas:** importar lista de aprovados | importacao do xlsx | colunas do xlsx | codigo do candidato na planilha | codigo_candidato | substituir lista
**resposta:** A importação aceita só .xlsx e usa a primeira aba, com as colunas obrigatórias codigo_vaga, cargo, classificacao, nota, nome, modalidade e codigo_candidato (classificação inteira maior que 0; nota numérica, 0 ou mais; codigo_candidato é o código do candidato na Empregare, nunca o CPF). Coluna ausente ou célula em branco recusa a planilha inteira. O código ajuda a reconhecer a pessoa quando a lista é trocada; o mesmo código não se repete na mesma vaga e modalidade; mostra até 12 erros por vez. Importa quem tem Editor em Importação (ou o grupo Gestor); substituir uma lista existente é do Administrador. A importação liga os candidatos ao edital pelo ID do edital.
**fonte:** src/lib/aprovados/aprovados-import.ts; src/lib/acessos/access-roles.ts

## Modelo de convocação

**perguntas:** como funciona o modelo de convocacao | modelo de convocacao | cotas intercaladas | ordem da convocacao | sem modelo de convocacao
**resposta:** O modelo de convocação são as regras de reserva do edital: categorias, percentuais, arredondamento e cascata. Na Lista de convocação, o cabeçalho de cada vaga diz a regra que monta a ordem (por exemplo "Ordem da AgSUS · PP 25% · IND 3% · QUI 2% · PCD 5%"); edital sem modelo aparece em alerta, "Sem modelo de convocação: todos disputam só a ampla", com "Configurar a chamada" para quem configura. Na lista de modelos, cada um mostra o nome, as cotas, a ordem (intercalada, do MGI, da AgSUS ou posições do edital) e os editais que o usam, para não escolher por engano o modelo de outro edital: editar um modelo usado por outros editais muda todos. As vagas de cota entram intercaladas às de ampla (proporcional, como AC, PP, AC, AC, PP, AC; pela série do simulador do MGI; pela ordem unificada da AgSUS, da UJUR, que é a do MGI com a posição já ocupada indo para a livre seguinte, como a tabela do item 11.1.4 do edital 93/2026, com indígenas na 17ª, 51ª e 84ª; ou nas posições fixas que o edital publica) e a convocação segue a classificação. Quem concorre a cota concorre também à ampla, e ser chamado pela ampla não gasta a vaga da cota: nas vagas imediatas, quem está entre os primeiros da classificação dentro das vagas da ampla entra por ela, mesmo que a vaga de cota venha antes na sequência, e a vaga de cota vai para o próximo cotista; a sequência só define a ordem de chamada. Cota sem candidato desce a cascata e, no fim, volta para a ampla. Desistente, Documentação Rejeitada e Contratado em outra lista não ocupam vaga; Convocado, Contratado e Migração continuam na posição e não são chamados de novo. As vagas imediatas são informadas por vaga (zero vira cadastro reserva). Depois delas, o cadastro de reserva continua a alternância: na intercalada, pelos percentuais e contando a cota das vagas imediatas (1 vaga imediata de pretos e pardos é seguida da ampla, e não de outra de pretos e pardos); na do MGI e na da AgSUS, pela mesma série. Marcar Contratado não muda os números da ordem: a próxima chamada é a posição seguinte. Sem modelo, tudo sai como ampla concorrência. O modelo é compartilhado entre editais: a tela avisa quantos serão afetados e oferece "Duplicar". Modelo e vagas valem para o edital e sobrevivem à troca do XLSX. Configura-se em Editais › Regras do edital, etapa 5 Chamada para contratação (tipo de convocação, modelo de regras e vagas imediatas, com "Salvar convocação"); a aba "Lista de convocação" do modal "Listas do edital" mostra só o resumo, com "Editar nas Regras do edital". Configura quem importa a lista de aprovados e o administrador global.
**fonte:** src/lib/aprovados/lista-convocacao-rules.ts; src/lib/aprovados/carta-de-convocacao/modelo-de-convocacao.ts; src/lib/aprovados/carta-de-convocacao/configuracao-de-convocacao.ts; src/modulos/aprovados/chamada-para-contratacao.tsx

## Quadro de vagas diferente do edital

**perguntas:** quadro diferente do edital | vagas diferentes do edital | usar o do edital | aviso no quadro de vagas da convocacao | quadro de vagas da chamada nao bate com o edital
**resposta:** Em Editais › Regras do edital, etapa 5 Chamada para contratação, a linha da vaga avisa quando as vagas imediatas por modalidade configuradas ali diferem do quadro de vagas oficial do edital, com os dois valores: por exemplo "No edital: 1 PCD. Aqui: 1 AC.". A diferença importa porque a Lista de convocação segue o quadro configurado na etapa 5 e a Classificação usa primeiro o do edital: as duas telas podem contar vagas diferentes. "Usar o do edital" troca o quadro daquela vaga só na tela; nada muda na convocação até "Salvar convocação". Quem só lê vê o aviso, sem o botão. O aviso só aparece quando a vaga corresponde a uma única linha do quadro do edital, pela ligação feita no cadastro do edital ou, se a vaga não tem ligação nenhuma, pelo nome (o cargo e a UF ou lotação no nome da vaga), e essa linha traz as vagas por modalidade; sem aviso, portanto, pode ser que não tenha havido como comparar. A vaga que entra na fila de outra não avisa. Se o edital tem uma cota que o modelo de regras não tem, o aviso aparece sem o botão: acrescente a cota ao modelo. Se o errado é o quadro do edital, retifique-o no cadastro do edital, em Editais.
**fonte:** src/lib/aprovados/carta-de-convocacao/quadro-do-edital-na-convocacao.ts; src/lib/editais/quadro-da-vaga-pelo-nome.ts; src/modulos/aprovados/formulario-de-convocacao.tsx; src/lib/classificacao/vagas.ts

## Lista dividida por modalidade

**perguntas:** lista dividida por modalidade | juntar vagas | fila unica | fila da vaga | vaga so de cotistas | lista separada por cota | ampla e cota em vagas separadas
**resposta:** Quando a lista de aprovados chega com a ampla e as cotas em vagas separadas (por exemplo "Médico", "Médico PCD" e "Médico PPIQ", ou o mesmo cargo com um código para a ampla e outro para a cota), cada vaga vira uma fila e a regra do edital não intercala os candidatos. Em Editais › Regras do edital, etapa 5 Chamada para contratação, a coluna "Fila" de cada vaga diz em que fila ela entra: "Própria" ou outra vaga do edital, a principal. As vagas juntadas são chamadas numa fila só, pela regra do modelo, e a principal diz as vagas imediatas e o quadro (as outras mostram "Na fila da vaga …"). Quem está nas duas listas, com o mesmo nome e a mesma nota, vira uma linha só, com as duas modalidades e o status que já tinha. A lista importada e os status não mudam; voltar a fila para "Própria" desfaz a junção. Só um nível: a vaga que recebe outras não entra na fila de ninguém. Os filtros de cargo da aba Convocação e do Resumo por cargo mostram a fila inteira de que o cargo faz parte. A Classificação continua contando as vagas de cada vaga. No modelo com as posições do edital, a série das cotas corre a partir das vagas imediatas da principal: sem imediatas, todos saem pela ampla.
**fonte:** src/lib/aprovados/lista-convocacao-rules.ts; src/lib/aprovados/carta-de-convocacao/configuracao-de-convocacao.ts; src/modulos/aprovados/formulario-de-convocacao.tsx; supabase/migrations/20261215120000_juntar_vagas_numa_fila.sql

## Candidato sub judice

**perguntas:** como funciona o candidato sub judice | sub judice | decisao judicial | incluir sub judice
**resposta:** Quem tem Editor em Aprovados inclui um candidato sub judice, que fica vinculado à lista vigente do edital; remover vale só para quem foi incluído assim. Alterar nota ou modalidade por decisão judicial, e desfazer, é só do Administrador em Aprovados: a classificação é refeita e o número do processo judicial é opcional. Na Convocação, quem está sem código de vaga entra na vaga do mesmo cargo quando há uma única no próprio edital; se houver várias, o sistema não escolhe automaticamente. Vagas de outros editais não participam dessa escolha.
**fonte:** src/lib/acessos/access-roles.ts; src/lib/aprovados/lista-aprovados-rules.ts; supabase/migrations/20261001150000_sub_judice_alteracao.sql

## Anexos do candidato

**perguntas:** quem pode anexar documentos ao candidato | anexos do candidato | anexar pdf ao candidato | documentos do candidato
**resposta:** Só quem tem Administrador em Aprovados inclui e remove anexos do candidato, e só em lista ativa: PDF de até 2 MB, no máximo 5 por candidato. Ver e baixar os anexos é para quem lê a lista.
**fonte:** src/lib/aprovados/anexos-do-candidato.ts; src/lib/aprovados/lista-aprovados-rules.ts; supabase/migrations/20260928235000_anexos_so_admin.sql

## Origem da lista de aprovados

**perguntas:** origem da lista de aprovados | de onde vem a lista de aprovados | lista manual planilha | publicada da classificacao | lista publicada da classificacao | o que e lista manual
**resposta:** No Yeendé, a lista de aprovados de cada edital tem uma de duas origens, mostrada na tela e no modal "Listas do edital": "Publicada da Classificação em DD/MM" — o resultado final da aba Classificação, com posição, nota, modalidade, vaga e situação (dentro das vagas ou cadastro reserva) calculados pela regra do edital, sem digitação — ou "Lista manual (planilha)", importada por XLSX com posição e nota digitadas. Edital com análise no sistema publica da Classificação; a planilha fica para editais sem análise no sistema. Cada troca de lista fica no histórico das publicações do edital.
**fato:** No Yeendé, a lista de aprovados vem do resultado final da Classificação; a planilha XLSX fica para editais sem análise no sistema.
**fonte:** src/lib/aprovados/publicacao-de-aprovados.ts; src/modulos/aprovados/modal-listas-do-edital.tsx; supabase/migrations/20261005160000_lista_de_aprovados_da_classificacao.sql
**abrir:** approved

## Publicar a lista de aprovados da Classificação

**perguntas:** publicar lista de aprovados da classificacao | como publicar a lista de aprovados | publicar da classificacao | lista de aprovados pela classificacao
**resposta:** Na Classificação, abra o edital, vá ao "Resultado final", gere a lista e clique em "Publicar como lista de aprovados" (Editor de Classificação, na área do edital; se o edital já tem lista de aprovados, também Administrador em Importação e convocação; lista com empate pendente não publica, e só o resultado final mais recente). É um passo só: o resultado final também fica marcado como publicado. A confirmação compara com a lista vigente: quantos entram, saem, mudam de posição, quantos têm status ou sub judice preservados e quantos sub judice são mantidos. Publicar cria a nova lista vigente do edital; a anterior fica inativa no histórico, sem apagar nada. Pelo modal "Listas do edital" da Lista de aprovados, "Publicar da Classificação" leva à Classificação no edital.
**fonte:** src/modulos/classificacao/publicar-aprovados.tsx; supabase/migrations/20261005160000_lista_de_aprovados_da_classificacao.sql
**abrir:** classificacao

## O que a publicação preserva

**perguntas:** status preservado na publicacao | contratado continua contratado | publicar perde status | sub judice na publicacao | casamento dos candidatos | quem nao casou na publicacao | revisar candidatos da publicacao | substituir xlsx perde status | trocar planilha mantem status
**resposta:** Publicar da Classificação ou substituir o XLSX fazem a mesma coisa: quem já estava na lista vigente leva para a lista nova o status (Contratado, Desistente…), a matrícula, o processo SEI, a data da convocação, o sub judice e os anexos. A pessoa é reconhecida pela análise (lista já publicada da Classificação) pelo código do candidato com o mesmo nome (quando a lista o tem) ou pelo nome sem acento e sem diferença de maiúsculas no mesmo edital, desempatando pela vaga. Código igual com nome diferente, ou nome igual com códigos diferentes, não casa sozinho. Quem tinha nota ou modalidade alterada por decisão judicial continua com a da decisão (a da Classificação vira a original, para desfazer) e é recolocado pela nota; quem foi incluído sub judice e não está no resultado continua na lista como sub judice. Homônimo que não se resolve e quem sai com status ou matrícula aparecem em "Revisar" na confirmação, para dizer quem é na lista nova ou que não está; quem sai continua na lista anterior, com tudo, e fica registrado na publicação. Sub judice segue editável na Lista de aprovados. Quem é a mesma pessoa é calculado por um processo à parte (leva alguns segundos, às vezes até um minuto): "Substituir XLSX" e "Publicar como lista de aprovados" mostram antes a prévia — casados (levam o estado), quem entra, quem fica sem par e os status que ficariam sem dono — e só a confirmação grava; se a lista mudar entre a prévia e a confirmação, é preciso conferir de novo. Os contratados do edital são recontados na hora: ao publicar, substituir, ativar ou inativar a lista; ao remover a lista vigente, voltam a zero.
**fonte:** src/lib/aprovados/casamento-da-lista.ts; python/monitora/aprovados/casamento.py; supabase/migrations/20261030090000_lista_de_aprovados_substituir_preserva_o_estado.sql
**abrir:** approved

## Trocar pela planilha uma lista da Classificação

**perguntas:** importar xlsx sobre lista da classificacao | motivo para trocar pela planilha | substituir lista publicada da classificacao | planilha depois da classificacao | quem pode substituir a lista de aprovados | motivo da substituicao
**resposta:** A regra é a mesma pela planilha e pela Classificação: um edital que já teve lista só publica de novo quem tem Administrador em Importação na matriz de Acessos (ou o administrador global). Informar o motivo (de 3 a 500 caracteres) é obrigatório quando a lista vigente tem alguém com status, matrícula, processo ou sub judice, e para trocar pela planilha uma lista publicada da Classificação; o motivo fica no histórico das publicações junto com quem e quando. A primeira lista de um edital, ou uma lista sem nada disso, entra sem motivo.
**fonte:** src/modulos/aprovados/modal-listas-do-edital.tsx; src/modulos/classificacao/publicar-aprovados.tsx; supabase/migrations/20261030090000_lista_de_aprovados_substituir_preserva_o_estado.sql
**abrir:** approved

## Histórico das publicações da lista

**perguntas:** historico das publicacoes da lista de aprovados | quem publicou a lista de aprovados | auditoria da lista de aprovados | versao da regra da lista de aprovados
**resposta:** Cada lista que entra em vigor num edital fica registrada: publicada da Classificação (quem, quando, a lista de classificação, a versão da regra, o hash, quantos entraram, saíram, mudaram de posição, preservados e sub judice mantidos, os vínculos aplicados e quem ficou para revisão) ou importada por planilha (quem, quando, quantos entraram e saíram, os preservados, quem ficou sem par e o motivo, quando houve). O modal "Listas do edital" mostra as últimas publicações. Se a leitura do histórico falhar, use "Tentar de novo" no próprio modal.
**fonte:** src/modulos/aprovados/modal-listas-do-edital.tsx; supabase/migrations/20261005160000_lista_de_aprovados_da_classificacao.sql (TH_PUBLICACAO_APROVADO)
**abrir:** approved

## Contratado em outra lista

**perguntas:** contratado em outra lista | o que e contratado em outra lista | contratado nas duas listas | contratado na ampla e na cota | mesma matricula em duas linhas | contratado duas vezes | contratados contando em dobro | por que esta linha nao conta como contratado | contratado pelo sistema
**resposta:** Quem concorre à cota concorre também à ampla, e a lista do edital tem uma linha da pessoa em cada uma. Quando as duas estão Contratado com a mesma matrícula, é uma contratação só: a linha pela qual a pessoa não foi contratada fica "Contratado em outra lista", não conta nos contratados (indicadores, Visão geral, Seleção, comemorações) nem ocupa vaga na Convocação, e continua visível na lista e no histórico. Quem foi contratado por outro edital é outro caso: tem o status "Contratado em outro edital" e continua na fila. O sistema decide sozinho, todo dia e depois de cada mudança: vale a linha que a convocação daquela lista já alcançou (a posição dela está dentro do que a lista já chamou); se as duas foram alcançadas, vale a ampla concorrência, porque quem passa na ampla não ocupa vaga de cota. Se a convocação não decide, vale a linha que o RH registra na admissão da pessoa (conciliação das admissões com o RH). O selo mostra "Contratado em outra lista · pelo sistema", e o motivo aparece ao passar o mouse; o status gravado continua Contratado. A decisão não muda sozinha depois: só é refeita quando uma das linhas deixa de ser (ou passa a ser) Contratado. Quando nem a convocação nem o RH decidem (nenhuma ou mais de uma linha com admissão no RH), o selo fica Contratado com um alerta ("a equipe decide") e a conferência avisa. Para decidir ou trocar, quem tem Administrador em Aprovados escolhe o status "Contratado em outra lista" na linha pela qual a pessoa não foi contratada (a matrícula fica, opcional); ao marcar Contratado numa linha cuja matrícula já está Contratado em outra linha do edital, a tela sugere marcar a outra.
**fonte:** python/monitora/aprovados/contratacao.py; src/lib/aprovados/lista-aprovados-rules.ts; src/modulos/aprovados/partes.tsx; supabase/migrations/20261024120000_contratado_em_outra_lista.sql

## Contratado em outro edital

**perguntas:** contratado em outro edital | o que e contratado em outro edital | pessoa ja contratada em outro edital | ja trabalha na agsus e passou em outro edital | quem ja e contratado pode ser chamado | diferenca entre contratado em outra lista e contratado em outro edital | contratado em outro edital fica na fila
**resposta:** "Contratado em outro edital" é quem já trabalha na AgSUS por outro edital e concorre a outro lugar. A pessoa não conta nos contratados deste edital, mas continua na fila da Convocação, com o número dela, e pode ser chamada: a carta de convocação a marca como Convocado. Se recusar, o status passa a Desistente. Já "Contratado em outra lista" é a pessoa repetida no mesmo edital (ampla e cota), contratada por uma das linhas: a outra sai da fila. Quem edita a Lista de aprovados escolhe o status na pessoa ou em lote, na aba Aprovados; a matrícula é opcional. As linhas antigas com "Contratado em outra lista" sem outra contratação no mesmo edital também continuam na fila, com o aviso "em outro edital", até alguém trocar o status.
**fonte:** src/lib/aprovados/lista-aprovados-rules.ts; src/lib/aprovados/lista-convocacao-rules.ts; supabase/migrations/20261216150000_status_contratado_em_outro_edital.sql
**abrir:** approved

## Status Convocado

**perguntas:** status convocado | o que e convocado | convocado | data da convocacao | marcar como convocado | convocado para contratacao | fim de fila | status fim de fila | sumiu o fim de fila
**resposta:** Convocado é o candidato chamado para a contratação que ainda vai se apresentar e entregar os documentos; o status leva a data da convocação (hoje, por padrão, nunca futura). O caminho seguinte é Contratado, Desistente ou Documentação Rejeitada: quem tem Editor em Aprovados faz essa passagem sem o cadeado, mas voltar a "Sem status" é só do Administrador em Aprovados. A data continua registrada depois que o status muda e some se o status for apagado. Convocado não conta como contratado na Seleção nem nos indicadores de contratados (que somam Contratado e Migração). O status "Fim de Fila" deixou de existir.
**fonte:** src/lib/aprovados/lista-aprovados-rules.ts; supabase/migrations/20261005180000_convocado_e_carta_de_convocacao.sql
**abrir:** approved

## Convocação para entrevista e para contratação

**perguntas:** convocacao para entrevista ou contratacao | diferenca entre convocar para entrevista e para contratacao | para contratacao para entrevistas | onde convocar para entrevista | central de convocacoes | ver em convocacoes | agenda dos convocados na lista de aprovados | onde ver a agenda da entrevista
**resposta:** Na aba Convocação, o bloco Convocações separa as duas etapas, cada uma com a sua lista, regra e histórico. "Para contratação" mostra logo abaixo a ordem de chamada, as cartas e os status, calculados pela lista vigente de aprovados. "Para entrevistas" (só para quem tem acesso às Entrevistas, e só nas áreas em que Conduzir entrevistas está ligada) mostra, para consulta, a lista de convocação registrada na Classificação do edital escolhido: posição, nota, modalidade e quem já foi convocado ou ainda falta convocar. Abaixo da lista vem a agenda das entrevistas dos convocados (dia, horário, vaga e banca), também só para ler; sem agenda salva, aparece "Nenhum horário salvo para este edital.". O edital é o mesmo aberto em Conduzir entrevistas (trocar aqui troca lá). Convocar ou desconvocar continua em Conduzir entrevistas › Preparar ("Convocar em Conduzir entrevistas"), com as permissões e o histórico de lá; gerar a lista continua na Classificação. Quem tem acesso à Classificação também vê "Abrir listas da Classificação" e "Editar na Classificação › Agenda", que abre a aba Agenda no edital. O caminho de volta é o botão "Ver em Convocações", em Classificação › Listas (na lista de convocação) e em Conduzir entrevistas › Preparar › Convocação: abre esta aba em "Para entrevistas", já no edital; ele só aparece para quem vê a Lista de aprovados e as Entrevistas. A aba e o tipo ficam no endereço (?aba=convocacao&tipo=entrevista), então o link copiado abre no mesmo lugar.
**fonte:** src/modulos/aprovados/central-de-convocacoes.tsx; src/modulos/entrevistas/convocacao-para-leitura.tsx; src/modulos/entrevistas/agenda-do-edital.tsx; src/modulos/aprovados/aba-convocacao.tsx; src/componentes/ver-em-convocacoes.tsx; src/lib/aprovados/central-de-convocacoes.ts
**abrir:** approved

## Exportar a lista de aprovados

**perguntas:** exportar lista de aprovados | baixar lista de aprovados | lista de aprovados em excel | lista de aprovados em pdf | exportar aprovados xlsx csv pdf
**resposta:** Na aba Aprovados, "Exportar" baixa a lista com os filtros da tela (edital, cargo, modalidade e situação; a busca da tabela não entra), em XLSX, CSV ou PDF. O arquivo traz a área, os editais, os filtros, quantos registros saíram, a data dos dados, a data de emissão e o número do registro da exportação. Antes de gerar, o banco confere a permissão e o total da lista vigente: se a lista mudou desde que a tela carregou, ele pede Atualizar e exportar de novo. O arquivo é gerado no navegador e cada exportação fica registrada (quem, quando, formato e filtros). Não é o "Exportar CSV" da aba Convocação, que baixa a ordem de chamada.
**fonte:** src/modulos/aprovados/exportacao/; src/lib/aprovados/exportacao/exportacao-da-lista-de-aprovados.ts
**abrir:** approved

## Resumo por cargo e status

**perguntas:** resumo por cargo | contagem por cargo e status | quantos contratados por cargo | cadastro de reserva por vaga | desistencia no resumo | resumo da lista | resumo por cargo lento de aprovados
**resposta:** O Resumo por cargo e status fica em Relatórios (menu Dados), num cartão do grupo Aprovados; até 23/11/2026 era a aba "Resumo por cargo" da Lista de aprovados, que agora tem o botão "Ver em Relatórios" no topo da aba Aprovados, que abre o resumo já nos editais escolhidos. Só aparece para quem tem acesso à Lista de aprovados. Ele conta a lista vigente com os mesmos filtros da aba Aprovados: por edital, cargo, regime e jornada, uma linha por vaga e modalidade, com subtotal e total geral. Cada vínculo (a linha da lista: vaga e modalidade) cai numa coluna só, e as colunas fecham o total de Aprovados: Contratados (Contratado e Migração), Desistentes (uma coluna só: o sistema não registra se a desistência foi voluntária ou tácita), Em reserva (o cadastro de reserva: quem está na fila de convocação depois das vagas imediatas e ainda não foi chamado) e Outros (Convocado, A convocar, Documentação Rejeitada, Contratado em outra lista, Não classificado). Passar o mouse no título da coluna mostra a definição. O cabeçalho e a coluna "Cargo e vaga" ficam fixos enquanto a tabela rola. Quem concorre à cota e à ampla tem duas linhas e conta nas duas em Aprovados; contratado por uma delas, a outra vai a Outras situações, sem contar dois contratados. Listas inativas ficam fora. O filtro Situação restringe a base. Clicar num número mostra quem está nele. A tabela mostra 50 linhas de vaga por vez e carrega mais ao rolar até o fim ou em "Carregar mais"; o Total geral é sempre do recorte inteiro. "Exportar" baixa o resumo em XLSX, CSV ou PDF, sem nomes, com o registro da exportação. Regime e jornada vêm do nome do cargo (ex.: "… - Teletrabalho - 20h" ou "Assistente Social 30h"); o grupo mostra só o que o nome traz, e a tela avisa quantos vínculos ficam sem regime ou jornada (o sistema não tem esse campo; vem do texto do cargo da lista).
**fonte:** src/lib/paineis/resumo-por-cargo-e-status.ts; src/modulos/paineis-de-dados/resumo-por-cargo.tsx; src/lib/paineis/exportacao-do-resumo-por-cargo.ts
**abrir:** paineis-de-dados

## A convocar na ordem de chamada

**perguntas:** cards da convocacao | indicadores da convocacao | a convocar | quem chamar agora | proximos a convocar | quem ainda nao foi chamado | ordem de chamada convocado
**resposta:** Os cards da aba Convocação são os mesmos da aba Aprovados (total, contratados, desistentes, migração, documentação rejeitada, convocados, contratados em outra lista e contratados em outro edital), contados no edital e no cargo escolhidos na aba, mais o Cadastro de reserva; clicar num card filtra a tabela por aquela situação. Na tabela, "A convocar" são as vagas imediatas cujo candidato ainda não foi chamado (sem status). Convocado, Contratado e Migração continuam na posição que a ordem lhes deu e não são chamados de novo; Desistente, Documentação Rejeitada e Contratado em outra lista ficam no seu número, apagados e com "Fora da fila", e não ocupam vaga: a ordem não muda quando o status muda. A vaga imediata de quem saiu vai para quem já foi chamado do cadastro de reserva ou, se não houver, para o mais bem classificado que disputa a mesma vaga (a mesma cota; sem ninguém dela, a cascata e a ampla), e essa linha mostra "No lugar de Fulano (1º)". Para esconder quem saiu, use o filtro de Status. "Marcar quem falta convocar" marca de uma vez esses candidatos para a carta. "Exportar CSV" baixa a ordem com a situação na chamada, o status e a data da convocação.
**fonte:** src/lib/aprovados/lista-convocacao-rules.ts; src/modulos/aprovados/aba-convocacao.tsx
**abrir:** approved

## Carta de convocação

**perguntas:** carta de convocacao | emitir carta de convocacao | como emitir a carta de convocacao | carta para contratacao | convocar por carta
**resposta:** Na aba Convocação, marque os candidatos e clique em "Carta de convocação" (ou use o envelope na linha ou na gaveta do candidato). Escolha o modelo (os do edital aparecem primeiro), confira a data limite, o local, os documentos e o contato desta emissão, e se sai um documento com todas ou uma carta por candidato. A prévia mostra como fica no SEI. As saídas são Copiar para o SEI, DOCX (com uma carta por candidato, vem um .zip) e PDF. A primeira saída registra a emissão: quem, quando, o modelo e a versão e os candidatos. Emitir é de quem tem Editor em Aprovados.
**fonte:** src/modulos/aprovados/carta-de-convocacao/; src/lib/aprovados/carta-de-convocacao/carta-de-convocacao.ts; src/lib/aprovados/carta-de-convocacao/carta-de-convocacao-documento.ts
**abrir:** approved

## Lista de aprovados e lista de convocados para o SEI

**perguntas:** lista de aprovados para o sei | documento da lista de aprovados | lista de aprovados no sei | lista de convocados | comunicado de convocacao | ordem da lista de convocados | gerar pdf da lista de aprovados | docx da lista de convocados | convocados para publicacao
**resposta:** Na aba Aprovados, "Lista para o SEI" monta a lista de aprovados de um edital no mesmo padrão do documento da Classificação: por vaga, a Classificação Geral (classificação, nome, modalidade, nota final e situação: vagas imediatas ou cadastro reserva, como no resultado publicado, sem mudar com o status de hoje) e uma tabela por cota com quem concorre a ela. Na aba Convocação, "Lista de convocados" monta o comunicado de convocação com os candidatos escolhidos ou com os convocados num período, na ordem de convocação da aba (a mesma coluna Ordem, e não a classificação geral) ou, na escolha Ordem da lista, na ordem em que foram chamados (pelo dia da convocação e, no mesmo dia, pela hora da carta; se todos têm a mesma data e nenhum horário, sai igual à de convocação e a janela avisa) ou organizada à mão (digite a posição, use as setas ou arraste; vale só para aquele documento), e a data limite (sugerida pelo prazo do modelo da carta). No painel, em "Dados do edital no documento", ajuste o número do edital, o processo SEI, a unidade, a autoridade, o local, a data e os textos. Na aba Colunas, escolha quais colunas saem e em que ordem, como na Classificação; a classificação e o nome sempre saem. "Salvar no edital" guarda esses ajustes (menos a data) para as próximas vezes, no mesmo lugar em que a Classificação guarda os do documento dela; precisa que o edital já tenha regra de classificação. Se outra pessoa salvou o mesmo edital enquanto a janela estava aberta, o sistema avisa, traz as mudanças dela e mantém as suas: confira e salve de novo; se as duas mudaram o mesmo campo, fica o que ela salvou e o aviso deixa usar o seu. Quem está sub judice sai com * e a nota abaixo da tabela. As saídas são Copiar para o SEI, DOCX e PDF; cada uma é registrada antes (quem, quando, o edital e quantos candidatos). Gerar é de quem tem Editor em Aprovados. No edital de treinamento, o documento sai marcado como sem valor oficial.
**fonte:** src/modulos/aprovados/documentos/; src/lib/aprovados/documentos/documentos-para-publicacao.ts; supabase/migrations/20261214120000_documentos_da_lista_de_aprovados.sql (registrar_documento_aprovados); supabase/migrations/20261214160000_salvar_documentos_da_lista_de_aprovados.sql (obter_documento_aprovados, salvar_documento_aprovados)
**abrir:** approved

## Marcar convocados depois da carta

**perguntas:** marcar convocados depois da carta | marcar candidatos como convocado | convocado depois da carta | carta registrada
**resposta:** Depois que a carta é registrada, a tela oferece marcar como Convocado, com a data escolhida, os candidatos da carta que estão sem status ou já convocados; quem já tem outro status fica de fora e a tela diz o motivo. A marcação fica ligada à carta no histórico do status. Se a resposta não confirmar todos os candidatos do pedido, a tela mantém os status anteriores e pede atualizar a lista antes de tentar novamente.
**fonte:** src/modulos/aprovados/estado.ts; src/lib/aprovados/dados-do-estado-de-aprovados.ts; supabase/migrations/20261005180000_convocado_e_carta_de_convocacao.sql (marcar_candidatos_convocados)
**abrir:** approved

## Modelos da carta de convocação

**perguntas:** modelo da carta de convocacao | modelos da carta | editar carta de convocacao | campos da carta | versao do modelo da carta
**resposta:** Os modelos da carta são da área e, se preciso, de um edital, e ficam em "Modelos da carta", na aba Convocação. O texto tem um parágrafo por linha, **negrito** e campos entre chaves: {NOME}, {CPF}, {CARGO}, {VAGA}, {LOTACAO}, {UNIDADE}, {EDITAL}, {POSICAO}, {MODALIDADE}, {DATA_LIMITE}, {LOCAL}, {DOCUMENTOS}, {CONTATO} e {DATA}; a linha que é só {DOCUMENTOS} vira a lista dos documentos. O modelo guarda os valores padrão de local, documentos, contato e prazo em dias. Cada alteração é uma versão nova e, a partir da segunda, pede o motivo; modelo não se apaga, inativa-se com motivo. Quem tem Editor em Aprovados cria e altera; os demais só consultam.
**fonte:** src/lib/aprovados/carta-de-convocacao/carta-de-convocacao.ts; src/modulos/aprovados/carta-de-convocacao/modelos-da-carta.tsx
**abrir:** approved

## CPF na carta de convocação

**perguntas:** cpf na carta de convocacao | carta com cpf | cpf mascarado
**resposta:** A lista de aprovados não guarda CPF. Se o modelo usa {CPF}, a carta sai com o espaço em branco e a emissão avisa quem ficou sem; quando houver CPF, ele aparece sempre mascarado (***.456.789-**).
**fonte:** src/lib/aprovados/carta-de-convocacao/carta-de-convocacao.ts

## Cartas emitidas na gaveta do candidato

**perguntas:** historico de cartas do candidato | cartas emitidas | gaveta do candidato | ver cartas de convocacao do candidato
**resposta:** Clique no nome do candidato, em qualquer aba, para abrir a gaveta: os dados da lista, o status com a data da convocação e as cartas de convocação emitidas para ele (também nas listas anteriores do edital), com quando, quem, modelo e versão, como saiu, o prazo e se a convocação foi marcada pela carta. Se a leitura das cartas falhar, use "Tentar de novo" na gaveta.
**fonte:** src/modulos/aprovados/gaveta-do-candidato.tsx; supabase/migrations/20261005180000_convocado_e_carta_de_convocacao.sql (listar_cartas_do_candidato)
**abrir:** approved

## Mudar o status de vários candidatos

**perguntas:** mudar status de varios | mudar status em lote | selecionar varios candidatos | selecionar todos os candidatos | status em massa | marcar varios como desistente | convocar varios de uma vez
**resposta:** Na aba Aprovados, quem tem Editor em Aprovados marca a caixa ao lado do nome de cada candidato, ou "Selecionar esta página" para pegar as linhas já desenhadas; com a página marcada, aparece "Selecionar todos os N resultados", que pega todos os filtrados e buscados. A barra diz sempre o que está marcado ("50 candidatos desta página selecionados" ou "Todos os N candidatos do resultado selecionados"). Depois, clica em "Mudar status". Em lote dá para escolher Convocado (com uma data para todos), Desistente ou Documentação Rejeitada; "Sem status" é só do Administrador em Aprovados. Contratado e Migração pedem a matrícula de cada um e continuam pelo botão de status da linha. Antes de gravar, a janela mostra quantos serão afetados (e se vão além da página), quantos mudam, como estão hoje e quem fica de fora e por quê (já no status, lista inativa ou status definido que só o Administrador muda). São até 500 por vez, e cada mudança fica no histórico do candidato. Mudar um filtro ou a busca limpa a seleção.
**fonte:** src/modulos/aprovados/status-em-lote.tsx; src/lib/aprovados/status-em-lote-dos-aprovados.ts; supabase/migrations/20261111180000_status_em_lote_dos_aprovados.sql
**abrir:** approved

## Cadeado no status do candidato

**perguntas:** cadeado no status | por que aparece um cadeado | mudar status apagado | nao consigo mudar o status | status travado | voltar para sem status | desfazer status do candidato
**resposta:** Para quem tem Editor em Aprovados, "Mudar status" aparece apagado no "⋯" da linha, com o motivo, quando a lista é inativa ("lista inativa", com a dica "Ative a lista em Listas do edital") ou quando o status já foi definido e só o Administrador em Aprovados pode mudá-lo ("status já definido: só o admin altera"), inclusive para voltar a "Sem status". A exceção é o Convocado: o Editor o leva para Contratado, Desistente ou Documentação Rejeitada pelo botão "Mudar status" da linha. Sem Editor em Aprovados, a linha mostra só "Abrir". Peça a mudança a quem tem Administrador em Aprovados.
**fonte:** src/modulos/aprovados/partes.tsx (AcaoDeStatus); src/lib/aprovados/lista-aprovados-rules.ts; src/lib/acessos/access-roles.ts
**abrir:** approved

## Carta de convocação que não aparece

**perguntas:** carta de convocacao nao aparece | sumiu o botao da carta | nao consigo emitir a carta | envelope da carta nao aparece
**resposta:** O botão "Carta de convocação", na aba Convocação, e o envelope na linha e na gaveta do candidato só aparecem para quem tem Editor em Aprovados, e só para candidatos de lista ativa. Com Leitor, ou numa lista inativa, eles não aparecem. Criar e alterar os modelos da carta também é de quem tem Editor em Aprovados.
**fonte:** src/modulos/aprovados/partes.tsx (AcaoDeCarta); src/modulos/aprovados/aba-convocacao.tsx
**abrir:** approved

## Edital sem lista de aprovados

**perguntas:** por que o edital nao tem lista de aprovados | lista de aprovados vazia | edital nao aparece na lista de aprovados | nao tem lista de aprovados | por que o edital nao aparece na lista de aprovados | publiquei o resultado final e o edital nao aparece | edital analisado no sistema nao aparece na lista de aprovados | resultado final publicado e ainda fora da lista de aprovados | aviso no topo da lista de aprovados
**resposta:** A Lista de aprovados mostra a lista vigente de cada edital da área atual (e do recorte da sua coordenação). Edital sem lista ainda não teve o resultado final publicado como lista de aprovados nem planilha importada. Marcar o resultado final como publicado na Classificação ("Marcar como publicada") não basta: só registra a publicação no SEI. Quem cria a lista é "Publicar como lista de aprovados", em Classificação › Listas › Resultado final; edital ainda no resultado preliminar precisa antes gerar o resultado final. Em edital sem análise no sistema, importe o XLSX (Editor em Importação e convocação). Para quem vê a Classificação, o aviso no topo da Lista de aprovados traz os editais da área com o resultado final publicado na Classificação e ainda fora da Lista de aprovados (sem lista, com a lista da planilha ou com a lista de um resultado final anterior); cada atalho abre o Resultado final daquele edital. O aviso conta o edital cuja última lista gerada é o resultado final publicado. As listas anteriores ficam inativas, para consulta, no modal "Listas do edital".
**fonte:** src/lib/aprovados/publicacao-de-aprovados.ts; src/lib/aprovados/resultado-final-na-lista.ts; src/modulos/aprovados/resultados-fora-da-lista.tsx; src/modulos/aprovados/modal-listas-do-edital.tsx; src/lib/acessos/access-roles.ts
**abrir:** approved

**perguntas:** filtro de localidade | filtrar por localidade | filtrar por polo | filtrar por municipio | vagas em lugares diferentes | localidade da vaga
**resposta:** Na aba Aprovados da Lista de aprovados (e no Resumo por cargo e status, em Relatórios), o filtro "Localidade" separa as vagas do mesmo edital que ficam em lugares diferentes (ex.: Pacaraima/RR e Boa Vista/RR, Polo Base Brasilândia, CASAI Paragominas, Distrital de Cacoal). A localidade é lida do texto do cargo da lista, no trecho que traz o lugar (UF depois de barra, Polo, PB, CASAI, Distrital, Regional, Abrangência, Sede ou nome de estado); o nome do DSEI é a unidade do edital, não a localidade. O filtro só aparece quando os editais escolhidos têm duas ou mais localidades, e ao escolher uma, o filtro Cargo passa a oferecer só os cargos dela. Cargo sem lugar no texto fica de fora quando uma localidade está escolhida. A exportação leva o mesmo recorte.
**fonte:** src/lib/aprovados/localidade-da-vaga.ts; src/modulos/aprovados/recorte-dos-aprovados.ts
**abrir:** approved
