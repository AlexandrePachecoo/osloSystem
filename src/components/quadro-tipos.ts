import type { PapelColuna, Prioridade } from '@/generated/prisma/enums';

// Formatos que o servidor manda para o quadro. Ficam num módulo só porque
// board, lista, cartão e modal compartilham os mesmos dados — e porque Decimal
// e Date do Prisma não atravessam a fronteira servidor→cliente, então tudo o
// que é dinheiro ou data já chega formatado daqui.

export type EtiquetaResumo = {
  id: string;
  nome: string;
  cor: string;
};

export type ColunaResumo = {
  id: string;
  nome: string;
  cor: string;
  papel: PapelColuna;
};

export type CardServico = {
  id: string;
  titulo: string;
  colunaId: string;
  prioridade: Prioridade;
  etiquetas: EtiquetaResumo[];
  /** Valor já formatado para exibir. */
  valorFmt: string;
  /** Mesmo valor como número, para somar no cabeçalho da lista. */
  valor: number;
  responsavelNome: string | null;
  empresaNome: string | null;
  solicitanteNome: string | null;
  totalAnexos: number;
  totalNotas: number;
  totalOrcamentos: number;
  /** Dias desde o último movimento — o "está parado há" do cartão. */
  diasParado: number;
  /** Tem lembrete de inatividade em aberto. */
  temLembrete: boolean;
  /** Cartão em lista de papel `encerrado`: não está parado, está pronto. */
  encerrado: boolean;
};

// Cartão aberto no modal do quadro: tudo o que a página /servicos/[id] mostra,
// só que carregado sob demanda por Server Action (ver obterCartao).
export type CartaoDetalhe = {
  id: string;
  titulo: string;
  descricao: string;
  colunaId: string;
  prioridade: Prioridade;
  etiquetaIds: string[];
  /** Valor cru para o <input type="number"> ('' quando não há). */
  valor: string;
  responsavelId: string;
  empresaId: string;
  empresaNome: string;
  solicitanteNome: string;
  lembreteDias: string;
  criadoEmFmt: string;
  movidoEmFmt: string;
  podeExcluir: boolean;
  lembretes: { id: string; mensagem: string }[];
  orcamentos: {
    id: string;
    fornecedor: string;
    valor: string;
    observacoes: string | null;
    selecionado: boolean;
  }[];
  anexos: { id: string; nome: string; tipo: string; tamanho: number; dataFmt: string }[];
  notas: { id: string; texto: string; dataFmt: string }[];
  movimentos: { id: string; deNome: string | null; paraNome: string; dataFmt: string }[];
};

// Discriminado por `ok` para o cliente conseguir estreitar o tipo: com
// `error: string | null` o TypeScript não consegue separar os dois casos.
export type ResultadoCartao =
  | { ok: false; error: string }
  | { ok: true; cartao: CartaoDetalhe };

// Opções fixas dos selects do modal — carregadas uma vez com o quadro, não a
// cada cartão aberto.
export type OpcoesCartao = {
  funcionarios: { id: string; nome: string; funcao: string }[];
  empresas: { id: string; nome: string }[];
  storageDisponivel: boolean;
};

// A partir de quantos dias parados o selo de tempo fica alarmante. O quadro
// reaproveita o número no filtro "parados há N+ dias".
export const DIAS_ATENCAO = 7;
