import type { ServicoStatus } from '@/generated/prisma/enums';

// Máquina de estados do Servico — as colunas do quadro Kanban. Função pura —
// sem Prisma, sem React — para a regra de negócio ficar testável e num lugar só.
//
//   triagem ──► orcamento ──► aprovado ──► em_andamento ──► feito
//      │            ▲            ▲             ▲              │
//      │            └────────────┴─────────────┴──────────────┘
//      │                  (voltas: correção de card arrastado errado)
//      └──► rejeitado ──► triagem   (reabrir chamado)
//
// Fluxo natural é para a frente; as voltas existem porque o quadro é
// arrastável e um drop na coluna errada precisa ser reversível. Toda
// transição — inclusive as de volta — grava ServicoStatusLog, então o
// histórico do card continua completo.
const TRANSICOES: Record<ServicoStatus, readonly ServicoStatus[]> = {
  triagem: ['orcamento', 'aprovado', 'rejeitado'],
  orcamento: ['aprovado', 'rejeitado'],
  aprovado: ['em_andamento', 'orcamento', 'rejeitado'],
  em_andamento: ['feito', 'aprovado'],
  feito: ['em_andamento'],
  rejeitado: ['triagem'],
};

// Encerrados: não aparecem como pendentes em relatórios/lembretes. Não são
// becos sem saída — dá para reabrir (ver TRANSICOES acima).
export const STATUS_TERMINAIS: readonly ServicoStatus[] = ['feito', 'rejeitado'];

// Começo do fluxo: nada foi contratado ainda, então excluir não perde
// histórico relevante.
const STATUS_INICIAIS: readonly ServicoStatus[] = ['triagem', 'orcamento'];

// Excluir é permitido só no começo do fluxo ou depois de encerrado; no meio
// (aprovado/em andamento) o serviço deve seguir o fluxo de status.
export function podeExcluirServico(status: ServicoStatus): boolean {
  return STATUS_TERMINAIS.includes(status) || STATUS_INICIAIS.includes(status);
}

export function transicoesValidas(de: ServicoStatus): readonly ServicoStatus[] {
  return TRANSICOES[de];
}

export function podeTransicionar(de: ServicoStatus, para: ServicoStatus): boolean {
  return TRANSICOES[de].includes(para);
}

export function validarTransicao(de: ServicoStatus, para: ServicoStatus): void {
  if (!podeTransicionar(de, para)) {
    throw new TransicaoInvalidaError(de, para);
  }
}

export class TransicaoInvalidaError extends Error {
  constructor(
    public readonly de: ServicoStatus,
    public readonly para: ServicoStatus,
  ) {
    super(`Transição de status inválida: ${de} → ${para}`);
    this.name = 'TransicaoInvalidaError';
  }
}
