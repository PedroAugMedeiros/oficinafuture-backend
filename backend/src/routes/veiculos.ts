import { prisma } from '../lib/db';
import { createCrudRouter } from '../lib/crud';
import { isoOrNull } from '../lib/http';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function serializeVeiculo(r: any): Record<string, unknown> {
  return {
    id: r.id,
    placa: r.placa,
    modelo: r.modelo ?? null,
    marca: r.marca ?? null,
    ano: r.ano ?? null,
    cor: r.cor ?? null,
    proprietario: r.proprietario ?? null,
    clienteId: r.clienteId ?? null,
    created_at: isoOrNull(r.createdAt),
    updated_at: isoOrNull(r.updatedAt),
  };
}

export const veiculosRouter = createCrudRouter({
  delegate: prisma.veiculo,
  label: 'Veículo',
  serialize: serializeVeiculo,
  searchFields: ['placa', 'modelo', 'marca', 'proprietario'],
  fields: {
    placa: { prisma: 'placa', required: true },
    modelo: { prisma: 'modelo' },
    marca: { prisma: 'marca' },
    ano: { prisma: 'ano', type: 'int', min: 1900, max: 2100 },
    cor: { prisma: 'cor' },
    proprietario: { prisma: 'proprietario' },
    clienteId: { prisma: 'clienteId', aliases: ['cliente_id', 'cliente'] },
  },
});
