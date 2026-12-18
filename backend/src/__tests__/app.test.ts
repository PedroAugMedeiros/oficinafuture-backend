import request from 'supertest';

// Prisma mockado em memória: testes não tocam banco real.
jest.mock('../lib/db', () => {
  let seq = 0;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function makeDelegate(uniqueFields: string[] = [], defaults: any = {}): any {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows: any[] = [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const matches = (row: any, where: any): boolean => {
      if (!where) return true;
      if (where.status) return row.status === where.status;
      return true;
    };
    return {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      findMany: async (args: any = {}) =>
        rows
          .filter((r) => matches(r, args.where))
          .slice()
          .reverse()
          .slice(args.skip ?? 0, (args.skip ?? 0) + (args.take ?? rows.length)),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      count: async (args: any = {}) =>
        rows.filter((r) => matches(r, args.where)).length,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      findUnique: async ({ where }: any) =>
        rows.find(
          (r) =>
            (where.id && r.id === where.id) ||
            (where.username && r.username === where.username),
        ) ?? null,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      create: async ({ data }: any) => {
        for (const field of uniqueFields) {
          if (
            data[field] != null &&
            rows.some((r) => r[field] === data[field])
          ) {
            throw { code: 'P2002', meta: { target: [field] } };
          }
        }
        const now = new Date();
        const row = {
          id: `cuid${++seq}`,
          ...defaults,
          ...data,
          createdAt: now,
          updatedAt: now,
        };
        rows.push(row);
        return row;
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      update: async ({ where, data }: any) => {
        const row = rows.find((r) => r.id === where.id);
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      delete: async ({ where }: any) => {
        const idx = rows.findIndex((r) => r.id === where.id);
        return rows.splice(idx, 1)[0];
      },
    };
  }

  const prisma = {
    user: makeDelegate(['username']),
    cliente: makeDelegate(),
    fornecedor: makeDelegate(),
    veiculo: makeDelegate(['placa']),
    peca: makeDelegate(['codigo']),
    ordemServico: makeDelegate([], { status: 'ABERTA' }),
    $disconnect: async () => undefined,
  };
  return { prisma, default: prisma };
});

import app from '../app';

describe('healthcheck', () => {
  it('GET / retorna status ok', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('GET /health retorna status ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('rota desconhecida retorna 404 {ok:false,error}', async () => {
    const res = await request(app).get('/api/inexistente/');
    expect(res.status).toBe(404);
    expect(res.body.ok).toBe(false);
    expect(typeof res.body.error).toBe('string');
  });
});

describe('auth', () => {
  let access = '';
  let refresh = '';

  it('login sem campos retorna 400 sem tocar o banco', async () => {
    const res = await request(app).post('/api/auth/token/').send({});
    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
  });

  it('login inválido retorna 401', async () => {
    const res = await request(app)
      .post('/api/auth/token/')
      .send({ username: 'ninguem', password: 'errada' });
    expect(res.status).toBe(401);
    expect(res.body.ok).toBe(false);
  });

  it('register cria usuário e retorna tokens + user sem hash', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ username: 'admin', password: 'segredo1' });
    expect(res.status).toBe(201);
    expect(typeof res.body.access).toBe('string');
    expect(typeof res.body.refresh).toBe('string');
    expect(res.body.user.username).toBe('admin');
    expect(res.body.user.passwordHash).toBeUndefined();
    access = res.body.access;
    refresh = res.body.refresh;
  });

  it('register duplicado retorna 409', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ username: 'admin', password: 'segredo1' });
    expect(res.status).toBe(409);
  });

  it('login válido retorna {access,refresh}', async () => {
    const res = await request(app)
      .post('/api/auth/token/')
      .send({ username: 'admin', password: 'segredo1' });
    expect(res.status).toBe(200);
    expect(typeof res.body.access).toBe('string');
    expect(typeof res.body.refresh).toBe('string');
    access = res.body.access;
    refresh = res.body.refresh;
  });

  it('refresh retorna novo par; access token não serve como refresh', async () => {
    const ok = await request(app)
      .post('/api/auth/token/refresh/')
      .send({ refresh });
    expect(ok.status).toBe(200);
    expect(typeof ok.body.access).toBe('string');
    expect(typeof ok.body.refresh).toBe('string');

    const bad = await request(app)
      .post('/api/auth/token/refresh/')
      .send({ refresh: access });
    expect(bad.status).toBe(401);

    const missing = await request(app).post('/api/auth/token/refresh/').send({});
    expect(missing.status).toBe(400);
  });

  it('GET /me sem token retorna 401 (middleware)', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.ok).toBe(false);
  });

  it('GET /me com Bearer retorna user sem hash', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${access}`);
    expect(res.status).toBe(200);
    expect(res.body.username).toBe('admin');
    expect(res.body.passwordHash).toBeUndefined();
  });

  it('CRUD sem token retorna 401', async () => {
    const res = await request(app).get('/api/clientes/');
    expect(res.status).toBe(401);
  });
});

describe('CRUD autenticado', () => {
  let access = '';
  const auth = () => ({ Authorization: `Bearer ${access}` });

  beforeAll(async () => {
    const res = await request(app)
      .post('/api/auth/token/')
      .send({ username: 'admin', password: 'segredo1' });
    access = res.body.access;
  });

  it('clientes: criar, listar paginado, detalhe, PUT/PATCH, DELETE', async () => {
    const created = await request(app)
      .post('/api/clientes/')
      .set(auth())
      .send({ nome: 'Maria', telefone: '31999990000', email: 'maria@exemplo.com' });
    expect(created.status).toBe(201);
    expect(created.body.nome).toBe('Maria');
    const id = created.body.id;

    const list = await request(app)
      .get('/api/clientes/?page=1&page_size=10')
      .set(auth());
    expect(list.status).toBe(200);
    expect(list.body.count).toBe(1);
    expect(list.body.next).toBeNull();
    expect(list.body.previous).toBeNull();
    expect(list.body.results[0].id).toBe(id);

    const detail = await request(app).get(`/api/clientes/${id}/`).set(auth());
    expect(detail.status).toBe(200);
    expect(detail.body.email).toBe('maria@exemplo.com');

    const put = await request(app)
      .put(`/api/clientes/${id}/`)
      .set(auth())
      .send({ nome: 'Maria Silva' });
    expect(put.status).toBe(200);
    expect(put.body.nome).toBe('Maria Silva');

    const patch = await request(app)
      .patch(`/api/clientes/${id}`)
      .set(auth())
      .send({ endereco: 'Rua A, 1' });
    expect(patch.status).toBe(200);
    expect(patch.body.endereco).toBe('Rua A, 1');

    const del = await request(app).delete(`/api/clientes/${id}/`).set(auth());
    expect(del.status).toBe(204);

    const gone = await request(app).get(`/api/clientes/${id}/`).set(auth());
    expect(gone.status).toBe(404);
    expect(gone.body.ok).toBe(false);
  });

  it('validação: nome ausente e e-mail inválido retornam 400', async () => {
    const semNome = await request(app).post('/api/clientes/').set(auth()).send({});
    expect(semNome.status).toBe(400);

    const emailRuim = await request(app)
      .post('/api/fornecedores/')
      .set(auth())
      .send({ nome: 'Forn', email: 'nao-e-email' });
    expect(emailRuim.status).toBe(400);
  });

  it('veículos: placa duplicada retorna 409', async () => {
    const first = await request(app)
      .post('/api/veiculos/')
      .set(auth())
      .send({ placa: 'ABC1D23', modelo: 'Gol', ano: 2020 });
    expect(first.status).toBe(201);

    const dup = await request(app)
      .post('/api/veiculos/')
      .set(auth())
      .send({ placa: 'ABC1D23' });
    expect(dup.status).toBe(409);
  });

  it('peças: Decimal serializa como number e fornecedor_nome presente', async () => {
    const res = await request(app)
      .post('/api/pecas/')
      .set(auth())
      .send({
        nome: 'Filtro de óleo',
        codigo: 'FO-001',
        preco_custo: 20.5,
        preco_venda: '39.90',
        quantidade_estoque: 10,
        fornecedor_nome: 'Auto Peças Sul',
      });
    expect(res.status).toBe(201);
    expect(res.body.preco_custo).toBe(20.5);
    expect(res.body.preco_venda).toBe(39.9);
    expect(res.body.fornecedor_nome).toBe('Auto Peças Sul');
  });

  it('ordens: status minúsculo normaliza; inválido retorna 400', async () => {
    const created = await request(app)
      .post('/api/ordens-servico/')
      .set(auth())
      .send({ titulo: 'Troca de óleo', cliente_nome: 'Maria', status: 'aberta' });
    expect(created.status).toBe(201);
    expect(created.body.status).toBe('ABERTA');
    expect(created.body.cliente_nome).toBe('Maria');

    const bad = await request(app)
      .post('/api/ordens-servico/')
      .set(auth())
      .send({ titulo: 'X', status: 'PENDENTE' });
    expect(bad.status).toBe(400);

    await request(app)
      .post('/api/ordens-servico/')
      .set(auth())
      .send({ titulo: 'Freios', cliente_nome: 'João', status: 'FINALIZADA' });
  });

  it('GET /api/ordens-servico-app/ retorna formato mobile + stats', async () => {
    const res = await request(app).get('/api/ordens-servico-app/').set(auth());
    expect(res.status).toBe(200);
    expect(res.body.count).toBe(2);
    expect(res.body.results[0]).toEqual(
      expect.objectContaining({
        osId: expect.any(String),
        title: expect.any(String),
        client: expect.any(String),
        status: expect.any(String),
        createdAt: expect.any(String),
        image: null,
      }),
    );
    expect(res.body.stats).toEqual({
      total: 2,
      abertas: 1,
      finalizadas: 1,
      canceladas: 0,
    });
  });
});
