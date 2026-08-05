import { prisma } from '@/lib/prisma';
import { classificarMensagem, type ClassificacaoIA } from '@/lib/openai';
import { montarContextoSistema } from '@/lib/contexto-ia';
import type { MensagemEntrada } from '@/lib/whatsapp/provider';

// Pipeline de ingestão: mensagem recebida → salva → classifica prioridade e
// gera rascunho via OpenAI → atualiza. A mensagem é persistida ANTES da
// chamada à OpenAI para nunca ser perdida por falha da IA; nesse caso ela
// fica pendente sem prioridade/rascunho e o admin preenche manualmente.
//
// Quando a IA entende que a mensagem exige ação da administração, ela também
// vira card na coluna Triagem do quadro + lembrete para o síndico. Isso é a
// ÚNICA automação de saída: nada é enviado ao morador automaticamente — o
// rascunho segue na fila esperando o envio manual.
export async function processarMensagemRecebida(entrada: MensagemEntrada) {
  // dedupe por externalId (reentrega de webhook): devolve a existente
  if (entrada.externalId) {
    const existente = await prisma.mensagemWhatsApp.findUnique({
      where: { externalId: entrada.externalId },
    });
    if (existente) return { mensagem: existente, duplicada: true };
  }

  const mensagem = await prisma.mensagemWhatsApp.create({
    data: {
      autor: entrada.autor,
      textoOriginal: entrada.texto,
      remetente: entrada.remetente ?? null,
      externalId: entrada.externalId ?? null,
      recebidaEm: entrada.recebidaEm ?? new Date(),
    },
  });

  // A IA responde olhando o estado do sistema: serviços em aberto e avisos
  // registrados pela administração. Falha ao montar o contexto não derruba a
  // classificação — segue sem contexto.
  const contexto = await montarContextoSistema().catch((error) => {
    console.error('[whatsapp] falha ao montar contexto do sistema:', error);
    return null;
  });

  const classificacao = await classificarMensagem(entrada.autor, entrada.texto, contexto);
  if (!classificacao) {
    return { mensagem, duplicada: false };
  }

  const atualizada = await prisma.mensagemWhatsApp.update({
    where: { id: mensagem.id },
    data: {
      prioridade: classificacao.prioridade,
      rascunhoResposta: classificacao.rascunho,
    },
  });

  // Abrir o card é secundário à ingestão: se falhar, a mensagem segue na fila
  // (com rascunho) e o síndico cria o card à mão.
  const servico = await abrirCardTriagem(mensagem.id, entrada, classificacao).catch((error) => {
    console.error('[whatsapp] falha ao abrir card na triagem:', error);
    return null;
  });

  return { mensagem: atualizada, duplicada: false, servico };
}

// Cria o card na Triagem para uma mensagem classificada como chamado, junto do
// lembrete que avisa o síndico (o gatilho "Notifica Síndico" da coluna).
// Devolve null quando a mensagem não é chamado.
async function abrirCardTriagem(
  mensagemId: string,
  entrada: MensagemEntrada,
  classificacao: ClassificacaoIA,
) {
  if (classificacao.acao !== 'chamado') return null;

  // Título da IA pode vir vazio; o texto do morador é o fallback.
  const titulo = (classificacao.titulo.trim() || entrada.texto.trim()).slice(0, 200);
  if (!titulo) return null;

  return prisma.$transaction(async (tx) => {
    // Cards novos entram no topo da Triagem.
    const { _min } = await tx.servico.aggregate({
      where: { status: 'triagem' },
      _min: { ordem: true },
    });

    const criado = await tx.servico.create({
      data: {
        titulo,
        descricao: entrada.texto,
        status: 'triagem',
        prioridade: classificacao.prioridade,
        categoria: classificacao.categoria,
        ordem: (_min.ordem ?? 0) - 1,
        solicitanteNome: entrada.autor,
        mensagemId,
      },
    });
    await tx.servicoStatusLog.create({
      data: { servicoId: criado.id, deStatus: null, paraStatus: criado.status },
    });
    await tx.lembrete.create({
      data: {
        servicoId: criado.id,
        mensagem: `Novo chamado na triagem (${entrada.autor}): ${titulo}`,
      },
    });
    return criado;
  });
}
