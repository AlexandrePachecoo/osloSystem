// Largura padrão das telas do painel — coluna única centralizada.
//
// Grupo de rotas só para isso: `/quadro` vive fora dele porque o Kanban ocupa
// a janela inteira. As URLs não mudam (parênteses não entram no caminho).
export default function LayoutPadrao({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <div className="mx-auto w-full max-w-6xl px-4 py-6">{children}</div>;
}
