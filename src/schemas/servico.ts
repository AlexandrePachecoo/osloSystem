import { z } from 'zod';
import { Prioridade } from '@/generated/prisma/enums';

export const prioridadeSchema = z.enum(Prioridade);

// Etiquetas aplicadas ao cartão. Vêm do <form> como vários campos de mesmo
// nome (formData.getAll), então a entrada pode ser uma string só.
const etiquetaIdsSchema = z
  .union([z.cuid(), z.array(z.cuid())])
  .transform((v) => (Array.isArray(v) ? v : [v]))
  .default([]);

export const servicoCreateSchema = z.object({
  titulo: z.string().trim().min(1, 'Título é obrigatório').max(200),
  descricao: z
    .string()
    .trim()
    .max(5000)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .default(null),
  valorOrcamento: z.coerce
    .number()
    .nonnegative('Valor não pode ser negativo')
    .nullable()
    .default(null),
  prioridade: prioridadeSchema.default('media'),
  // Coluna do quadro em que o cartão nasce.
  colunaId: z.cuid('Escolha uma lista do quadro'),
  etiquetaIds: etiquetaIdsSchema,
  empresaId: z
    .string()
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .default(null),
  // Responsável interno (funcionário). Vazio = ninguém designado.
  responsavelId: z
    .string()
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .default(null),
  // Morador que abriu o chamado — texto livre (ex.: "Maria (302)").
  solicitanteNome: z
    .string()
    .trim()
    .max(200)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .default(null),
  // Empresa não cadastrada (texto livre) — para orçamentos avulsos.
  empresaNome: z
    .string()
    .trim()
    .max(200)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .default(null),
  // Dias sem movimento até avisar de novo (null = default global).
  lembreteDias: z.coerce
    .number()
    .int('Use um número inteiro de dias')
    .positive('Dias deve ser maior que zero')
    .max(365)
    .nullable()
    .default(null),
});

export const servicoUpdateSchema = servicoCreateSchema.extend({
  id: z.cuid(),
});

// Mover um cartão para outra lista sem passar pelo arraste (menu do cartão,
// modal, assistente).
export const moverParaColunaSchema = z.object({
  id: z.cuid(),
  paraColunaId: z.cuid(),
});

// Drop de um card no quadro: o card muda de lista e a lista destino é
// reordenada. `ordemIds` é a lista completa de ids da coluna destino na ordem
// final desejada (já incluindo o card movido) — reescrever a coluna inteira é
// mais simples e não sofre drift de índices.
const ordemIdsSchema = z.array(z.cuid()).max(500, 'Lista com cartões demais para reordenar');

export const moverCardSchema = z.object({
  id: z.cuid(),
  paraColunaId: z.cuid(),
  ordemIds: ordemIdsSchema,
});

// Reordenação dentro da mesma lista — sem mudança de coluna.
export const reordenarColunaSchema = z.object({
  colunaId: z.cuid(),
  ordemIds: ordemIdsSchema,
});

// "Adicionar um cartão" direto numa lista do quadro (composer estilo Trello):
// só o título, e a lista é a que o cartão nasceu. O resto (etiquetas,
// prioridade, valor, responsável) se preenche depois, abrindo o cartão — a
// graça do composer é não sair do quadro para registrar o chamado.
export const cardRapidoSchema = z.object({
  titulo: z.string().trim().min(1, 'Escreva um título para o cartão').max(200),
  colunaId: z.cuid(),
});

export type ServicoCreateInput = z.infer<typeof servicoCreateSchema>;
export type ServicoUpdateInput = z.infer<typeof servicoUpdateSchema>;
