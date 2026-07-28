import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { QuadroKanban } from '@/components/quadro-kanban';
import type { CardServico } from '@/components/card-servico';
import { formatarMoeda } from '@/lib/format';

export const dynamic = 'force-dynamic';

// Quadro de Atividades — a visão principal dos serviços, em colunas por status
// e com cards arrastáveis. A tabela filtrável continua em /servicos.
export default async function QuadroPage() {
  const servicos = await prisma.servico.findMany({
    orderBy: [{ ordem: 'asc' }, { updatedAt: 'desc' }],
    include: {
      empresa: { select: { nome: true } },
      responsavel: { select: { nome: true } },
      _count: { select: { anexos: true, notas: true } },
    },
  });

  // Decimal do Prisma não atravessa a fronteira servidor→cliente, então o valor
  // já vai formatado no card.
  const cards: CardServico[] = servicos.map((s) => ({
    id: s.id,
    titulo: s.titulo,
    status: s.status,
    prioridade: s.prioridade,
    categoria: s.categoria,
    valorFmt: formatarMoeda(s.valorOrcamento),
    responsavelNome: s.responsavel?.nome ?? null,
    empresaNome: s.empresa?.nome ?? s.empresaNome,
    solicitanteNome: s.solicitanteNome,
    totalAnexos: s._count.anexos,
    totalNotas: s._count.notas,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Quadro de Atividades</h1>
          <p className="mt-1 text-sm text-slate-500">
            Arraste os cards entre as colunas para mudar o status. {cards.length}{' '}
            {cards.length === 1 ? 'atividade' : 'atividades'} no quadro.
          </p>
        </div>
        <div className="flex items-center gap-4">
          <Link href="/servicos" className="text-sm text-blue-600 hover:underline">
            ver como tabela
          </Link>
          <Link
            href="/servicos/novo"
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
          >
            Nova atividade
          </Link>
        </div>
      </div>

      <QuadroKanban cards={cards} />
    </div>
  );
}
