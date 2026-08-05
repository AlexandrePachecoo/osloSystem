import type { Prioridade } from '@/generated/prisma/enums';

// Rótulos das colunas e das etiquetas saíram daqui: agora são dados que o
// usuário cria e edita (models ColunaQuadro e Etiqueta). Só a prioridade
// continua sendo um enum fixo do sistema.

export const PRIORIDADE_LABEL: Record<Prioridade, string> = {
  baixa: 'Baixa',
  media: 'Média',
  alta: 'Alta',
  urgente: 'Urgente',
};

// Da mais crítica para a menos crítica — usada nos resumos por prioridade.
export const PRIORIDADE_ORDEM: readonly Prioridade[] = [
  'urgente',
  'alta',
  'media',
  'baixa',
];

export function formatarMoeda(valor: unknown): string {
  if (valor === null || valor === undefined) return '—';
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
    Number(valor),
  );
}

const UM_DIA_MS = 24 * 60 * 60 * 1000;

// Dias inteiros entre `data` e agora — o "parado há N dias" do cartão. Fica
// aqui, e não no componente, porque ler o relógio durante o render é impuro:
// só rotas dinâmicas (que renderizam a cada requisição) devem chamar isto.
export function diasDesde(data: Date): number {
  return Math.max(0, Math.floor((Date.now() - data.getTime()) / UM_DIA_MS));
}

// Valor curto para caber no cabeçalho da coluna do quadro ("R$ 12,4 mil").
// Acima de mil vira abreviação; abaixo disso o valor cheio já é curto.
export function formatarMoedaCurta(valor: number): string {
  if (valor >= 1_000_000) return `R$ ${(valor / 1_000_000).toFixed(1).replace('.', ',')} mi`;
  if (valor >= 1_000) return `R$ ${(valor / 1_000).toFixed(1).replace('.', ',')} mil`;
  return formatarMoeda(valor);
}

// Iniciais para o avatar do card — "João da Silva" → "JS". Preposições ficam
// de fora para não virar "JD".
export function iniciais(nome: string): string {
  const partes = nome
    .trim()
    .split(/\s+/)
    .filter((p) => !['da', 'de', 'do', 'das', 'dos', 'e'].includes(p.toLowerCase()));
  const primeira = partes[0]?.[0] ?? '';
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : '';
  return (primeira + ultima).toUpperCase() || '?';
}

// Tamanho de anexo em unidade legível — KB até 1 MB, depois MB.
export function formatarTamanho(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatarData(data: Date): string {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(data);
}
