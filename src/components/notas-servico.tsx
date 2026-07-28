'use client';

import { useActionState, useRef } from 'react';
import { criarNotaServico, excluirNotaServico } from '@/actions/notas-servico';
import type { ActionState } from '@/actions/servicos';

export type NotaItem = {
  id: string;
  texto: string;
  dataFmt: string;
};

// Notas do card — anotações soltas do andamento ("prestador reagendou").
export function NotasServico({
  servicoId,
  notas,
}: {
  servicoId: string;
  notas: NotaItem[];
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    async (prev, formData) => {
      const result = await criarNotaServico(prev, formData);
      if (!result.error) formRef.current?.reset();
      return result;
    },
    { error: null },
  );
  const [erroExcluir, excluirAction] = useActionState<ActionState, FormData>(
    excluirNotaServico,
    { error: null },
  );

  return (
    <div className="space-y-4">
      {notas.length === 0 ? (
        <p className="text-sm text-slate-500">Nenhuma nota ainda.</p>
      ) : (
        <ul className="space-y-2">
          {notas.map((n) => (
            <li
              key={n.id}
              className="flex items-start justify-between gap-3 rounded-md border border-slate-200 bg-white px-4 py-3 text-sm"
            >
              <div className="min-w-0">
                <p className="whitespace-pre-wrap">{n.texto}</p>
                <span className="mt-1 block text-xs text-slate-400">{n.dataFmt}</span>
              </div>
              <form action={excluirAction} className="shrink-0">
                <input type="hidden" name="id" value={n.id} />
                <button type="submit" className="text-xs text-red-600 hover:underline">
                  Remover
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}

      {erroExcluir.error && <p className="text-sm text-red-600">{erroExcluir.error}</p>}

      <form
        ref={formRef}
        action={formAction}
        className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-4"
      >
        <input type="hidden" name="servicoId" value={servicoId} />
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Nova nota</span>
          <textarea
            name="texto"
            rows={2}
            required
            placeholder="Ex.: prestador reagendou para terça, portão liberado às 9h."
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
        </label>

        {state.error && <p className="text-sm text-red-600">{state.error}</p>}

        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
        >
          {pending ? 'Salvando…' : 'Adicionar nota'}
        </button>
      </form>
    </div>
  );
}
