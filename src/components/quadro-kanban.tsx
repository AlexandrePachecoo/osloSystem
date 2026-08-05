'use client';

import Link from 'next/link';
import { useMemo, useRef, useState, useTransition } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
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
import {
  CardServicoConteudo,
  DIAS_ATENCAO,
  type CardServico,
} from '@/components/card-servico';
import {
  criarCardRapido,
  moverCardServico,
  reordenarColunaServicos,
} from '@/actions/servicos';
import { podeTransicionar } from '@/domain/servico-status';
import {
  CATEGORIA_LABEL,
  CATEGORIA_ORDEM,
  PRIORIDADE_LABEL,
  PRIORIDADE_ORDEM,
  STATUS_LABEL,
  STATUS_ORDEM,
  formatarMoedaCurta,
} from '@/lib/format';
import type {
  CategoriaServico,
  Prioridade,
  ServicoStatus,
} from '@/generated/prisma/enums';

// Rótulo do gatilho de automação da coluna. Só a Triagem tem automação de
// verdade (o chamado que chega do WhatsApp gera lembrete para o síndico) —
// as outras colunas ficam sem rótulo para não prometer o que não acontece.
const GATILHO: Partial<Record<ServicoStatus, string>> = {
  triagem: 'Chamados do WhatsApp entram aqui',
};

// Cor da faixa no topo de cada lista — mesma paleta dos StatusBadge.
const COLUNA_COR: Record<ServicoStatus, string> = {
  triagem: 'bg-rose-400',
  orcamento: 'bg-amber-400',
  aprovado: 'bg-blue-400',
  em_andamento: 'bg-violet-400',
  feito: 'bg-emerald-400',
  rejeitado: 'bg-slate-400',
};

type Colunas = Record<ServicoStatus, CardServico[]>;

type Filtros = {
  texto: string;
  categorias: CategoriaServico[];
  prioridades: Prioridade[];
  soParados: boolean;
};

const SEM_FILTRO: Filtros = {
  texto: '',
  categorias: [],
  prioridades: [],
  soParados: false,
};

function agrupar(cards: CardServico[]): Colunas {
  const colunas = Object.fromEntries(STATUS_ORDEM.map((s) => [s, [] as CardServico[]])) as Colunas;
  for (const card of cards) colunas[card.status].push(card);
  return colunas;
}

function combina(card: CardServico, f: Filtros): boolean {
  if (f.categorias.length > 0 && !f.categorias.includes(card.categoria)) return false;
  if (f.prioridades.length > 0 && !f.prioridades.includes(card.prioridade)) return false;
  if (f.soParados && card.diasParado < DIAS_ATENCAO) return false;

  const busca = f.texto.trim().toLowerCase();
  if (!busca) return true;
  return [card.titulo, card.solicitanteNome, card.responsavelNome, card.empresaNome].some(
    (campo) => campo?.toLowerCase().includes(busca),
  );
}

function filtrosAtivos(f: Filtros): number {
  return (
    (f.texto.trim() ? 1 : 0) +
    f.categorias.length +
    f.prioridades.length +
    (f.soParados ? 1 : 0)
  );
}

export function QuadroKanban({ cards }: { cards: CardServico[] }) {
  // Estado local espelha o servidor para o movimento aparecer na hora; em erro
  // volta para o que o servidor mandou (`cards` é a fonte da verdade).
  const [colunas, setColunas] = useState<Colunas>(() => agrupar(cards));
  const [arrastando, setArrastando] = useState<CardServico | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [filtros, setFiltros] = useState<Filtros>(SEM_FILTRO);
  const [recolhidas, setRecolhidas] = useState<ServicoStatus[]>([]);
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
    // Distância mínima para não capturar cliques no título/menu do card.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    // No toque, o arraste só começa depois de segurar 200ms: senão o gesto de
    // rolar a coluna viraria arraste de card.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const porId = useMemo(() => {
    const mapa = new Map<string, CardServico>();
    for (const lista of Object.values(colunas)) {
      for (const card of lista) mapa.set(card.id, card);
    }
    return mapa;
  }, [colunas]);

  // Só o que passa no filtro é renderizado. `colunas` continua completo — é ele
  // que vai para o servidor na reordenação, senão um filtro ativo apagaria a
  // posição dos cards escondidos.
  const visiveis = useMemo(() => {
    const resultado = Object.fromEntries(
      STATUS_ORDEM.map((s) => [s, colunas[s].filter((c) => combina(c, filtros))]),
    ) as Colunas;
    return resultado;
  }, [colunas, filtros]);

  const totalVisivel = STATUS_ORDEM.reduce((soma, s) => soma + visiveis[s].length, 0);
  const ativos = filtrosAtivos(filtros);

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

    // Posição de inserção calculada na lista COMPLETA da coluna (não na
    // filtrada): o card sob o cursor está nas duas, e os escondidos mantêm a
    // posição relativa que tinham.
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

  function alternarColuna(status: ServicoStatus) {
    setRecolhidas((atuais) =>
      atuais.includes(status) ? atuais.filter((s) => s !== status) : [...atuais, status],
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-gradient-to-br from-slate-300 via-slate-200 to-sky-200">
      <BarraQuadro
        total={cards.length}
        visiveis={totalVisivel}
        filtros={filtros}
        aoMudarFiltros={setFiltros}
        ativos={ativos}
      />

      {erro && (
        <div className="px-4 pb-2">
          <p className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            <span>{erro}</span>
            <button
              type="button"
              onClick={() => setErro(null)}
              className="shrink-0 text-red-500 hover:text-red-800"
              aria-label="Fechar aviso"
            >
              ✕
            </button>
          </p>
        </div>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setArrastando(null)}
      >
        {/* A área das listas rola na horizontal, como um board de verdade;
            cada lista rola sozinha na vertical. */}
        <div className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden px-4 pb-4">
          <div className="flex h-full items-start gap-3">
            {STATUS_ORDEM.map((status) =>
              recolhidas.includes(status) ? (
                <ColunaRecolhida
                  key={status}
                  status={status}
                  quantidade={visiveis[status].length}
                  aoExpandir={() => alternarColuna(status)}
                />
              ) : (
                <Coluna
                  key={status}
                  status={status}
                  cards={visiveis[status]}
                  totalSemFiltro={colunas[status].length}
                  filtrando={ativos > 0}
                  origemArrastando={arrastando?.status ?? null}
                  aoRecolher={() => alternarColuna(status)}
                />
              ),
            )}
          </div>
        </div>

        <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.2,0,0,1)' }}>
          {arrastando && (
            <div className="w-[17rem] rotate-2 opacity-95 drop-shadow-xl">
              <CardServicoConteudo card={arrastando} sobreposicao />
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

// Cabeçalho do quadro: título, contadores, busca e filtros — o equivalente à
// barra do board no Trello.
function BarraQuadro({
  total,
  visiveis,
  filtros,
  aoMudarFiltros,
  ativos,
}: {
  total: number;
  visiveis: number;
  filtros: Filtros;
  aoMudarFiltros: (f: Filtros) => void;
  ativos: number;
}) {
  const [painelAberto, setPainelAberto] = useState(false);

  function alternar<T extends CategoriaServico | Prioridade>(
    lista: T[],
    valor: T,
  ): T[] {
    return lista.includes(valor) ? lista.filter((v) => v !== valor) : [...lista, valor];
  }

  return (
    <div className="border-b border-slate-200/80 bg-white/70 backdrop-blur">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-baseline gap-3">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Quadro de Atividades
          </h1>
          <span className="text-sm text-slate-500">
            {ativos > 0 ? `${visiveis} de ${total}` : `${total}`}{' '}
            {total === 1 ? 'cartão' : 'cartões'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-slate-400">
              ⌕
            </span>
            <input
              type="search"
              value={filtros.texto}
              onChange={(e) => aoMudarFiltros({ ...filtros, texto: e.target.value })}
              placeholder="Buscar no quadro…"
              aria-label="Buscar no quadro"
              className="w-64 rounded-lg border border-slate-300 bg-white py-1.5 pl-7 pr-3 text-sm placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <button
            type="button"
            onClick={() => setPainelAberto((v) => !v)}
            aria-expanded={painelAberto}
            className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
              ativos > 0
                ? 'border-blue-300 bg-blue-50 text-blue-700'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Filtros{ativos > 0 ? ` (${ativos})` : ''}
          </button>

          <Link
            href="/servicos"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
          >
            Tabela
          </Link>

          <Link
            href="/servicos/novo"
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-700"
          >
            Nova atividade
          </Link>
        </div>
      </div>

      {painelAberto && (
        <div className="space-y-3 border-t border-slate-200/80 px-4 py-3">
          <GrupoFiltro titulo="Categoria">
            {CATEGORIA_ORDEM.map((categoria) => (
              <ChipFiltro
                key={categoria}
                ativo={filtros.categorias.includes(categoria)}
                aoClicar={() =>
                  aoMudarFiltros({
                    ...filtros,
                    categorias: alternar(filtros.categorias, categoria),
                  })
                }
              >
                {CATEGORIA_LABEL[categoria]}
              </ChipFiltro>
            ))}
          </GrupoFiltro>

          <GrupoFiltro titulo="Prioridade">
            {PRIORIDADE_ORDEM.map((prioridade) => (
              <ChipFiltro
                key={prioridade}
                ativo={filtros.prioridades.includes(prioridade)}
                aoClicar={() =>
                  aoMudarFiltros({
                    ...filtros,
                    prioridades: alternar(filtros.prioridades, prioridade),
                  })
                }
              >
                {PRIORIDADE_LABEL[prioridade]}
              </ChipFiltro>
            ))}
          </GrupoFiltro>

          <div className="flex flex-wrap items-center gap-3">
            <ChipFiltro
              ativo={filtros.soParados}
              aoClicar={() => aoMudarFiltros({ ...filtros, soParados: !filtros.soParados })}
            >
              🕐 Parados há {DIAS_ATENCAO}+ dias
            </ChipFiltro>
            {ativos > 0 && (
              <button
                type="button"
                onClick={() => aoMudarFiltros(SEM_FILTRO)}
                className="text-sm text-blue-600 hover:underline"
              >
                limpar filtros
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function GrupoFiltro({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="w-20 shrink-0 text-xs font-semibold uppercase tracking-wide text-slate-400">
        {titulo}
      </span>
      {children}
    </div>
  );
}

function ChipFiltro({
  ativo,
  aoClicar,
  children,
}: {
  ativo: boolean;
  aoClicar: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={ativo}
      onClick={aoClicar}
      className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
        ativo
          ? 'border-blue-400 bg-blue-100 text-blue-800'
          : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
      }`}
    >
      {children}
    </button>
  );
}

function Coluna({
  status,
  cards,
  totalSemFiltro,
  filtrando,
  origemArrastando,
  aoRecolher,
}: {
  status: ServicoStatus;
  cards: CardServico[];
  totalSemFiltro: number;
  filtrando: boolean;
  origemArrastando: ServicoStatus | null;
  aoRecolher: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const [composerAberto, setComposerAberto] = useState(false);

  // Enquanto arrasta, destaca as listas que aceitam o card e esmaece as que
  // a máquina de estados não permite.
  const aceita =
    origemArrastando === null ||
    origemArrastando === status ||
    podeTransicionar(origemArrastando, status);

  const totalValor = cards.reduce((soma, c) => soma + c.valor, 0);

  return (
    <section
      ref={setNodeRef}
      aria-label={STATUS_LABEL[status]}
      className={`flex max-h-full w-[17rem] shrink-0 flex-col overflow-hidden rounded-xl border bg-slate-100 shadow-md transition-all ${
        isOver && aceita
          ? 'border-blue-400 ring-2 ring-blue-200'
          : 'border-slate-200'
      } ${aceita ? '' : 'opacity-40'}`}
    >
      <div className={`h-1 shrink-0 ${COLUNA_COR[status]}`} />

      <header className="shrink-0 space-y-1 px-3 pb-2 pt-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="truncate text-sm font-semibold text-slate-700">
            {STATUS_LABEL[status]}
          </h2>
          <div className="flex shrink-0 items-center gap-1">
            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600">
              {filtrando ? `${cards.length}/${totalSemFiltro}` : cards.length}
            </span>
            <button
              type="button"
              onClick={() => setComposerAberto(true)}
              aria-label={`Adicionar cartão em ${STATUS_LABEL[status]}`}
              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-200 hover:text-slate-700"
            >
              +
            </button>
            <button
              type="button"
              onClick={aoRecolher}
              aria-label={`Recolher lista ${STATUS_LABEL[status]}`}
              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-200 hover:text-slate-700"
            >
              «
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
          <span className="truncate">{GATILHO[status] ? `⚡ ${GATILHO[status]}` : ''}</span>
          {totalValor > 0 && (
            <span className="shrink-0 font-medium text-slate-500">
              {formatarMoedaCurta(totalValor)}
            </span>
          )}
        </div>
      </header>

      <SortableContext items={cards.map((c) => c.id)} strategy={verticalListSortingStrategy}>
        <div className="min-h-[3rem] flex-1 space-y-2 overflow-y-auto px-2 pb-1">
          {cards.map((card) => (
            <CardArrastavel key={card.id} card={card} />
          ))}
          {cards.length === 0 && (
            <p className="rounded-lg border border-dashed border-slate-300 px-2 py-6 text-center text-xs text-slate-400">
              {filtrando && totalSemFiltro > 0
                ? 'Nenhum cartão passa no filtro'
                : 'Solte um cartão aqui'}
            </p>
          )}
        </div>
      </SortableContext>

      <ComposerCard
        status={status}
        aberto={composerAberto}
        aoAbrir={() => setComposerAberto(true)}
        aoFechar={() => setComposerAberto(false)}
      />
    </section>
  );
}

// Lista recolhida — faixa estreita com o nome na vertical, como no Trello.
function ColunaRecolhida({
  status,
  quantidade,
  aoExpandir,
}: {
  status: ServicoStatus;
  quantidade: number;
  aoExpandir: () => void;
}) {
  return (
    <button
      type="button"
      onClick={aoExpandir}
      aria-label={`Expandir lista ${STATUS_LABEL[status]}`}
      className="flex h-full max-h-full w-11 shrink-0 flex-col items-center gap-2 overflow-hidden min-h-64 rounded-xl border border-slate-200 bg-slate-100 py-2 shadow-md transition hover:bg-white"
    >
      <span className={`h-1 w-6 shrink-0 rounded-full ${COLUNA_COR[status]}`} />
      <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
        {quantidade}
      </span>
      <span className="[writing-mode:vertical-rl] truncate text-xs font-semibold text-slate-600">
        {STATUS_LABEL[status]}
      </span>
    </button>
  );
}

// "Adicionar um cartão" no rodapé da lista. Cria o serviço já na coluna clicada
// e continua aberto para o próximo — igual ao composer do Trello.
function ComposerCard({
  status,
  aberto,
  aoAbrir,
  aoFechar,
}: {
  status: ServicoStatus;
  aberto: boolean;
  aoAbrir: () => void;
  aoFechar: () => void;
}) {
  const [titulo, setTitulo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciarTransicao] = useTransition();
  const campo = useRef<HTMLTextAreaElement>(null);

  function enviar() {
    if (!titulo.trim() || pendente) return;
    setErro(null);
    iniciarTransicao(async () => {
      const resultado = await criarCardRapido({ titulo, status });
      if (resultado.error) {
        setErro(resultado.error);
        return;
      }
      setTitulo('');
      campo.current?.focus();
    });
  }

  function fechar() {
    setTitulo('');
    setErro(null);
    aoFechar();
  }

  if (!aberto) {
    return (
      <div className="shrink-0 p-2 pt-1">
        <button
          type="button"
          onClick={aoAbrir}
          className="w-full rounded-lg px-2 py-1.5 text-left text-sm text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800"
        >
          + Adicionar um cartão
        </button>
      </div>
    );
  }

  return (
    <div className="shrink-0 space-y-2 p-2 pt-1">
      <textarea
        ref={campo}
        autoFocus
        rows={2}
        value={titulo}
        onChange={(e) => setTitulo(e.target.value)}
        onKeyDown={(e) => {
          // Enter cria o cartão; Shift+Enter quebra linha; Esc fecha.
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            enviar();
          }
          if (e.key === 'Escape') fechar();
        }}
        placeholder="Título do cartão…"
        aria-label={`Título do novo cartão em ${STATUS_LABEL[status]}`}
        className="w-full resize-none rounded-lg border border-slate-300 bg-white p-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
      />
      {erro && <p className="text-xs text-red-600">{erro}</p>}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={enviar}
          disabled={pendente || !titulo.trim()}
          className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {pendente ? 'Adicionando…' : 'Adicionar cartão'}
        </button>
        <button
          type="button"
          onClick={fechar}
          aria-label="Cancelar"
          className="rounded-lg px-2 py-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
        >
          ✕
        </button>
      </div>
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
      // O card inteiro é a alça de arraste; título e menu param a propagação
      // do pointerdown para continuarem clicáveis (ver card-servico.tsx).
      {...attributes}
      {...listeners}
      className={`cursor-grab touch-none rounded-xl active:cursor-grabbing ${
        isDragging ? 'opacity-40' : ''
      }`}
    >
      <CardServicoConteudo card={card} />
    </div>
  );
}
