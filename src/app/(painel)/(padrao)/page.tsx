import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { env } from '@/lib/env';
import { formatarData } from '@/lib/format';
import { AssistenteChat } from '@/components/assistente-chat';
import { adiarLembrete, resolverLembrete } from '@/actions/lembretes';
import { corSolida } from '@/lib/cores';

export const dynamic = 'force-dynamic';
// O assistente pode encadear várias chamadas à OpenAI numa mensagem.
export const maxDuration = 60;

// Painel = KPIs rápidos + assistente + lembretes ativos. Estoque rápido foi
// para "Recursos" e o contexto da IA para "Comunicação & IA", liberando o
// espaço vertical que o PDF pedia.
export default async function DashboardPage() {
  const [colunas, lembretes, estoqueAbaixoMinimo] = await Promise.all([
    // Um KPI por lista do quadro, na ordem em que elas aparecem lá.
    prisma.colunaQuadro.findMany({
      orderBy: [{ ordem: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, nome: true, cor: true, _count: { select: { servicos: true } } },
    }),
    prisma.lembrete.findMany({
      // Adiados (adiadoAte no futuro) e agendados para o futuro (agendadoPara)
      // somem até a data chegar.
      where: {
        resolvido: false,
        AND: [
          { OR: [{ adiadoAte: null }, { adiadoAte: { lte: new Date() } }] },
          { OR: [{ agendadoPara: null }, { agendadoPara: { lte: new Date() } }] },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: 5,
      include: { servico: { select: { id: true, titulo: true } } },
    }),
    // Comparar duas colunas exige raw no Prisma; contar em memória é barato
    // (o estoque de um condomínio tem dezenas de itens) e mantém o código simples.
    prisma.itemEstoque
      .findMany({ select: { quantidade: true, quantidadeMinima: true } })
      .then((itens) => itens.filter((i) => i.quantidade < i.quantidadeMinima).length),
  ]);

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold">Painel</h1>

      {estoqueAbaixoMinimo > 0 && (
        <Link
          href="/recursos"
          className="block rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 hover:border-red-300"
        >
          {estoqueAbaixoMinimo === 1
            ? '1 item de estoque está abaixo do mínimo.'
            : `${estoqueAbaixoMinimo} itens de estoque estão abaixo do mínimo.`}{' '}
          Ver recursos →
        </Link>
      )}

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {colunas.map((coluna) => (
          <Link
            key={coluna.id}
            href={`/servicos?coluna=${coluna.id}`}
            className="rounded-lg border border-slate-200 bg-white p-4 hover:border-slate-300"
          >
            <div className="text-2xl font-semibold">{coluna._count.servicos}</div>
            <div className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
              <span className={`h-2 w-2 shrink-0 rounded-full ${corSolida(coluna.cor)}`} />
              <span className="truncate">{coluna.nome}</span>
            </div>
          </Link>
        ))}
      </section>

      <AssistenteChat disponivel={Boolean(env.OPENAI_API_KEY)} />

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-medium">Lembretes ativos</h2>
          <Link href="/lembretes" className="text-sm text-blue-600 hover:underline">
            ver todos
          </Link>
        </div>
        {lembretes.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhum lembrete ativo.</p>
        ) : (
          <ul className="space-y-2">
            {lembretes.map((l) => (
              <li
                key={l.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm"
              >
                <div className="min-w-0">
                  {l.servico ? (
                    <Link href={`/servicos/${l.servico.id}`} className="hover:underline">
                      {l.mensagem}
                    </Link>
                  ) : (
                    <span>{l.mensagem}</span>
                  )}
                  <span className="ml-2 text-xs text-slate-500">{formatarData(l.createdAt)}</span>
                </div>
                <div className="flex shrink-0 gap-2">
                  <form action={adiarLembrete}>
                    <input type="hidden" name="id" value={l.id} />
                    <button
                      type="submit"
                      className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-50"
                    >
                      Adiar
                    </button>
                  </form>
                  <form action={resolverLembrete}>
                    <input type="hidden" name="id" value={l.id} />
                    <button
                      type="submit"
                      className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
                    >
                      Feito
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
