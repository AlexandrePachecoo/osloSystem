import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { EstoqueRapido } from '@/components/estoque-rapido';

export const dynamic = 'force-dynamic';

// Módulo "Recursos": hub dos cadastros de apoio (estoque, equipe, fornecedores),
// que antes ocupavam três abas do topo. O estoque rápido — busca e movimentação
// sem sair da página — vive aqui.
export default async function RecursosPage() {
  const [itens, funcionariosAtivos, totalFuncionarios, empresas] = await Promise.all([
    prisma.itemEstoque.findMany({
      select: {
        id: true,
        nome: true,
        quantidade: true,
        quantidadeMinima: true,
        unidade: true,
      },
      orderBy: { nome: 'asc' },
    }),
    prisma.funcionario.count({ where: { status: 'ativo' } }),
    prisma.funcionario.count(),
    prisma.empresa.count(),
  ]);

  const abaixoMinimo = itens.filter((i) => i.quantidade < i.quantidadeMinima).length;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Recursos</h1>
        <p className="mt-1 text-sm text-slate-500">
          Estoque, equipe e fornecedores do condomínio.
        </p>
      </div>

      <section className="grid gap-3 sm:grid-cols-3">
        <CardRecurso
          href="/estoque"
          titulo="Estoque"
          numero={itens.length}
          descricao={itens.length === 1 ? 'item cadastrado' : 'itens cadastrados'}
          alerta={
            abaixoMinimo > 0
              ? `${abaixoMinimo} ${abaixoMinimo === 1 ? 'item abaixo do mínimo' : 'itens abaixo do mínimo'}`
              : null
          }
        />
        <CardRecurso
          href="/funcionarios"
          titulo="Equipe"
          numero={funcionariosAtivos}
          descricao={`${funcionariosAtivos === 1 ? 'ativo' : 'ativos'} de ${totalFuncionarios}`}
        />
        <CardRecurso
          href="/empresas"
          titulo="Fornecedores"
          numero={empresas}
          descricao={empresas === 1 ? 'empresa cadastrada' : 'empresas cadastradas'}
        />
      </section>

      <EstoqueRapido itens={itens} />
    </div>
  );
}

function CardRecurso({
  href,
  titulo,
  numero,
  descricao,
  alerta,
}: {
  href: string;
  titulo: string;
  numero: number;
  descricao: string;
  alerta?: string | null;
}) {
  return (
    <Link
      href={href}
      className="block rounded-lg border border-slate-200 bg-white p-4 hover:border-slate-300"
    >
      <div className="text-sm font-medium text-slate-600">{titulo}</div>
      <div className="mt-1 text-2xl font-semibold">{numero}</div>
      <div className="text-sm text-slate-500">{descricao}</div>
      {alerta && <div className="mt-2 text-xs font-medium text-red-700">⚠ {alerta}</div>}
    </Link>
  );
}
