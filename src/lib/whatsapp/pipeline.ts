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
// vira card na lista de ENTRADA do quadro (a que o usuário marcou com esse
// papel) + lembrete para o síndico. Isso é a ÚNICA automação de saída: nada é
// enviado ao morador automaticamente — o rascunho segue na fila esperando o
// envio manual.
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

  // As etiquetas são criadas pelo usuário: a IA escolhe entre as que existem.
  const etiquetas = await prisma.etiqueta
    .findMany({ select: { id: true, nome: true }, orderBy: { ordem: 'asc' } })
    .catch(() => []);

  const classificacao = await classificarMensagem(
    entrada.autor,
    entrada.texto,
    contexto,
    etiquetas.map((e) => e.nome),
  );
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
  const servico = await abrirCardEntrada(mensagem.id, entrada, classificacao, etiquetas).catch(
    (error) => {
      console.error('[whatsapp] falha ao abrir card na entrada do quadro:', error);
      return null;
    },
  );

  return { mensagem: atualizada, duplicada: false, servico };
}

// Cria o card na lista de entrada para uma mensagem classificada como chamado,
// junto do lembrete que avisa o síndico. Devolve null quando a mensagem não é
// chamado — ou quando o quadro está sem nenhuma lista.
async function abrirCardEntrada(
  mensagemId: string,
  entrada: MensagemEntrada,
  classificacao: ClassificacaoIA,
  etiquetas: { id: string; nome: string }[],
) {
  if (classificacao.acao !== 'chamado') return null;

  // Título da IA pode vir vazio; o texto do morador é o fallback.
  const titulo = (classificacao.titulo.trim() || entrada.texto.trim()).slice(0, 200);
  if (!titulo) return null;

  // A lista de entrada é a que o usuário marcou com esse papel; se não houver
  // (todas viraram outra coisa), cai na primeira lista do quadro.
  const coluna =
    (await prisma.colunaQuadro.findFirst({
      where: { papel: 'entrada' },
      orderBy: { ordem: 'asc' },
      select: { id: true, nome: true },
    })) ??
    (await prisma.colunaQuadro.findFirst({
      orderBy: [{ ordem: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, nome: true },
    }));
  if (!coluna) return null;

  const etiqueta = etiquetas.find(
    (e) => e.nome.toLowerCase() === classificacao.etiqueta.trim().toLowerCase(),
  );

  return prisma.$transaction(async (tx) => {
    // Cards novos entram no topo da lista de entrada.
    const agregado = await tx.servico.aggregate({
      where: { colunaId: coluna.id },
      _min: { ordem: true },
    });

    const criado = await tx.servico.create({
      data: {
        titulo,
        descricao: entrada.texto,
        colunaId: coluna.id,
        prioridade: classificacao.prioridade,
        ordem: (agregado._min.ordem ?? 0) - 1,
        solicitanteNome: entrada.autor,
        mensagemId,
        ...(etiqueta ? { etiquetas: { connect: { id: etiqueta.id } } } : {}),
      },
    });
    await tx.servicoMovimento.create({
      data: { servicoId: criado.id, paraColunaId: coluna.id, paraNome: coluna.nome },
    });
    await tx.lembrete.create({
      data: {
        servicoId: criado.id,
        mensagem: `Novo chamado em ${coluna.nome} (${entrada.autor}): ${titulo}`,
      },
    });
    return criado;
  });
}
