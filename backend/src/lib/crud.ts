import { NextFunction, Request, Response, Router } from 'express';
import { requireAuth } from '../middleware/auth';
import {
  HttpError,
  handlePrismaError,
  paginated,
  parsePagination,
} from './http';

export type FieldType = 'string' | 'email' | 'int' | 'decimal' | 'status';

export interface FieldSpec {
  /** Nome do campo no Prisma (camelCase). */
  prisma: string;
  type?: FieldType;
  required?: boolean;
  /** Nomes alternativos aceitos na entrada (ex.: "cliente" -> clienteId). */
  aliases?: string[];
  min?: number;
  max?: number;
}

/** Campos da API (snake_case) -> especificação. */
export type FieldMap = Record<string, FieldSpec>;

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Delegate {
  findMany(args: any): Promise<any[]>;
  count(args?: any): Promise<number>;
  findUnique(args: any): Promise<any | null>;
  create(args: any): Promise<any>;
  update(args: any): Promise<any>;
  delete(args: any): Promise<any>;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export interface CrudOptions {
  delegate: Delegate;
  fields: FieldMap;
  /** Rótulo para mensagens de 404, ex.: "Cliente". */
  label: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  include?: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  serialize: (record: any) => Record<string, unknown>;
  /** Campos do Prisma buscados com ?search= (contains, insensitive). */
  searchFields?: string[];
}

const STATUS = ['ABERTA', 'FINALIZADA', 'CANCELADA'] as const;

function parseValue(apiField: string, spec: FieldSpec, raw: unknown): unknown {
  const type = spec.type ?? 'string';

  if (raw === null || (typeof raw === 'string' && raw.trim() === '')) {
    if (spec.required) throw new HttpError(400, `Campo "${apiField}" é obrigatório.`);
    return null;
  }

  if (type === 'int' || type === 'decimal') {
    const normalized =
      typeof raw === 'string' ? raw.trim().replace(',', '.') : raw;
    const n = typeof normalized === 'number' ? normalized : Number(normalized);
    if (!Number.isFinite(n)) {
      throw new HttpError(400, `Campo "${apiField}" deve ser um número.`);
    }
    if (type === 'int' && !Number.isInteger(n)) {
      throw new HttpError(400, `Campo "${apiField}" deve ser um inteiro.`);
    }
    if (spec.min !== undefined && n < spec.min) {
      throw new HttpError(400, `Campo "${apiField}" deve ser >= ${spec.min}.`);
    }
    if (spec.max !== undefined && n > spec.max) {
      throw new HttpError(400, `Campo "${apiField}" deve ser <= ${spec.max}.`);
    }
    return n;
  }

  if (typeof raw !== 'string' && typeof raw !== 'number') {
    throw new HttpError(400, `Campo "${apiField}" deve ser texto.`);
  }
  const value = String(raw).trim();

  if (type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    throw new HttpError(400, `Campo "${apiField}" deve ser um e-mail válido.`);
  }
  if (type === 'status') {
    const normalized = value.toUpperCase();
    if (!(STATUS as readonly string[]).includes(normalized)) {
      throw new HttpError(
        400,
        `Campo "${apiField}" deve ser um de: ${STATUS.join(', ')}.`,
      );
    }
    return normalized;
  }
  return value;
}

/**
 * Extrai/valida o body. Em criação exige os campos `required`;
 * em atualização (PUT/PATCH) valida só o que foi enviado.
 */
export function parseBody(
  fields: FieldMap,
  body: unknown,
  mode: 'create' | 'update',
): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'Corpo da requisição deve ser um objeto JSON.');
  }
  const input = body as Record<string, unknown>;
  const data: Record<string, unknown> = {};

  for (const [apiField, spec] of Object.entries(fields)) {
    const keys = [apiField, ...(spec.aliases ?? [])];
    const present = keys.find((k) => Object.prototype.hasOwnProperty.call(input, k));
    if (present === undefined) {
      if (mode === 'create' && spec.required) {
        throw new HttpError(400, `Campo "${apiField}" é obrigatório.`);
      }
      continue;
    }
    data[spec.prisma] = parseValue(apiField, spec, input[present]);
  }
  return data;
}

type Handler = (req: Request, res: Response, next: NextFunction) => Promise<void>;

function wrap(handler: Handler): Handler {
  return async (req, res, next) => {
    try {
      await handler(req, res, next);
    } catch (err) {
      next(err);
    }
  };
}

/** Router CRUD autenticado padrão: lista paginada, detalhe, criar, PUT/PATCH, DELETE. */
export function createCrudRouter(options: CrudOptions): Router {
  const { delegate, fields, label, include, serialize, searchFields } = options;
  const router = Router();
  router.use(requireAuth);

  router.get(
    '/',
    wrap(async (req, res) => {
      const pagination = parsePagination(req);
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
      const where =
        search && searchFields?.length
          ? {
              OR: searchFields.map((f) => ({
                [f]: { contains: search, mode: 'insensitive' },
              })),
            }
          : undefined;
      try {
        const [count, records] = await Promise.all([
          delegate.count({ where }),
          delegate.findMany({
            where,
            include,
            orderBy: { createdAt: 'desc' },
            skip: pagination.skip,
            take: pagination.take,
          }),
        ]);
        res.json(paginated(req, count, records.map(serialize), pagination));
      } catch (err) {
        handlePrismaError(err);
      }
    }),
  );

  router.get(
    '/:id',
    wrap(async (req, res) => {
      let record;
      try {
        record = await delegate.findUnique({
          where: { id: req.params.id },
          include,
        });
      } catch (err) {
        handlePrismaError(err);
      }
      if (!record) throw new HttpError(404, `${label} não encontrado(a).`);
      res.json(serialize(record));
    }),
  );

  router.post(
    '/',
    wrap(async (req, res) => {
      const data = parseBody(fields, req.body, 'create');
      try {
        const record = await delegate.create({ data, include });
        res.status(201).json(serialize(record));
      } catch (err) {
        handlePrismaError(err);
      }
    }),
  );

  const update = wrap(async (req, res) => {
    const data = parseBody(fields, req.body, 'update');
    try {
      const existing = await delegate.findUnique({ where: { id: req.params.id } });
      if (!existing) throw new HttpError(404, `${label} não encontrado(a).`);
      const record = await delegate.update({
        where: { id: req.params.id },
        data,
        include,
      });
      res.json(serialize(record));
    } catch (err) {
      if (err instanceof HttpError) throw err;
      handlePrismaError(err);
    }
  });
  router.put('/:id', update);
  router.patch('/:id', update);

  router.delete(
    '/:id',
    wrap(async (req, res) => {
      try {
        const existing = await delegate.findUnique({ where: { id: req.params.id } });
        if (!existing) throw new HttpError(404, `${label} não encontrado(a).`);
        await delegate.delete({ where: { id: req.params.id } });
        res.status(204).send();
      } catch (err) {
        if (err instanceof HttpError) throw err;
        handlePrismaError(err);
      }
    }),
  );

  return router;
}
