'use client';

import { useState, useTransition } from 'react';
import {
  atualizarEtiqueta,
  criarEtiqueta,
  excluirEtiqueta,
} from '@/actions/etiquetas';
import { Modal } from '@/components/modal';
import { SeletorCor } from '@/components/seletor-cor';
import { corEtiqueta, type Cor } from '@/lib/cores';
import type { EtiquetaResumo } from '@/components/quadro-tipos';

// Etiquetas do quadro: quem cria, nomeia e colore é o usuário. Este é o
// gerenciador (criar/editar/excluir); marcar uma etiqueta num cartão é o
// SeletorEtiquetas, mais abaixo.
export function GerenciadorEtiquetas({
  etiquetas,
  aoFechar,
}: {
  etiquetas: EtiquetaResumo[];
  aoFechar: () => void;
}) {
  const [nome, setNome] = useState('');
  const [cor, setCor] = useState<Cor>('sky');
  const [emEdicao, setEmEdicao] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciarTransicao] = useTransition();

  function criar() {
    if (!nome.trim() || pendente) return;
    setErro(null);
    iniciarTransicao(async () => {
      const resultado = await criarEtiqueta({ nome, cor });
      if (resultado.error) setErro(resultado.error);
      else setNome('');
    });
  }

  function excluir(id: string, rotulo: string) {
    if (!confirm(`Excluir a etiqueta "${rotulo}"? Ela sai de todos os cartões.`)) return;
    setErro(null);
    iniciarTransicao(async () => {
      const resultado = await excluirEtiqueta({ id });
      if (resultado.error) setErro(resultado.error);
    });
  }

  return (
    <Modal
      titulo="Etiquetas do quadro"
      descricao="As etiquetas são suas: crie quantas quiser, com o nome e a cor que fizerem sentido."
      aoFechar={aoFechar}
    >
      <div className="space-y-4">
        <ul className="space-y-2">
          {etiquetas.map((etiqueta) =>
            emEdicao === etiqueta.id ? (
              <li key={etiqueta.id}>
                <FormularioEtiqueta
                  etiqueta={etiqueta}
                  aoFechar={() => setEmEdicao(null)}
                  aoErro={setErro}
                />
              </li>
            ) : (
              <li
                key={etiqueta.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2"
              >
                <span
                  className={`truncate rounded px-2 py-0.5 text-xs font-medium ${corEtiqueta(etiqueta.cor)}`}
                >
                  {etiqueta.nome}
                </span>
                <span className="flex shrink-0 items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setEmEdicao(etiqueta.id)}
                    className="text-blue-600 hover:underline"
                  >
                    editar
                  </button>
                  <button
                    type="button"
                    disabled={pendente}
                    onClick={() => excluir(etiqueta.id, etiqueta.nome)}
                    className="text-red-600 hover:underline disabled:opacity-50"
                  >
                    excluir
                  </button>
                </span>
              </li>
            ),
          )}
          {etiquetas.length === 0 && (
            <li className="rounded-lg border border-dashed border-slate-300 px-3 py-6 text-center text-sm text-slate-400">
              Nenhuma etiqueta ainda.
            </li>
          )}
        </ul>

        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Nova etiqueta
          </p>
          <input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                criar();
              }
            }}
            maxLength={30}
            placeholder="Ex.: Hidráulica, Jardim, Assembleia…"
            aria-label="Nome da nova etiqueta"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
          />
          <SeletorCor valor={cor} aoEscolher={setCor} />
          <button
            type="button"
            onClick={criar}
            disabled={pendente || !nome.trim()}
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {pendente ? 'Criando…' : 'Criar etiqueta'}
          </button>
        </div>

        {erro && <p className="text-sm text-red-600">{erro}</p>}
      </div>
    </Modal>
  );
}

function FormularioEtiqueta({
  etiqueta,
  aoFechar,
  aoErro,
}: {
  etiqueta: EtiquetaResumo;
  aoFechar: () => void;
  aoErro: (mensagem: string | null) => void;
}) {
  const [nome, setNome] = useState(etiqueta.nome);
  const [cor, setCor] = useState(etiqueta.cor);
  const [pendente, iniciarTransicao] = useTransition();

  function salvar() {
    aoErro(null);
    iniciarTransicao(async () => {
      const resultado = await atualizarEtiqueta({ id: etiqueta.id, nome, cor });
      if (resultado.error) aoErro(resultado.error);
      else aoFechar();
    });
  }

  return (
    <div className="space-y-3 rounded-lg border border-blue-200 bg-blue-50/50 p-3">
      <input
        value={nome}
        onChange={(e) => setNome(e.target.value)}
        maxLength={30}
        autoFocus
        aria-label="Nome da etiqueta"
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
      />
      <SeletorCor valor={cor} aoEscolher={setCor} />
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={salvar}
          disabled={pendente || !nome.trim()}
          className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          Salvar
        </button>
        <button
          type="button"
          onClick={aoFechar}
          className="rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}

// Marcação de etiquetas dentro do cartão: clicar liga/desliga, e dá para criar
// uma etiqueta nova sem sair daqui.
export function SeletorEtiquetas({
  etiquetas,
  selecionadas,
  aoAlternar,
}: {
  etiquetas: EtiquetaResumo[];
  selecionadas: string[];
  aoAlternar: (id: string) => void;
}) {
  const [nome, setNome] = useState('');
  const [criando, setCriando] = useState(false);
  const [pendente, iniciarTransicao] = useTransition();

  function criar() {
    if (!nome.trim() || pendente) return;
    iniciarTransicao(async () => {
      const resultado = await criarEtiqueta({ nome });
      // A etiqueta nova já entra marcada no cartão — foi para isso que o
      // usuário a criou aqui dentro.
      if (!resultado.error && resultado.id) aoAlternar(resultado.id);
      setNome('');
      setCriando(false);
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {etiquetas.map((etiqueta) => {
          const marcada = selecionadas.includes(etiqueta.id);
          return (
            <button
              key={etiqueta.id}
              type="button"
              aria-pressed={marcada}
              onClick={() => aoAlternar(etiqueta.id)}
              className={`rounded px-2 py-1 text-xs font-medium transition ${corEtiqueta(etiqueta.cor)} ${
                marcada
                  ? 'ring-2 ring-slate-900 ring-offset-1'
                  : 'opacity-60 hover:opacity-100'
              }`}
            >
              {marcada ? '✓ ' : ''}
              {etiqueta.nome}
            </button>
          );
        })}

        {!criando && (
          <button
            type="button"
            onClick={() => setCriando(true)}
            className="rounded border border-dashed border-slate-300 px-2 py-1 text-xs text-slate-500 hover:border-slate-400 hover:text-slate-700"
          >
            + nova
          </button>
        )}
      </div>

      {criando && (
        <div className="flex items-center gap-2">
          <input
            value={nome}
            autoFocus
            maxLength={30}
            onChange={(e) => setNome(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                criar();
              }
              if (e.key === 'Escape') setCriando(false);
            }}
            placeholder="Nome da etiqueta"
            aria-label="Nome da nova etiqueta"
            className="flex-1 rounded-lg border border-slate-300 px-2 py-1 text-xs focus:border-blue-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={criar}
            disabled={pendente || !nome.trim()}
            className="rounded-lg bg-slate-900 px-2 py-1 text-xs font-medium text-white disabled:opacity-50"
          >
            criar
          </button>
        </div>
      )}
    </div>
  );
}
