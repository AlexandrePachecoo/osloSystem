import type { CategoriaServico, Prioridade, ServicoStatus } from '@/generated/prisma/enums';

// Rótulos das colunas do quadro. `orcamento` é exibido como "Em cotação" —
// nome da coluna no quadro; o valor do enum segue sendo `orcamento`.
export const STATUS_LABEL: Record<ServicoStatus, string> = {
  triagem: 'Triagem',
  orcamento: 'Em cotação',
  aprovado: 'Aprovado',
  em_andamento: 'Em andamento',
  feito: 'Concluído',
  rejeitado: 'Rejeitado',
};

export const PRIORIDADE_LABEL: Record<Prioridade, string> = {
  baixa: 'Baixa',
  media: 'Média',
  alta: 'Alta',
  urgente: 'Urgente',
};

export const CATEGORIA_LABEL: Record<CategoriaServico, string> = {
  urgencia: '🚨 Urgência',
  manutencao: '🔧 Manutenção',
  limpeza: '🧹 Limpeza',
  documentacao: '📄 Documentação',
  outros: '📌 Outros',
};

// Ordem das colunas no quadro Kanban (e dos KPIs no painel).
export const STATUS_ORDEM: readonly ServicoStatus[] = [
  'triagem',
  'orcamento',
  'aprovado',
  'em_andamento',
  'feito',
  'rejeitado',
];

export const CATEGORIA_ORDEM: readonly CategoriaServico[] = [
  'urgencia',
  'manutencao',
  'limpeza',
  'documentacao',
  'outros',
];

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
