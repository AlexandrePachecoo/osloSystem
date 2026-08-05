// Download/visualização de um anexo de card.
//
// O bucket do Supabase Storage é PRIVADO: nada é servido por URL pública e a
// service role key nunca vai para o cliente. Esta rota exige sessão de admin,
// gera uma URL assinada de curta duração e redireciona para ela.
//
// O proxy já exige sessão para /api/anexos/*, mas o papel é revalidado aqui
// (mesma defesa em profundidade das Server Actions).

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getPapelSessao } from '@/lib/session-server';
import { storageConfigurado, urlAssinada } from '@/lib/storage';

export const dynamic = 'force-dynamic';

// Validade curta: o link só precisa sobreviver ao redirect do navegador.
const VALIDADE_SEGUNDOS = 60;

export async function GET(_req: Request, ctx: RouteContext<'/api/anexos/[id]'>) {
  if ((await getPapelSessao()) !== 'admin') {
    return NextResponse.json({ erro: 'Não autorizado' }, { status: 401 });
  }

  if (!storageConfigurado()) {
    return NextResponse.json({ erro: 'Storage não configurado' }, { status: 503 });
  }

  const { id } = await ctx.params;
  const anexo = await prisma.anexoServico.findUnique({
    where: { id },
    select: { caminho: true },
  });
  if (!anexo) {
    return NextResponse.json({ erro: 'Anexo não encontrado' }, { status: 404 });
  }

  try {
    const url = await urlAssinada(anexo.caminho, VALIDADE_SEGUNDOS);
    return NextResponse.redirect(url);
  } catch (erro) {
    console.error('[anexos] falha ao gerar link assinado:', erro);
    return NextResponse.json({ erro: 'Falha ao gerar o link do anexo' }, { status: 502 });
  }
}
