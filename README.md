# Sistema Âncora

O **Sistema Âncora** é uma aplicação web de acompanhamento escolar que reúne informações de estudantes, frequência e desempenho acadêmico para apoiar a identificação precoce de situações que merecem atenção. A plataforma combina uma interface por perfil de acesso, uma API REST, um banco de dados relacional e um serviço de Machine Learning (ML).

O objetivo é apoiar o trabalho das equipes escolares na análise e no acompanhamento dos estudantes. Os alertas são instrumentos de apoio à revisão humana: **o sistema não toma decisões automaticamente sobre os alunos**.

**Status:** protótipo funcional.

## Arquitetura e tecnologias

| Camada | Tecnologia | Responsabilidade |
|---|---|---|
| Interface web | React 19, Vite 8 e React Router | Telas, navegação e interação com os usuários. |
| Estilização | Bootstrap 5, Bootstrap Icons e CSS próprio | Componentes visuais e estilos da aplicação. |
| API | Node.js 22+, Express 5 | Regras de negócio, autenticação, autorização e acesso aos dados. |
| Banco de dados | PostgreSQL 17 | Persistência dos dados escolares, usuários, chamadas, notas e alertas. |
| Serviço de ML | Python 3 (biblioteca padrão) | Disponibilização do modelo de risco por HTTP. |
| Infraestrutura local | Docker Compose | Execução integrada do PostgreSQL, da API e do serviço de ML. |

## Estrutura do repositório

O frontend está na raiz do repositório. O backend e o serviço de ML ficam organizados dentro de `backend/`.

```text
sistema-ancora-front/
├── public/
├── src/
│   ├── assets/
│   ├── components/
│   ├── data/
│   ├── pages/
│   │   ├── admin/
│   │   ├── compartilhados/
│   │   ├── diretor/
│   │   ├── professor/
│   │   └── social/
│   ├── services/
│   ├── App.jsx
│   ├── main.jsx
│   └── styles/
├── backend/
│   ├── ml-service/
│   │   ├── models/
│   │   └── src/
│   ├── src/
│   │   ├── config/
│   │   ├── db/
│   │   │   └── migrations/
│   │   ├── middleware/
│   │   └── routes/
│   ├── Dockerfile
│   ├── docker-compose.yml
│   ├── package.json
│   └── README.md
├── .env.example
├── package.json
├── vite.config.js
└── README.md
```

## Funcionalidades

### Acompanhamento escolar

- Cadastro e consulta de estudantes.
- Consulta de detalhes e histórico acadêmico.
- Gerenciamento de escolas e turmas.
- Gerenciamento de matrículas e vínculos de estudantes com turmas.
- Registro e consulta de frequência.
- Registro e consulta de notas.
- Consulta de histórico e auditoria de alterações acadêmicas.
- Cadastro e consulta de responsáveis pelos estudantes.

### Alertas e intervenções

O sistema reúne alertas de diferentes origens:

- **Alertas de Machine Learning:** gerados a partir das previsões do modelo.
- **Alertas de frequência:** gerados por uma regra de acompanhamento implementada na API.

Os níveis de risco são apresentados na interface com distinção visual: alto em vermelho e médio em laranja. Previsões classificadas como risco baixo não geram alertas de ML.

A API permite consultar alertas, filtrar por situação, nível de risco e estudante, além de atualizar a situação do acompanhamento conforme as permissões do perfil.

A área de acompanhamento também contempla o registro de intervenções e ocorrências relacionadas aos estudantes.

### Regra de alerta de frequência

Ao salvar uma chamada, a API verifica os registros de frequência dos últimos 30 dias. É criado um alerta quando pelo menos **33% dos registros correspondem a ausências**.

A regra considera tanto faltas não justificadas quanto faltas justificadas. O alerta é identificado como originado por regra do sistema, independentemente das previsões do modelo de ML.

### Painéis por perfil

A aplicação possui áreas específicas para os diferentes perfis:

| Perfil | Escopo geral |
|---|---|
| Administrador | Acesso à rede, gerenciamento de usuários, escolas, contas, alertas e execuções de ML. |
| Direção | Acompanhamento da escola vinculada, contas, ocorrências e alertas. |
| Assistência social | Consulta e acompanhamento de estudantes, alertas e intervenções. |
| Professor | Acesso às turmas atribuídas, registro de chamadas e notas. |

O Painel da Rede, destinado ao administrador, reúne atalhos para **Usuários, Relatórios, Contas, Alertas e Escolas**.

## Machine Learning

O serviço de ML está localizado em `backend/ml-service/` e disponibiliza uma API HTTP em Python. O modelo utilizado nesta versão é identificado como `attendance-risk`.

O arquivo do modelo fica em:

```text
backend/ml-service/models/attendance-risk.json
```

A versão sintética presente no repositório é `0.1.0-synthetic`. Ela utiliza atualmente duas variáveis para a estimativa:

- Taxa de ausências (`absence_rate`);
- Média das notas em escala normalizada (`average_grade_scaled`).

A API reúne os dados acadêmicos dos estudantes e os encaminha ao serviço de ML. O serviço retorna uma pontuação, um nível de risco e um resumo. A integração registra a execução do modelo e cria alertas para previsões de risco médio ou alto.

O cadastro também armazena bairro e renda familiar. Esses campos são encaminhados pela API ao serviço, mas **não integram as variáveis do modelo sintético atual**. O código do serviço prevê suporte a atributos de renda e bairro quando eles forem declarados no arquivo do modelo; sua utilização efetiva depende de um modelo treinado e validado com essas variáveis.

A evolução do modelo deve utilizar dados adequados e validados, com avaliação dos resultados e revisão humana. Não são estabelecidas regras manuais de risco com base em bairros ou faixas de renda.

## API e segurança

A API REST utiliza:

- Autenticação por token JWT;
- Autorização por perfil e escopo de acesso;
- Validação de dados de entrada com Zod;
- Hash de senhas com bcryptjs;
- Middleware de segurança com Helmet;
- Controle de origem das requisições com CORS;
- Registro de auditoria para alterações acadêmicas.

As rotas da aplicação são organizadas sob o prefixo:

```text
/api/v1
```

Entre os principais grupos de rotas estão autenticação, escolas, usuários, turmas, estudantes, responsáveis, frequência, notas, alertas, intervenções e execução de ML.

O endpoint de verificação da API é:

```text
GET /health
```

A documentação detalhada das rotas, perfis, variáveis de ambiente e procedimentos de inicialização está em [`backend/README.md`](backend/README.md).

## Como executar o projeto

### Requisitos

- Node.js 22 ou superior;
- npm;
- Docker Desktop com Docker Compose, ou PostgreSQL 15 ou superior;
- Python 3 para execução local do serviço de ML fora do Docker.

### 1. Configurar e iniciar o backend

Entre na pasta do backend:

```bash
cd backend
```

Crie o arquivo de ambiente a partir do exemplo:

```powershell
Copy-Item .env.example .env
```

Edite o `.env` e substitua `JWT_SECRET` por um segredo aleatório com pelo menos 32 caracteres.

Instale as dependências:

```bash
npm ci
```

Inicie o banco de dados e o serviço de ML:

```bash
docker compose up -d db ml
```

Execute as migrações e a carga de dados demonstrativos:

```bash
npm run db:setup
```

Inicie a API:

```bash
npm run dev
```

A API ficará disponível em `http://localhost:3001`.

Para conferir a conexão:

```powershell
Invoke-RestMethod http://localhost:3001/health
```

A resposta esperada contém `"status": "ok"`.

### 2. Configurar e iniciar o frontend

Na raiz do repositório, crie o arquivo `.env.local`:

```env
VITE_API_URL=http://localhost:3001/api/v1
```

Instale as dependências:

```bash
npm ci
```

Inicie o Vite:

```bash
npm run dev
```

A interface ficará disponível, por padrão, em `http://localhost:5173`.

### Execução integrada com Docker Compose

Também é possível executar banco, serviço de ML e API em contêineres. Na pasta `backend`, após criar e configurar o `.env`:

```bash
docker compose build api
docker compose run --rm api npm run db:setup
docker compose up -d db ml api
```

O frontend continua sendo iniciado separadamente na raiz do repositório.

> Para detalhes adicionais, incluindo configuração do PostgreSQL, perfis e orientações de operação, consulte [`backend/README.md`](backend/README.md).

## Variáveis de ambiente

### Frontend

| Variável | Finalidade |
|---|---|
| `VITE_API_URL` | Endereço-base da API, incluindo o prefixo `/api/v1`. |

### Backend

As variáveis são documentadas em `backend/.env.example`. Entre as principais:

| Variável | Finalidade |
|---|---|
| `NODE_ENV` | Ambiente de execução. |
| `PORT` | Porta da API. |
| `DATABASE_URL` | String de conexão com PostgreSQL. |
| `JWT_SECRET` | Segredo utilizado na assinatura dos tokens JWT. |
| `JWT_EXPIRES_IN` | Tempo de validade do token. |
| `CORS_ORIGIN` | Origens autorizadas a acessar a API. |
| `SEED_DEMO` | Habilita ou desabilita dados demonstrativos. |
| `ML_SERVICE_URL` | Endereço do serviço de Machine Learning. |
| `ML_SERVICE_TOKEN` | Token compartilhado entre a API e o serviço de ML. |
| `ML_MODEL_VERSION` | Versão do modelo aprovada para uso em produção. |

Não publique arquivos `.env` nem credenciais reais no repositório.

## Scripts disponíveis

### Frontend (raiz)

| Comando | Descrição |
|---|---|
| `npm run dev` | Inicia o servidor de desenvolvimento do Vite. |
| `npm run build` | Gera a versão de produção do frontend. |
| `npm run preview` | Executa uma prévia da versão compilada. |
| `npm run lint` | Executa a análise estática com ESLint. |

### Backend (`backend/`)

| Comando | Descrição |
|---|---|
| `npm run dev` | Inicia a API em modo de desenvolvimento. |
| `npm start` | Inicia a API. |
| `npm run db:migrate` | Executa as migrações do banco. |
| `npm run db:seed` | Insere os dados demonstrativos. |
| `npm run db:setup` | Executa migrações e seed. |

## Considerações sobre os dados e os alertas

O projeto utiliza dados demonstrativos e um modelo sintético para fins de prototipação e validação técnica. Os alertas não substituem a análise dos profissionais responsáveis pelo acompanhamento escolar.

Informações como bairro e renda familiar exigem controle de acesso adequado e uso responsável. A utilização dessas informações em modelos futuros depende de dados validados, avaliação de desempenho e revisão dos possíveis impactos.

## Integrantes

- Matheus Washington — 01808754
- Matheus Vinicius — 01818816
- Maria Eduarda — 01810744
- Gabriel Cristovão dos Santos Silva — 01814013
- Maria Eduarda Rodrigues Paz — 01810744
- Gabriel Cristovão — 01814013
- Enio Rodrigo — 01813851
