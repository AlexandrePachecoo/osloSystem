import type { CategoriaServico, Prioridade, ServicoStatus } from '@/generated/prisma/enums';
import { CATEGORIA_LABEL, PRIORIDADE_LABEL, STATUS_LABEL } from '@/lib/format';

// As três paletas são exportadas porque o card do quadro reaproveita as mesmas
// cores em outro formato (etiqueta retangular estilo Trello, em vez de pílula).
export const STATUS_CORES: Record<ServicoStatus, string> = {
  triagem: 'bg-rose-100 text-rose-800',
  orcamento: 'bg-amber-100 text-amber-800',
  aprovado: 'bg-blue-100 text-blue-800',
  em_andamento: 'bg-violet-100 text-violet-800',
  feito: 'bg-emerald-100 text-emerald-800',
  rejeitado: 'bg-slate-200 text-slate-600',
};

export const PRIORIDADE_CORES: Record<Prioridade, string> = {
  baixa: 'bg-slate-100 text-slate-600',
  media: 'bg-sky-100 text-sky-800',
  alta: 'bg-orange-100 text-orange-800',
  urgente: 'bg-red-100 text-red-800',
};

// Tag de categoria do card — o "identificação rápida por cor" do quadro.
export const CATEGORIA_CORES: Record<CategoriaServico, string> = {
  urgencia: 'bg-red-100 text-red-800',
  manutencao: 'bg-indigo-100 text-indigo-800',
  limpeza: 'bg-teal-100 text-teal-800',
  documentacao: 'bg-yellow-100 text-yellow-800',
  outros: 'bg-slate-100 text-slate-600',
};

export function StatusBadge({ status }: { status: ServicoStatus }) {
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_CORES[status]}`}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

export function PrioridadeBadge({ prioridade }: { prioridade: Prioridade }) {
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${PRIORIDADE_CORES[prioridade]}`}
    >
      {PRIORIDADE_LABEL[prioridade]}
    </span>
  );
}

export function CategoriaBadge({ categoria }: { categoria: CategoriaServico }) {
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${CATEGORIA_CORES[categoria]}`}
    >
      {CATEGORIA_LABEL[categoria]}
    </span>
  );
}
