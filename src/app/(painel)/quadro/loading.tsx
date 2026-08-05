// Esqueleto do quadro enquanto os cartões chegam do banco.
//
// A página é `force-dynamic`; sem este arquivo o App Router segura a tela
// anterior até a query terminar. Com ele a transição é imediata — e o esqueleto
// tem o formato do board (listas lado a lado) para não "pular" no lugar.
export default function CarregandoQuadro() {
  return (
    <div
      className="flex min-h-0 flex-1 flex-col bg-gradient-to-br from-slate-300 via-slate-200 to-sky-200"
      aria-busy="true"
      aria-live="polite"
    >
      <span className="sr-only">Carregando o quadro…</span>

      <div className="animate-pulse border-b border-slate-200/80 bg-white/70 px-4 py-3">
        <div className="h-6 w-56 rounded-md bg-slate-200" />
      </div>

      <div className="flex animate-pulse gap-3 overflow-hidden px-4 py-4">
        {[0, 1, 2, 3, 4, 5].map((coluna) => (
          <div
            key={coluna}
            className="w-[17rem] shrink-0 space-y-2 rounded-xl border border-slate-200 bg-slate-100 p-2"
          >
            <div className="h-4 w-24 rounded bg-slate-200" />
            <div className="h-20 rounded-xl bg-slate-200" />
            <div className="h-20 rounded-xl bg-slate-200/70" />
          </div>
        ))}
      </div>
    </div>
  );
}
