import { Nav } from '@/components/nav';
import { getPapelSessao } from '@/lib/session-server';

// Casca do painel: barra de navegação + área de conteúdo.
//
// O <main> NÃO centraliza nem limita a largura — quem faz isso é o layout do
// grupo `(padrao)`, que embrulha todas as telas em coluna única. O quadro
// Kanban fica de fora desse grupo justamente para ocupar a largura toda da
// janela e rolar na horizontal, como um board de verdade.
//
// `min-h-0` deixa o board filho calcular a própria altura sem esticar a página.
export default async function PainelLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // O proxy garante sessão válida antes de chegar aqui; o papel só decide o nav.
  const papel = (await getPapelSessao()) ?? 'funcionario';
  return (
    <div className="flex min-h-screen flex-col">
      <Nav papel={papel} />
      <main className="flex min-h-0 flex-1 flex-col">{children}</main>
    </div>
  );
}
