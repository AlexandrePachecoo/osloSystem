'use server';

import { exigirAdmin } from '@/lib/session-server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import {
  validarTransicao,
  TransicaoInvalidaError,
  podeExcluirServico,
} from '@/domain/servico-status';
import {
  servicoCreateSchema,
  servicoUpdateSchema,
  mudarStatusSchema,
  moverCardSchema,
  reordenarColunaSchema,
  cardRapidoSchema,
} from '@/schemas/servico';
import type { Prisma } from '@/generated/prisma/client';
import type { ServicoStatus } from '@/generated/prisma/enums';

export type ActionState = { error: string | null };

function primeiroErro(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'Erro inesperado';
}

// Revalida todas as telas que mostram serviço: quadro, tabela, detalhe,
// lembretes e painel. Usada por toda mudança de status.
function revalidarServico(id: string) {
  revalidatePath('/quadro');
  revalidatePath('/servicos');
  revalidatePath(`/servicos/${id}`);
  revalidatePath('/lembretes');
  revalidatePath('/');
}

// Aplica UMA transição de status dentro de uma transação: valida a máquina de
// estados, grava o log e resolve lembretes de inatividade pendentes (o serviço
// andou). Compartilhada por "mudar status" (select) e "mover card" (drag).
async function aplicarTransicao(
  tx: Prisma.TransactionClient,
  id: string,
  paraStatus: ServicoStatus,
) {
  const servico = await tx.servico.findUniqueOrThrow({
    where: { id },
    select: { status: true },
  });
  // Drop na própria coluna não é transição — só reordenação.
  if (servico.status === paraStatus) return;

  validarTransicao(servico.status, paraStatus);

  await tx.servico.update({
    where: { id },
    data: { status: paraStatus, statusChangedAt: new Date() },
  });
  await tx.servicoStatusLog.create({
    data: { servicoId: id, deStatus: servico.status, paraStatus },
  });
  await tx.lembrete.updateMany({
    where: { servicoId: id, resolvido: false },
    data: { resolvido: true },
  });
}

// Reescreve o campo `ordem` de uma coluna inteira conforme a lista de ids.
// Ids que não existem mais (card excluído noutra aba) são simplesmente
// ignorados pelo updateMany.
async function reescreverOrdem(tx: Prisma.TransactionClient, ordemIds: readonly string[]) {
  await Promise.all(
    ordemIds.map((servicoId, indice) =>
      tx.servico.updateMany({ where: { id: servicoId }, data: { ordem: indice } }),
    ),
  );
}

export async function criarServico(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await exigirAdmin();
  const parsed = servicoCreateSchema.safeParse({
    titulo: formData.get('titulo'),
    descricao: formData.get('descricao'),
    valorOrcamento: formData.get('valorOrcamento') || null,
    prioridade: formData.get('prioridade'),
    categoria: formData.get('categoria'),
    empresaId: formData.get('empresaId'),
    empresaNome: formData.get('empresaNome'),
    responsavelId: formData.get('responsavelId'),
    solicitanteNome: formData.get('solicitanteNome'),
    lembreteDias: formData.get('lembreteDias') || null,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }
  // Empresa cadastrada tem precedência sobre o nome livre.
  if (parsed.data.empresaId) parsed.data.empresaNome = null;

  const servico = await prisma.$transaction(async (tx) => {
    const criado = await tx.servico.create({ data: parsed.data });
    await tx.servicoStatusLog.create({
      data: { servicoId: criado.id, deStatus: null, paraStatus: criado.status },
    });
    return criado;
  });

  revalidatePath('/quadro');
  revalidatePath('/servicos');
  redirect(`/servicos/${servico.id}`);
}

// "Adicionar um cartão" no rodapé de uma coluna do quadro. Cria o serviço já na
// coluna clicada (sem passar pelo formulário completo) e devolve o id para o
// quadro poder oferecer "abrir o cartão". Entra no FIM da coluna, como no
// Trello: `ordem` = maior ordem da coluna + 1.
export async function criarCardRapido(input: {
  titulo: string;
  status: ServicoStatus;
}): Promise<ActionState & { id?: string }> {
  await exigirAdmin();
  const parsed = cardRapidoSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }
  const { titulo, status } = parsed.data;

  try {
    const criado = await prisma.$transaction(async (tx) => {
      const ultimo = await tx.servico.findFirst({
        where: { status },
        orderBy: { ordem: 'desc' },
        select: { ordem: true },
      });
      const servico = await tx.servico.create({
        data: { titulo, status, ordem: (ultimo?.ordem ?? -1) + 1 },
      });
      await tx.servicoStatusLog.create({
        data: { servicoId: servico.id, deStatus: null, paraStatus: status },
      });
      return servico;
    });

    revalidatePath('/quadro');
    revalidatePath('/servicos');
    revalidatePath('/');
    return { error: null, id: criado.id };
  } catch (error) {
    return { error: primeiroErro(error) };
  }
}

export async function atualizarServico(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await exigirAdmin();
  const parsed = servicoUpdateSchema.safeParse({
    id: formData.get('id'),
    titulo: formData.get('titulo'),
    descricao: formData.get('descricao'),
    valorOrcamento: formData.get('valorOrcamento') || null,
    prioridade: formData.get('prioridade'),
    categoria: formData.get('categoria'),
    empresaId: formData.get('empresaId'),
    empresaNome: formData.get('empresaNome'),
    responsavelId: formData.get('responsavelId'),
    solicitanteNome: formData.get('solicitanteNome'),
    lembreteDias: formData.get('lembreteDias') || null,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }
  if (parsed.data.empresaId) parsed.data.empresaNome = null;

  const { id, ...data } = parsed.data;
  await prisma.servico.update({ where: { id }, data });

  revalidatePath('/quadro');
  revalidatePath('/servicos');
  revalidatePath(`/servicos/${id}`);
  redirect(`/servicos/${id}`);
}

export async function mudarStatusServico(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await exigirAdmin();
  const parsed = mudarStatusSchema.safeParse({
    id: formData.get('id'),
    paraStatus: formData.get('paraStatus'),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }
  const { id, paraStatus } = parsed.data;

  try {
    await prisma.$transaction((tx) => aplicarTransicao(tx, id, paraStatus));
  } catch (error) {
    if (error instanceof TransicaoInvalidaError) {
      return { error: error.message };
    }
    return { error: primeiroErro(error) };
  }

  revalidarServico(id);
  return { error: null };
}

// Drop de um card no quadro Kanban: muda a coluna (se mudou) e reescreve a
// ordem da coluna destino. Chamada direto do cliente (não por <form>), então
// recebe os dados tipados em vez de FormData.
export async function moverCardServico(input: {
  id: string;
  paraStatus: ServicoStatus;
  ordemIds: string[];
}): Promise<ActionState> {
  await exigirAdmin();
  const parsed = moverCardSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }
  const { id, paraStatus, ordemIds } = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      await aplicarTransicao(tx, id, paraStatus);
      await reescreverOrdem(tx, ordemIds);
    });
  } catch (error) {
    if (error instanceof TransicaoInvalidaError) {
      return { error: error.message };
    }
    return { error: primeiroErro(error) };
  }

  revalidarServico(id);
  return { error: null };
}

// Reordenação dentro da mesma coluna: só posição, sem transição nem log.
export async function reordenarColunaServicos(input: {
  status: ServicoStatus;
  ordemIds: string[];
}): Promise<ActionState> {
  await exigirAdmin();
  const parsed = reordenarColunaSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  try {
    await prisma.$transaction((tx) => reescreverOrdem(tx, parsed.data.ordemIds));
  } catch (error) {
    return { error: primeiroErro(error) };
  }

  revalidatePath('/quadro');
  return { error: null };
}

export async function excluirServico(formData: FormData): Promise<void> {
  await exigirAdmin();
  const id = String(formData.get('id') ?? '');
  if (!id) return;
  // Só permite excluir serviços encerrados ou que ainda não saíram do começo
  // do fluxo (triagem/cotação) — os demais devem passar pelo fluxo de status
  // para manter o histórico coerente.
  const servico = await prisma.servico.findUnique({ where: { id }, select: { status: true } });
  if (!servico) return;
  if (!podeExcluirServico(servico.status)) return;
  await prisma.servico.delete({ where: { id } });
  revalidatePath('/quadro');
  revalidatePath('/servicos');
  redirect('/quadro');
}
