'use server';

import { exigirAdmin } from '@/lib/session-server';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { notaServicoCreateSchema, notaServicoIdSchema } from '@/schemas/anexo';
import type { ActionState } from '@/actions/servicos';

// Notas do card — histórico livre de anotações ("prestador reagendou para
// terça"). Sem máquina de estados: só criar e apagar.

export async function criarNotaServico(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await exigirAdmin();
  const parsed = notaServicoCreateSchema.safeParse({
    servicoId: formData.get('servicoId'),
    texto: formData.get('texto'),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const servico = await prisma.servico.findUnique({
    where: { id: parsed.data.servicoId },
    select: { id: true },
  });
  if (!servico) return { error: 'Serviço não encontrado' };

  await prisma.notaServico.create({ data: parsed.data });

  revalidatePath(`/servicos/${parsed.data.servicoId}`);
  revalidatePath('/quadro');
  return { error: null };
}

export async function excluirNotaServico(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await exigirAdmin();
  const parsed = notaServicoIdSchema.safeParse({ id: formData.get('id') });
  if (!parsed.success) return { error: 'Id inválido' };

  const nota = await prisma.notaServico.findUnique({ where: { id: parsed.data.id } });
  if (!nota) return { error: 'Nota não encontrada' };

  await prisma.notaServico.delete({ where: { id: nota.id } });

  revalidatePath(`/servicos/${nota.servicoId}`);
  revalidatePath('/quadro');
  return { error: null };
}
