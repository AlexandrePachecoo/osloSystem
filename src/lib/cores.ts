// Paleta das colunas e etiquetas do quadro.
//
// O usuário escolhe a cor, mas de uma lista fechada: o Tailwind gera CSS
// varrendo o código-fonte, então uma cor livre (`bg-${cor}-100`) viraria classe
// inexistente. Cada tom aparece aqui escrito por extenso — é isso que faz o
// CSS existir.

export const CORES = [
  'slate',
  'red',
  'orange',
  'amber',
  'yellow',
  'lime',
  'emerald',
  'teal',
  'cyan',
  'sky',
  'blue',
  'indigo',
  'violet',
  'fuchsia',
  'pink',
  'rose',
] as const;

export type Cor = (typeof CORES)[number];

const COR_PADRAO: Cor = 'slate';

// Faixa no topo da lista e bolinha do seletor — cor cheia.
export const COR_SOLIDA: Record<Cor, string> = {
  slate: 'bg-slate-400',
  red: 'bg-red-500',
  orange: 'bg-orange-400',
  amber: 'bg-amber-400',
  yellow: 'bg-yellow-400',
  lime: 'bg-lime-500',
  emerald: 'bg-emerald-400',
  teal: 'bg-teal-400',
  cyan: 'bg-cyan-400',
  sky: 'bg-sky-400',
  blue: 'bg-blue-400',
  indigo: 'bg-indigo-400',
  violet: 'bg-violet-400',
  fuchsia: 'bg-fuchsia-400',
  pink: 'bg-pink-400',
  rose: 'bg-rose-400',
};

// Etiqueta do cartão — fundo claro com texto legível em cima.
export const COR_ETIQUETA: Record<Cor, string> = {
  slate: 'bg-slate-100 text-slate-700',
  red: 'bg-red-100 text-red-800',
  orange: 'bg-orange-100 text-orange-800',
  amber: 'bg-amber-100 text-amber-800',
  yellow: 'bg-yellow-100 text-yellow-800',
  lime: 'bg-lime-100 text-lime-800',
  emerald: 'bg-emerald-100 text-emerald-800',
  teal: 'bg-teal-100 text-teal-800',
  cyan: 'bg-cyan-100 text-cyan-800',
  sky: 'bg-sky-100 text-sky-800',
  blue: 'bg-blue-100 text-blue-800',
  indigo: 'bg-indigo-100 text-indigo-800',
  violet: 'bg-violet-100 text-violet-800',
  fuchsia: 'bg-fuchsia-100 text-fuchsia-800',
  pink: 'bg-pink-100 text-pink-800',
  rose: 'bg-rose-100 text-rose-800',
};

// A cor vem do banco como texto livre; se alguém gravar algo fora da paleta
// (import, migração antiga), cai no cinza em vez de quebrar a tela.
export function corValida(cor: string): Cor {
  return (CORES as readonly string[]).includes(cor) ? (cor as Cor) : COR_PADRAO;
}

export function corSolida(cor: string): string {
  return COR_SOLIDA[corValida(cor)];
}

export function corEtiqueta(cor: string): string {
  return COR_ETIQUETA[corValida(cor)];
}
