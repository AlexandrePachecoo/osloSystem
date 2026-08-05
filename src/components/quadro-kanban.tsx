'use client';

import Link from 'next/link';
import { useMemo, useState, useTransition } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { CardModal } from '@/components/card-modal';
import { CardServicoConteudo } from '@/components/card-servico';
import { GerenciadorEtiquetas } from '@/components/quadro-etiquetas';
import { Coluna, ColunaRecolhida, NovaLista } from '@/components/quadro-lista';
import { moverCardServico, reordenarColunaServicos } from '@/actions/servicos';
import { corEtiqueta } from '@/lib/cores';
import { PRIORIDADE_LABEL, PRIORIDADE_ORDEM } from '@/lib/format';
import {
  DIAS_ATENCAO,
  type CardServico,
  type ColunaResumo,
  type EtiquetaResumo,
  type OpcoesCartao,
} from '@/components/quadro-tipos';
import type { Prioridade } from '@/generated/prisma/enums';

// Cartões agrupados por lista. A chave é o id da ColunaQuadro — as listas são
// criadas pelo usuário, então não há conjunto fixo de colunas.
type Colunas = Record<string, CardServico[]>;

type Filtros = {
  texto: string;
  etiquetas: string[];
  prioridades: Prioridade[];
  soParados: boolean;
};

const SEM_FILTRO: Filtros = {
  texto: '',
  etiquetas: [],
  prioridades: [],
  soParados: false,
};

function agrupar(cards: CardServico[], colunas: ColunaResumo[]): Colunas {
  const grupos = Object.fromEntries(colunas.map((c) => [c.id, [] as CardServico[]])) as Colunas;
  for (const card of cards) {
    // Cartão de lista apagada noutra aba: ignorado até o servidor recarregar.
    if (grupos[card.colunaId]) grupos[card.colunaId].push(card);
  }
  return grupos;
}

function combina(card: CardServico, f: Filtros): boolean {
  if (f.etiquetas.length > 0) {
    const ids = card.etiquetas.map((e) => e.id);
    if (!f.etiquetas.some((id) => ids.includes(id))) return false;
  }
  if (f.prioridades.length > 0 && !f.prioridades.includes(card.prioridade)) return false;
  if (f.soParados && (card.encerrado || card.diasParado < DIAS_ATENCAO)) return false;

  const busca = f.texto.trim().toLowerCase();
  if (!busca) return true;
  return [card.titulo, card.solicitanteNome, card.responsavelNome, card.empresaNome].some(
    (campo) => campo?.toLowerCase().includes(busca),
  );
}

function filtrosAtivos(f: Filtros): number {
  return (
    (f.texto.trim() ? 1 : 0) +
    f.etiquetas.length +
    f.prioridades.length +
    (f.soParados ? 1 : 0)
  );
}

export function QuadroKanban({
  cards,
  colunas,
  etiquetas,
  opcoes,
}: {
  cards: CardServico[];
  colunas: ColunaResumo[];
  etiquetas: EtiquetaResumo[];
  opcoes: OpcoesCartao;
}) {
  // Estado local espelha o servidor para o movimento aparecer na hora; em erro
  // volta para o que o servidor mandou (`cards` é a fonte da verdade).
  const [grupos, setGrupos] = useState<Colunas>(() => agrupar(cards, colunas));
  const [arrastando, setArrastando] = useState<CardServico | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [filtros, setFiltros] = useState<Filtros>(SEM_FILTRO);
  const [recolhidas, setRecolhidas] = useState<string[]>([]);
  const [cartaoAberto, setCartaoAberto] = useState<string | null>(null);
  const [, iniciarTransicao] = useTransition();

  // Quando o servidor manda dados novos (revalidatePath após qualquer mutação,
  // aqui ou noutra aba), o espelho local é refeito — senão o quadro congelaria
  // no primeiro render. Padrão "ajustar estado quando a prop muda" do React.
  // A mesma assinatura serve de `versao` para o modal recarregar o cartão.
  const assinatura = JSON.stringify([cards, colunas]);
  const [assinaturaAnterior, setAssinaturaAnterior] = useState(assinatura);
  if (assinatura !== assinaturaAnterior) {
    setAssinaturaAnterior(assinatura);
    setGrupos(agrupar(cards, colunas));
  }

  const sensors = useSensors(
    // Distância mínima para não capturar cliques no título/menu do card.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    // No toque, o arraste só começa depois de segurar 200ms: senão o gesto de
    // rolar a lista viraria arraste de card.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const porId = useMemo(() => {
    const mapa = new Map<string, CardServico>();
    for (const lista of Object.values(grupos)) {
      for (const card of lista) mapa.set(card.id, card);
    }
    return mapa;
  }, [grupos]);

  // Só o que passa no filtro é renderizado. `grupos` continua completo — é ele
  // que vai para o servidor na reordenação, senão um filtro ativo apagaria a
  // posição dos cartões escondidos.
  const visiveis = useMemo(
    () =>
      Object.fromEntries(
        colunas.map((c) => [c.id, (grupos[c.id] ?? []).filter((card) => combina(card, filtros))]),
      ) as Colunas,
    [grupos, colunas, filtros],
  );

  const totalVisivel = colunas.reduce((soma, c) => soma + (visiveis[c.id]?.length ?? 0), 0);
  const ativos = filtrosAtivos(filtros);

  // O drop pode cair sobre outro card (id de serviço) ou sobre a área vazia da
  // lista (id = o id da coluna).
  function colunaDoDrop(overId: string): string | null {
    if (colunas.some((c) => c.id === overId)) return overId;
    return porId.get(overId)?.colunaId ?? null;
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

    // Sem máquina de estados: as listas são do usuário, então qualquer destino
    // vale. O que registra a viagem é o histórico do cartão.
    const origem = card.colunaId;

    // Posição de inserção calculada na lista COMPLETA (não na filtrada): o card
    // sob o cursor está nas duas, e os escondidos mantêm a posição relativa.
    const listaDestino = (grupos[destino] ?? []).filter((c) => c.id !== card.id);
    const alvoIndice = listaDestino.findIndex((c) => c.id === String(over.id));
    const indice = alvoIndice === -1 ? listaDestino.length : alvoIndice;
    listaDestino.splice(indice, 0, { ...card, colunaId: destino });

    const anterior = grupos;
    const proximos: Colunas = {
      ...grupos,
      [destino]: listaDestino,
      ...(destino === origem
        ? {}
        : { [origem]: (grupos[origem] ?? []).filter((c) => c.id !== card.id) }),
    };

    // Nada mudou (mesmo lugar): não chama o servidor.
    if (
      destino === origem &&
      (anterior[origem] ?? []).map((c) => c.id).join() === listaDestino.map((c) => c.id).join()
    ) {
      return;
    }

    setGrupos(proximos);

    const ordemIds = listaDestino.map((c) => c.id);
    iniciarTransicao(async () => {
      const resultado =
        destino === origem
          ? await reordenarColunaServicos({ colunaId: destino, ordemIds })
          : await moverCardServico({ id: card.id, paraColunaId: destino, ordemIds });
      if (resultado.error) {
        setErro(resultado.error);
        setGrupos(anterior);
      }
    });
  }

  function alternarRecolhida(id: string) {
    setRecolhidas((atuais) =>
      atuais.includes(id) ? atuais.filter((c) => c !== id) : [...atuais, id],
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
        etiquetas={etiquetas}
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
            {colunas.map((coluna, indice) =>
              recolhidas.includes(coluna.id) ? (
                <ColunaRecolhida
                  key={coluna.id}
                  coluna={coluna}
                  quantidade={visiveis[coluna.id]?.length ?? 0}
                  aoExpandir={() => alternarRecolhida(coluna.id)}
                />
              ) : (
                <Coluna
                  key={coluna.id}
                  coluna={coluna}
                  colunas={colunas}
                  cards={visiveis[coluna.id] ?? []}
                  totalSemFiltro={grupos[coluna.id]?.length ?? 0}
                  filtrando={ativos > 0}
                  indice={indice}
                  aoAbrirCartao={setCartaoAberto}
                  aoRecolher={() => alternarRecolhida(coluna.id)}
                />
              ),
            )}

            <NovaLista />
          </div>
        </div>

        <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.2,0,0,1)' }}>
          {arrastando && (
            <div className="w-[17rem] rotate-2 opacity-95 drop-shadow-xl">
              <CardServicoConteudo
                card={arrastando}
                colunas={colunas}
                aoAbrir={() => {}}
                sobreposicao
              />
            </div>
          )}
        </DragOverlay>
      </DndContext>

      {cartaoAberto && (
        <CardModal
          key={cartaoAberto}
          id={cartaoAberto}
          colunas={colunas}
          etiquetas={etiquetas}
          opcoes={opcoes}
          versao={assinatura}
          aoFechar={() => setCartaoAberto(null)}
        />
      )}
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
  etiquetas,
}: {
  total: number;
  visiveis: number;
  filtros: Filtros;
  aoMudarFiltros: (f: Filtros) => void;
  ativos: number;
  etiquetas: EtiquetaResumo[];
}) {
  const [painelAberto, setPainelAberto] = useState(false);
  const [gerenciando, setGerenciando] = useState(false);

  function alternar<T extends string>(lista: T[], valor: T): T[] {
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

          <button
            type="button"
            onClick={() => setGerenciando(true)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
          >
            Etiquetas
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
          <GrupoFiltro titulo="Etiquetas">
            {etiquetas.length === 0 && (
              <span className="text-xs text-slate-400">
                Nenhuma etiqueta ainda — crie em “Etiquetas”.
              </span>
            )}
            {etiquetas.map((etiqueta) => {
              const marcada = filtros.etiquetas.includes(etiqueta.id);
              return (
                <button
                  key={etiqueta.id}
                  type="button"
                  aria-pressed={marcada}
                  onClick={() =>
                    aoMudarFiltros({
                      ...filtros,
                      etiquetas: alternar(filtros.etiquetas, etiqueta.id),
                    })
                  }
                  className={`rounded px-2 py-1 text-xs font-medium transition ${corEtiqueta(etiqueta.cor)} ${
                    marcada ? 'ring-2 ring-slate-900 ring-offset-1' : 'opacity-60 hover:opacity-100'
                  }`}
                >
                  {etiqueta.nome}
                </button>
              );
            })}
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

      {gerenciando && (
        <GerenciadorEtiquetas etiquetas={etiquetas} aoFechar={() => setGerenciando(false)} />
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
