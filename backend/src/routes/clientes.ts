import { prisma } from '../lib/db';
import { createCrudRouter } from '../lib/crud';
import { isoOrNull } from '../lib/http';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function serializePessoa(r: any): Record<string, unknown> {
  return {
    id: r.id,
    nome: r.nome,
    telefone: r.telefone ?? null,
    email: r.email ?? null,
    documento: r.documento ?? null,
    endereco: r.endereco ?? null,
    created_at: isoOrNull(r.createdAt),
    updated_at: isoOrNull(r.updatedAt),
  };
}

const pessoaFields = {
  nome: { prisma: 'nome', required: true },
  telefone: { prisma: 'telefone' },
  email: { prisma: 'email', type: 'email' as const },
  documento: { prisma: 'documento' },
  endereco: { prisma: 'endereco' },
};

export const clientesRouter = createCrudRouter({
  delegate: prisma.cliente,
  fields: pessoaFields,
  label: 'Cliente',
  serialize: serializePessoa,
  searchFields: ['nome', 'email', 'documento', 'telefone'],
});

export const fornecedoresRouter = createCrudRouter({
  delegate: prisma.fornecedor,
  fields: pessoaFields,
  label: 'Fornecedor',
  serialize: serializePessoa,
  searchFields: ['nome', 'email', 'documento', 'telefone'],
});
