'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { exigirAdmin } from '@/lib/session-server';
import { bloqueioParaExcluirColuna, MOTIVO_BLOQUEIO } from '@/domain/coluna';
import {
  colunaCreateSchema,
  colunaIdSchema,
  colunaUpdateSchema,
  reordenarColunasSchema,
} from '@/schemas/quadro';
import type { ActionState } from '@/lib/action-state';
import type { Prisma } from '@/generated/prisma/client';


// Listas do quadro: criadas, nomeadas, coloridas e ordenadas pelo usuário.
// O que o sistema precisa saber de cada uma é o papel (entrada/andamento/
// encerrado) — ver src/domain/coluna.ts.

// Toda tela que conta cartões por lista muda junto.
function revalidarQuadro() {
  revalidatePath('/quadro');
  revalidatePath('/servicos');
  revalidatePath('/lembretes');
  revalidatePath('/');
}

function primeiroErro(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'Erro inesperado';
}

// Só uma lista pode ser a entrada de chamados: as demais voltam a "andamento".
// Chamada dentro da transação de criação/edição.
async function garantirEntradaUnica(tx: Prisma.TransactionClient, idEscolhida: string) {
  await tx.colunaQuadro.updateMany({
    where: { papel: 'entrada', id: { not: idEscolhida } },
    data: { papel: 'andamento' },
  });
}

export async function criarColuna(input: {
  nome: string;
  cor?: string;
  papel?: string;
}): Promise<ActionState & { id?: string }> {
  await exigirAdmin();
  const parsed = colunaCreateSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { nome, cor, papel } = parsed.data;

  try {
    const criada = await prisma.$transaction(async (tx) => {
      const ultima = await tx.colunaQuadro.findFirst({
        orderBy: { ordem: 'desc' },
        select: { ordem: true },
      });
      const coluna = await tx.colunaQuadro.create({
        data: { nome, cor, papel, ordem: (ultima?.ordem ?? -1) + 1 },
      });
      if (papel === 'entrada') await garantirEntradaUnica(tx, coluna.id);
      return coluna;
    });

    revalidarQuadro();
    return { error: null, id: criada.id };
  } catch (error) {
    return { error: primeiroErro(error) };
  }
}

export async function atualizarColuna(input: {
  id: string;
  nome: string;
  cor: string;
  papel: string;
}): Promise<ActionState> {
  await exigirAdmin();
  const parsed = colunaUpdateSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, nome, cor, papel } = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      await tx.colunaQuadro.update({ where: { id }, data: { nome, cor, papel } });
      if (papel === 'entrada') await garantirEntradaUnica(tx, id);
    });
  } catch (error) {
    return { error: primeiroErro(error) };
  }

  revalidarQuadro();
  return { error: null };
}

export async function excluirColuna(input: { id: string }): Promise<ActionState> {
  await exigirAdmin();
  const parsed = colunaIdSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id } = parsed.data;

  try {
    const [coluna, totalColunas, totalEntradas] = await Promise.all([
      prisma.colunaQuadro.findUnique({
        where: { id },
        select: { papel: true, _count: { select: { servicos: true } } },
      }),
      prisma.colunaQuadro.count(),
      prisma.colunaQuadro.count({ where: { papel: 'entrada' } }),
    ]);
    if (!coluna) return { error: 'Lista não encontrada.' };

    const bloqueio = bloqueioParaExcluirColuna({
      papel: coluna.papel,
      totalCartoes: coluna._count.servicos,
      totalColunas,
      totalEntradas,
    });
    if (bloqueio) return { error: MOTIVO_BLOQUEIO[bloqueio] };

    await prisma.colunaQuadro.delete({ where: { id } });
  } catch (error) {
    return { error: primeiroErro(error) };
  }

  revalidarQuadro();
  return { error: null };
}

// Arrastar listas: reescreve `ordem` de todas conforme a sequência recebida.
export async function reordenarColunas(input: { ordemIds: string[] }): Promise<ActionState> {
  await exigirAdmin();
  const parsed = reordenarColunasSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  try {
    await prisma.$transaction(
      parsed.data.ordemIds.map((id, indice) =>
        prisma.colunaQuadro.updateMany({ where: { id }, data: { ordem: indice } }),
      ),
    );
  } catch (error) {
    return { error: primeiroErro(error) };
  }

  revalidarQuadro();
  return { error: null };
}
