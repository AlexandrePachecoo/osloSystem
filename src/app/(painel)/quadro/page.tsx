import { prisma } from '@/lib/prisma';
import { QuadroKanban } from '@/components/quadro-kanban';
import { estaEncerrado } from '@/domain/coluna';
import { diasDesde, formatarMoeda } from '@/lib/format';
import { storageConfigurado } from '@/lib/storage';
import type {
  CardServico,
  ColunaResumo,
  EtiquetaResumo,
  OpcoesCartao,
} from '@/components/quadro-tipos';

export const dynamic = 'force-dynamic';

// Quadro de Atividades — a visão principal dos serviços, em listas criadas pelo
// próprio usuário. Fica fora do grupo `(padrao)` para ocupar a janela inteira;
// a tabela filtrável continua em /servicos.
export default async function QuadroPage() {
  const [colunas, etiquetas, servicos, funcionarios, empresas] = await Promise.all([
    prisma.colunaQuadro.findMany({ orderBy: [{ ordem: 'asc' }, { createdAt: 'asc' }] }),
    prisma.etiqueta.findMany({ orderBy: [{ ordem: 'asc' }, { createdAt: 'asc' }] }),
    prisma.servico.findMany({
      orderBy: [{ ordem: 'asc' }, { updatedAt: 'desc' }],
      include: {
        coluna: { select: { papel: true } },
        etiquetas: {
          select: { id: true, nome: true, cor: true },
          orderBy: { ordem: 'asc' },
        },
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
    }),
    // Opções dos selects do modal do cartão — carregadas uma vez, com o quadro.
    prisma.funcionario.findMany({
      where: { status: 'ativo' },
      select: { id: true, nome: true, funcao: true },
      orderBy: { nome: 'asc' },
    }),
    prisma.empresa.findMany({ select: { id: true, nome: true }, orderBy: { nome: 'asc' } }),
  ]);

  const colunasResumo: ColunaResumo[] = colunas.map((c) => ({
    id: c.id,
    nome: c.nome,
    cor: c.cor,
    papel: c.papel,
  }));

  const etiquetasResumo: EtiquetaResumo[] = etiquetas.map((e) => ({
    id: e.id,
    nome: e.nome,
    cor: e.cor,
  }));

  // Decimal do Prisma não atravessa a fronteira servidor→cliente, então o valor
  // vai formatado (para exibir) e como número (para somar no topo da lista).
  // "Dias parado" também é calculado aqui: no cliente, o relógio do navegador
  // causaria diferença entre o HTML do servidor e a hidratação.
  const cards: CardServico[] = servicos.map((s) => ({
    id: s.id,
    titulo: s.titulo,
    colunaId: s.colunaId,
    prioridade: s.prioridade,
    etiquetas: s.etiquetas,
    valorFmt: formatarMoeda(s.valorOrcamento),
    valor: s.valorOrcamento ? Number(s.valorOrcamento) : 0,
    responsavelNome: s.responsavel?.nome ?? null,
    empresaNome: s.empresa?.nome ?? s.empresaNome,
    solicitanteNome: s.solicitanteNome,
    totalAnexos: s._count.anexos,
    totalNotas: s._count.notas,
    totalOrcamentos: s._count.orcamentos,
    diasParado: diasDesde(s.movidoEm),
    temLembrete: s._count.lembretes > 0,
    encerrado: estaEncerrado(s.coluna.papel),
  }));

  const opcoes: OpcoesCartao = {
    funcionarios,
    empresas,
    storageDisponivel: storageConfigurado(),
  };

  return (
    <QuadroKanban
      cards={cards}
      colunas={colunasResumo}
      etiquetas={etiquetasResumo}
      opcoes={opcoes}
    />
  );
}
