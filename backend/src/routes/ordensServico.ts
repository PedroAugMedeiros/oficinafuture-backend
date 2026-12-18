import { NextFunction, Request, Response, Router } from 'express';
import { prisma } from '../lib/db';
import { createCrudRouter } from '../lib/crud';
import { paginated, parsePagination } from '../lib/http';
import { requireAuth } from '../middleware/auth';
import { isoOrNull } from '../lib/http';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function clienteNome(r: any): string | null {
  return r.cliente?.nome ?? r.clienteNome ?? null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function serializeOrdem(r: any): Record<string, unknown> {
  return {
    id: r.id,
    titulo: r.titulo,
    descricao: r.descricao ?? null,
    status: r.status,
    cliente_nome: clienteNome(r),
    imagem: r.imagem ?? null,
    clienteId: r.clienteId ?? null,
    veiculoId: r.veiculoId ?? null,
    mecanicoId: r.mecanicoId ?? null,
    created_at: isoOrNull(r.createdAt),
    updated_at: isoOrNull(r.updatedAt),
  };
}

const include = {
  cliente: { select: { id: true, nome: true } },
  veiculo: { select: { id: true, placa: true } },
};

export const ordensServicoRouter = createCrudRouter({
  delegate: prisma.ordemServico,
  label: 'Ordem de serviço',
  serialize: serializeOrdem,
  include,
  searchFields: ['titulo', 'descricao', 'clienteNome'],
  fields: {
    titulo: { prisma: 'titulo', required: true },
    descricao: { prisma: 'descricao' },
    status: { prisma: 'status', type: 'status' },
    cliente_nome: { prisma: 'clienteNome' },
    imagem: { prisma: 'imagem' },
    clienteId: { prisma: 'clienteId', aliases: ['cliente_id', 'cliente'] },
    veiculoId: { prisma: 'veiculoId', aliases: ['veiculo_id', 'veiculo'] },
    mecanicoId: { prisma: 'mecanicoId', aliases: ['mecanico_id', 'mecanico'] },
  },
});

/**
 * GET /api/ordens-servico-app/ — formato do app mobile (camelCase) + stats.
 * {count,next,previous,results:[{osId,title,client,status,createdAt,image}],
 *  stats:{total,abertas,finalizadas,canceladas}}
 */
export const ordensServicoAppRouter = Router();
ordensServicoAppRouter.use(requireAuth);
ordensServicoAppRouter.get(
  '/',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const pagination = parsePagination(req);
      const search =
        typeof req.query.search === 'string' ? req.query.search.trim() : '';
      const where = search
        ? {
            OR: [
              { titulo: { contains: search, mode: 'insensitive' as const } },
              { clienteNome: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : undefined;

      const [count, records, total, abertas, finalizadas, canceladas] =
        await Promise.all([
          prisma.ordemServico.count({ where }),
          prisma.ordemServico.findMany({
            where,
            include: { cliente: { select: { nome: true } } },
            orderBy: { createdAt: 'desc' },
            skip: pagination.skip,
            take: pagination.take,
          }),
          prisma.ordemServico.count(),
          prisma.ordemServico.count({ where: { status: 'ABERTA' } }),
          prisma.ordemServico.count({ where: { status: 'FINALIZADA' } }),
          prisma.ordemServico.count({ where: { status: 'CANCELADA' } }),
        ]);

      const results = records.map((r) => ({
        osId: r.id,
        title: r.titulo,
        client: clienteNome(r) ?? '',
        status: r.status,
        createdAt: r.createdAt.toISOString(),
        image: r.imagem ?? null,
      }));

      res.json({
        ...paginated(req, count, results, pagination),
        stats: { total, abertas, finalizadas, canceladas },
      });
    } catch (err) {
      next(err);
    }
  },
);
