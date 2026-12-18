# Oficina Future — Backend

API REST do Oficina Future, no padrão do backend do `AGENT-AI-WHATSAPP`:
**Node + Express 5 + TypeScript** (CommonJS, strict, target ES2022),
**Prisma 6 + PostgreSQL** (pronto para Supabase), **JWT** (`jsonwebtoken`) +
**bcryptjs**, `cors`, `dotenv`, `nodemon` + `ts-node` em dev e
`jest` + `ts-jest` + `supertest` nos testes. Sem socket.io/baileys/LLM.

```
backend/
├── prisma/
│   ├── schema.prisma        # modelos + directUrl (Supabase)
│   └── seed.ts              # admin inicial via SEED_ADMIN_* (opcional)
├── supabase/migrations/
│   └── 0001_init.sql        # DDL equivalente ao schema (snake_case)
├── src/
│   ├── app.ts               # Express: CORS, JSON, rotas, erros {ok:false,error}
│   ├── server.ts            # sobe na PORT (padrão 8000)
│   ├── lib/                 # db.ts (Prisma), crud.ts, http.ts, tokens.ts
│   ├── middleware/auth.ts   # requireAuth (Bearer access)
│   ├── routes/              # auth, clientes, fornecedores, veiculos, pecas, ordensServico
│   └── __tests__/           # jest + supertest (Prisma mockado)
├── .env.example
├── jest.config.js
├── nodemon.json
├── package.json
└── tsconfig.json
```

## 1. Criar o projeto no Supabase

1. Em [supabase.com](https://supabase.com), crie um projeto (anote a senha do banco).
2. Vá em **Project Settings → Database → Connection string** e copie:
   - **Transaction pooler** (porta `6543`, com `?pgbouncer=true`) → `DATABASE_URL`
   - **Session/direct** (porta `5432`) → `DIRECT_URL` (migrations/`db push` não
     funcionam pelo pooler em modo transaction, por isso o schema declara
     `directUrl = env("DIRECT_URL")`).
3. As tabelas são criadas pelo Prisma (passo 3) **ou** colando
   `supabase/migrations/0001_init.sql` no **SQL Editor** do Supabase — os dois
   caminhos geram o mesmo schema; não rode os dois no mesmo banco vazio sem
   necessidade.

> A API usa a conexão direta do Postgres via Prisma; as chaves `anon`/
> `service_role` e o RLS do Supabase não são usados por este backend. Não
> exponha `DATABASE_URL`/`DIRECT_URL` no frontend.

## 2. Configurar o ambiente

```bash
cd backend
cp .env.example .env   # preencha DATABASE_URL, DIRECT_URL e os JWT_*_SECRET
npm install            # postinstall roda `prisma generate`
```

Variáveis: `DATABASE_URL`, `DIRECT_URL`, `PORT` (padrão `8000`, a porta que o
frontend espera), `CORS_ORIGIN` (lista separada por vírgula ou `*`),
`JWT_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_EXPIRES_IN` (`1h`),
`JWT_REFRESH_EXPIRES_IN` (`7d`) e, opcionalmente, `SEED_ADMIN_USERNAME` /
`SEED_ADMIN_PASSWORD`. Gere segredos com `openssl rand -hex 32`. O `.env` real
nunca deve ser commitado (já está no `.gitignore`).

## 3. Criar as tabelas e (opcional) o admin

```bash
npm run db:push        # prisma db push — cria/atualiza tabelas via DIRECT_URL
# ou, com histórico de migrations versionado:
npm run db:migrate     # prisma migrate dev (dev)
npm run db:deploy      # prisma migrate deploy (produção/CI)

npm run db:seed        # só cria admin se SEED_ADMIN_USERNAME/PASSWORD estiverem no .env
```

## 4. Rodar

```bash
npm run dev            # nodemon + ts-node (http://localhost:8000)
npm run build          # prisma generate + tsc -> dist/
npm start              # node dist/server.js
npm test               # jest (Prisma mockado, não precisa de banco)
```

Healthcheck: `GET /` e `GET /health` → `{ "status": "ok", ... }`.

## API

Autenticação (JWT; access no header `Authorization: Bearer <access>`):

| Método | Rota | Corpo | Resposta |
|---|---|---|---|
| POST | `/api/auth/register` | `{username, password}` | `201 {access, refresh, user}` |
| POST | `/api/auth/token/` | `{username, password}` | `{access, refresh}` |
| POST | `/api/auth/token/refresh/` | `{refresh}` | `{access, refresh}` (novo par) |
| GET | `/api/auth/me` | — (Bearer) | `user` sem hash |

CRUD autenticado (barra final opcional; IDs são strings `cuid`):

`/api/clientes/`, `/api/fornecedores/`, `/api/veiculos/`, `/api/pecas/`,
`/api/ordens-servico/` — cada um com:

- `GET /?page=1&page_size=20` → `{count, next, previous, results}`
  (`?search=` filtra por nome/placa/código/título etc.)
- `GET /:id`, `POST /` (`201`), `PUT /:id`, `PATCH /:id`, `DELETE /:id` (`204`)

E o endpoint do app mobile:

- `GET /api/ordens-servico-app/` →
  `{count, next, previous, results: [{osId, title, client, status, createdAt, image}], stats: {total, abertas, finalizadas, canceladas}}`

Campos (snake_case):

- **Cliente/Fornecedor**: `nome`*, `telefone`, `email`, `documento`, `endereco`
- **Veículo**: `placa`* (única), `modelo`, `marca`, `ano`, `cor`, `proprietario`, `clienteId`
- **Peça**: `nome`*, `codigo` (único), `descricao`, `categoria`, `marca`,
  `unidade`, `localizacao`, `preco_custo`, `preco_venda`,
  `quantidade_estoque`, `estoque_minimo`, `fornecedor_nome`, `fornecedorId`
  (a resposta sempre traz `fornecedor_nome`, do campo ou da relação)
- **Ordem de serviço**: `titulo`*, `descricao`, `status`
  (`ABERTA` | `FINALIZADA` | `CANCELADA`; minúsculas são aceitas e
  normalizadas), `cliente_nome`, `imagem`, `clienteId`, `veiculoId`,
  `mecanicoId` (a resposta sempre traz `cliente_nome`)

Valores monetários são `Decimal(12,2)` no Prisma e serializados como `number`
no JSON. Erros seguem `{ok: false, error: "..."}` com `400` (validação),
`401` (sem token/credenciais), `404` (não encontrado) e `409` (duplicado:
`username`, `placa`, `codigo`).

## Deploy (resumo)

1. Provisione o Supabase e preencha as variáveis no provedor do backend
   (nunca no repositório).
2. `npm run build` e `npm start` (ou `npm run db:deploy` antes, se usar
   migrations versionadas; com `db:push`, rode uma vez apontando para o banco
   de produção).
3. Aponte o `BASE_URL` do frontend para `https://<seu-backend>/api/` e restrinja
   `CORS_ORIGIN` às origens reais.
