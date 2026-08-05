import { z } from 'zod';
import { CategoriaServico, Prioridade, ServicoStatus } from '@/generated/prisma/enums';

export const prioridadeSchema = z.enum(Prioridade);
export const servicoStatusSchema = z.enum(ServicoStatus);
export const categoriaServicoSchema = z.enum(CategoriaServico);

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
  categoria: categoriaServicoSchema.default('outros'),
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
  // Dias sem mudança de status até avisar de novo (null = default global).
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

export const mudarStatusSchema = z.object({
  id: z.cuid(),
  paraStatus: servicoStatusSchema,
});

// "Adicionar um cartão" direto numa coluna do quadro (composer estilo Trello):
// só o título, e o status é o da coluna onde o cartão nasceu. O resto
// (categoria, prioridade, valor, responsável) se preenche depois, abrindo o
// cartão — a graça do composer é não sair do quadro para registrar o chamado.
export const cardRapidoSchema = z.object({
  titulo: z.string().trim().min(1, 'Escreva um título para o cartão').max(200),
  status: servicoStatusSchema,
});

// Drop de um card no quadro: o card muda de coluna e a coluna destino é
// reordenada. `ordemIds` é a lista completa de ids da coluna destino na ordem
// final desejada (já incluindo o card movido) — reescrever a coluna inteira é
// mais simples e não sofre drift de índices.
const ordemIdsSchema = z.array(z.cuid()).max(500, 'Coluna com cards demais para reordenar');

export const moverCardSchema = z.object({
  id: z.cuid(),
  paraStatus: servicoStatusSchema,
  ordemIds: ordemIdsSchema,
});

// Reordenação dentro da mesma coluna — sem mudança de status.
export const reordenarColunaSchema = z.object({
  status: servicoStatusSchema,
  ordemIds: ordemIdsSchema,
});

export type ServicoCreateInput = z.infer<typeof servicoCreateSchema>;
export type ServicoUpdateInput = z.infer<typeof servicoUpdateSchema>;
