import { prisma } from '@/lib/prisma';
import { QuadroKanban } from '@/components/quadro-kanban';
import type { CardServico } from '@/components/card-servico';
import { diasDesde, formatarMoeda } from '@/lib/format';

export const dynamic = 'force-dynamic';

// Quadro de Atividades — a visão principal dos serviços, em listas por status
// com cartões arrastáveis. Fica fora do grupo `(padrao)` para ocupar a janela
// inteira; a tabela filtrável continua em /servicos.
export default async function QuadroPage() {
  const servicos = await prisma.servico.findMany({
    orderBy: [{ ordem: 'asc' }, { updatedAt: 'desc' }],
    include: {
      empresa: { select: { nome: true } },
      responsavel: { select: { nome: true } },
      _count: {
        select: {
          anexos: true,
          notas: true,
          orcamentos: true,
          // Só o lembrete em aberto interessa: é ele que vira o ⏰ no cartão.
          lembretes: { where: { resolvido: false } },
        },
      },
    },
  });

  // Decimal do Prisma não atravessa a fronteira servidor→cliente, então o valor
  // vai formatado (para exibir) e como número (para somar no topo da lista).
  // "Dias parado" também é calculado aqui: no cliente, o relógio do navegador
  // causaria diferença entre o HTML do servidor e a hidratação.
  const cards: CardServico[] = servicos.map((s) => ({
    id: s.id,
    titulo: s.titulo,
    status: s.status,
    prioridade: s.prioridade,
    categoria: s.categoria,
    valorFmt: formatarMoeda(s.valorOrcamento),
    valor: s.valorOrcamento ? Number(s.valorOrcamento) : 0,
    responsavelNome: s.responsavel?.nome ?? null,
    empresaNome: s.empresa?.nome ?? s.empresaNome,
    solicitanteNome: s.solicitanteNome,
    totalAnexos: s._count.anexos,
    totalNotas: s._count.notas,
    totalOrcamentos: s._count.orcamentos,
    diasParado: diasDesde(s.statusChangedAt),
    temLembrete: s._count.lembretes > 0,
  }));

  return <QuadroKanban cards={cards} />;
}
