import type { PapelColuna } from '@/generated/prisma/enums';

// Regras puras das colunas do quadro — sem Prisma, sem React.
//
// As colunas em si são criadas pelo usuário (nome, cor, posição), então não
// existe mais máquina de estados: um cartão vai de qualquer coluna para
// qualquer outra, como no Trello. O que o sistema precisa saber de cada coluna
// é o *papel* dela, e é disso que tratam as funções abaixo.
//
// Todo movimento continua gravando `ServicoMovimento`, então o histórico do
// cartão segue completo mesmo com colunas renomeadas ou apagadas depois.

export const PAPEL_ORDEM: readonly PapelColuna[] = ['entrada', 'andamento', 'encerrado'];

export const PAPEL_LABEL: Record<PapelColuna, string> = {
  entrada: 'Entrada de chamados',
  andamento: 'Em andamento',
  encerrado: 'Encerrado',
};

export const PAPEL_DESCRICAO: Record<PapelColuna, string> = {
  entrada:
    'Chamado novo cai aqui — o do WhatsApp inclusive. Só uma lista pode ter este papel.',
  andamento: 'Trabalho em curso: conta como pendência e gera lembrete de inatividade.',
  encerrado: 'Fim de linha: sai das pendências e para de gerar lembrete.',
};

// Cartão em coluna encerrada está fora do fluxo: não conta como pendência, não
// gera lembrete de inatividade e não entra no contexto da IA.
export function estaEncerrado(papel: PapelColuna): boolean {
  return papel === 'encerrado';
}

// Excluir é permitido no começo do fluxo (entrada) ou depois de encerrado; no
// meio do caminho o cartão deve seguir andando, para o histórico ficar coerente.
export function podeExcluirCartao(papel: PapelColuna): boolean {
  return papel === 'entrada' || papel === 'encerrado';
}

export type BloqueioExclusaoColuna = 'tem_cartoes' | 'ultima_coluna' | 'unica_entrada';

export const MOTIVO_BLOQUEIO: Record<BloqueioExclusaoColuna, string> = {
  tem_cartoes: 'Esvazie a lista antes de excluí-la — mova os cartões para outra.',
  ultima_coluna: 'O quadro precisa de pelo menos uma lista.',
  unica_entrada:
    'Esta é a única lista de entrada. Defina outra como entrada antes de excluir esta.',
};

/**
 * Por que esta coluna não pode ser excluída — ou null quando pode.
 *
 * Sem lista de entrada os chamados do WhatsApp não teriam onde cair, e sem
 * nenhuma lista o quadro deixaria de existir; por isso os dois casos são
 * bloqueios, não avisos.
 */
export function bloqueioParaExcluirColuna(coluna: {
  papel: PapelColuna;
  totalCartoes: number;
  totalColunas: number;
  totalEntradas: number;
}): BloqueioExclusaoColuna | null {
  if (coluna.totalCartoes > 0) return 'tem_cartoes';
  if (coluna.totalColunas <= 1) return 'ultima_coluna';
  if (coluna.papel === 'entrada' && coluna.totalEntradas <= 1) return 'unica_entrada';
  return null;
}
