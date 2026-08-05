'use client';

import { useState, useTransition } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  atualizarColuna,
  criarColuna,
  excluirColuna,
  reordenarColunas,
} from '@/actions/colunas';
import { criarCardRapido } from '@/actions/servicos';
import { CardServicoConteudo } from '@/components/card-servico';
import { Modal } from '@/components/modal';
import { SeletorCor } from '@/components/seletor-cor';
import { PAPEL_DESCRICAO, PAPEL_LABEL, PAPEL_ORDEM } from '@/domain/coluna';
import { corSolida } from '@/lib/cores';
import { formatarMoedaCurta } from '@/lib/format';
import type { CardServico, ColunaResumo } from '@/components/quadro-tipos';
import type { PapelColuna } from '@/generated/prisma/enums';

// Uma lista do quadro: cabeçalho (nome, cor, contagem, soma), os cartões e o
// composer no rodapé. Nome, cor, papel e posição são do usuário — o menu "⋯"
// abre a edição.
export function Coluna({
  coluna,
  colunas,
  cards,
  totalSemFiltro,
  filtrando,
  indice,
  aoAbrirCartao,
  aoRecolher,
}: {
  coluna: ColunaResumo;
  colunas: ColunaResumo[];
  cards: CardServico[];
  totalSemFiltro: number;
  filtrando: boolean;
  indice: number;
  aoAbrirCartao: (id: string) => void;
  aoRecolher: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: coluna.id });
  const [composerAberto, setComposerAberto] = useState(false);
  const [editando, setEditando] = useState(false);

  const totalValor = cards.reduce((soma, c) => soma + c.valor, 0);

  return (
    <section
      ref={setNodeRef}
      aria-label={coluna.nome}
      className={`flex max-h-full w-[17rem] shrink-0 flex-col overflow-hidden rounded-xl border bg-slate-100 shadow-md transition-all ${
        isOver ? 'border-blue-400 ring-2 ring-blue-200' : 'border-slate-200'
      }`}
    >
      <div className={`h-1 shrink-0 ${corSolida(coluna.cor)}`} />

      <header className="shrink-0 space-y-1 px-3 pb-2 pt-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="truncate text-sm font-semibold text-slate-700">{coluna.nome}</h2>
          <div className="flex shrink-0 items-center gap-1">
            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600">
              {filtrando ? `${cards.length}/${totalSemFiltro}` : cards.length}
            </span>
            <button
              type="button"
              onClick={() => setComposerAberto(true)}
              aria-label={`Adicionar cartão em ${coluna.nome}`}
              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-200 hover:text-slate-700"
            >
              +
            </button>
            <button
              type="button"
              onClick={() => setEditando(true)}
              aria-label={`Configurar lista ${coluna.nome}`}
              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-200 hover:text-slate-700"
            >
              ⋯
            </button>
            <button
              type="button"
              onClick={aoRecolher}
              aria-label={`Recolher lista ${coluna.nome}`}
              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-200 hover:text-slate-700"
            >
              «
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
          <span className="truncate">
            {coluna.papel === 'entrada' ? '⚡ Chamados do WhatsApp entram aqui' : ''}
          </span>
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
            <CardArrastavel
              key={card.id}
              card={card}
              colunas={colunas}
              aoAbrirCartao={aoAbrirCartao}
            />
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
        coluna={coluna}
        aberto={composerAberto}
        aoAbrir={() => setComposerAberto(true)}
        aoFechar={() => setComposerAberto(false)}
      />

      {editando && (
        <ConfiguracaoLista
          coluna={coluna}
          indice={indice}
          colunas={colunas}
          aoFechar={() => setEditando(false)}
        />
      )}
    </section>
  );
}

// Lista recolhida — faixa estreita com o nome na vertical, como no Trello.
export function ColunaRecolhida({
  coluna,
  quantidade,
  aoExpandir,
}: {
  coluna: ColunaResumo;
  quantidade: number;
  aoExpandir: () => void;
}) {
  return (
    <button
      type="button"
      onClick={aoExpandir}
      aria-label={`Expandir lista ${coluna.nome}`}
      className="flex h-full max-h-full min-h-64 w-11 shrink-0 flex-col items-center gap-2 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 py-2 shadow-md transition hover:bg-white"
    >
      <span className={`h-1 w-6 shrink-0 rounded-full ${corSolida(coluna.cor)}`} />
      <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
        {quantidade}
      </span>
      <span className="truncate text-xs font-semibold text-slate-600 [writing-mode:vertical-rl]">
        {coluna.nome}
      </span>
    </button>
  );
}

function CardArrastavel({
  card,
  colunas,
  aoAbrirCartao,
}: {
  card: CardServico;
  colunas: ColunaResumo[];
  aoAbrirCartao: (id: string) => void;
}) {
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
      <CardServicoConteudo card={card} colunas={colunas} aoAbrir={aoAbrirCartao} />
    </div>
  );
}

// "Adicionar um cartão" no rodapé da lista. Cria o serviço já na lista clicada
// e continua aberto para o próximo — igual ao composer do Trello.
function ComposerCard({
  coluna,
  aberto,
  aoAbrir,
  aoFechar,
}: {
  coluna: ColunaResumo;
  aberto: boolean;
  aoAbrir: () => void;
  aoFechar: () => void;
}) {
  const [titulo, setTitulo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciarTransicao] = useTransition();

  function enviar() {
    if (!titulo.trim() || pendente) return;
    setErro(null);
    iniciarTransicao(async () => {
      const resultado = await criarCardRapido({ titulo, colunaId: coluna.id });
      if (resultado.error) {
        setErro(resultado.error);
        return;
      }
      setTitulo('');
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
        aria-label={`Título do novo cartão em ${coluna.nome}`}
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

// Edição da lista: nome, cor, papel, posição e exclusão.
function ConfiguracaoLista({
  coluna,
  colunas,
  indice,
  aoFechar,
}: {
  coluna: ColunaResumo;
  colunas: ColunaResumo[];
  indice: number;
  aoFechar: () => void;
}) {
  const [nome, setNome] = useState(coluna.nome);
  const [cor, setCor] = useState(coluna.cor);
  const [papel, setPapel] = useState<PapelColuna>(coluna.papel);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciarTransicao] = useTransition();

  function salvar() {
    setErro(null);
    iniciarTransicao(async () => {
      const resultado = await atualizarColuna({ id: coluna.id, nome, cor, papel });
      if (resultado.error) setErro(resultado.error);
      else aoFechar();
    });
  }

  // Trocar de posição com a lista vizinha — mais previsível que arrastar
  // listas junto com os cartões.
  function mover(direcao: -1 | 1) {
    const destino = indice + direcao;
    if (destino < 0 || destino >= colunas.length) return;
    const ordemIds = colunas.map((c) => c.id);
    [ordemIds[indice], ordemIds[destino]] = [ordemIds[destino], ordemIds[indice]];
    setErro(null);
    iniciarTransicao(async () => {
      const resultado = await reordenarColunas({ ordemIds });
      if (resultado.error) setErro(resultado.error);
      else aoFechar();
    });
  }

  function excluir() {
    if (!confirm(`Excluir a lista "${coluna.nome}"?`)) return;
    setErro(null);
    iniciarTransicao(async () => {
      const resultado = await excluirColuna({ id: coluna.id });
      if (resultado.error) setErro(resultado.error);
      else aoFechar();
    });
  }

  return (
    <Modal titulo={`Lista "${coluna.nome}"`} aoFechar={aoFechar}>
      <div className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">Nome</span>
          <input
            value={nome}
            autoFocus
            maxLength={40}
            onChange={(e) => setNome(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                salvar();
              }
            }}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
          />
        </label>

        <SeletorCor valor={cor} aoEscolher={setCor} />

        <fieldset>
          <legend className="mb-1.5 text-xs font-medium text-slate-600">
            O que esta lista significa
          </legend>
          <div className="space-y-1.5">
            {PAPEL_ORDEM.map((p) => (
              <label
                key={p}
                className={`flex cursor-pointer gap-2 rounded-lg border p-2 text-sm transition ${
                  papel === p
                    ? 'border-blue-400 bg-blue-50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="papel"
                  checked={papel === p}
                  onChange={() => setPapel(p)}
                  className="mt-0.5"
                />
                <span>
                  <span className="font-medium text-slate-800">{PAPEL_LABEL[p]}</span>
                  <span className="block text-xs text-slate-500">{PAPEL_DESCRICAO[p]}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-600">Posição</span>
          <button
            type="button"
            onClick={() => mover(-1)}
            disabled={pendente || indice === 0}
            className="rounded-lg border border-slate-300 px-2 py-1 text-sm hover:bg-slate-50 disabled:opacity-40"
          >
            ← mover
          </button>
          <button
            type="button"
            onClick={() => mover(1)}
            disabled={pendente || indice === colunas.length - 1}
            className="rounded-lg border border-slate-300 px-2 py-1 text-sm hover:bg-slate-50 disabled:opacity-40"
          >
            mover →
          </button>
        </div>

        {erro && <p className="text-sm text-red-600">{erro}</p>}

        <div className="flex items-center gap-3 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={salvar}
            disabled={pendente || !nome.trim()}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {pendente ? 'Salvando…' : 'Salvar'}
          </button>
          <span className="flex-1" />
          <button
            type="button"
            onClick={excluir}
            disabled={pendente}
            className="text-sm text-red-600 hover:underline disabled:opacity-50"
          >
            Excluir lista
          </button>
        </div>
      </div>
    </Modal>
  );
}

// "+ Adicionar outra lista" no fim do quadro.
export function NovaLista() {
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciarTransicao] = useTransition();

  function criar() {
    if (!nome.trim() || pendente) return;
    setErro(null);
    iniciarTransicao(async () => {
      const resultado = await criarColuna({ nome });
      if (resultado.error) {
        setErro(resultado.error);
        return;
      }
      setNome('');
      setAberto(false);
    });
  }

  if (!aberto) {
    return (
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="w-[17rem] shrink-0 rounded-xl border border-white/60 bg-white/50 px-3 py-2.5 text-left text-sm font-medium text-slate-700 backdrop-blur transition hover:bg-white/80"
      >
        + Adicionar outra lista
      </button>
    );
  }

  return (
    <div className="w-[17rem] shrink-0 space-y-2 rounded-xl border border-slate-200 bg-slate-100 p-2 shadow-md">
      <input
        autoFocus
        value={nome}
        maxLength={40}
        onChange={(e) => setNome(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            criar();
          }
          if (e.key === 'Escape') setAberto(false);
        }}
        placeholder="Nome da lista…"
        aria-label="Nome da nova lista"
        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
      />
      {erro && <p className="text-xs text-red-600">{erro}</p>}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={criar}
          disabled={pendente || !nome.trim()}
          className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {pendente ? 'Criando…' : 'Adicionar lista'}
        </button>
        <button
          type="button"
          onClick={() => setAberto(false)}
          aria-label="Cancelar"
          className="rounded-lg px-2 py-1.5 text-slate-500 hover:bg-slate-200"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
