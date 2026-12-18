import { prisma } from '../lib/db';
import { createCrudRouter } from '../lib/crud';
import { decimalToNumber, isoOrNull } from '../lib/http';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function serializePeca(r: any): Record<string, unknown> {
  return {
    id: r.id,
    nome: r.nome,
    codigo: r.codigo ?? null,
    descricao: r.descricao ?? null,
    categoria: r.categoria ?? null,
    marca: r.marca ?? null,
    unidade: r.unidade ?? null,
    localizacao: r.localizacao ?? null,
    preco_custo: decimalToNumber(r.precoCusto),
    preco_venda: decimalToNumber(r.precoVenda),
    quantidade_estoque: r.quantidadeEstoque ?? 0,
    estoque_minimo: r.estoqueMinimo ?? 0,
    fornecedor_nome: r.fornecedor?.nome ?? r.fornecedorNome ?? null,
    fornecedorId: r.fornecedorId ?? null,
    created_at: isoOrNull(r.createdAt),
    updated_at: isoOrNull(r.updatedAt),
  };
}

export const pecasRouter = createCrudRouter({
  delegate: prisma.peca,
  label: 'Peça',
  serialize: serializePeca,
  include: { fornecedor: { select: { id: true, nome: true } } },
  searchFields: ['nome', 'codigo', 'descricao', 'fornecedorNome'],
  fields: {
    nome: { prisma: 'nome', required: true },
    codigo: { prisma: 'codigo' },
    descricao: { prisma: 'descricao' },
    categoria: { prisma: 'categoria' },
    marca: { prisma: 'marca' },
    unidade: { prisma: 'unidade' },
    localizacao: { prisma: 'localizacao' },
    preco_custo: { prisma: 'precoCusto', type: 'decimal', min: 0 },
    preco_venda: { prisma: 'precoVenda', type: 'decimal', min: 0 },
    quantidade_estoque: { prisma: 'quantidadeEstoque', type: 'int', min: 0 },
    estoque_minimo: { prisma: 'estoqueMinimo', type: 'int', min: 0 },
    fornecedor_nome: { prisma: 'fornecedorNome' },
    fornecedorId: { prisma: 'fornecedorId', aliases: ['fornecedor_id'] },
  },
});
