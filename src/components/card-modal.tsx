'use client';

import Link from 'next/link';
import { useEffect, useState, useTransition } from 'react';
import { excluirCartao, obterCartao, salvarCartao } from '@/actions/servicos';
import { AnexosServico } from '@/components/anexos-servico';
import { Modal } from '@/components/modal';
import { NotasServico } from '@/components/notas-servico';
import { OrcamentosServico } from '@/components/orcamentos-servico';
import { SeletorEtiquetas } from '@/components/quadro-etiquetas';
import { PRIORIDADE_LABEL, PRIORIDADE_ORDEM } from '@/lib/format';
import { corSolida } from '@/lib/cores';
import type {
  CartaoDetalhe,
  ColunaResumo,
  EtiquetaResumo,
  OpcoesCartao,
} from '@/components/quadro-tipos';
import type { Prioridade } from '@/generated/prisma/enums';

const CAMPO =
  'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100';

// Cartão aberto sem sair do quadro. O board só carrega o resumo de cada
// cartão; o conteúdo inteiro (descrição, orçamentos, anexos, notas, histórico)
// vem por Server Action quando o cartão é aberto.
export function CardModal({
  id,
  colunas,
  etiquetas,
  opcoes,
  versao,
  aoFechar,
}: {
  id: string;
  colunas: ColunaResumo[];
  etiquetas: EtiquetaResumo[];
  opcoes: OpcoesCartao;
  /** Muda quando o servidor manda dados novos — dispara recarga do cartão. */
  versao: string;
  aoFechar: () => void;
}) {
  const [cartao, setCartao] = useState<CartaoDetalhe | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, iniciarSalvamento] = useTransition();
  // Enquanto houver edição não salva, recarregar apagaria o que a pessoa
  // está escrevendo — então o refresh vindo do servidor espera.
  const [sujo, setSujo] = useState(false);

  // Busca o cartão ao abrir e de novo quando o servidor manda dados novos —
  // adicionar nota/anexo/orçamento revalida o quadro e muda `versao`. Enquanto
  // houver edição não salva a recarga espera, senão apagaria o que a pessoa
  // está escrevendo. O quadro monta este componente com `key={id}`, então
  // trocar de cartão remonta do zero.
  useEffect(() => {
    if (sujo) return;
    let ativo = true;
    obterCartao(id).then((resultado) => {
      // Modal fechado (ou cartão trocado) antes da resposta chegar.
      if (!ativo) return;
      if (resultado.ok) setCartao(resultado.cartao);
      else setErro(resultado.error);
    });
    return () => {
      ativo = false;
    };
  }, [id, versao, sujo]);

  function alterar<C extends keyof CartaoDetalhe>(campo: C, valor: CartaoDetalhe[C]) {
    setCartao((atual) => (atual ? { ...atual, [campo]: valor } : atual));
    setSujo(true);
  }

  function salvar() {
    if (!cartao) return;
    setErro(null);
    iniciarSalvamento(async () => {
      const resultado = await salvarCartao({
        id: cartao.id,
        titulo: cartao.titulo,
        descricao: cartao.descricao,
        valorOrcamento: cartao.valor === '' ? null : cartao.valor,
        prioridade: cartao.prioridade,
        colunaId: cartao.colunaId,
        etiquetaIds: cartao.etiquetaIds,
        empresaId: cartao.empresaId,
        empresaNome: cartao.empresaNome,
        responsavelId: cartao.responsavelId,
        solicitanteNome: cartao.solicitanteNome,
        lembreteDias: cartao.lembreteDias === '' ? null : cartao.lembreteDias,
      });
      if (resultado.error) setErro(resultado.error);
      else setSujo(false);
    });
  }

  function excluir() {
    if (!cartao) return;
    if (!confirm('Excluir este cartão? Essa ação não pode ser desfeita.')) return;
    setErro(null);
    iniciarSalvamento(async () => {
      const resultado = await excluirCartao({ id: cartao.id });
      if (resultado.error) setErro(resultado.error);
      else aoFechar();
    });
  }

  const colunaAtual = colunas.find((c) => c.id === cartao?.colunaId);

  return (
    <Modal
      titulo={cartao?.titulo ?? 'Carregando cartão…'}
      descricao={colunaAtual ? `na lista ${colunaAtual.nome}` : undefined}
      largura="max-w-3xl"
      aoFechar={aoFechar}
    >
      {!cartao ? (
        <div className="space-y-3" aria-busy="true">
          <div className="h-5 w-2/3 animate-pulse rounded bg-slate-200" />
          <div className="h-24 animate-pulse rounded bg-slate-100" />
          <div className="h-24 animate-pulse rounded bg-slate-100" />
          {erro && <p className="text-sm text-red-600">{erro}</p>}
        </div>
      ) : (
        <div className="space-y-5">
          {cartao.lembretes.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {cartao.lembretes.map((l) => (
                <p key={l.id}>⚠ {l.mensagem}</p>
              ))}
            </div>
          )}

          <div className="grid gap-5 sm:grid-cols-[1fr_15rem]">
            <div className="min-w-0 space-y-4">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">Título</span>
                <input
                  value={cartao.titulo}
                  onChange={(e) => alterar('titulo', e.target.value)}
                  maxLength={200}
                  className={CAMPO}
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">Descrição</span>
                <textarea
                  value={cartao.descricao}
                  onChange={(e) => alterar('descricao', e.target.value)}
                  rows={4}
                  placeholder="O que precisa ser feito, o que já foi combinado…"
                  className={`${CAMPO} resize-y`}
                />
              </label>

              <div>
                <span className="mb-1.5 block text-xs font-medium text-slate-600">Etiquetas</span>
                <SeletorEtiquetas
                  etiquetas={etiquetas}
                  selecionadas={cartao.etiquetaIds}
                  aoAlternar={(etiquetaId) =>
                    alterar(
                      'etiquetaIds',
                      cartao.etiquetaIds.includes(etiquetaId)
                        ? cartao.etiquetaIds.filter((e) => e !== etiquetaId)
                        : [...cartao.etiquetaIds, etiquetaId],
                    )
                  }
                />
              </div>
            </div>

            <div className="space-y-3">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">Lista</span>
                <select
                  value={cartao.colunaId}
                  onChange={(e) => alterar('colunaId', e.target.value)}
                  className={CAMPO}
                >
                  {colunas.map((coluna) => (
                    <option key={coluna.id} value={coluna.id}>
                      {coluna.nome}
                    </option>
                  ))}
                </select>
                {colunaAtual && (
                  <span className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400">
                    <span className={`h-2 w-2 rounded-full ${corSolida(colunaAtual.cor)}`} />
                    movido em {cartao.movidoEmFmt}
                  </span>
                )}
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">Prioridade</span>
                <select
                  value={cartao.prioridade}
                  onChange={(e) => alterar('prioridade', e.target.value as Prioridade)}
                  className={CAMPO}
                >
                  {PRIORIDADE_ORDEM.map((p) => (
                    <option key={p} value={p}>
                      {PRIORIDADE_LABEL[p]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">
                  Valor do orçamento
                </span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={cartao.valor}
                  onChange={(e) => alterar('valor', e.target.value)}
                  className={CAMPO}
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">Responsável</span>
                <select
                  value={cartao.responsavelId}
                  onChange={(e) => alterar('responsavelId', e.target.value)}
                  className={CAMPO}
                >
                  <option value="">— ninguém —</option>
                  {opcoes.funcionarios.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nome} ({f.funcao})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">Empresa</span>
                <select
                  value={cartao.empresaId}
                  onChange={(e) => alterar('empresaId', e.target.value)}
                  className={CAMPO}
                >
                  <option value="">— sem cadastro —</option>
                  {opcoes.empresas.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.nome}
                    </option>
                  ))}
                </select>
                {!cartao.empresaId && (
                  <input
                    value={cartao.empresaNome}
                    onChange={(e) => alterar('empresaNome', e.target.value)}
                    placeholder="Empresa avulsa"
                    aria-label="Empresa sem cadastro"
                    className={`${CAMPO} mt-1.5`}
                  />
                )}
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">Solicitante</span>
                <input
                  value={cartao.solicitanteNome}
                  onChange={(e) => alterar('solicitanteNome', e.target.value)}
                  placeholder="Ex.: Maria (302)"
                  className={CAMPO}
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">
                  Avisar de novo após (dias)
                </span>
                <input
                  type="number"
                  min="1"
                  max="365"
                  value={cartao.lembreteDias}
                  onChange={(e) => alterar('lembreteDias', e.target.value)}
                  placeholder="padrão do sistema"
                  className={CAMPO}
                />
              </label>

              <p className="text-[11px] text-slate-400">Criado em {cartao.criadoEmFmt}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-y border-slate-100 py-3">
            <button
              type="button"
              onClick={salvar}
              disabled={salvando || !sujo}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {salvando ? 'Salvando…' : sujo ? 'Salvar alterações' : 'Tudo salvo'}
            </button>
            <Link
              href={`/servicos/${cartao.id}`}
              className="text-sm text-blue-600 hover:underline"
            >
              abrir em página inteira
            </Link>
            <span className="flex-1" />
            {cartao.podeExcluir && (
              <button
                type="button"
                onClick={excluir}
                disabled={salvando}
                className="text-sm text-red-600 hover:underline disabled:opacity-50"
              >
                Excluir cartão
              </button>
            )}
          </div>

          {erro && <p className="text-sm text-red-600">{erro}</p>}

          <Secao titulo="Orçamentos">
            <OrcamentosServico servicoId={cartao.id} orcamentos={cartao.orcamentos} />
          </Secao>

          <Secao titulo="Anexos">
            <AnexosServico
              servicoId={cartao.id}
              storageDisponivel={opcoes.storageDisponivel}
              anexos={cartao.anexos}
            />
          </Secao>

          <Secao titulo="Notas">
            <NotasServico servicoId={cartao.id} notas={cartao.notas} />
          </Secao>

          <Secao titulo="Histórico">
            <ol className="space-y-1.5 text-xs">
              {cartao.movimentos.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center gap-2 text-slate-600">
                  <span className="text-slate-400">{m.dataFmt}</span>
                  <span>
                    {m.deNome ? `${m.deNome} → ` : 'criado em '}
                    <strong className="font-medium text-slate-800">{m.paraNome}</strong>
                  </span>
                </li>
              ))}
            </ol>
          </Secao>
        </div>
      )}
    </Modal>
  );
}

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{titulo}</h3>
      {children}
    </section>
  );
}
