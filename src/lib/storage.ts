import { env } from '@/lib/env';

// Anexos dos cards (fotos de avaria, notas fiscais, cotações em PDF) vivem num
// bucket PRIVADO do Supabase Storage. Falamos com a REST do Storage via fetch
// puro — sem @supabase/supabase-js —, no mesmo estilo do meta-provider do
// WhatsApp: uma dependência a menos e o que acontece na rede fica explícito.
//
// O bucket é privado de propósito: nada é servido por URL pública. Quem baixa
// passa por GET /api/anexos/[id], que exige sessão de admin e redireciona para
// uma URL assinada de curta duração.
//
// Configuração é OPCIONAL. Sem as envs, storageConfigurado() devolve false, a
// UI mostra a área de upload desativada e o resto do sistema segue normal —
// mesma tolerância de OPENAI_API_KEY e do provider de WhatsApp.

const TIMEOUT_MS = 30_000;

export function storageConfigurado(): boolean {
  return Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
}

// Lê a config uma vez por chamada e falha com mensagem clara se faltar algo —
// as funções abaixo só são chamadas depois de storageConfigurado().
function config() {
  const url = env.SUPABASE_URL;
  const chave = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) {
    throw new Error(
      'Supabase Storage não configurado (defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY)',
    );
  }
  return {
    base: `${url.replace(/\/+$/, '')}/storage/v1`,
    chave,
    bucket: env.SUPABASE_STORAGE_BUCKET,
  };
}

function cabecalhos(chave: string): HeadersInit {
  return { Authorization: `Bearer ${chave}`, apikey: chave };
}

// Cada segmento do path é escapado, mas as barras são preservadas — o Storage
// usa "/" como separador de "pasta" dentro do bucket.
function caminhoUrl(caminho: string): string {
  return caminho.split('/').map(encodeURIComponent).join('/');
}

async function detalheErro(res: Response): Promise<string> {
  return (await res.text().catch(() => '')).slice(0, 300);
}

export async function enviarArquivo(caminho: string, arquivo: File): Promise<void> {
  const { base, chave, bucket } = config();
  const res = await fetch(`${base}/object/${bucket}/${caminhoUrl(caminho)}`, {
    method: 'POST',
    headers: {
      ...cabecalhos(chave),
      'Content-Type': arquivo.type || 'application/octet-stream',
      // Sem upsert: o caminho já carrega um cuid, então colisão é bug nosso.
      'x-upsert': 'false',
    },
    body: arquivo,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (!res.ok) {
    const detalhe = await detalheErro(res);
    console.error(`[storage] HTTP ${res.status} ao enviar ${caminho}: ${detalhe}`);
    throw new Error(`Storage respondeu ${res.status} ao enviar o arquivo`);
  }
}

// URL temporária para baixar/visualizar um anexo do bucket privado.
export async function urlAssinada(caminho: string, segundos = 60): Promise<string> {
  const { base, chave, bucket } = config();
  const res = await fetch(`${base}/object/sign/${bucket}/${caminhoUrl(caminho)}`, {
    method: 'POST',
    headers: { ...cabecalhos(chave), 'Content-Type': 'application/json' },
    body: JSON.stringify({ expiresIn: segundos }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (!res.ok) {
    const detalhe = await detalheErro(res);
    console.error(`[storage] HTTP ${res.status} ao assinar ${caminho}: ${detalhe}`);
    throw new Error(`Storage respondeu ${res.status} ao gerar o link`);
  }

  // A resposta traz o caminho relativo (ex.: "/object/sign/anexos/...?token=").
  const { signedURL } = (await res.json()) as { signedURL?: string };
  if (!signedURL) throw new Error('Storage não devolveu a URL assinada');
  return new URL(signedURL.replace(/^\/+/, ''), `${base}/`).toString();
}

// Remoção é best-effort do ponto de vista de quem chama: se o objeto já não
// existe, o metadado no banco ainda deve poder ser apagado.
export async function removerArquivo(caminho: string): Promise<void> {
  const { base, chave, bucket } = config();
  const res = await fetch(`${base}/object/${bucket}/${caminhoUrl(caminho)}`, {
    method: 'DELETE',
    headers: cabecalhos(chave),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (!res.ok) {
    const detalhe = await detalheErro(res);
    console.error(`[storage] HTTP ${res.status} ao remover ${caminho}: ${detalhe}`);
    throw new Error(`Storage respondeu ${res.status} ao remover o arquivo`);
  }
}
