'use client';

import { useActionState, useRef } from 'react';
import { enviarAnexo, excluirAnexo } from '@/actions/anexos';
import type { ActionState } from '@/lib/action-state';
import { formatarTamanho } from '@/lib/format';

export type AnexoItem = {
  id: string;
  nome: string;
  tipo: string;
  tamanho: number;
  dataFmt: string;
};

function icone(tipo: string): string {
  if (tipo.startsWith('image/')) return '🖼️';
  if (tipo === 'application/pdf') return '📄';
  return '📎';
}

// Anexos do card: foto de avaria, nota fiscal, cotação em PDF. O arquivo em si
// fica num bucket privado — o link passa por /api/anexos/[id], que exige sessão
// e redireciona para uma URL assinada de curta duração.
export function AnexosServico({
  servicoId,
  anexos,
  storageDisponivel,
}: {
  servicoId: string;
  anexos: AnexoItem[];
  storageDisponivel: boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    async (prev, formData) => {
      const result = await enviarAnexo(prev, formData);
      if (!result.error) formRef.current?.reset();
      return result;
    },
    { error: null },
  );
  const [erroExcluir, excluirAction] = useActionState<ActionState, FormData>(excluirAnexo, {
    error: null,
  });

  return (
    <div className="space-y-4">
      {anexos.length === 0 ? (
        <p className="text-sm text-slate-500">Nenhum anexo ainda.</p>
      ) : (
        <ul className="space-y-2">
          {anexos.map((a) => (
            <li
              key={a.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-white px-4 py-3 text-sm"
            >
              <a
                href={`/api/anexos/${a.id}`}
                target="_blank"
                rel="noreferrer"
                className="min-w-0 font-medium hover:underline"
              >
                {icone(a.tipo)} {a.nome}
              </a>
              <div className="flex items-center gap-3 text-xs text-slate-500">
                <span>{formatarTamanho(a.tamanho)}</span>
                <span>{a.dataFmt}</span>
                <form
                  action={excluirAction}
                  onSubmit={(e) => {
                    if (!confirm(`Remover "${a.nome}"?`)) e.preventDefault();
                  }}
                >
                  <input type="hidden" name="id" value={a.id} />
                  <button type="submit" className="text-red-600 hover:underline">
                    Remover
                  </button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}

      {erroExcluir.error && <p className="text-sm text-red-600">{erroExcluir.error}</p>}

      {storageDisponivel ? (
        <form
          ref={formRef}
          action={formAction}
          className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-4"
        >
          <input type="hidden" name="servicoId" value={servicoId} />
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">
              Foto, nota fiscal ou cotação (imagem ou PDF, até 10 MB)
            </span>
            <input
              name="arquivo"
              type="file"
              accept="image/*,application/pdf"
              required
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm file:mr-3 file:rounded file:border-0 file:bg-slate-200 file:px-3 file:py-1 file:text-sm"
            />
          </label>

          {state.error && <p className="text-sm text-red-600">{state.error}</p>}

          <button
            type="submit"
            disabled={pending}
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
          >
            {pending ? 'Enviando…' : 'Anexar arquivo'}
          </button>
        </form>
      ) : (
        <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          Upload de anexos desativado: configure <code>SUPABASE_URL</code> e{' '}
          <code>SUPABASE_SERVICE_ROLE_KEY</code> (bucket{' '}
          <code>SUPABASE_STORAGE_BUCKET</code>, privado) para habilitar.
        </p>
      )}
    </div>
  );
}
