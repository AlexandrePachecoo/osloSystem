'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { exigirAdmin } from '@/lib/session-server';
import {
  alternarEtiquetaSchema,
  etiquetaCreateSchema,
  etiquetaIdSchema,
  etiquetaUpdateSchema,
} from '@/schemas/quadro';
import type { ActionState } from '@/lib/action-state';


// Etiquetas do cartão (as "labels" do Trello): nome e cor escolhidos pelo
// usuário, e um cartão pode ter várias.

function revalidarEtiquetas(servicoId?: string) {
  revalidatePath('/quadro');
  revalidatePath('/servicos');
  if (servicoId) revalidatePath(`/servicos/${servicoId}`);
}

function primeiroErro(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'Erro inesperado';
}

export async function criarEtiqueta(input: {
  nome: string;
  cor?: string;
}): Promise<ActionState & { id?: string }> {
  await exigirAdmin();
  const parsed = etiquetaCreateSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  try {
    const ultima = await prisma.etiqueta.findFirst({
      orderBy: { ordem: 'desc' },
      select: { ordem: true },
    });
    const criada = await prisma.etiqueta.create({
      data: { ...parsed.data, ordem: (ultima?.ordem ?? -1) + 1 },
    });
    revalidarEtiquetas();
    return { error: null, id: criada.id };
  } catch (error) {
    return { error: primeiroErro(error) };
  }
}

export async function atualizarEtiqueta(input: {
  id: string;
  nome: string;
  cor: string;
}): Promise<ActionState> {
  await exigirAdmin();
  const parsed = etiquetaUpdateSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, ...dados } = parsed.data;

  try {
    await prisma.etiqueta.update({ where: { id }, data: dados });
  } catch (error) {
    return { error: primeiroErro(error) };
  }

  revalidarEtiquetas();
  return { error: null };
}

// Excluir a etiqueta a tira de todos os cartões (a relação N:N é apagada em
// cascata) — nenhum cartão é perdido junto.
export async function excluirEtiqueta(input: { id: string }): Promise<ActionState> {
  await exigirAdmin();
  const parsed = etiquetaIdSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  try {
    await prisma.etiqueta.delete({ where: { id: parsed.data.id } });
  } catch (error) {
    return { error: primeiroErro(error) };
  }

  revalidarEtiquetas();
  return { error: null };
}

// Clique no seletor de etiquetas do cartão.
export async function alternarEtiquetaNoCard(input: {
  servicoId: string;
  etiquetaId: string;
  aplicar: boolean;
}): Promise<ActionState> {
  await exigirAdmin();
  const parsed = alternarEtiquetaSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { servicoId, etiquetaId, aplicar } = parsed.data;

  try {
    await prisma.servico.update({
      where: { id: servicoId },
      data: {
        etiquetas: aplicar
          ? { connect: { id: etiquetaId } }
          : { disconnect: { id: etiquetaId } },
      },
    });
  } catch (error) {
    return { error: primeiroErro(error) };
  }

  revalidarEtiquetas(servicoId);
  return { error: null };
}
