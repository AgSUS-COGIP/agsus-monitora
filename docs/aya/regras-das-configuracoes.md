# Regras das Configurações

<!-- Fontes: src/modulos/configuracoes/, src/lib/configuracoes/publicacao-de-configuracoes.ts, src/lib/configuracoes/paineis-externos-das-configuracoes.ts, src/modulos/configuracoes/secoes.ts e src/lib/acessos/access-roles.ts. -->

Regras de negócio das seções Página inicial, Tela de acesso e Aparência de
Configurações. A tela mostra só rótulos curtos; a explicação de cada campo
mora aqui, com a Aya. Tudo o que muda nestas seções (menos a arte de fundo)
fica pendente até "Salvar alterações", que pede um motivo e registra a
publicação no histórico de Operação, de onde uma versão pode ser restaurada.

## Página inicial nas Configurações

**perguntas:** configuracao da pagina inicial | o que a secao pagina inicial define | para que serve pagina inicial | para que serve a secao pagina inicial | configurar pagina inicial | titulo da pagina inicial | subtitulo da pagina inicial
**resposta:** Em Configurações, a seção Página inicial define o título e o subtítulo que abrem a página inicial, o aviso global, os textos do painel de filtros e o rótulo de cada um dos sete indicadores do topo. O título é obrigatório. A prévia ao lado mostra a página como ela vai ficar; os números da prévia são só marcadores.
**fonte:** interface do Yeendé

## Aviso global

**perguntas:** aviso global | como funciona o aviso global | aviso no topo | faixa de aviso | mensagem global | tipo do aviso
**resposta:** O aviso global é a faixa no topo do sistema, vista por todas as pessoas. O tipo escolhe a cor: Informação (azul), Alerta (amarelo) ou Crítico (vermelho). Com a mensagem em branco, a faixa não aparece. Ele é definido em Configurações › Página inicial e só vale depois de salvo.
**fonte:** interface do Yeendé

## Textos dos filtros e rótulos dos indicadores

**perguntas:** texto do painel de filtros | titulo dos filtros | texto do botao de filtros | rotulo dos indicadores | rotulos dos kpis
**resposta:** Em Configurações › Página inicial, o grupo Filtros define o título e o subtítulo do painel que abre pelo botão Filtros, no topo da página. O texto do botão é fixo. O grupo Indicadores define o rótulo de cada número do topo da página inicial, na mesma ordem em que aparecem: Vagas imediatas, Contratadas, Em seleção, Ociosas, Contratações além das vagas imediatas, Críticos e Inscritos.
**fonte:** interface do Yeendé

## Tela de acesso nas Configurações

**perguntas:** configurar tela de acesso | o que a secao tela de acesso define | para que serve tela de acesso | para que serve a secao tela de acesso | configurar tela de login | saudacao do login | saudacao da tela de acesso | slogan do login
**resposta:** Em Configurações, a seção Tela de acesso define a saudação (o título grande do cartão de entrada) e o botão do Google: se ele aparece, o texto dele (vazio, fica "Entrar com Google") e o domínio sugerido. Também define quais domínios de e-mail podem entrar. São fixos o slogan "Gestão dos processos seletivos", a linha "Acesse com sua conta institucional." acima do botão e o rodapé com o nome da Agência. A arte de fundo, o logo e a cor do cartão ficam na seção Aparência. A prévia ao lado mostra a tela como ela vai ficar.
**fonte:** interface do Yeendé

## Login com Google desligado

**perguntas:** desligar login google | o que acontece se desligar o login google | login google inativo | desativar google | botao do google sumiu
**resposta:** Com o Login Google em Inativo, o botão Entrar com Google some da tela de entrada (o espaço dele fica vazio). Como esse é o acesso institucional principal, as pessoas podem ficar sem conseguir entrar; por isso, ao salvar a desativação, o sistema pede confirmação antes de publicar.
**fonte:** interface do Yeendé

## Domínio sugerido no login Google

**perguntas:** dominio sugerido | dica de dominio | dominio do google
**resposta:** O domínio sugerido é passado à tela do Google para quem tem mais de uma conta conectada, para que a conta institucional apareça primeiro. Deve ser escrito no formato agenciasus.org.br, sem https://, @ ou barras; fora desse formato, a publicação é recusada.
**fonte:** interface do Yeendé

## Domínios permitidos

**perguntas:** dominios permitidos | quais dominios podem entrar | dominios institucionais | quem pode entrar | email de outro dominio
**resposta:** Só e-mails dos domínios permitidos passam da tela de entrada; quem entra com e-mail de outro domínio não chega ao sistema. Separe mais de um domínio por vírgula, como em agenciasus.org.br,agsus.org.br. Em branco, valem os domínios institucionais padrão (agenciasus.org.br e agsus.org.br).
**fonte:** interface do Yeendé

## Arte de fundo da tela de acesso

**perguntas:** arte de fundo | como trocar a arte de fundo da tela de acesso | como trocar a arte de fundo | imagem de fundo do acesso | fundo da tela de login | artes enviadas | arte de fundo cortada | logo cortado no login
**resposta:** A arte de fundo da tela de acesso é escolhida em Configurações › Aparência. Use uma arte 16:9, em JPG, PNG ou WEBP, de até 6 MB. Diferente dos outros campos, a arte é aplicada na hora, sem passar por "Salvar alterações". Toda imagem enviada fica guardada em Artes enviadas para ser reutilizada. A arte em uso não pode ser apagada: para apagá-la, escolha outra ou restaure o padrão antes. Restaurar padrão volta para a arte institucional. Em tela mais larga que 16:9, a arte aparece inteira à direita, sobre uma cópia dela desfocada, sem cortar o logo; em tela mais estreita, o corte cai à esquerda, onde fica o cartão.
**fonte:** interface do Yeendé

## Logo da tela de acesso

**perguntas:** logo no acesso | logo da tela de login | logo da agsus no acesso
**resposta:** O logo da tela de acesso aceita um caminho do próprio site, como /assets/agsus-logo.webp, ou um endereço HTTPS da identidade institucional. Endereço em outro formato é recusado na publicação.
**fonte:** interface do Yeendé

## Cor do painel e texto sobre o painel

**perguntas:** cor do painel de acesso | texto sobre o painel | contraste do painel | o que significa o contraste da cor do painel | sempre claro | sempre escuro
**resposta:** A cor do painel pinta o cartão da tela de acesso. Em Texto sobre o painel, Automático escolhe texto claro ou escuro pelo contraste com a cor; Sempre claro e Sempre escuro impõem o texto, por decisão de identidade visual, mesmo quando isso reprova a WCAG. Abaixo da cor aparece a razão de contraste: abaixo de 4,5, quem tem baixa visão pode não conseguir ler, e uma cor mais escura ou mais clara resolve sem mudar o tom.
**fonte:** interface do Yeendé

## Painel de vidro na tela de acesso

**perguntas:** painel de vidro | estilo do painel | painel translucido | vidro no login | painel transparente na tela de acesso | cor no vidro | transparencia do vidro | desfoque da arte | desfocar o fundo do login
**resposta:** Em Configurações › Aparência, Estilo do painel escolhe entre Sólido (o padrão) e Vidro. Com o Vidro escolhido aparecem mais dois campos. Cor no vidro diz quanto da cor do painel vai no vidro, de Nenhuma (vidro puro, o padrão) a 90%. Desfoque da arte diz quanto a arte atrás do cartão fica desfocada: Nenhum (o padrão, a arte nítida), Leve ou Forte. A prévia ao lado mostra a escolha na hora, e o vidro se vê também pela borda iluminada. Com cor no vidro, o contraste abaixo da cor é medido no pior trecho possível da arte (o mais claro e o mais escuro), na proporção escolhida; abaixo de 4,5, mais cor no vidro, uma cor mais escura ou mais clara, ou o painel sólido resolve. Sem cor, o texto vai direto sobre a arte, que precisa ser escura atrás do painel para o texto claro (ou clara para o escuro): o sistema não mede a arte. A cor do painel continua escolhendo a cor do texto no modo automático e é o painel de quem pediu ao sistema menos transparência. Vale depois de "Salvar alterações".
**fonte:** interface do Yeendé

## Logo e cor da barra lateral

**perguntas:** logo da barra lateral | como trocar a logo da barra lateral | cor da barra lateral | logos enviadas | trocar logo do menu
**resposta:** A logo e a cor da barra lateral são escolhidas em Configurações › Aparência. A logo aceita JPG, PNG ou WEBP de até 6 MB; enviar guarda o arquivo em Logos enviadas, mas a escolha só vale depois de "Salvar alterações". Enquanto a escolha está pendente, a barra lateral já mostra a logo e a cor escolhidas; descartada a alteração, ela volta ao que está publicado. Os textos e ícones da barra mudam sozinhos para claro ou escuro conforme a cor. A logo selecionada não pode ser apagada: escolha outra ou restaure o padrão antes. O padrão é o símbolo do Yeendé.
**fonte:** interface do Yeendé

## Quem abre as Configurações

**perguntas:** para que serve configuracoes | tela de configuracoes | quem pode ver as configuracoes | secoes das configuracoes | administracao
**resposta:** Configurações fica em Administração, no menu, com uma seção por item: Marca, Página inicial, Tela de acesso, Aparência, Painéis externos, Operação, Acessos, Módulos e abas e Status das atualizações. As seis primeiras abrem para quem tem Editor em Configurações; Acessos, para quem gerencia acessos; Módulos e abas e Status das atualizações, só para o administrador global. Cada pessoa vê só as seções que pode abrir.
**fonte:** src/lib/acessos/access-roles.ts; src/modulos/configuracoes/secoes.ts

## Publicar uma alteração

**perguntas:** como publicar uma alteracao nas configuracoes | publicar alteracao | salvar alteracoes | motivo da alteracao | nada a publicar
**resposta:** Nas seções Marca, Página inicial, Tela de acesso, Aparência, Painéis externos e Operação, o que muda fica pendente até "Salvar alterações" (na barra no pé da página, ou Ctrl+S): o sistema valida, compara com o que está publicado e abre a revisão; sem diferença, não há nada a publicar. A publicação pede o motivo da alteração, grava tudo numa transação só e cria uma nova entrada no histórico, sem apagar nada. Acessos e Módulos e abas salvam pela própria tela, também com motivo. Sair com alteração pendente pergunta antes.
**fonte:** src/modulos/configuracoes/estado.ts; src/modulos/configuracoes/configuracoes.tsx

## Restaurar uma versão publicada

**perguntas:** como restaurar uma versao publicada | restaurar versao | historico de configuracoes | historico de publicacoes | desfazer publicacao
**resposta:** Em Configurações › Operação fica o histórico de configurações, com as 30 últimas publicações. Cada item tem "Restaurar", que pede o motivo da restauração e publica de novo aqueles valores; o histórico não perde nada.
**fonte:** src/modulos/configuracoes/estado.ts; src/modulos/configuracoes/configuracoes.tsx
**abrir:** config:operacao

## Seção Marca

**perguntas:** o que a secao marca define | secao marca | para que serve marca | para que serve a secao marca | nome da equipe | logo da equipe | texto do rodape | onde aparece a equipe responsavel
**resposta:** Em Configurações › Marca ficam o nome da equipe, a função ou área, o texto institucional e o logo da equipe (endereço https:// ou /caminho de PNG, JPG, WEBP ou SVG), que aparecem no pé do cartão da tela de acesso, o texto do rodapé (que entra no lugar do texto institucional quando ele está vazio) e, em "Documentos oficiais", o cabeçalho da agência (uma linha por linha do timbrado: nome, endereço e site) usado no Word e na prévia "Como fica no SEI" da Classificação. A barra lateral não mostra a equipe. Vale depois de "Salvar alterações".
**fonte:** src/modulos/configuracoes/marca.tsx; src/lib/configuracoes/publicacao-de-configuracoes.ts; src/app/entrada/marca.ts
**abrir:** config:marca

## Prévia da barra lateral

**perguntas:** previa da barra lateral | a previa nao bate com a barra | previa diferente da barra | como fica a barra lateral | ver a cor da barra antes de salvar | previa do menu
**resposta:** A prévia ao lado da seção Marca é a própria barra lateral, em miniatura e sem clique: a logo Yeendé, o seletor de área, os seus itens de menu com os selos BETA, Administração e o rodapé com Claro/Escuro, Recolher menu, Sair e a versão. Ela usa a cor e o logo escolhidos em Aparência antes de salvar e segue o tema claro ou escuro do sistema; para ver o outro tema, troque no rodapé da barra. Se a barra mudar, a prévia muda junto.
**fonte:** src/modulos/configuracoes/previa-da-barra-lateral.tsx; src/componentes/barra-lateral/barra-lateral.tsx
**abrir:** config:marca

## Seção Aparência

**perguntas:** secao aparencia | para que serve aparencia | para que serve a secao aparencia | o que a secao aparencia define
**resposta:** Em Configurações › Aparência ficam a arte de fundo e o logo da tela de acesso, a cor do painel de acesso e do texto sobre ele, e a logo e a cor da barra lateral. Cada cor mostra a razão de contraste. A arte de fundo vale na hora; o resto, depois de "Salvar alterações".
**fonte:** src/modulos/configuracoes/aparencia.tsx; src/lib/configuracoes/publicacao-de-configuracoes.ts
**abrir:** config:aparencia

## Painéis externos

**perguntas:** o que sao os paineis externos | paineis externos | para que serve paineis externos | para que serve a secao paineis externos | como por um painel em manutencao | painel externo
**resposta:** Painéis externos são páginas de fora do Yeendé abertas pelo menu, no bloco Acompanhamento da área. Análises, Recursos, Entrevistas e Seleção viraram abas do próprio sistema e seus painéis externos foram arquivados; sem painel ativo, nenhum aparece no menu. Em Configurações › Painéis externos só se editam os painéis que já existem: título, endereço (https:// ou http://; painel ativo precisa de endereço), ativo e em manutenção. Ver um painel exige a marcação dele para a pessoa em Acessos.
**fonte:** src/lib/configuracoes/paineis-externos-das-configuracoes.ts; src/modulos/configuracoes/paineis-externos.tsx; supabase/migrations/20260930235500_arquiva_painel_externo_selecao.sql
**abrir:** config:recursos

## Seção Operação

**perguntas:** secao operacao | para que serve operacao | para que serve a secao operacao | versao do sistema | realtime do monitoramento | heartbeat de auditoria | email do suporte
**resposta:** Em Configurações › Operação ficam a versão do sistema e a versão publicada, o Realtime do monitoramento (ativo ou inativo), o heartbeat de auditoria (1 a 60 minutos), o e-mail do suporte (para onde a Aya abre chamados) e o histórico de publicações, com Restaurar.
**fonte:** src/modulos/configuracoes/operacao.tsx; src/lib/configuracoes/publicacao-de-configuracoes.ts
**abrir:** config:operacao

## Tela de entrada enquanto carrega

**perguntas:** tela de login pisca | login piscando | cartao de login muda de tamanho | tela de entrada carregando
**resposta:** Enquanto o sistema carrega, a tela de entrada mostra um cartão provisório com as mesmas peças do cartão de verdade — a marca, a saudação padrão e o botão do Google, ainda sem ação —, por isso a troca não pisca nem muda de tamanho. Quando o sistema termina de carregar, entram a saudação e o botão configurados em Configurações › Tela de acesso.
**fonte:** index.html; src/styles/platform-shell.css
**abrir:** config:acesso

## Comemorações

**perguntas:** comemoracoes | o que sao as comemoracoes | secao comemoracoes | configurar comemoracoes | confete | fogos | fogos de artificio | serpentina | chuva de estrelas | baloes | coracoes | marcos do ano | som da comemoracao | pular comemoracao | arara nos fogos | efeito da comemoracao | intensidade da comemoracao | nao quero ver comemoracoes
**resposta:** As comemorações marcam só ocasiões reais do processo, nunca uma pessoa (não há ranking), e a frase diz o fato com o número, sem agradecimento. Com efeito (fogos, estrelas…), só quatro: edital todo analisado (só quando a última ficha em análise é concluída), quem concluiu a última ficha do edital, marcos do ano da área (1.000, 2.500, 5.000, 7.500 e 10.000 análises concluídas, depois a cada 5.000; quem abre o Yeendé pela primeira vez não recebe o marco já alcançado) e acesso liberado ou reativado. Fila de análises zerada, vaga pronta para a Classificação nas Entrevistas, entrevistas do dia concluídas e os marcos personalizados mostram só o aviso no topo, sem efeito. Cada pessoa vê no máximo uma comemoração com efeito por dia neste navegador; as seguintes do mesmo dia aparecem só como aviso. A meta do dia e o fim de um tour ou de uma trilha comigo não comemoram. Em Configurações › Comemorações, quem edita as configurações escolhe, para cada marco com efeito: ligado ou desligado, o efeito (Fogos, Confete, Serpentina, Chuva de estrelas, Corações, Balões, Aya comemorando ou Combinado), a intensidade (Suave, Normal ou Festa), a duração (de 2 a 15 segundos; em branco, automática), o som (desligado por padrão), uma mensagem própria e quem vê; nos marcos só de aviso, só ligado, mensagem e quem vê. Por enquanto só quem fez vê: "Toda a área online" depende de um aviso em tempo real que o Yeendé ainda não tem. Nos fogos, a tela escurece de leve, eu atravesso voando e o último estouro desenha o marco no céu (o número, um coração, uma estrela ou um visto); a frase fica só no aviso. O aviso no topo tem "Pular" e o botão de som; o som só toca depois de você interagir com a página. Com movimento reduzido no aparelho, só o aviso. Cada marco aparece uma vez por pessoa. As mudanças valem depois de "Salvar alterações", com motivo, e ficam no histórico de Operação. Para não ver comemorações neste navegador, desligue "Para mim", na linha do título de Configurações › Comemorações. O liga/desliga geral, para todos, fica em Módulos e abas › Sistema inteiro.
**fonte:** src/lib/comemoracao/catalogo-de-comemoracoes.ts; src/lib/comemoracao/motor-de-efeitos.ts; src/lib/comemoracao/comemoracao.ts; src/lib/comemoracao/fogos.ts; src/modulos/configuracoes/comemoracoes.tsx
**abrir:** config:comemoracoes

## Testar uma comemoração

**perguntas:** testar uma comemoracao | como testar uma comemoracao | testar comemoracao | botao testar | palco de testes | previa da comemoracao | ver o efeito antes
**resposta:** Em Configurações › Comemorações, o botão Testar de cada marco solta a comemoração com as opções que estão na tela, mesmo antes de salvar. No Palco de testes, escolha o efeito, a intensidade, a duração e o som e clique em Soltar para ver na hora. Testar não grava nada nem aparece para outras pessoas, funciona mesmo com as comemorações desligadas para você e não conta no limite de uma comemoração com efeito por dia; com movimento reduzido no aparelho, e nos marcos só de aviso, aparece só o aviso.
**fonte:** src/modulos/configuracoes/comemoracoes.tsx; src/modulos/configuracoes/palco-de-testes.tsx
**abrir:** config:comemoracoes

## Marco personalizado de comemoração

**perguntas:** marco personalizado | como criar um marco personalizado | comemorar contratados do edital | meta de analises no dia | criar comemoracao
**resposta:** Em Configurações › Comemorações › Marcos personalizados, Adicionar marco cria uma comemoração com nome e meta: "Edital chegou a N contratados" (soma os contratados das linhas daquele edital no monitoramento) ou "Área passou de N análises no dia" (conta as análises concluídas hoje na tela de Análises curriculares da área). Como os outros marcos, aparece quando a pessoa vê o número cruzar a meta, uma vez, só com o aviso no topo (sem efeito): "Edital 012/2026: 30 contratados." ou "200 análises concluídas hoje.", ou a mensagem própria. Se vários são alcançados na mesma leitura (200, 300 e 400 análises no dia), aparece só o maior. Vale depois de "Salvar alterações".
**fonte:** src/lib/comemoracao/catalogo-de-comemoracoes.ts; src/app/marcos-personalizados.ts
**abrir:** config:comemoracoes
