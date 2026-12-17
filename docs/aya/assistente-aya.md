# A assistente Aya

O que a Aya faz, o que ela não faz e como abrir um chamado ao suporte. Fontes:
`src/modulos/aya/`, `src/lib/aya/aya-paginas.ts`, `src/lib/aya/chamado-da-aya.ts` e
`src/lib/aya/busca-da-aya.ts`; tours e trilhas em `src/modulos/aya/tour/` e `src/lib/aya/aya-tours.ts`.

## O que a Aya faz

**perguntas:** o que voce consegue fazer | o que voce faz | o que a aya faz | como a aya ajuda | para que serve a aya
**resposta:** Eu explico cada tela do Yeendé e as regras de cada etapa do processo seletivo, sempre na página e na área em que você está, e leio o que já está carregado na tela. Respondo só com a base de conhecimento escrita e conferida pela equipe. Reconheço sinônimos, perguntas sem acento e pequenos erros de digitação. Quando não tenho certeza, ofereço até três perguntas parecidas e a opção de abrir chamado; perguntas fora do Yeendé recebem sugestões do que posso explicar. Quando a resposta depende de um dado que não está carregado, eu digo isso em vez de inventar. Também respondo números ao vivo (contagens e datas), explico a permissão que falta para o seu perfil e mostro a tela item por item. Posso oferecer um botão para abrir a tela certa, mas não altero nada por você.
**fato:** A interface do Yeendé não tem textos explicativos: quem explica as telas e as regras é a Aya, no contexto da página e da área atuais.
**fonte:** comportamento da Aya

## A arara da Aya (mascote)

**perguntas:** quem e a arara | a arara da aya | mascote da aya | mascote do monitora | por que a arara se mexe | a arara esta dormindo | a arara dorme | arara azul | por que a arara pisca | desligar animacao da arara | so aparece o rosto da arara | arara inteira | esconder a arara | arara no canto da tela | arara sumiu na borda | mover a arara | arrastar a arara | a arara cobre um botao | a aya esta na frente do botao
**resposta:** Sou eu: uma arara-azul (Anodorhynchus hyacinthinus), a ave azul-cobalto de anel amarelo nos olhos e faixa amarela no bico, que vive no Pantanal e no Cerrado. Fechada, no canto, apareço só de rosto; quando você abre a conversa, apareço inteira no alto do painel. Dá para me arrastar para outro lugar da tela (ou, com o foco em mim, usar as setas do teclado); se você me soltar encostada numa borda, eu me escondo e fico só espiando — passe o mouse para eu sair um pouco, clique para abrir a conversa e me arraste (ou use as setas) para me tirar da borda. O lugar fica guardado neste navegador. Se um botão da tela ficar embaixo de mim, eu recuo sozinha para a lateral e volto quando o lugar fica livre. Eu me mexo para mostrar o que estou fazendo: respiro e pisco quando estou parada; inclino a cabeça e sigo o ponteiro com o olho quando você chega perto ou abre o painel; olho para cima enquanto procuro a resposta; mexo o bico enquanto o texto aparece; bato as asas nas comemorações; aceno uma vez quando você entra; e cochilo depois de alguns minutos sem uso (qualquer clique, tecla ou movimento me acorda). Se o seu sistema pede menos movimento, eu só pisco; se você desligou as comemorações, eu não comemoro. No painel aberto, nos tours (onde aponto com a asa para cada item) e nas comemorações, apareço ilustrada em 3D, com uma pose para cada estado. Em Configurações › Marca, o cartão "Mascote" mostra cada estado.
**fato:** A mascote da Aya é uma arara-azul-grande de corpo inteiro, em pé num poleiro, desenhada a partir da ilustração da Aya e animada em sete estados: parada, atenta, falando, pensando, comemorando, dormindo e acenando. No painel, nos tours e nas comemorações ela aparece ilustrada em 3D, com uma pose por estado (e apontando, nos tours).
**fonte:** src/modulos/aya/mascote/; src/lib/aya/estado-da-aya.ts
**abrir:** config:marca

## Dados e privacidade da Aya

**perguntas:** voce consulta meus dados | a aya ve meus dados | privacidade da aya | a conversa fica guardada
**resposta:** Eu uso só o que já está disponível para você no Yeendé e não amplio seu acesso. A conversa fica guardada só nesta aba do navegador e some quando ela fecha; "Limpar conversa" apaga antes. A avaliação "Isso ajudou?" fica só no seu navegador.
**fonte:** src/modules/aya-memoria.ts; src/modulos/aya/

## Alterações pela Aya

**perguntas:** voce pode alterar algo por mim | a aya pode salvar | a aya pode editar
**resposta:** Não. Eu oriento o caminho e posso abrir a tela certa, mas a confirmação e qualquer alteração continuam com você.
**fonte:** comportamento da Aya

## Abrir chamado ao suporte

**perguntas:** como abrir um chamado | abrir chamado | falar com o suporte | contato do suporte | chamado ao suporte
**resposta:** Use também o ícone de envelope (Feedback e suporte), no alto do painel da Aya, para enviar uma dúvida ou sugestão. Quando uma resposta não ajudar (marque "não ajudou") ou quando você pedir para falar com o suporte, eu mostro o cartão "Abrir chamado". O botão abre o Gmail no navegador, em uma nova aba, já preenchido para o suporte, com a pergunta, a minha resposta, a página, a área e a data; nada é enviado sem você. Descreva o problema e anexe prints no próprio e-mail, se quiser. O endereço do suporte é configurado em Configurações › Operação.
**fonte:** src/lib/aya/chamado-da-aya.ts; src/modulos/aya/

## Tour guiado da tela

**perguntas:** me mostra esta tela | tour guiado | tour da tela | como funciona o tour | mostrar a tela | me mostra a tela | item por item | passo a passo | educacao guiada
**resposta:** Toque em "Me mostra esta tela, item por item" (no começo do meu painel ou no ícone de bússola no topo dele) ou escreva "me mostra esta tela". Eu escureço a página e destaco um item por vez, com um título curto e uma ou duas frases, e mostro "Passo 3 de 9". Use Próximo e Anterior (ou as setas do teclado), Pular ou Esc para sair. Cada tela tem o seu tour, e as abas principais têm o próprio: Entrevistas (Resultados, Conduzir e Roteiros), Classificação (Listas, Agenda e Regra), Lista de aprovados (Aprovados e Convocação), cada seção de Configurações e o Status das atualizações. O que o seu perfil não vê, ou o que a tela ainda não tem, eu pulo. Na primeira visita a cada tela eu convido uma vez, sem obrigar; dá para reabrir quando quiser. O tour só mostra: não altera nada.
**fato:** A Aya tem um tour guiado ("Me mostra esta tela") que destaca os itens da página e da aba atuais, um por vez.
**fonte:** src/modulos/aya/tour/; src/lib/aya/aya-tours.ts

## Trilhas da Aya

**perguntas:** trilhas | trilha | aprender | curso do monitora | como aprender a usar o monitora | primeiros passos | do edital ao aprovado | convocar e emitir carta
**resposta:** Na seção "Aprender" do meu painel ficam as trilhas: tours que atravessam várias telas na ordem do trabalho. São elas: Primeiros passos; Do edital ao aprovado; Conduzir uma entrevista; Registrar e decidir um recurso; Convocar e emitir carta; e Dar acesso a alguém. Eu mostro só as que o seu perfil pode fazer e pulo as telas que você não acessa. O progresso ("3 de 7", "Concluída") fica guardado só neste navegador: sair no meio e voltar depois retoma de onde parou, e uma trilha concluída pode ser refeita. Na primeira entrada eu ofereço "Primeiros passos" uma única vez, sem obrigar.
**fato:** As trilhas da Aya (seção Aprender) são Primeiros passos, Do edital ao aprovado, Conduzir uma entrevista, Registrar e decidir um recurso, Convocar e emitir carta e Dar acesso a alguém; aparecem conforme as permissões do perfil.
**fonte:** src/modulos/aya/tour/; src/lib/aya/aya-tours.ts

## Números ao vivo

**perguntas:** a aya responde numeros | perguntas com numero | dados ao vivo | quantas analises pendentes | quantos recursos aguardando parecer | quantos convocados sem nota | quando foi a ultima carga
**resposta:** Eu respondo perguntas com número usando os dados que você já pode ver, só para leitura: por exemplo "quantas análises pendentes tem o 93/2026?", "quantos recursos aguardando parecer?", "quantos convocados sem nota?", "qual a taxa de contratação do edital 12/2026?", "quando foi a última carga da Seleção?" e, para o administrador global, "tem alguma carga atrasada?". Uso a área do menu (ou a que você disser, como "na SEDE") e o edital da pergunta ou o escolhido na tela. Mostro só contagens e datas, nunca nomes ou CPF, e o botão "Abrir" leva à tela já recortada (em Recursos, Entrevistas e Seleção). Se o seu acesso não inclui a tela, eu digo isso em vez de mostrar o número.
**fonte:** src/lib/aya/intencoes-da-aya.ts; src/lib/aya/dados-da-aya.ts; src/modulos/aya/fontes.ts

## Botão que não aparece

**perguntas:** nao aparece o botao | o botao sumiu | cade o botao | por que nao consigo | por que o botao nao aparece | botao desabilitado
**resposta:** Diga qual botão ou ação (por exemplo "não aparece o botão de novo recurso" ou "não consigo emitir a carta") e eu confiro no seu perfil: se você não tem a permissão, digo qual falta (por exemplo, nível Editor em Recursos) e que quem libera é o administrador de acessos da sua coordenação, em Configurações › Acessos; se você tem, digo onde o botão fica e o que conferir (área do menu, edital escolhido).
**fonte:** src/lib/aya/permissoes-da-aya.ts; src/lib/acessos/access-roles.ts

## Perguntas sem resposta

**perguntas:** perguntas sem resposta | copiar perguntas sem resposta | melhorar a aya | a aya nao entendeu
**resposta:** Quando você marca "não ajudou", ou quando eu não entendo a pergunta, eu guardo a pergunta neste navegador, sem e-mail, CPF, telefone ou números longos, com a página. O administrador global vê no topo do meu painel o botão "Copiar perguntas sem resposta", para a equipe acrescentar o que falta na minha base.
**fonte:** src/lib/aya/perguntas-sem-resposta.ts; src/modulos/aya/aya.tsx
