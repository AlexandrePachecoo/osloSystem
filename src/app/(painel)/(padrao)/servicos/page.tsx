import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { EtiquetaBadge, PrioridadeBadge } from '@/components/badges';
import { ColunaQuickChange } from '@/components/coluna-quick-change';
import { formatarData, formatarMoeda } from '@/lib/format';
import type { Prioridade } from '@/generated/prisma/enums';

export const dynamic = 'force-dynamic';

type Search = { coluna?: string };

// Tabela filtrável das atividades — a visão "lista" do quadro (/quadro), útil
// para varrer tudo de uma vez e para os atalhos de KPI do painel. O filtro é
// por lista do quadro, que agora é criada pelo usuário.
export default async function ServicosPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const params = await searchParams;

  const colunas = await prisma.colunaQuadro.findMany({
    orderBy: [{ ordem: 'asc' }, { createdAt: 'asc' }],
    select: { id: true, nome: true, cor: true },
  });

  // Id de lista que não existe mais (link antigo, lista apagada) cai em "todos"
  // em vez de mostrar tabela vazia.
  const filtro = colunas.some((c) => c.id === params.coluna) ? params.coluna : undefined;

  const servicos = await prisma.servico.findMany({
    where: filtro ? { colunaId: filtro } : undefined,
    include: {
      coluna: { select: { id: true, nome: true, cor: true } },
      etiquetas: { select: { id: true, nome: true, cor: true }, orderBy: { ordem: 'asc' } },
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
        {colunas.map((c) => (
          <FiltroTab
            key={c.id}
            href={`/servicos?coluna=${c.id}`}
            ativo={filtro === c.id}
            label={c.nome}
          />
        ))}
      </nav>

      <Tabela servicos={servicos} colunas={colunas} />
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
  colunaId: string;
  prioridade: Prioridade;
  etiquetas: { id: string; nome: string; cor: string }[];
  valorOrcamento: unknown;
  updatedAt: Date;
  empresa: { nome: string } | null;
  empresaNome: string | null;
  responsavel: { nome: string } | null;
};

function Tabela({
  servicos,
  colunas,
}: {
  servicos: ServicoLinha[];
  colunas: { id: string; nome: string; cor: string }[];
}) {
  if (servicos.length === 0) {
    return <p className="text-sm text-slate-500">Nenhuma atividade encontrada.</p>;
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-4 py-3">Título</th>
            <th className="px-4 py-3">Etiquetas</th>
            <th className="px-4 py-3">Lista</th>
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
                <span className="flex flex-wrap gap-1">
                  {s.etiquetas.map((e) => (
                    <EtiquetaBadge key={e.id} etiqueta={e} />
                  ))}
                  {s.etiquetas.length === 0 && <span className="text-slate-400">—</span>}
                </span>
              </td>
              <td className="px-4 py-3">
                <ColunaQuickChange id={s.id} colunaId={s.colunaId} colunas={colunas} />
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
