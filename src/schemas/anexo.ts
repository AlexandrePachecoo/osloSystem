import { z } from 'zod';

// Limites do upload de anexo. Fotos de celular passam bem de 5 MB, então 10 MB
// é a folga; acima disso o Server Action da Vercel também começa a reclamar.
const TAMANHO_MAXIMO = 10 * 1024 * 1024;

// Só o que o card precisa: imagem (foto de avaria) e PDF (nota fiscal, cotação).
function tipoPermitido(tipo: string): boolean {
  return tipo.startsWith('image/') || tipo === 'application/pdf';
}

export const anexoUploadSchema = z.object({
  servicoId: z.cuid(),
  arquivo: z
    .instanceof(File)
    .refine((f) => f.size > 0, 'Escolha um arquivo')
    .refine((f) => f.size <= TAMANHO_MAXIMO, 'Arquivo maior que 10 MB')
    .refine((f) => tipoPermitido(f.type), 'Só imagem ou PDF'),
});

export const anexoIdSchema = z.object({ id: z.cuid() });

export const notaServicoCreateSchema = z.object({
  servicoId: z.cuid(),
  texto: z.string().trim().min(1, 'Escreva a nota').max(2000),
});

export const notaServicoIdSchema = z.object({ id: z.cuid() });
