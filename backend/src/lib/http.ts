import { Request, Response } from 'express';

export class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function sendError(res: Response, status: number, error: string): void {
  res.status(status).json({ ok: false, error });
}

/** Converte erros conhecidos do Prisma para HTTP; relança os demais. */
export function handlePrismaError(err: unknown): never {
  const code = (err as { code?: string } | null)?.code;
  if (code === 'P2002') {
    const target = (err as { meta?: { target?: string[] | string } }).meta?.target;
    const field = Array.isArray(target) ? target.join(', ') : target;
    throw new HttpError(
      409,
      field ? `Registro duplicado: ${field} já existe.` : 'Registro duplicado.',
    );
  }
  if (code === 'P2025') throw new HttpError(404, 'Registro não encontrado.');
  if (code === 'P2003') {
    throw new HttpError(400, 'Referência inválida: registro relacionado não existe.');
  }
  throw err;
}

export interface Pagination {
  page: number;
  pageSize: number;
  skip: number;
  take: number;
}

export function parsePagination(req: Request): Pagination {
  const rawPage = Number.parseInt(String(req.query.page ?? '1'), 10);
  const rawSize = Number.parseInt(String(req.query.page_size ?? '20'), 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
  const pageSize =
    Number.isFinite(rawSize) && rawSize > 0 ? Math.min(rawSize, 100) : 20;
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

function pageUrl(req: Request, page: number, pageSize: number): string {
  const path = `${req.baseUrl}${req.path}`.replace(/\/?$/, '/');
  return `${path}?page=${page}&page_size=${pageSize}`;
}

export function paginated<T>(
  req: Request,
  count: number,
  results: T[],
  { page, pageSize }: Pagination,
): { count: number; next: string | null; previous: string | null; results: T[] } {
  return {
    count,
    next: page * pageSize < count ? pageUrl(req, page + 1, pageSize) : null,
    previous: page > 1 ? pageUrl(req, page - 1, pageSize) : null,
    results,
  };
}

/** Decimal do Prisma (ou string/number) -> number, para JSON consistente. */
export function decimalToNumber(value: unknown): number {
  if (value === null || value === undefined) return 0;
  const n = Number(value as { toString(): string });
  return Number.isFinite(n) ? n : 0;
}

export function isoOrNull(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  return value ? String(value) : null;
}
