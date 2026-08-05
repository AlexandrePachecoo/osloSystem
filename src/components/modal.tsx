'use client';

import { useEffect } from 'react';
import { createPortal } from 'react-dom';

// Janela flutuante do quadro (cartão, etiquetas, edição de lista).
//
// Vai para o <body> por portal: as listas do quadro rolam sozinhas
// (overflow-y) e recortariam qualquer coisa posicionada dentro delas. Fecha com
// Esc, com clique no fundo e no botão ✕.
//
// O portal usa `document`, que não existe no servidor — por isso todo modal é
// renderizado só a partir de um clique, nunca no primeiro render da página.
export function Modal({
  titulo,
  descricao,
  largura = 'max-w-lg',
  aoFechar,
  children,
}: {
  titulo: string;
  descricao?: string;
  largura?: string;
  aoFechar: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') aoFechar();
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [aoFechar]);

  // Trava a rolagem do quadro atrás do modal.
  useEffect(() => {
    const anterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = anterior;
    };
  }, []);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-3 sm:p-8"
    >
      <button
        type="button"
        aria-label="Fechar"
        onClick={aoFechar}
        className="fixed inset-0 cursor-default bg-slate-900/50 backdrop-blur-[2px]"
      />

      <div
        className={`relative w-full ${largura} rounded-2xl border border-slate-200 bg-white shadow-2xl`}
      >
        <header className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-slate-900">{titulo}</h2>
            {descricao && <p className="mt-0.5 text-xs text-slate-500">{descricao}</p>}
          </div>
          <button
            type="button"
            onClick={aoFechar}
            aria-label="Fechar"
            className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            ✕
          </button>
        </header>

        <div className="px-5 py-4">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
