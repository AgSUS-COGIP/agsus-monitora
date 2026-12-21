---
tipo: decisao
area: modulo
atualizado: 2026-12-21
---

# Decisão: inscrição própria no lugar da Empregare

**Data:** 2026-12-21 · **Quem decidiu:** gestão do Yeendé · **Situação:** vale (em estudo; nada
construído ainda)

O mapa do que a Empregare faz, do que o Yeendé usa dela e do mínimo que a inscrição própria precisa
ter. Leia antes de começar o módulo de inscrição ou de mexer no robô da Empregare.

## Contexto

A inscrição dos editais é feita na Empregare (plataforma de recrutamento contratada); o Yeendé lê os
inscritos pelo robô ([[robos-e-agenda]], `docs/robo-empregare.md`) e faz o resto da seleção. A
Empregare não tem API pública, não conhece cotas nem edital, e cada limite dela virou remendo no
Yeendé (seção "Falhas"). O SISAC (outra unidade) faz inscrição, mas não atende; o login gov.br foi
descartado.

## Decisão

Construir a inscrição dentro do Yeendé, ligada direto ao quadro de vagas e às regras do edital, para
substituir a Empregare. Login por e-mail e senha (com código por e-mail), sem gov.br.

## O que a Empregare faz bem (manter)

Fontes: páginas públicas da Empregare (funcionalidades, planos, central de ajuda, política de
privacidade), lidas em 21/12/2026.

- **Candidato:** entra com e-mail ou CPF e senha, ou pelo Google ou LinkedIn; currículo preenchido a partir de PDF ou
  foto; questionário com múltipla escolha, texto, anexo e vídeo; documento ligado à pergunta; pode
  corrigir a resposta no prazo e desistir sozinho; aviso por e-mail e WhatsApp a cada etapa; Libras.
- **Equipe:** etapas por vaga; nota automática do questionário (a ART), com pesos; ranking e
  filtros; mensagens em massa; agendamento de entrevistas; relatórios; trilha de auditoria e MFA.
- **Escala:** milhares de inscrições, com pico no último dia do prazo.

## Como a equipe usa a Empregare por dentro

Lido na área da empresa em 21/12/2026, só leitura, sem dado de candidato.

- **Vaga:** um anúncio por cargo e local (mais de mil vagas em cerca de 780 anúncios). O tipo
  "Edital" só acrescenta um campo de texto com o código do edital; cota se resume a "vaga
  específica para PCD: sim/não".
- **Questionário:** feito no "banco de questionários" e ligado a várias vagas; enviado
  automaticamente na etapa "Interessados", com prazo, limite de tentativas e "calcular pontuação".
  Uma automação move o candidato de etapa quando ele finaliza.
- **Perguntas de um edital de nível superior:** nome, CPF e data de nascimento digitados de novo
  como pergunta de texto; "indígena e mora em aldeia"; cada requisito é uma pergunta sim/não seguida
  de uma pergunta de anexo com "Não se aplica" e "Não possui este documento"; os pontos ficam escritos
  no texto da opção.
- **Cursos e experiência viram listas enormes de opções:** cerca de 30 opções do tipo "3 cursos com
  carga horária acima de 81h" e cerca de 50 do tipo "1 ano e 4 meses". O candidato faz a conta
  sozinho e a equipe confere no documento.
- **Anexo:** um arquivo por pergunta, até 200 MB, aceitando zip, rar e psd; o próprio questionário
  manda o candidato a um site externo para juntar PDFs.
- **Por vaga ainda há:** relatório, exportar candidatos, feedbacks, entrevista por IA, roteiro de
  entrevista, competências, "match inteligente", clonar e histórico. O "Formulário de Suporte"
  existe, mas não tem nenhum registro.

O que isso ensina para a inscrição própria:

- Nome, CPF e nascimento vêm do cadastro, uma vez só, nunca como pergunta.
- Requisito e comprovante numa pergunta só: o anexo aparece só se a resposta pedir.
- Curso e experiência como itens (curso com carga horária e certificado; vínculo com início e fim);
  a pontuação sai da regra do edital, não do candidato.
- Anexo só PDF ou imagem, com tamanho máximo pequeno, vários arquivos por pergunta e a junção feita
  pelo sistema.
- Questionário gerado pelas Regras do edital, não montado à mão por vaga.
- Cota por autodeclaração (PP, IND, QUI, TRANS, PCD), não só "vaga para PCD".

## Falhas (por que trocar)

Cada uma está documentada no código do robô e nas notas citadas.

| Falha                                                                                    | O que custou no Yeendé                                                                                                    |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Sem API                                                                                  | Robô com Selenium: ~30 s por vaga, no máximo 60 vagas por execução, quebra quando a tela muda (`scripts/robo-empregare/`) |
| Central de Exportações com 15 itens por página                                           | Lotes de 10, 12 voltas de espera, prazo de 90 a 105 min por execução                                                      |
| Título da vaga só no nome do arquivo; código da vaga não vem dela                        | Casamento vaga ↔ quadro por nome, com ambíguas e vínculo manual (`src/lib/editais/vinculos-do-quadro.ts`)                 |
| A mesma pergunta muda de número por vaga; enunciado truncado                             | Casamento por prefixo do enunciado e aviso de "pergunta ambígua"                                                          |
| Anexo só abre com sessão logada; link expira; acento quebrado; resposta editada sem data | Captura à parte (`--anexos`), modo "Só anexos", resposta vigente pelo maior id                                            |
| ART muda quando alguém ajusta os pontos                                                  | Nota declarada recalculada e congelada pelo Yeendé                                                                        |
| Sem raça/cor, cotas, heteroidentificação nem recurso                                     | Tudo feito fora: regras do edital, classificação e recursos no Yeendé, recurso por e-mail                                 |
| Dados guardados até 5 anos, enviados a serviços de IA e para fora do país                | Risco de LGPD fora do controle da AgSUS                                                                                   |

## O que o Yeendé já faz (não refazer)

Triagem e eliminação, nota declarada, leitura automática dos documentos (com OCR), avaliação
documental por ficha, recursos (em parte), classificação com cotas e desempate, lista de aprovados,
e-mails de convocação, conferências diárias e acompanhamento das inscrições
([[modulo-triagem]], [[modulo-avaliacao-documental]], [[modulo-classificacao]],
[[modulo-aprovados]]).

## O mínimo da inscrição própria

O Yeendé depende hoje de cinco coisas da Empregare; a inscrição própria entrega cada uma melhor:

1. **Código do candidato estável**, com plano para os códigos da Empregare que já estão nas listas de
   aprovados (`supabase/migrations/20261217200000_codigo_do_candidato_na_lista_de_aprovados.sql`).
2. **Situação da inscrição:** finalizada, cancelada, desistiu.
3. **Resposta com identificador fixo por pergunta** (não "Pergunta N"), ligada ao bloco da regra do
   edital.
4. **Documento ligado à pergunta, com data de envio e versões**, no armazenamento da AgSUS.
5. **Nota pela regra do edital**, no lugar da ART (o Yeendé já calcula a declarada).

E também: nome, CPF, e-mail, data de nascimento, UF e data da candidatura; cota declarada (raça/cor,
PCD, indígena, quilombola, trans); vaga ligada direto à linha do quadro de vagas; prazo com trava
automática; comprovante para o candidato.

## O que dá para absorver junto

- Recurso pelo sistema (hoje chega só por e-mail e é cadastrado à mão).
- Hora de nascimento informada pelo candidato (hoje digitada a partir da certidão).
- Lista de aprovados sem importar planilha.
- Planilhas de Seleção e de Entrevistas.

## Em aberto

- WhatsApp desde o início? (o oficial cobra por mensagem)
- Currículo lido por IA ou só formulário? (LGPD)
- Endereço público para o candidato: depende da produção com a UTIC; a inscrição roda como app
  separado do Yeendé interno.
- Piloto num edital pequeno, em paralelo à Empregare, antes de desligá-la.

## Consequências

- Nada novo no robô da Empregare além de manutenção: ele sai quando a inscrição própria rodar.
- O módulo novo segue as regras de sempre: React em `src/modulos/`, dados por RPC, lógica em
  `src/lib/` com teste, dado pessoal só com o cuidado de [[dados-pessoais]].

## Relacionadas

- [[robos-e-agenda]] — o robô que a inscrição própria substitui
- [[modulo-triagem]] — onde os inscritos entram
- [[dados-pessoais]] — CPF, laudos e autodeclaração
