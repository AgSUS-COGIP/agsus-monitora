---
tipo: guia
area: operacao
atualizado: 2026-12-17
---

# Cópia do Yeendé no ambiente da AgSUS

Como levantar, no servidor de desenvolvimento da AgSUS, uma cópia do Yeendé com Supabase próprio e
código no GitLab. O Yeendé em uso (Vercel, Supabase na nuvem, GitHub) não muda. Endereços, portas e
credenciais não entram aqui: este repositório é público.

## Regras

- **Toda mudança nasce no repositório atual** e vai depois para o GitLab; nunca o contrário. O que
  vai é a **versão limpa** (seção "Enviar ao GitLab"), nunca `git push` deste repositório.
- **Dado real de candidato não vai** para o ambiente de desenvolvimento: só a cópia anônima abaixo.
- **Robôs e e-mails ficam desligados** na cópia. Dois robôs ligados leriam a Empregare ao mesmo tempo.
- A chave de serviço do Supabase fica só no servidor e nas variáveis do GitLab; nunca no navegador,
  no repositório nem em variável `VITE_*` ([[seguranca]]).
- Ler a produção para gerar a cópia exige pedido explícito de quem cuida do sistema.

## O que muda de um ambiente para o outro

| Peça                   | Hoje              | Na cópia                                                |
| ---------------------- | ----------------- | ------------------------------------------------------- |
| Páginas e `/api/*`     | Vercel            | `server/servidor.ts` em container ([[servidor-web]])    |
| Leitura do PDF anexo   | função Python     | serviço `anexos` do `compose.yaml` (`server/anexos.py`) |
| Banco, login, arquivos | Supabase na nuvem | Supabase próprio                                        |
| Conferência do código  | GitHub Actions    | job `conferir` do `.gitlab-ci.yml`                      |
| Robôs                  | GitHub Actions    | `.gitlab-ci.yml`, desligados                            |

## Como fazer

### 1. Estrutura do banco

1. `npm run db:banco-novo` monta `supabase/banco-novo/estrutura-completa.sql` (fora do Git), a partir
   do retrato de produção. Não lê banco nenhum.
2. Aplique com `psql -v ON_ERROR_STOP=1 -1 -f` como `postgres`, num banco **vazio** (o roteiro recusa
   outro). Serve ao PostgreSQL 15, 16 e 17.

O Supabase novo dá a quem não entrou no sistema tudo o que nasce em `public`; o `antes.sql` tira esse
padrão. O bloco `banco-novo-do-retrato` de `tests/repositorio-e-banco.test.ts` compara cada permissão
com a da produção.

### 2. Configuração do Supabase

- Login Google com o endereço de retorno `<site>/auth/callback`.
- Hook **Before User Created** apontando para `public."FC_HOOK_ANTES_CRIAR_USUARIO"`: é ele que só
  aceita e-mail institucional. Sem o hook, qualquer conta Google cria usuário (sem acesso às telas).
- Só o schema `public` exposto na API.
- `pg_cron`, `pg_net` e Vault são opcionais: sem eles as telas abrem, mas não há tarefa agendada.

### 3. Dados anônimos

```sh
node --env-file=.env.local scripts/gerar-copia-anonima.mjs --ler-producao --acesso=pessoa@dominio
```

Lê a produção (só leitura) e grava `copia-anonima/dados.sql.gz`, fora do Git. Aplique com `psql`
depois da estrutura, com um papel que possa usar `session_replication_role`. `--acesso` (pode
repetir) diz quem entra como administrador.

- **Ficam iguais:** editais, vagas, cronogramas, cargos, unidades, notas, posições, modalidades,
  situações e contagens.
- **São trocados:** nome, CPF (com dígito errado, para não ser de ninguém), e-mail, telefone, dia e
  mês do nascimento, matrícula, processo, códigos e todos os identificadores. Também os da equipe.
- **Viram texto fictício:** pareceres, observações, motivos e toda coluna sem regra.
- **Não vão:** documentos e leituras deles, respostas de recurso, históricos e registros de uso.

A troca é um HMAC com chave sorteada na hora e nunca gravada; hash simples de CPF se desfaz testando
todos os números. Se sobrar nome, CPF ou e-mail real, o roteiro para e apaga o arquivo. As regras,
coluna por coluna, estão em `scripts/copia-anonima/regras.mjs`; tabela nova quebra o teste até alguém
decidir por ela.

**Limites.** A conferência final procura nomes de três palavras ou mais. E o resultado dos editais é
público: quem cruzar edital, vaga e nota com a lista publicada chega ao nome. Por isso a cópia fica
restrita à equipe e não é dado aberto.

### 4. Aplicação

`.env` na raiz do servidor com `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (aceita a chave
anônima antiga), `PORTA` e, se usar, `SUPABASE_SERVICE_ROLE_KEY`, `EDITAIS_API_CHAVE` e
`SIGEPSI_API_TOKEN`. Depois, `docker compose up --build -d`. O proxy HTTPS na frente precisa repassar
`Host` e `X-Forwarded-Proto`. Saúde em `/up`.

### 5. Ligar um robô

1. Desligue o mesmo robô no GitHub e confira que não há execução em andamento.
2. Cadastre os segredos no GitLab (mascarados e protegidos) e `ROBOS_LIGADOS = sim`.
3. Rode à mão com `ROBO = <nome>` e `MODO = seco`; depois crie a agenda no GitLab.

O botão "Rodar agora" e a agenda do banco ainda chamam o GitHub (`private."FC_DISPARAR_ROBO"`); sem a
chave no Vault, só registram que falta a chave. Levá-los ao GitLab é uma migration futura.

## Enviar ao GitLab

```sh
node scripts/gerar-versao-limpa.mjs <pasta nova> --endereco=<URL do projeto>
```

Gera, a partir da `main`, o mesmo código sem o que é de uso interno daqui (automação do GitHub,
configuração de ferramentas, protótipos, documentos arquivados e o histórico), com README e guia do
desenvolvedor próprios. Cada envio é um commit só em cima do que já está lá.

- O que não vai, as trocas de texto e os testes que saem: `scripts/versao-limpa/regras.mjs`. README,
  guia e índice: `scripts/versao-limpa/modelos/`.
- Para quando sobra citação interna, um link fica quebrado ou o trecho de uma troca mudou. O bloco
  `versao-limpa-do-gitlab` de `tests/repositorio-e-banco.test.ts` faz a mesma conferência em todo PR.
- Enviar exige o ok de quem cuida do sistema, na hora.

## Relacionadas

- [[servidor-web]] — o servidor e as rotas `/api`
- [[banco-e-migrations]] — o retrato de onde sai a estrutura
- [[robos-e-agenda]] — os robôs como rodam hoje
- [[dados-pessoais]] — o que é dado pessoal aqui
