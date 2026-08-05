import type { Prioridade } from '@/generated/prisma/enums';
import { PRIORIDADE_LABEL } from '@/lib/format';
import { corEtiqueta, corSolida } from '@/lib/cores';

// Prioridade continua sendo um enum do sistema, então a paleta dela é fixa.
export const PRIORIDADE_CORES: Record<Prioridade, string> = {
  baixa: 'bg-slate-100 text-slate-600',
  media: 'bg-sky-100 text-sky-800',
  alta: 'bg-orange-100 text-orange-800',
  urgente: 'bg-red-100 text-red-800',
};

export function PrioridadeBadge({ prioridade }: { prioridade: Prioridade }) {
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${PRIORIDADE_CORES[prioridade]}`}
    >
      {PRIORIDADE_LABEL[prioridade]}
    </span>
  );
}

// Etiqueta do cartão — nome e cor vêm do banco (o usuário que criou).
export function EtiquetaBadge({
  etiqueta,
  formato = 'pilula',
}: {
  etiqueta: { nome: string; cor: string };
  // No cartão do quadro a etiqueta é retangular (estilo Trello); nas listagens
  // segue o formato de pílula das demais.
  formato?: 'pilula' | 'retangulo';
}) {
  const base =
    formato === 'retangulo'
      ? 'rounded px-1.5 py-0.5 text-[11px]'
      : 'rounded-full px-2.5 py-0.5 text-xs';
  return (
    <span className={`inline-block font-medium ${base} ${corEtiqueta(etiqueta.cor)}`}>
      {etiqueta.nome}
    </span>
  );
}

// Lista em que o cartão está, com a bolinha da cor dela.
export function ColunaBadge({ coluna }: { coluna: { nome: string; cor: string } }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
      <span className={`h-2 w-2 rounded-full ${corSolida(coluna.cor)}`} />
      {coluna.nome}
    </span>
  );
}
