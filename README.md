# OFICINAFUTURE

Sistema de gestão de oficina mecânica: ordens de serviço, estoque de peças,
veículos, clientes e fornecedores.

Monorepo com duas pastas:

```
OFICINAFUTURE/
├── frontend/   # App Expo / React Native Web (expo-router + axios)
├── backend/    # API Express + TypeScript + Prisma (PostgreSQL/Supabase)
└── netlify.toml
```

## Frontend

Stack: Expo 54, React Native Web, expo-router, axios, AsyncStorage.
Telas em `frontend/src/app/`: `login`, `index` (home), `ordens-servico`,
`estoque`, `veiculos`, `pessoas` (clientes/fornecedores).

```bash
cd frontend
npm install
cp .env.example .env   # ajuste EXPO_PUBLIC_API_URL se necessário
npm run web            # desenvolvimento no navegador
npm run export:web     # build estático em dist/ (o que o Netlify publica)
```

Variável: `EXPO_PUBLIC_API_URL` — URL base da API **com** `/api` no final
(ex.: `http://localhost:8000/api`). Sem ela, o app usa o fallback
`http://localhost:8000/api`.

## Backend

Stack no padrão do AGENT-AI-WHATSAPP: Node + Express 5 + TypeScript,
Prisma 6 + PostgreSQL, JWT + bcryptjs, cors, dotenv, jest + supertest.
Estrutura `backend/src/{app.ts,server.ts,routes,middleware,lib}`,
schema em `backend/prisma/schema.prisma`, migration SQL equivalente em
`backend/supabase/migrations/0001_init.sql`.

```bash
cd backend
npm install
cp .env.example .env   # preencha DATABASE_URL, DIRECT_URL e os segredos JWT
npm run db:push        # cria as tabelas no banco (Supabase)
npm run db:seed        # opcional: admin inicial via SEED_ADMIN_USERNAME/PASSWORD
npm run dev            # API em http://localhost:8000 (GET /health)
npm test
```

Endpoints principais (todos sob `/api`, CRUD exige `Authorization: Bearer`):
`POST /auth/token/`, `POST /auth/token/refresh/`, `POST /auth/register`,
`GET /auth/me`, CRUD de `clientes/`, `fornecedores/`, `veiculos/`,
`pecas/`, `ordens-servico/` (lista paginada `{count,next,previous,results}`)
e `GET /ordens-servico-app/` (formato resumido + stats para a tela de OS).

Detalhes e passo a passo do Supabase: [backend/README.md](backend/README.md).

## Deploy

### Frontend — Netlify

O `netlify.toml` da raiz já aponta `base = "frontend"`,
`command = "npx expo export -p web"`, `publish = "dist"` e o redirect SPA.
Ao conectar o repositório no Netlify, defina a variável de ambiente
`EXPO_PUBLIC_API_URL` com a URL pública da API (ex.:
`https://sua-api.exemplo.com/api`) em *Site settings → Environment variables*.

### Backend — Supabase (banco) + hospedagem da API

O Supabase entra como PostgreSQL gerenciado: crie o projeto, copie as
connection strings (pooler na porta 6543 para `DATABASE_URL`, direta na
5432 para `DIRECT_URL`), rode `npm run db:push` (ou cole
`backend/supabase/migrations/0001_init.sql` no SQL Editor — um caminho só)
e o seed do admin. A API Express em si roda em qualquer host Node
(`npm run build && npm start`, porta via `PORT`, padrão 8000); nesse host
defina `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET` e
restrinja `CORS_ORIGIN` ao domínio do Netlify.

> Pendência conhecida: `frontend/app.json` referencia ícones/splash em
> `./assets/images/`, pasta que ainda não existe — não bloqueia o build web,
> mas vale adicionar os arquivos antes de publicar nas lojas.
