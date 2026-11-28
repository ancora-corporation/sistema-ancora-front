# API do Sistema Âncora

API REST em Node.js e Express 5, com PostgreSQL, autenticação JWT, validação de entrada e permissões por perfil. O esquema mantém as entidades escolares separadas de previsões do modelo para permitir introduzir ou trocar o serviço de ML sem acoplar a aplicação ao framework do modelo. A API usa roteamento e middleware Express documentados oficialmente e o pool de conexões do `pg` para PostgreSQL. ([Express 5](https://expressjs.com/en/5x/guide/routing/), [middleware Express](https://expressjs.com/en/5x/guide/using-middleware/), [pool do node-postgres](https://node-postgres.com/features/pooling))

## Requisitos

- Node.js 22 ou superior
- Docker Desktop com Compose, ou PostgreSQL 15 ou superior já instalado

## Iniciar localmente (PowerShell)

Escolha uma das opções abaixo para executar a API. Não inicie as duas ao mesmo tempo, pois ambas usam a porta `3001`.

### Opção A: banco no Docker e API no Node local

Na pasta `backend`:

```powershell
Copy-Item .env.example .env
# Troque JWT_SECRET por um valor aleatório com pelo menos 32 caracteres.
npm ci
docker compose up -d db ml
npm run db:setup
npm run dev
```

Essa opção usa `DATABASE_URL=postgres://ancora:ancora_dev@localhost:5432/ancora` do `.env.example`. O Node local acessa o banco pela porta publicada `5432`.

### Opção B: banco e API no Docker Compose

Na pasta `backend`:

```powershell
Copy-Item .env.example .env
# Troque JWT_SECRET por um valor aleatório com pelo menos 32 caracteres.
docker compose build api
docker compose run --rm api npm run db:setup
docker compose up -d db ml api
```

No Compose, `DATABASE_URL` é substituída para usar o nome interno `db`; esse endereço só funciona entre contêineres. Não use a URL `localhost` do `.env` para a API dentro do Docker.

### Conferir a conexão e iniciar o front

A API responde em `http://localhost:3001`. Para confirmar que ela e o banco estão acessíveis:

```powershell
Invoke-RestMethod http://localhost:3001/health
```

O resultado esperado contém `"status": "ok"`. No front, configure `VITE_API_URL=http://localhost:3001/api/v1` em `.env.local` e execute `npm run dev` na raiz do front. Use `http://localhost:5173` para abrir o sistema, pois essa é a origem permitida pelo CORS de exemplo.

Se a API estiver no Compose, consulte os logs com `docker compose logs -f api` e pare os serviços com `docker compose stop api ml db`. Na opção A, os logs da API aparecem no terminal onde `npm run dev` está rodando.

### Senha do PostgreSQL após já ter criado o banco

O PostgreSQL guarda o usuário e a senha iniciais no volume persistente `ancora_pgdata`. Alterar `POSTGRES_PASSWORD` no arquivo Compose ou `DATABASE_URL` no `.env` não troca a senha de uma instalação já inicializada. Para preservar os dados, atualize a senha do usuário no próprio PostgreSQL e alinhe a URL da API. Remover o volume apaga os dados do banco e só deve ser considerado quando eles forem descartáveis.

## Perfis e acesso

| Perfil | Papel da API | Escopo |
| --- | --- | --- |
| Administrador | `admin` | Rede inteira, contas, unidades e execuções de ML |
| Direção | `director` | Dados da escola vinculada; consulta, status de alertas e registra acompanhamentos |
| Assistência social | `social` | Alunos e alertas da escola; registra intervenções |
| Professor | `teacher` | Apenas turmas atribuídas; registra chamada e notas |

Todas as rotas de negócio exigem `Authorization: Bearer <token>`. O servidor recarrega o estado do usuário no banco a cada requisição, então contas desativadas perdem acesso sem aguardar o token expirar.

## Rotas principais

- `POST /api/v1/auth/login`, `GET/PATCH /api/v1/auth/me`
- `GET /api/v1/schools`, `GET/POST /api/v1/users`, `PATCH /api/v1/users/:id` (atualiza cadastro sem trocar o perfil já configurado), `PATCH /api/v1/users/:id/status` (body `{ "active": true|false }`; não permite desativar a própria conta ou o último administrador ativo)
- `GET/POST /api/v1/classes`, `PATCH /api/v1/classes/:id/status`, `GET /api/v1/classes/:id/alunos`
- `POST /api/v1/classes/:id/alunos`, `DELETE /api/v1/classes/:id/alunos/:studentId` (encerra a matrícula sem apagar chamadas ou notas)
- `GET /api/v1/classes/:id/matriculas` (matrículas atuais e períodos encerrados; administrador e direção)
- `POST /api/v1/classes/:id/lotacoes`, `PATCH /api/v1/classes/:id/lotacoes/:lotacaoId/status`
- `GET/POST /api/v1/students`, `GET /api/v1/students/:id`
- `GET /api/v1/students/:id/historico-academico` (notas agrupadas por matéria e ano, médias das quatro avaliações e frequência consolidada)
- `PATCH /api/v1/students/:id` (ao marcar como transferido, concluído, evadido ou inativo, encerra as matrículas ativas nas turmas e registra a data de saída), `GET /api/v1/students/:id/auditoria`
- `GET /api/v1/students/:id/auditoria-academica` (histórico de alterações de notas e frequência)
- `GET/POST /api/v1/students/:id/responsaveis`, `PATCH/DELETE /api/v1/students/:id/responsaveis/:responsavelId`
- `GET /api/v1/attendance`, `PUT /api/v1/attendance` (exige chamada completa da turma e não permite datas futuras)
- `GET /api/v1/grades`, `PUT/DELETE /api/v1/grades` (quatro avaliações fixas; consulta também retorna média parcial, quantidade de avaliações e média final após a quarta nota)
- `GET /api/v1/alerts`, `PATCH /api/v1/alerts/:id/status`
- `GET/POST /api/v1/interventions`
- `GET/POST /api/v1/ml/runs`

## PostgreSQL e dados demonstrativos

As migrações versionadas ficam em `src/db/migrations`. O cadastro comum fica em `USUARIO`; `ADMINISTRADOR`, `DIRETOR`, `PROFESSOR` e `ASSISTENTE_SOCIAL` guardam os perfis e vínculos específicos. `DISCIPLINA` cataloga disciplinas e `LOTACAO` relaciona professor, turma, disciplina e ano letivo. `RESPONSAVEL` e `ALUNO_RESPONSAVEL` mantêm os contatos e o parentesco dos responsáveis vinculados aos alunos. `AUDITORIA_ALUNO` registra alterações no cadastro; `AUDITORIA_ACADEMICA` preserva quem incluiu, alterou ou removeu notas e frequência, junto com os valores anterior e novo. `ALUNO_TURMA.data_saida` encerra uma matrícula sem apagar dados escolares; quando o aluno volta à mesma turma, a matrícula encerrada é copiada para `HISTORICO_MATRICULA_TURMA` antes de reativar o vínculo atual. A migração `006_historico_matricula_turma.sql` adiciona esse histórico e `007_auditoria_academica.sql` cria a trilha acadêmica. No SQL do projeto, tabelas e colunas são escritas em português e maiúsculo sem aspas. O PostgreSQL normaliza identificadores sem aspas para minúsculas internamente. O histórico de versões fica em `MIGRACAO_ESQUEMA`. Para aplicar mudanças, acrescente uma migração numerada em `src/db/migrations`; o script `src/db/migrate.js` aplica os arquivos em ordem. `npm run db:seed` só funciona com `SEED_DEMO=true` e fora de produção. As contas demonstrativas compartilham a senha `123456`; use somente localmente e nunca reutilize em produção.

## Integração do modelo de ML

O serviço de inferência está incluído em `ml-service` e sobe junto com o Compose. Na opção B, a API acessa `http://ml:8000`; na opção A, o Compose publica a porta apenas em `127.0.0.1:8000` e a API local usa `ML_SERVICE_URL` e `ML_SERVICE_TOKEN` do `.env`. O botão **Executar triagem demonstrativa**, na tela Alertas da rede, chama `POST /api/v1/ml/runs` e atualiza a lista após a conclusão. A API envia identificadores opacos e atributos agregados de frequência e notas para `POST {ML_SERVICE_URL}/predict`. Em produção, informe também `ML_MODEL_VERSION` com a versão aprovada do modelo; a API recusa iniciar sem ela e rejeita respostas de outra versão ou marcadas como sintéticas. A resposta deve ter este formato:

```json
{
  "modelVersion": "1.0.0",
  "predictions": [
    { "studentId": "uuid", "score": 0.82, "riskLevel": "high", "summary": "Sinais de baixa frequência" }
  ]
}
```

Versões, estado da execução e previsões ficam registrados em `EXECUCAO_MODELO` e `ALERTA`. A API exige uma previsão única para cada aluno enviado e grava os alertas da execução em uma transação, evitando resultados parciais. Uma execução do modelo cria alertas somente para risco alto ou médio. Ao salvar uma chamada, a API também verifica os últimos 30 dias e cria um alerta de frequência quando pelo menos 33% das chamadas registradas indicam ausência, inclusive falta justificada. Alertas de risco alto aparecem em vermelho e os de risco médio em laranja. O token do Compose é somente para desenvolvimento local; substitua `ML_SERVICE_TOKEN` por um segredo aleatório privado. O modelo incluído foi treinado somente com dados sintéticos demonstrativos, não mede risco real e não foi validado para decisões escolares. Em desenvolvimento, a tela o identifica como demonstrativo; não use essa versão com dados ou decisões reais. Em produção, a versão precisa estar explicitamente aprovada em `ML_MODEL_VERSION`; a API recusa o modelo sintético e qualquer versão diferente. Trate cada alerta como uma sugestão para análise humana. Sem `ML_SERVICE_URL`, a rota informa que o modelo não está configurado e não fabrica previsões. A API mantém nomes em inglês no contrato HTTP e converte os valores para o esquema físico em português.

O modelo retorna níveis baixo, médio ou alto e a API grava um alerta para cada previsão, inclusive baixo; ainda não existe uma regra de produto que limite a criação por nível ou defina prazo de resposta para alertas gerados por ML. Alertas com prazo cadastrado passam a aparecer como em atraso após o vencimento enquanto estiverem novos ou em acompanhamento. Defina a política de nível e prazo com a equipe responsável antes de usar alertas em operação.

## Limites do protótipo

As credenciais de demonstração e os dados fictícios servem apenas ao desenvolvimento local. Em `NODE_ENV=production`, a API recusa iniciar com o segredo JWT de exemplo, `SEED_DEMO=true` ou CORS liberado para `*`. Antes de publicar, configure TLS, um segredo JWT forte, origens CORS explícitas, backup e restauração do banco, política de retenção, logging apropriado e valide as permissões. As regras de perfil existem no servidor; não dependa apenas das proteções do React.
