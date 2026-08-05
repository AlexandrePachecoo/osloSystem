'use client';

import { useState, useTransition } from 'react';
import { moverServicoParaColuna } from '@/actions/servicos';
import { corSolida } from '@/lib/cores';

// Troca de lista direto na tabela, sem abrir o serviço. Um <select> com todas
// as listas do quadro — não há transição proibida: as listas são do usuário.
export function ColunaQuickChange({
  id,
  colunaId,
  colunas,
}: {
  id: string;
  colunaId: string;
  colunas: { id: string; nome: string; cor: string }[];
}) {
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciarTransicao] = useTransition();
  const atual = colunas.find((c) => c.id === colunaId);

  return (
    <span className="inline-flex flex-col gap-1">
      <span className="inline-flex items-center gap-1.5">
        {atual && (
          <span className={`h-2 w-2 shrink-0 rounded-full ${corSolida(atual.cor)}`} />
        )}
        <select
          value={colunaId}
          disabled={pendente}
          aria-label="Mudar de lista"
          onChange={(e) => {
            const destino = e.target.value;
            if (destino === colunaId) return;
            setErro(null);
            iniciarTransicao(async () => {
              const resultado = await moverServicoParaColuna({ id, paraColunaId: destino });
              if (resultado.error) setErro(resultado.error);
            });
          }}
          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none disabled:opacity-50"
        >
          {colunas.map((coluna) => (
            <option key={coluna.id} value={coluna.id}>
              {coluna.nome}
            </option>
          ))}
        </select>
      </span>
      {erro && <span className="text-xs text-red-600">{erro}</span>}
    </span>
  );
}
