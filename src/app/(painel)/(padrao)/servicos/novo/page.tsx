import { prisma } from '@/lib/prisma';
import { ServicoForm } from '@/components/servico-form';

export const dynamic = 'force-dynamic';

export default async function NovoServicoPage() {
  const [empresas, funcionarios, colunas, etiquetas] = await Promise.all([
    prisma.empresa.findMany({
      select: { id: true, nome: true },
      orderBy: { nome: 'asc' },
    }),
    // Só ativos podem ser designados como responsáveis.
    prisma.funcionario.findMany({
      where: { status: 'ativo' },
      select: { id: true, nome: true, funcao: true },
      orderBy: { nome: 'asc' },
    }),
    prisma.colunaQuadro.findMany({
      select: { id: true, nome: true, cor: true },
      orderBy: [{ ordem: 'asc' }, { createdAt: 'asc' }],
    }),
    prisma.etiqueta.findMany({
      select: { id: true, nome: true, cor: true },
      orderBy: [{ ordem: 'asc' }, { createdAt: 'asc' }],
    }),
  ]);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Nova atividade</h1>
      <ServicoForm
        modo="criar"
        empresas={empresas}
        funcionarios={funcionarios}
        colunas={colunas}
        etiquetas={etiquetas}
      />
    </div>
  );
}
