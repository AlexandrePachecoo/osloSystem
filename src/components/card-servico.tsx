'use client';

import Link from 'next/link';
import { useEffect, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import { excluirServico, moverServicoParaColuna } from '@/actions/servicos';
import { PRIORIDADE_CORES } from '@/components/badges';
import { DIAS_ATENCAO, type CardServico, type ColunaResumo } from '@/components/quadro-tipos';
import { podeExcluirCartao } from '@/domain/coluna';
import { corEtiqueta, corSolida } from '@/lib/cores';
import { PRIORIDADE_LABEL, iniciais } from '@/lib/format';
import type { Prioridade } from '@/generated/prisma/enums';

export type { CardServico };

// "Capa" no topo do card, como a cover do Trello. Só as prioridades que pedem
// atenção ganham faixa — se todo card tiver, nenhum se destaca.
const CAPA_PRIORIDADE: Partial<Record<Prioridade, string>> = {
  urgente: 'bg-red-500',
  alta: 'bg-orange-400',
};

// Conteúdo visual do card. Fica separado do wrapper arrastável para o
// DragOverlay poder renderizar exatamente o mesmo card enquanto arrasta —
// nesse caso com `sobreposicao` para esconder o menu (que não faz sentido
// numa cópia que está voando pela tela).
export function CardServicoConteudo({
  card,
  colunas,
  aoAbrir,
  sobreposicao = false,
}: {
  card: CardServico;
  colunas: ColunaResumo[];
  aoAbrir: (id: string) => void;
  sobreposicao?: boolean;
}) {
  const executor = card.responsavelNome ?? card.empresaNome;
  const capa = CAPA_PRIORIDADE[card.prioridade];
  const temValor = card.valorFmt !== '—';
  // Cartão encerrado não está "parado": mostra o tempo sem o alerta âmbar, que
  // ali só faria barulho.
  const atrasado = !card.encerrado && card.diasParado >= DIAS_ATENCAO;

  return (
    <article className="group/card relative rounded-xl border border-slate-200 bg-white shadow-sm transition-all hover:border-slate-300 hover:shadow-md">
      {capa && <div className={`h-1.5 rounded-t-xl ${capa}`} />}

      <div className="space-y-2 p-2.5">
        {/* Etiquetas do cartão — as "labels" do Trello, criadas pelo usuário. */}
        <div className="flex flex-wrap items-center gap-1 pr-6">
          {card.etiquetas.map((etiqueta) => (
            <span
              key={etiqueta.id}
              className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${corEtiqueta(etiqueta.cor)}`}
            >
              {etiqueta.nome}
            </span>
          ))}
          <span
            className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${PRIORIDADE_CORES[card.prioridade]}`}
          >
            {PRIORIDADE_LABEL[card.prioridade]}
          </span>
        </div>

        <Link
          href={`/servicos/${card.id}`}
          // Clique normal abre o modal sem sair do quadro; Ctrl/Cmd+clique (ou
          // botão do meio) segue sendo um link de verdade e abre a página numa
          // aba nova. Arrastar pelo título também funciona: o sensor do dnd-kit
          // só ativa depois de 6px, e draggable=false desliga o drag nativo de
          // link do navegador, que brigaria com ele.
          draggable={false}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            aoAbrir(card.id);
          }}
          className="block text-sm font-medium leading-snug text-slate-800 hover:text-blue-700"
        >
          {card.titulo}
        </Link>

        {card.solicitanteNome && (
          <p className="truncate text-xs text-slate-500">
            solicitado por {card.solicitanteNome}
          </p>
        )}

        <div className="flex items-end justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-500">
            {temValor && <span className="font-medium text-slate-700">{card.valorFmt}</span>}
            {card.totalOrcamentos > 0 && (
              <span title={`${card.totalOrcamentos} orçamento(s)`}>
                💰 {card.totalOrcamentos}
              </span>
            )}
            {card.totalAnexos > 0 && (
              <span title={`${card.totalAnexos} anexo(s)`}>📎 {card.totalAnexos}</span>
            )}
            {card.totalNotas > 0 && (
              <span title={`${card.totalNotas} nota(s)`}>💬 {card.totalNotas}</span>
            )}
            {card.temLembrete && (
              <span className="text-amber-600" title="lembrete em aberto">
                ⏰
              </span>
            )}
            <span
              title={`Sem mudar de lista há ${card.diasParado} dia(s)`}
              className={
                atrasado ? 'rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-800' : ''
              }
            >
              🕐 {card.diasParado === 0 ? 'hoje' : `${card.diasParado}d`}
            </span>
          </div>

          {executor && (
            <span
              title={executor}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-700 text-[10px] font-semibold text-white"
            >
              {iniciais(executor)}
            </span>
          )}
        </div>
      </div>

      {!sobreposicao && <MenuCard card={card} colunas={colunas} aoAbrir={aoAbrir} />}
    </article>
  );
}

// Menu rápido do card (o "⋯" do Trello): abrir, mover para outra lista e
// excluir — sem precisar sair do quadro. É o caminho acessível para quem não
// arrasta: funciona com teclado e no toque.
function MenuCard({
  card,
  colunas,
  aoAbrir,
}: {
  card: CardServico;
  colunas: ColunaResumo[];
  aoAbrir: (id: string) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciarTransicao] = useTransition();
  const colunaAtual = colunas.find((c) => c.id === card.colunaId);
  const destinos = colunas.filter((c) => c.id !== card.colunaId);
  const podeExcluir = colunaAtual ? podeExcluirCartao(colunaAtual.papel) : false;

  useEffect(() => {
    if (!aberto) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAberto(false);
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [aberto]);

  function mover(paraColunaId: string) {
    setErro(null);
    iniciarTransicao(async () => {
      const resultado = await moverServicoParaColuna({ id: card.id, paraColunaId });
      if (resultado.error) setErro(resultado.error);
      else setAberto(false);
    });
  }

  return (
    // O menu inteiro rouba o pointerdown: abrir uma lista e começar um arraste
    // são gestos incompatíveis (ver o sensor em quadro-kanban.tsx).
    <div onPointerDown={(e) => e.stopPropagation()} className="contents">
      <button
        type="button"
        aria-label={`Ações do cartão ${card.titulo}`}
        aria-expanded={aberto}
        onClick={() => setAberto((v) => !v)}
        className={`absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus:opacity-100 focus:outline-none focus:ring-2 focus:ring-blue-400 ${
          aberto
            ? 'bg-slate-100 text-slate-700 opacity-100'
            : 'opacity-0 group-hover/card:opacity-100'
        }`}
      >
        ⋯
      </button>

      {/* Vai para o <body> por portal: a lista do quadro rola sozinha
          (overflow-y), e sem o portal o menu seria cortado nas bordas dela. */}
      {aberto &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Ações do cartão ${card.titulo}`}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <button
              type="button"
              aria-label="Fechar"
              onClick={() => setAberto(false)}
              className="absolute inset-0 cursor-default bg-slate-900/40 backdrop-blur-[1px]"
            />
            <div className="relative flex max-h-full w-full max-w-xs flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-sm shadow-2xl">
              <div className="border-b border-slate-100 px-4 py-3">
                <p className="text-[11px] uppercase tracking-wide text-slate-400">
                  {colunaAtual?.nome ?? 'Sem lista'}
                </p>
                <p className="mt-0.5 font-medium leading-snug text-slate-800">{card.titulo}</p>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto">
                <div className="py-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAberto(false);
                      aoAbrir(card.id);
                    }}
                    className="block w-full px-4 py-2 text-left text-slate-700 hover:bg-slate-50"
                  >
                    Abrir cartão
                  </button>
                  <Link
                    href={`/servicos/${card.id}`}
                    className="block px-4 py-2 text-slate-700 hover:bg-slate-50"
                  >
                    Abrir em página inteira
                  </Link>
                </div>

                {destinos.length > 0 && (
                  <div className="border-t border-slate-100 py-1">
                    <p className="px-4 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      Mover para
                    </p>
                    {destinos.map((destino) => (
                      <button
                        key={destino.id}
                        type="button"
                        disabled={pendente}
                        onClick={() => mover(destino.id)}
                        className="flex w-full items-center gap-2 px-4 py-2 text-left text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${corSolida(destino.cor)}`}
                        />
                        {destino.nome}
                      </button>
                    ))}
                  </div>
                )}

                {podeExcluir && (
                  <form
                    action={excluirServico}
                    onSubmit={(e) => {
                      if (!confirm('Excluir este cartão? Essa ação não pode ser desfeita.')) {
                        e.preventDefault();
                      }
                    }}
                    className="border-t border-slate-100 py-1"
                  >
                    <input type="hidden" name="id" value={card.id} />
                    <button
                      type="submit"
                      className="block w-full px-4 py-2 text-left text-red-600 hover:bg-red-50"
                    >
                      Excluir cartão
                    </button>
                  </form>
                )}
              </div>

              {erro && (
                <p className="border-t border-red-100 bg-red-50 px-4 py-2 text-xs text-red-700">
                  {erro}
                </p>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
