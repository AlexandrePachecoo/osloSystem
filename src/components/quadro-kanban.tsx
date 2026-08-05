'use client';

import { useMemo, useState, useTransition } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { CardServicoConteudo, type CardServico } from '@/components/card-servico';
import { moverCardServico, reordenarColunaServicos } from '@/actions/servicos';
import { podeTransicionar } from '@/domain/servico-status';
import { STATUS_LABEL, STATUS_ORDEM } from '@/lib/format';
import type { ServicoStatus } from '@/generated/prisma/enums';

// Rótulo do gatilho de automação da coluna. Só a Triagem tem automação de
// verdade (o chamado que chega do WhatsApp gera lembrete para o síndico) —
// as outras colunas ficam sem rótulo para não prometer o que não acontece.
const GATILHO: Partial<Record<ServicoStatus, string>> = {
  triagem: 'Notifica síndico',
};

// Cor da barra no topo de cada coluna — mesma paleta dos StatusBadge.
const COLUNA_COR: Record<ServicoStatus, string> = {
  triagem: 'bg-rose-400',
  orcamento: 'bg-amber-400',
  aprovado: 'bg-blue-400',
  em_andamento: 'bg-violet-400',
  feito: 'bg-emerald-400',
  rejeitado: 'bg-slate-400',
};

type Colunas = Record<ServicoStatus, CardServico[]>;

function agrupar(cards: CardServico[]): Colunas {
  const colunas = Object.fromEntries(STATUS_ORDEM.map((s) => [s, [] as CardServico[]])) as Colunas;
  for (const card of cards) colunas[card.status].push(card);
  return colunas;
}

export function QuadroKanban({ cards }: { cards: CardServico[] }) {
  // Estado local espelha o servidor para o movimento aparecer na hora; em erro
  // volta para o que o servidor mandou (`cards` é a fonte da verdade).
  const [colunas, setColunas] = useState<Colunas>(() => agrupar(cards));
  const [arrastando, setArrastando] = useState<CardServico | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [, iniciarTransicao] = useTransition();

  // Quando o servidor manda dados novos (revalidatePath após qualquer mutação,
  // aqui ou noutra aba), o espelho local é refeito — senão o quadro congelaria
  // no primeiro render. Padrão "ajustar estado quando a prop muda" do React.
  const assinatura = JSON.stringify(cards);
  const [assinaturaAnterior, setAssinaturaAnterior] = useState(assinatura);
  if (assinatura !== assinaturaAnterior) {
    setAssinaturaAnterior(assinatura);
    setColunas(agrupar(cards));
  }

  const sensors = useSensors(
    // Distância mínima para não capturar cliques no título/select do card.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const porId = useMemo(() => {
    const mapa = new Map<string, CardServico>();
    for (const lista of Object.values(colunas)) {
      for (const card of lista) mapa.set(card.id, card);
    }
    return mapa;
  }, [colunas]);

  // O drop pode cair sobre outro card (id de serviço) ou sobre a área vazia da
  // coluna (id = o próprio status).
  function colunaDoDrop(overId: string): ServicoStatus | null {
    if ((STATUS_ORDEM as readonly string[]).includes(overId)) return overId as ServicoStatus;
    return porId.get(overId)?.status ?? null;
  }

  function handleDragStart(event: DragStartEvent) {
    setErro(null);
    setArrastando(porId.get(String(event.active.id)) ?? null);
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    setArrastando(null);
    if (!over) return;

    const card = porId.get(String(active.id));
    if (!card) return;

    const destino = colunaDoDrop(String(over.id));
    if (!destino) return;

    const origem = card.status;
    if (destino !== origem && !podeTransicionar(origem, destino)) {
      setErro(
        `Não dá para mover de "${STATUS_LABEL[origem]}" para "${STATUS_LABEL[destino]}".`,
      );
      return;
    }

    // Posição de inserção: antes do card sob o cursor, ou no fim quando o drop
    // foi na área vazia da coluna.
    const listaDestino = colunas[destino].filter((c) => c.id !== card.id);
    const alvoIndice = listaDestino.findIndex((c) => c.id === String(over.id));
    const indice = alvoIndice === -1 ? listaDestino.length : alvoIndice;
    listaDestino.splice(indice, 0, { ...card, status: destino });

    const anterior = colunas;
    const proximas: Colunas = {
      ...colunas,
      [destino]: listaDestino,
      ...(destino === origem
        ? {}
        : { [origem]: colunas[origem].filter((c) => c.id !== card.id) }),
    };

    // Nada mudou (mesmo lugar): não chama o servidor.
    if (
      destino === origem &&
      anterior[origem].map((c) => c.id).join() === listaDestino.map((c) => c.id).join()
    ) {
      return;
    }

    setColunas(proximas);

    const ordemIds = listaDestino.map((c) => c.id);
    iniciarTransicao(async () => {
      const resultado =
        destino === origem
          ? await reordenarColunaServicos({ status: destino, ordemIds })
          : await moverCardServico({ id: card.id, paraStatus: destino, ordemIds });
      if (resultado.error) {
        setErro(resultado.error);
        setColunas(anterior);
      }
    });
  }

  return (
    <div className="space-y-3">
      {erro && (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {erro}
        </p>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setArrastando(null)}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {STATUS_ORDEM.map((status) => (
            <Coluna
              key={status}
              status={status}
              cards={colunas[status]}
              origemArrastando={arrastando?.status ?? null}
            />
          ))}
        </div>

        <DragOverlay>
          {arrastando && (
            <div className="rotate-1 opacity-95">
              <CardServicoConteudo card={arrastando} />
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

function Coluna({
  status,
  cards,
  origemArrastando,
}: {
  status: ServicoStatus;
  cards: CardServico[];
  origemArrastando: ServicoStatus | null;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  // Enquanto arrasta, destaca as colunas que aceitam o card e esmaece as que
  // a máquina de estados não permite.
  const aceita =
    origemArrastando === null ||
    origemArrastando === status ||
    podeTransicionar(origemArrastando, status);

  return (
    <div
      ref={setNodeRef}
      className={`flex min-h-40 flex-col rounded-lg border p-2 transition-colors ${
        isOver && aceita
          ? 'border-slate-400 bg-slate-200/70'
          : 'border-slate-200 bg-slate-100/60'
      } ${aceita ? '' : 'opacity-40'} ${status === 'rejeitado' ? 'bg-slate-100/40' : ''}`}
    >
      <div className="mb-2 space-y-1 px-1">
        <div className={`h-1 w-full rounded-full ${COLUNA_COR[status]}`} />
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            {STATUS_LABEL[status]}
          </span>
          <span className="text-xs text-slate-400">{cards.length}</span>
        </div>
        {GATILHO[status] && (
          <span className="block text-[11px] text-slate-400">⚡ {GATILHO[status]}</span>
        )}
      </div>

      <SortableContext
        items={cards.map((c) => c.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="flex-1 space-y-2">
          {cards.map((card) => (
            <CardArrastavel key={card.id} card={card} />
          ))}
          {cards.length === 0 && (
            <p className="px-1 py-4 text-center text-xs text-slate-400">
              Arraste um card para cá
            </p>
          )}
        </div>
      </SortableContext>
    </div>
  );
}

function CardArrastavel({ card }: { card: CardServico }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
  });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      // O card inteiro é a alça de arraste; título e select param a propagação
      // do pointerdown para continuarem clicáveis (ver card-servico.tsx).
      {...attributes}
      {...listeners}
      className={`cursor-grab touch-none active:cursor-grabbing ${
        isDragging ? 'opacity-40' : ''
      }`}
    >
      <CardServicoConteudo card={card} />
    </div>
  );
}
