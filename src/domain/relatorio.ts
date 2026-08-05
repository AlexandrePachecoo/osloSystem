import type { Prioridade } from '@/generated/prisma/enums';
import { PRIORIDADE_LABEL, PRIORIDADE_ORDEM } from '@/lib/format';

// Funções puras do relatório semanal — sem Prisma, sem I/O — para o cálculo
// de período e a montagem do resumo serem testáveis isoladamente.

// Brasil não tem mais horário de verão: BRT é UTC-3 fixo.
const BRT_OFFSET_MS = 3 * 60 * 60 * 1000;
const DIA_MS = 24 * 60 * 60 * 1000;

export type Periodo = { inicio: Date; fim: Date };

/**
 * Semana corrente no fuso de São Paulo: segunda 00:00 BRT (inclusive)
 * até a segunda seguinte 00:00 BRT (exclusive). Determinística para
 * qualquer instante dentro da mesma semana — é isso que torna o cron
 * idempotente (mesmo período ⇒ mesmo registro).
 */
export function semanaAtualBRT(agora: Date = new Date()): Periodo {
  const deslocado = new Date(agora.getTime() - BRT_OFFSET_MS);
  const diasDesdeSegunda = (deslocado.getUTCDay() + 6) % 7;
  const segundaBRT = Date.UTC(
    deslocado.getUTCFullYear(),
    deslocado.getUTCMonth(),
    deslocado.getUTCDate() - diasDesdeSegunda,
  );
  const inicio = new Date(segundaBRT + BRT_OFFSET_MS);
  return { inicio, fim: new Date(inicio.getTime() + 7 * DIA_MS) };
}

export type RelatorioDados = {
  // Uma entrada por lista do quadro, na ordem em que apareciam. É snapshot: as
  // listas são criadas e renomeadas pelo usuário, então o relatório guarda o
  // nome que elas tinham na semana, e não um id que pode sumir.
  porColuna: { nome: string; total: number }[];
  prioridadesPendentes: {
    id: string;
    titulo: string;
    prioridade: Prioridade;
    coluna: string;
  }[];
  // servicoTitulo null = lembrete avulso (sem serviço vinculado)
  lembretesAtivos: { servicoTitulo: string | null; mensagem: string; criadoEm: string }[];
  estoqueAbaixoMinimo: {
    nome: string;
    quantidade: number;
    quantidadeMinima: number;
    unidade: string;
  }[];
  mudancasNaSemana: {
    servicoTitulo: string;
    de: string | null;
    para: string;
    em: string;
  }[];
  // Movimento da portaria na semana. Opcional/ausente em relatórios antigos,
  // gerados antes deste recurso.
  portaria?: {
    ocorrencias: { colaborador: string; texto: string; em: string }[];
    entregues: number;
    pendentes: number;
    relatoriosEnviados: number;
  };
  // Atividade do grupo de WhatsApp na semana. Opcional/ausente em relatórios
  // antigos.
  whatsapp?: {
    total: number;
    porPrioridade: Record<Prioridade, number>;
    destaques: { autor: string; prioridade: Prioridade | null; texto: string; em: string }[];
  };
  // Resumo executivo + insights gerados por IA a partir dos dados acima.
  // Opcional: null/ausente quando a IA está indisponível (ou em relatórios
  // antigos, gerados antes deste recurso).
  resumoIA?: string | null;
};

function dataCurtaBRT(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(iso));
}

export function montarResumoMarkdown(dados: RelatorioDados, periodo: Periodo): string {
  const fmt = new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  });
  // fim é exclusivo (segunda 00:00); exibe até domingo
  const fimExibicao = new Date(periodo.fim.getTime() - DIA_MS);
  const linhas: string[] = [];

  linhas.push(`# Relatório semanal do condomínio`);
  linhas.push(`Período: ${fmt.format(periodo.inicio)} a ${fmt.format(fimExibicao)}`);
  linhas.push('');

  linhas.push('## Serviços por lista do quadro');
  for (const coluna of dados.porColuna) {
    linhas.push(`- ${coluna.nome}: ${coluna.total}`);
  }
  linhas.push('');

  linhas.push('## Prioridades pendentes (alta/urgente)');
  if (dados.prioridadesPendentes.length === 0) {
    linhas.push('Nenhum serviço de prioridade alta ou urgente pendente.');
  } else {
    for (const s of dados.prioridadesPendentes) {
      linhas.push(`- **${s.titulo}** — ${PRIORIDADE_LABEL[s.prioridade]}, ${s.coluna}`);
    }
  }
  linhas.push('');

  linhas.push('## Lembretes ativos');
  if (dados.lembretesAtivos.length === 0) {
    linhas.push('Nenhum lembrete ativo.');
  } else {
    for (const l of dados.lembretesAtivos) {
      linhas.push(`- ${l.mensagem} (desde ${dataCurtaBRT(l.criadoEm)})`);
    }
  }
  linhas.push('');

  linhas.push('## Estoque abaixo do mínimo');
  if (dados.estoqueAbaixoMinimo.length === 0) {
    linhas.push('Nenhum item abaixo do mínimo.');
  } else {
    for (const i of dados.estoqueAbaixoMinimo) {
      linhas.push(
        `- **${i.nome}**: ${i.quantidade} ${i.unidade} (mínimo ${i.quantidadeMinima})`,
      );
    }
  }
  linhas.push('');

  linhas.push('## Movimentações da semana');
  if (dados.mudancasNaSemana.length === 0) {
    linhas.push('Nenhuma mudança de status nesta semana.');
  } else {
    for (const m of dados.mudancasNaSemana) {
      const de = m.de ? `${m.de} → ` : 'criado em ';
      linhas.push(`- ${dataCurtaBRT(m.em)}: **${m.servicoTitulo}** — ${de}${m.para}`);
    }
  }
  linhas.push('');

  linhas.push('## Portaria na semana');
  if (dados.portaria) {
    const { ocorrencias, entregues, pendentes, relatoriosEnviados } = dados.portaria;
    linhas.push(
      `- Ocorrências registradas: ${ocorrencias.length}`,
      `- Encomendas entregues: ${entregues}`,
      `- Encomendas aguardando retirada: ${pendentes}`,
      `- Relatórios enviados à administração: ${relatoriosEnviados}`,
    );
    if (ocorrencias.length > 0) {
      linhas.push('', 'Ocorrências:');
      for (const o of ocorrencias) {
        linhas.push(`- ${dataCurtaBRT(o.em)} — ${o.colaborador}: ${o.texto}`);
      }
    }
  } else {
    linhas.push('Sem dados de portaria neste período.');
  }
  linhas.push('');

  linhas.push('## WhatsApp na semana');
  if (dados.whatsapp) {
    const { total, porPrioridade, destaques } = dados.whatsapp;
    linhas.push(`- Mensagens recebidas: ${total}`);
    for (const p of PRIORIDADE_ORDEM) {
      linhas.push(`- ${PRIORIDADE_LABEL[p]}: ${porPrioridade[p] ?? 0}`);
    }
    if (destaques.length > 0) {
      linhas.push('', 'Destaques (alta/urgente):');
      for (const d of destaques) {
        const prio = d.prioridade ? `${PRIORIDADE_LABEL[d.prioridade]} — ` : '';
        linhas.push(`- ${dataCurtaBRT(d.em)} — ${prio}**${d.autor}**: ${d.texto}`);
      }
    }
  } else {
    linhas.push('Sem dados de WhatsApp neste período.');
  }

  return linhas.join('\n');
}
