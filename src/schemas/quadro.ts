import { z } from 'zod';
import { PapelColuna } from '@/generated/prisma/enums';
import { CORES } from '@/lib/cores';

// Entradas das listas e etiquetas do quadro — as duas coisas que o usuário
// cria e nomeia por conta própria.

export const papelColunaSchema = z.enum(PapelColuna);

// A cor tem de vir da paleta fechada: fora dela o Tailwind não teria a classe.
export const corSchema = z.enum(CORES);

const nomeSchema = z
  .string()
  .trim()
  .min(1, 'Dê um nome à lista')
  .max(40, 'Nome muito longo (máximo 40 caracteres)');

export const colunaCreateSchema = z.object({
  nome: nomeSchema,
  cor: corSchema.default('slate'),
  papel: papelColunaSchema.default('andamento'),
});

export const colunaUpdateSchema = z.object({
  id: z.cuid(),
  nome: nomeSchema,
  cor: corSchema,
  papel: papelColunaSchema,
});

export const colunaIdSchema = z.object({ id: z.cuid() });

// Reordenar listas: a lista completa de ids na ordem final desejada.
export const reordenarColunasSchema = z.object({
  ordemIds: z.array(z.cuid()).min(1).max(50, 'Colunas demais para reordenar'),
});

const nomeEtiquetaSchema = z
  .string()
  .trim()
  .min(1, 'Dê um nome à etiqueta')
  .max(30, 'Nome muito longo (máximo 30 caracteres)');

export const etiquetaCreateSchema = z.object({
  nome: nomeEtiquetaSchema,
  cor: corSchema.default('slate'),
});

export const etiquetaUpdateSchema = z.object({
  id: z.cuid(),
  nome: nomeEtiquetaSchema,
  cor: corSchema,
});

export const etiquetaIdSchema = z.object({ id: z.cuid() });

// Marcar/desmarcar uma etiqueta num cartão (o clique no seletor do cartão).
export const alternarEtiquetaSchema = z.object({
  servicoId: z.cuid(),
  etiquetaId: z.cuid(),
  aplicar: z.boolean(),
});
