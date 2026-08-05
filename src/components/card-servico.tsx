'use client';

import Link from 'next/link';
import { CategoriaBadge, PrioridadeBadge } from '@/components/badges';
import { StatusQuickChange } from '@/components/status-quick-change';
import type { CategoriaServico, Prioridade, ServicoStatus } from '@/generated/prisma/enums';

export type CardServico = {
  id: string;
  titulo: string;
  status: ServicoStatus;
  prioridade: Prioridade;
  categoria: CategoriaServico;
  valorFmt: string;
  responsavelNome: string | null;
  empresaNome: string | null;
  solicitanteNome: string | null;
  totalAnexos: number;
  totalNotas: number;
};

// Conteúdo visual do card. Fica separado do wrapper arrastável para o
// DragOverlay poder renderizar exatamente o mesmo card enquanto arrasta.
export function CardServicoConteudo({ card }: { card: CardServico }) {
  const executor = card.responsavelNome ?? card.empresaNome;

  return (
    <div className="space-y-2 rounded-md border border-slate-200 bg-white p-3 text-sm shadow-sm">
      <div className="flex flex-wrap gap-1">
        <CategoriaBadge categoria={card.categoria} />
        <PrioridadeBadge prioridade={card.prioridade} />
      </div>

      <Link
        href={`/servicos/${card.id}`}
        // Arrastar pelo título tem de funcionar (é onde a mão vai), então o
        // pointerdown NÃO é interrompido aqui: o sensor do dnd-kit só ativa
        // depois de 6px de movimento, e um clique parado abre o card.
        // draggable=false desliga o drag nativo de link do navegador, que
        // brigaria com o do dnd-kit.
        draggable={false}
        className="block font-medium leading-snug hover:underline"
      >
        {card.titulo}
      </Link>

      {card.solicitanteNome && (
        <p className="truncate text-xs text-slate-500">de: {card.solicitanteNome}</p>
      )}
      {executor && <p className="truncate text-xs text-slate-500">👤 {executor}</p>}

      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
        <span>{card.valorFmt}</span>
        <span className="flex gap-2">
          {card.totalAnexos > 0 && <span title="anexos">📎 {card.totalAnexos}</span>}
          {card.totalNotas > 0 && <span title="notas">💬 {card.totalNotas}</span>}
        </span>
      </div>

      {/* Caminho alternativo ao arrastar: funciona com teclado e em telas
          pequenas onde arrastar é ruim. O <select> precisa do pointerdown para
          si — abrir a lista e começar um arraste são gestos incompatíveis. */}
      <div onPointerDown={(e) => e.stopPropagation()}>
        <StatusQuickChange id={card.id} status={card.status} />
      </div>
    </div>
  );
}
