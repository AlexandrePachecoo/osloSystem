'use client';

import { CORES, corSolida, type Cor } from '@/lib/cores';

// Paleta de cores das listas e etiquetas. Lista fechada porque as classes do
// Tailwind precisam existir no fonte (ver src/lib/cores.ts).
export function SeletorCor({
  valor,
  aoEscolher,
  rotulo = 'Cor',
}: {
  valor: string;
  aoEscolher: (cor: Cor) => void;
  rotulo?: string;
}) {
  return (
    <div>
      <span className="mb-1.5 block text-xs font-medium text-slate-600">{rotulo}</span>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={rotulo}>
        {CORES.map((cor) => {
          const escolhida = cor === valor;
          return (
            <button
              key={cor}
              type="button"
              role="radio"
              aria-checked={escolhida}
              aria-label={cor}
              onClick={() => aoEscolher(cor)}
              className={`h-7 w-7 rounded-lg ${corSolida(cor)} transition ${
                escolhida
                  ? 'ring-2 ring-slate-900 ring-offset-2'
                  : 'hover:ring-2 hover:ring-slate-300 hover:ring-offset-2'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}
