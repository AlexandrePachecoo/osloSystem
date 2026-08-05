'use server';

import { exigirAdmin } from '@/lib/session-server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { podeExcluirCartao } from '@/domain/coluna';
import {
  servicoCreateSchema,
  servicoUpdateSchema,
  moverParaColunaSchema,
  moverCardSchema,
  reordenarColunaSchema,
  cardRapidoSchema,
} from '@/schemas/servico';
import { formatarData } from '@/lib/format';
import type { Prisma } from '@/generated/prisma/client';
import type { ActionState } from '@/lib/action-state';
import type { ResultadoCartao } from '@/components/quadro-tipos';


function primeiroErro(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'Erro inesperado';
}

// Revalida todas as telas que mostram serviço: quadro, tabela, detalhe,
// lembretes e painel. Usada por toda mudança de coluna.
function revalidarServico(id: string) {
  revalidatePath('/quadro');
  revalidatePath('/servicos');
  revalidatePath(`/servicos/${id}`);
  revalidatePath('/lembretes');
  revalidatePath('/');
}

// Move UM cartão de lista dentro de uma transação: grava o movimento (com o
// nome das colunas, para o histórico sobreviver a renomear/apagar) e resolve
// lembretes de inatividade pendentes (o cartão andou).
//
// Não há mais transição proibida: as listas são do usuário, então qualquer
// destino vale — como no Trello. O histórico é que conta a viagem.
async function aplicarMovimento(
  tx: Prisma.TransactionClient,
  id: string,
  paraColunaId: string,
) {
  const servico = await tx.servico.findUniqueOrThrow({
    where: { id },
    select: { colunaId: true, coluna: { select: { nome: true } } },
  });
  // Drop na própria lista não é movimento — só reordenação.
  if (servico.colunaId === paraColunaId) return;

  const destino = await tx.colunaQuadro.findUnique({
    where: { id: paraColunaId },
    select: { nome: true },
  });
  if (!destino) throw new Error('Lista de destino não existe mais.');

  await tx.servico.update({
    where: { id },
    data: { colunaId: paraColunaId, movidoEm: new Date() },
  });
  await tx.servicoMovimento.create({
    data: {
      servicoId: id,
      deColunaId: servico.colunaId,
      deNome: servico.coluna.nome,
      paraColunaId,
      paraNome: destino.nome,
    },
  });
  await tx.lembrete.updateMany({
    where: { servicoId: id, resolvido: false },
    data: { resolvido: true },
  });
}

// Reescreve o campo `ordem` de uma lista inteira conforme a sequência de ids.
// Ids que não existem mais (cartão excluído noutra aba) são simplesmente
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
    colunaId: formData.get('colunaId'),
    etiquetaIds: formData.getAll('etiquetaIds'),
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
  const { etiquetaIds, ...dados } = parsed.data;

  const servico = await prisma.$transaction(async (tx) => {
    const coluna = await tx.colunaQuadro.findUnique({
      where: { id: dados.colunaId },
      select: { nome: true },
    });
    if (!coluna) throw new Error('Escolha uma lista do quadro.');

    const criado = await tx.servico.create({
      data: {
        ...dados,
        etiquetas: { connect: etiquetaIds.map((id) => ({ id })) },
      },
    });
    await tx.servicoMovimento.create({
      data: { servicoId: criado.id, paraColunaId: dados.colunaId, paraNome: coluna.nome },
    });
    return criado;
  });

  revalidatePath('/quadro');
  revalidatePath('/servicos');
  redirect(`/servicos/${servico.id}`);
}

// "Adicionar um cartão" no rodapé de uma lista do quadro. Cria o serviço já na
// lista clicada (sem passar pelo formulário completo) e devolve o id para o
// quadro poder abrir o cartão em seguida. Entra no FIM da lista, como no
// Trello: `ordem` = maior ordem da lista + 1.
export async function criarCardRapido(input: {
  titulo: string;
  colunaId: string;
}): Promise<ActionState & { id?: string }> {
  await exigirAdmin();
  const parsed = cardRapidoSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }
  const { titulo, colunaId } = parsed.data;

  try {
    const criado = await prisma.$transaction(async (tx) => {
      const coluna = await tx.colunaQuadro.findUnique({
        where: { id: colunaId },
        select: { nome: true },
      });
      if (!coluna) throw new Error('Esta lista não existe mais.');

      const ultimo = await tx.servico.findFirst({
        where: { colunaId },
        orderBy: { ordem: 'desc' },
        select: { ordem: true },
      });
      const servico = await tx.servico.create({
        data: { titulo, colunaId, ordem: (ultimo?.ordem ?? -1) + 1 },
      });
      await tx.servicoMovimento.create({
        data: { servicoId: servico.id, paraColunaId: colunaId, paraNome: coluna.nome },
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

// Grava a edição de um cartão. Compartilhada pelo formulário da página inteira
// (que redireciona no fim) e pelo modal do quadro (que fica onde está).
async function gravarEdicao(entrada: unknown): Promise<ActionState> {
  const parsed = servicoUpdateSchema.safeParse(entrada);
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }
  // Empresa cadastrada tem precedência sobre o nome livre.
  if (parsed.data.empresaId) parsed.data.empresaNome = null;

  const { id, etiquetaIds, colunaId, ...dados } = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      // Trocar a lista pela edição conta como movimento: passa pelo mesmo
      // caminho do arraste, para gravar histórico e encerrar lembretes.
      await aplicarMovimento(tx, id, colunaId);
      await tx.servico.update({
        where: { id },
        data: { ...dados, etiquetas: { set: etiquetaIds.map((e) => ({ id: e })) } },
      });
    });
  } catch (error) {
    return { error: primeiroErro(error) };
  }

  revalidarServico(id);
  return { error: null };
}

export async function atualizarServico(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await exigirAdmin();
  const id = String(formData.get('id') ?? '');
  const resultado = await gravarEdicao({
    id,
    titulo: formData.get('titulo'),
    descricao: formData.get('descricao'),
    valorOrcamento: formData.get('valorOrcamento') || null,
    prioridade: formData.get('prioridade'),
    colunaId: formData.get('colunaId'),
    etiquetaIds: formData.getAll('etiquetaIds'),
    empresaId: formData.get('empresaId'),
    empresaNome: formData.get('empresaNome'),
    responsavelId: formData.get('responsavelId'),
    solicitanteNome: formData.get('solicitanteNome'),
    lembreteDias: formData.get('lembreteDias') || null,
  });
  if (resultado.error) return resultado;
  redirect(`/servicos/${id}`);
}

// Salvar pelo modal do quadro: mesmo efeito, sem sair da página.
export async function salvarCartao(input: {
  id: string;
  titulo: string;
  descricao: string;
  valorOrcamento: string | null;
  prioridade: string;
  colunaId: string;
  etiquetaIds: string[];
  empresaId: string;
  empresaNome: string;
  responsavelId: string;
  solicitanteNome: string;
  lembreteDias: string | null;
}): Promise<ActionState> {
  await exigirAdmin();
  return gravarEdicao(input);
}

// Mover pelo menu do cartão / modal / assistente — sem reordenar a lista.
export async function moverServicoParaColuna(input: {
  id: string;
  paraColunaId: string;
}): Promise<ActionState> {
  await exigirAdmin();
  const parsed = moverParaColunaSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }
  const { id, paraColunaId } = parsed.data;

  try {
    await prisma.$transaction((tx) => aplicarMovimento(tx, id, paraColunaId));
  } catch (error) {
    return { error: primeiroErro(error) };
  }

  revalidarServico(id);
  return { error: null };
}

// Drop de um card no quadro Kanban: muda de lista (se mudou) e reescreve a
// ordem da lista destino. Chamada direto do cliente (não por <form>), então
// recebe os dados tipados em vez de FormData.
export async function moverCardServico(input: {
  id: string;
  paraColunaId: string;
  ordemIds: string[];
}): Promise<ActionState> {
  await exigirAdmin();
  const parsed = moverCardSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }
  const { id, paraColunaId, ordemIds } = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      await aplicarMovimento(tx, id, paraColunaId);
      await reescreverOrdem(tx, ordemIds);
    });
  } catch (error) {
    return { error: primeiroErro(error) };
  }

  revalidarServico(id);
  return { error: null };
}

// Reordenação dentro da mesma lista: só posição, sem movimento nem histórico.
export async function reordenarColunaServicos(input: {
  colunaId: string;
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

// Carrega o cartão inteiro para o modal do quadro. O board só recebe o resumo
// de cada cartão (senão a página inicial carregaria descrição, anexos e notas
// de todos); o detalhe vem sob demanda, quando o cartão é aberto.
export async function obterCartao(id: string): Promise<ResultadoCartao> {
  await exigirAdmin();
  if (!id) return { ok: false, error: 'Cartão não informado.' };

  const servico = await prisma.servico.findUnique({
    where: { id },
    include: {
      coluna: { select: { papel: true } },
      etiquetas: { select: { id: true } },
      lembretes: { where: { resolvido: false }, select: { id: true, mensagem: true } },
      orcamentos: { orderBy: [{ selecionado: 'desc' }, { valor: 'asc' }] },
      anexos: { orderBy: { createdAt: 'desc' } },
      notas: { orderBy: { createdAt: 'desc' } },
      movimentos: { orderBy: { createdAt: 'desc' } },
    },
  });
  if (!servico) return { ok: false, error: 'Cartão não encontrado.' };

  return {
    ok: true,
    cartao: {
      id: servico.id,
      titulo: servico.titulo,
      descricao: servico.descricao ?? '',
      colunaId: servico.colunaId,
      prioridade: servico.prioridade,
      etiquetaIds: servico.etiquetas.map((e) => e.id),
      // Decimal do Prisma não atravessa servidor→cliente: vira string, que é
      // o que o <input type="number"> quer de qualquer forma.
      valor: servico.valorOrcamento?.toString() ?? '',
      responsavelId: servico.responsavelId ?? '',
      empresaId: servico.empresaId ?? '',
      empresaNome: servico.empresaNome ?? '',
      solicitanteNome: servico.solicitanteNome ?? '',
      lembreteDias: servico.lembreteDias?.toString() ?? '',
      criadoEmFmt: formatarData(servico.createdAt),
      movidoEmFmt: formatarData(servico.movidoEm),
      podeExcluir: podeExcluirCartao(servico.coluna.papel),
      lembretes: servico.lembretes,
      orcamentos: servico.orcamentos.map((o) => ({
        id: o.id,
        fornecedor: o.fornecedor,
        valor: o.valor.toString(),
        observacoes: o.observacoes,
        selecionado: o.selecionado,
      })),
      anexos: servico.anexos.map((a) => ({
        id: a.id,
        nome: a.nome,
        tipo: a.tipo,
        tamanho: a.tamanho,
        dataFmt: formatarData(a.createdAt),
      })),
      notas: servico.notas.map((n) => ({
        id: n.id,
        texto: n.texto,
        dataFmt: formatarData(n.createdAt),
      })),
      movimentos: servico.movimentos.map((m) => ({
        id: m.id,
        deNome: m.deNome,
        paraNome: m.paraNome,
        dataFmt: formatarData(m.createdAt),
      })),
    },
  };
}

// Excluir pelo modal: mesma regra do botão da página, mas sem redirecionar —
// quem fecha o modal é o quadro.
export async function excluirCartao(input: { id: string }): Promise<ActionState> {
  await exigirAdmin();
  const servico = await prisma.servico.findUnique({
    where: { id: input.id },
    select: { coluna: { select: { papel: true } } },
  });
  if (!servico) return { error: 'Cartão não encontrado.' };
  if (!podeExcluirCartao(servico.coluna.papel)) {
    return {
      error:
        'Só dá para excluir cartão que está na entrada ou já encerrado. Mova-o antes.',
    };
  }

  try {
    await prisma.servico.delete({ where: { id: input.id } });
  } catch (error) {
    return { error: primeiroErro(error) };
  }

  revalidarServico(input.id);
  return { error: null };
}

export async function excluirServico(formData: FormData): Promise<void> {
  await exigirAdmin();
  const id = String(formData.get('id') ?? '');
  if (!id) return;
  // Só permite excluir cartões encerrados ou que ainda não saíram da entrada —
  // os demais devem seguir o fluxo para manter o histórico coerente.
  const servico = await prisma.servico.findUnique({
    where: { id },
    select: { coluna: { select: { papel: true } } },
  });
  if (!servico) return;
  if (!podeExcluirCartao(servico.coluna.papel)) return;
  await prisma.servico.delete({ where: { id } });
  revalidatePath('/quadro');
  revalidatePath('/servicos');
  redirect('/quadro');
}
