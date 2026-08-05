'use server';

import { exigirAdmin } from '@/lib/session-server';
import { revalidatePath } from 'next/cache';
import { randomUUID } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { enviarArquivo, removerArquivo, storageConfigurado } from '@/lib/storage';
import { anexoUploadSchema, anexoIdSchema } from '@/schemas/anexo';
import type { ActionState } from '@/actions/servicos';

// Anexos do card: foto de avaria, nota fiscal, cotação em PDF. O binário vai
// para um bucket privado do Supabase Storage (src/lib/storage.ts) e aqui fica
// só o metadado — assim a listagem do card não depende do Storage.

// Nome seguro para compor o caminho no bucket: sem acentos, sem espaço, sem
// caractere que atrapalhe URL. O nome original continua salvo em `nome`.
function slugArquivo(nome: string): string {
  const slug = nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9.]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 80);
  return slug || 'arquivo';
}

export async function enviarAnexo(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await exigirAdmin();

  if (!storageConfigurado()) {
    return { error: 'Storage de anexos não configurado (SUPABASE_URL / SERVICE_ROLE_KEY).' };
  }

  const parsed = anexoUploadSchema.safeParse({
    servicoId: formData.get('servicoId'),
    arquivo: formData.get('arquivo'),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }
  const { servicoId, arquivo } = parsed.data;

  const servico = await prisma.servico.findUnique({
    where: { id: servicoId },
    select: { id: true },
  });
  if (!servico) return { error: 'Serviço não encontrado' };

  const caminho = `servicos/${servicoId}/${randomUUID()}-${slugArquivo(arquivo.name)}`;

  // Sobe o arquivo ANTES de gravar o metadado: se o upload falhar, não fica
  // registro apontando para um objeto que não existe.
  try {
    await enviarArquivo(caminho, arquivo);
  } catch (erro) {
    console.error('[anexos] falha no upload:', erro);
    return { error: 'Falha ao enviar o arquivo. Tente novamente.' };
  }

  await prisma.anexoServico.create({
    data: {
      servicoId,
      nome: arquivo.name,
      caminho,
      tipo: arquivo.type,
      tamanho: arquivo.size,
    },
  });

  revalidatePath(`/servicos/${servicoId}`);
  revalidatePath('/quadro');
  return { error: null };
}

export async function excluirAnexo(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await exigirAdmin();
  const parsed = anexoIdSchema.safeParse({ id: formData.get('id') });
  if (!parsed.success) return { error: 'Id inválido' };

  const anexo = await prisma.anexoServico.findUnique({ where: { id: parsed.data.id } });
  if (!anexo) return { error: 'Anexo não encontrado' };

  // Apaga o objeto primeiro; se o Storage falhar, o metadado fica e o admin
  // pode tentar de novo (melhor que órfão invisível no bucket).
  try {
    await removerArquivo(anexo.caminho);
  } catch (erro) {
    console.error('[anexos] falha ao remover do storage:', erro);
    return { error: 'Falha ao remover o arquivo do storage. Tente novamente.' };
  }

  await prisma.anexoServico.delete({ where: { id: anexo.id } });

  revalidatePath(`/servicos/${anexo.servicoId}`);
  revalidatePath('/quadro');
  return { error: null };
}
