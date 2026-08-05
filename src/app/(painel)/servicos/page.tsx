import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { CategoriaBadge, PrioridadeBadge } from '@/components/badges';
import { StatusQuickChange } from '@/components/status-quick-change';
import { STATUS_LABEL, STATUS_ORDEM, formatarData, formatarMoeda } from '@/lib/format';
import { servicoStatusSchema } from '@/schemas/servico';
import type { CategoriaServico, ServicoStatus } from '@/generated/prisma/enums';

export const dynamic = 'force-dynamic';

type Search = { status?: string };

// Tabela filtrável das atividades — a visão "lista" do quadro (/quadro), útil
// para varrer tudo de uma vez e para os atalhos de KPI do painel.
export default async function ServicosPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const params = await searchParams;
  const statusParse = servicoStatusSchema.safeParse(params.status);
  const filtro: ServicoStatus | undefined = statusParse.success ? statusParse.data : undefined;

  const servicos = await prisma.servico.findMany({
    where: filtro ? { status: filtro } : undefined,
    include: {
      empresa: { select: { nome: true } },
      responsavel: { select: { nome: true } },
    },
    orderBy: { updatedAt: 'desc' },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Atividades (tabela)</h1>
          <p className="mt-1 text-sm text-slate-500">
            Visão em lista do Quadro de Atividades.
          </p>
        </div>
        <div className="flex items-center gap-4">
          <Link href="/quadro" className="text-sm text-blue-600 hover:underline">
            ← voltar ao quadro
          </Link>
          <Link
            href="/servicos/novo"
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
          >
            Nova atividade
          </Link>
        </div>
      </div>

      <nav className="flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-white p-1 text-sm">
        <FiltroTab href="/servicos" ativo={!filtro} label="Todos" />
        {STATUS_ORDEM.map((s) => (
          <FiltroTab
            key={s}
            href={`/servicos?status=${s}`}
            ativo={filtro === s}
            label={STATUS_LABEL[s]}
          />
        ))}
      </nav>

      <Tabela servicos={servicos} />
    </div>
  );
}

function FiltroTab({ href, ativo, label }: { href: string; ativo: boolean; label: string }) {
  return (
    <Link
      href={href}
      className={`rounded-md px-3 py-1.5 ${
        ativo ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
      }`}
    >
      {label}
    </Link>
  );
}

type ServicoLinha = {
  id: string;
  titulo: string;
  status: ServicoStatus;
  prioridade: 'baixa' | 'media' | 'alta' | 'urgente';
  categoria: CategoriaServico;
  valorOrcamento: unknown;
  updatedAt: Date;
  empresa: { nome: string } | null;
  empresaNome: string | null;
  responsavel: { nome: string } | null;
};

function Tabela({ servicos }: { servicos: ServicoLinha[] }) {
  if (servicos.length === 0) {
    return <p className="text-sm text-slate-500">Nenhuma atividade encontrada.</p>;
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-4 py-3">Título</th>
            <th className="px-4 py-3">Categoria</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3">Prioridade</th>
            <th className="px-4 py-3">Responsável</th>
            <th className="px-4 py-3">Empresa</th>
            <th className="px-4 py-3">Orçamento</th>
            <th className="px-4 py-3">Atualizado</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {servicos.map((s) => (
            <tr key={s.id} className="hover:bg-slate-50">
              <td className="px-4 py-3">
                <Link href={`/servicos/${s.id}`} className="font-medium hover:underline">
                  {s.titulo}
                </Link>
              </td>
              <td className="px-4 py-3">
                <CategoriaBadge categoria={s.categoria} />
              </td>
              <td className="px-4 py-3">
                <StatusQuickChange id={s.id} status={s.status} />
              </td>
              <td className="px-4 py-3">
                <PrioridadeBadge prioridade={s.prioridade} />
              </td>
              <td className="px-4 py-3 text-slate-600">{s.responsavel?.nome ?? '—'}</td>
              <td className="px-4 py-3 text-slate-600">
                {s.empresa?.nome ?? (s.empresaNome ? `${s.empresaNome} (sem cadastro)` : '—')}
              </td>
              <td className="px-4 py-3 text-slate-600">{formatarMoeda(s.valorOrcamento)}</td>
              <td className="px-4 py-3 text-slate-500">{formatarData(s.updatedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
