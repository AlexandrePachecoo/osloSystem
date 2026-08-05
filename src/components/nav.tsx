'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { logout } from '@/actions/auth';
import type { Papel } from '@/lib/session';

type ItemNav = {
  href: string;
  label: string;
  // Outras rotas que também acendem este item — módulos agrupam várias telas
  // (ex.: "Recursos" cobre estoque, equipe e fornecedores).
  cobre?: readonly string[];
};

// Seis módulos, em vez das dez abas antigas: menos esforço para achar as coisas
// e mais espaço vertical no painel.
const LINKS_ADMIN: readonly ItemNav[] = [
  { href: '/', label: 'Painel' },
  { href: '/quadro', label: 'Quadro de Atividades', cobre: ['/servicos'] },
  { href: '/comunicacao', label: 'Comunicação & IA', cobre: ['/whatsapp'] },
  { href: '/lembretes', label: 'Lembretes & Agenda' },
  { href: '/relatorios', label: 'Relatórios' },
  {
    href: '/recursos',
    label: 'Recursos',
    cobre: ['/estoque', '/funcionarios', '/empresas'],
  },
];

// Funcionário (portaria) só vê a própria aba.
const LINKS_FUNCIONARIO: readonly ItemNav[] = [
  { href: '/portaria', label: 'Relatório da portaria' },
];

// A raiz ('/') só casa exata; as demais abas também cobrem as subrotas
// (ex.: /servicos/123/editar continua marcando "Quadro de Atividades").
function ehAtivo(pathname: string, link: ItemNav) {
  const casa = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
  return casa(link.href) || (link.cobre?.some(casa) ?? false);
}

export function Nav({ papel }: { papel: Papel }) {
  const pathname = usePathname();
  const links = papel === 'admin' ? LINKS_ADMIN : LINKS_FUNCIONARIO;
  const home = papel === 'admin' ? '/' : '/portaria';

  return (
    <header className="border-b border-slate-200 bg-white">
      {/* Largura cheia (não os max-w-6xl das telas): o quadro Kanban ocupa a
          janela inteira e um cabeçalho centralizado ficaria desalinhado dele. */}
      <div className="flex items-center justify-between gap-4 px-4 py-3">
        <div className="flex min-w-0 items-center gap-6">
          <Link href={home} className="shrink-0 text-lg font-semibold tracking-tight">
            Oslo<span className="text-slate-400">/condomínio</span>
          </Link>
          {/* Em tela estreita os módulos rolam na horizontal em vez de quebrar
              em várias linhas — assim o cabeçalho não come metade do celular. */}
          <nav className="flex gap-4 overflow-x-auto whitespace-nowrap text-sm">
            {links.map((l) => {
              const ativo = ehAtivo(pathname, l);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  aria-current={ativo ? 'page' : undefined}
                  className={`shrink-0 border-b-2 pb-0.5 transition-colors ${
                    ativo
                      ? 'border-slate-900 font-medium text-slate-900'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {l.label}
                </Link>
              );
            })}
          </nav>
        </div>
        <form action={logout} className="shrink-0">
          <button
            type="submit"
            className="text-sm text-slate-500 hover:text-slate-800"
          >
            Sair
          </button>
        </form>
      </div>
    </header>
  );
}
