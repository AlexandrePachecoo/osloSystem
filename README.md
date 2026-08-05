# Oslo — Administração de Condomínio

Sistema web de administração de condomínio (usuário único/admin). Next.js App Router + TypeScript, Prisma + Supabase (Postgres), Vercel Cron para tarefas agendadas.

## Stack

- **Next.js 16 (App Router) + TypeScript** — Server Actions para mutations do painel; Route Handlers para rotas chamadas de fora (crons)
- **Prisma 7** — client sem engine Rust, com driver adapter `pg`; URLs de conexão em `prisma.config.ts` (migrations) e `src/lib/prisma.ts` (runtime)
- **Supabase Postgres** — runtime via Supavisor em *transaction mode* (porta 6543); migrations via conexão direta (5432)
- **TailwindCSS 4**, **Zod 4**
- **Vercel Cron** — rotas idempotentes protegidas por `CRON_SECRET`

## Estrutura

```
prisma/               schema + migrations versionadas
src/
  app/(painel)/       páginas autenticadas — 6 módulos (ver "Fase 10")
  app/(painel)/(padrao)/  telas em coluna centralizada (max-w-6xl)
  app/(painel)/quadro/    o Kanban, fora do (padrao) para ocupar a janela toda
  app/login/          login do admin
  app/api/cron/       rotas de cron (Bearer CRON_SECRET)
  app/api/anexos/     download de anexo por URL assinada (sessão de admin)
  actions/            Server Actions (Zod → domínio → Prisma)
  domain/             regras puras (papéis das listas do quadro)
  schemas/            schemas Zod de entrada
  lib/                prisma singleton, env validada, sessão, cron-auth, storage
  components/         UI compartilhada (inclui o quadro Kanban)
  proxy.ts            proteção de rotas (cookie de sessão HMAC)
```

## Fase 1 — implementada

> As fases abaixo são o histórico do projeto. O modelo de colunas e categorias
> descrito na Fase 1 foi substituído na Fase 11 — ver "Quadro Kanban".

- CRUD de `Servico` com máquina de estados validada:
  `orcamento → aprovado → em_andamento → feito`; `rejeitado` só a partir de `orcamento`/`aprovado`.
  Toda transição grava `ServicoStatusLog` na mesma transação.
- Listagem com filtro por status + visão em board (colunas por status).
- Cron diário (`/api/cron/lembretes`, 08h BRT): serviços sem mudança de status há mais de
  `LEMBRETE_DIAS_SEM_MUDANCA` dias (default 5) e não terminais geram `Lembrete`.
  Idempotente — índice parcial garante no máximo 1 lembrete ativo por serviço; mudar o status resolve o lembrete.
- Auth simples: senha única (`ADMIN_PASSWORD`) + cookie HMAC (`AUTH_SECRET`).
- Exclusão de serviço permitida apenas em `orcamento`, `feito` ou `rejeitado`.

## Fase 2 — implementada

- **Relatório semanal** (`Relatorio`): serviços por status, prioridades alta/urgente pendentes,
  lembretes ativos, estoque abaixo do mínimo e movimentações de status da semana.
  Gravado no banco (`dados` JSON) + resumo em markdown pronto para envio (botão copiar no painel).
- Cron semanal `/api/cron/relatorio-semanal` (`0 23 * * 0` UTC = domingo 20h BRT).
  O período é a semana corrente em BRT (segunda 00:00 → segunda 00:00), determinístico —
  reexecutar faz upsert do mesmo registro (unique por período), nunca duplica.
- Geração sob demanda: botão "Gerar relatório da semana" em `/relatorios`
  (ou `curl -H "Authorization: Bearer $CRON_SECRET" /api/cron/relatorio-semanal`).

## Fase 3 — implementada

- CRUD de **Estoque** (`/estoque`): destaque visual (linha vermelha + badge) para itens com
  `quantidade < quantidadeMinima`, alerta na listagem e no dashboard. Já alimenta o relatório semanal.
- CRUD de **Funcionários** (`/funcionarios`): status ativo/inativo com badge; exclusão sugere
  inativar em vez de apagar.
- CRUD de **Empresas** (`/empresas`): contagem de serviços vinculados; excluir empresa preserva
  os serviços (FK `SetNull`). Empresas aparecem no select do formulário de serviço.

## Fase 4 — implementada

- **Fila de WhatsApp** (`/whatsapp`): mensagem recebida → classificação de prioridade e rascunho
  de resposta via OpenAI → entra como `pendente`. **Nada é enviado automaticamente** — aprovar,
  marcar como enviada e descartar são ações manuais (`pendente → aprovado → enviado`,
  `descartado` a partir de pendente/aprovado). Prioridade e rascunho são editáveis no painel.
- **Ingestão abstraída**: interface `WhatsAppProvider` (`src/lib/whatsapp/provider.ts`) com
  implementação mock que apenas loga. O ponto de troca para o provider real (Meta Cloud API ou
  Baileys) está em `src/lib/whatsapp/index.ts`; o ponto exato do envio real está comentado em
  `src/actions/mensagens.ts` (ação "Marcar como enviada").
- **Alimentação do mock**: formulário "Simular mensagem recebida" no painel e endpoint
  `POST /api/whatsapp/ingest` (Bearer `CRON_SECRET`), com dedupe por `externalId`:
  ```bash
  curl -X POST http://localhost:3000/api/whatsapp/ingest \
    -H "Authorization: Bearer $CRON_SECRET" -H "Content-Type: application/json" \
    -d '{"autor":"Maria (302)","texto":"Vazamento na garagem","externalId":"wamid.1"}'
  ```
- **Tolerante a falha da IA**: a mensagem é salva ANTES da chamada à OpenAI; sem
  `OPENAI_API_KEY` (ou com erro/timeout), entra na fila sem classificação e o admin preenche
  manualmente. Modelo configurável via `OPENAI_MODEL` (default `gpt-4o-mini`), saída
  estruturada (JSON Schema), prompt em `src/lib/openai.ts`.

## Fase 5 — implementada

- **Empresa não cadastrada no serviço**: campo livre `empresaNome` no formulário — dá para
  registrar um orçamento com o nome da empresa sem cadastrá-la. Se uma empresa cadastrada
  for selecionada, o nome livre é ignorado.
- **"Avisar novamente após (dias)" por serviço** (`lembreteDias`): sobrepõe o default global
  do cron de lembretes. Resolver um lembrete sem mudar o status adia o próximo aviso pelo
  mesmo prazo (contado do último lembrete).
- **Lembretes manuais** (`/lembretes`): o admin cria lembretes avulsos ou vinculados a um
  serviço (`Lembrete.servicoId` agora é opcional).
- **Estoque rápido no painel**: busca por nome + adicionar/retirar unidades sem sair do
  dashboard. Retirada é condicionada ao saldo no banco (nunca fica negativa).
- **IA com contexto do sistema**: a classificação/rascunho do WhatsApp agora recebe os
  serviços em aberto e as notas de contexto (`NotaContexto`) — se um morador perguntar por
  um problema que já tem serviço em andamento, o rascunho responde com base nisso.
- **Assistente no painel**: chat box em que o admin conversa com a IA que executa ações via
  function calling (`src/lib/assistente.ts`): criar serviço (ex.: relato de vazamento já
  sendo resolvido entra como "em andamento"), criar lembrete, salvar nota de contexto,
  consultar serviços e movimentar estoque. Também há um card "Contexto da IA" para
  alimentar/remover notas diretamente. Sem `OPENAI_API_KEY`, o chat aparece desativado e o
  restante do painel funciona normalmente.

## Fase 6 — implementada

- **WhatsApp real via Meta Cloud API**: o provider mock foi complementado por um
  provider oficial (`src/lib/whatsapp/meta-provider.ts`). A escolha é por env
  `WHATSAPP_PROVIDER` (`mock` default | `meta`); sem as credenciais o canal cai
  no mock e o app continua bootando normal. **Nada muda no fluxo**: a IA já
  classifica/rascunha e o envio continua saindo APENAS pela ação manual
  "Marcar como enviada".
- **Webhook de ingestão** (`POST /api/whatsapp/webhook`): recebe as mensagens da
  Meta, valida a assinatura `X-Hub-Signature-256` (HMAC-SHA256 com
  `WHATSAPP_APP_SECRET`), normaliza cada DM de texto e reusa o mesmo pipeline do
  mock/`ingest` (com dedupe por `externalId`). O `GET` responde ao handshake de
  verificação (`hub.challenge`) usando `WHATSAPP_VERIFY_TOKEN`.
- **Telefone do remetente** (`MensagemWhatsApp.remetente`): guardado na ingestão
  para permitir a resposta 1:1 pela Cloud API. Sem ele (mensagens antigas/mock)
  a ação de envio avisa em vez de tentar enviar.
- **Configuração no painel da Meta**: crie o app em *Meta for Developers* com o
  produto WhatsApp, pegue o *Phone Number ID* e um *access token permanente*
  (System User), defina a URL do webhook como
  `https://<seu-dominio>/api/whatsapp/webhook`, use o mesmo `WHATSAPP_VERIFY_TOKEN`
  e **subscreva ao campo `messages`**. Preencha as envs da seção WhatsApp do
  `.env.example`.
- **Limitações conhecidas**: a Cloud API **não suporta grupos** — o grupo de
  avisos (só adm/portaria) continua manual, fora do fluxo do agente. Texto livre
  só é permitido dentro da **janela de 24h** após a última mensagem do morador
  (respostas a DMs recebidas caem sempre nessa janela). Só mensagens de **texto**
  são ingeridas por ora (mídia/status são ignorados).

## Fase 8 — implementada

- **Dois papéis de login**: `ADMIN_PASSWORD` → admin (acesso a tudo) e
  `FUNCIONARIO_PASSWORD` (opcional) → funcionário, que só acessa a aba
  **Portaria** (`/portaria`) — o proxy redireciona qualquer outra rota e todas
  as Server Actions administrativas revalidam o papel internamente
  (`src/lib/session-server.ts`). O cookie de sessão agora carrega o papel
  (`<papel>.<hmac>` — sessões antigas são invalidadas, basta logar de novo).
- **Relatório da portaria** (`/portaria`): campo de nome do colaborador
  (sugestão vem dos funcionários ativos), registro de **ocorrências** com botão
  "Melhorar texto com IA" (OpenAI; sem key, o texto original segue valendo) e
  registro de **encomendas** (apto, descrição, retirada interna/externa — se
  externa, o nome de quem vai retirar) com botão **"Entrega feita"** para dar
  baixa.
- **Carry-over de encomendas**: encomendas sem baixa ficam com
  `relatorioId = null` e reaparecem em todos os relatórios seguintes até serem
  entregues; só ocorrências e entregas baixadas são "fechadas" no envio.
- **Enviar para a administração**: fecha o relatório aberto em um
  `RelatorioPortaria` (snapshot JSON + resumo em texto). O admin vê a lista em
  `/relatorios` (seção "Relatórios da portaria") e o detalhe em
  `/relatorios/portaria/[id]`.
- **PDF** (`GET /api/portaria/relatorio/pdf[?id=...]`): baixa o relatório atual
  ou um já enviado, gerado com `pdf-lib` (JS puro, funciona em serverless).

## Fase 10 — implementada (novo layout + Kanban)

> A Fase 11 (adiante) trocou as colunas e categorias fixas desta fase por listas e
> etiquetas criadas pelo usuário.

### Navegação em 6 módulos

As 8 abas do topo viraram 6 módulos, agrupando telas correlatas:

| Módulo | Rota | O que reúne |
| --- | --- | --- |
| Painel | `/` | KPIs por coluna do quadro, assistente de IA, lembretes ativos |
| Quadro de Atividades | `/quadro` | o Kanban (visão principal); tabela filtrável em `/servicos` |
| Comunicação & IA | `/comunicacao` | fila do WhatsApp + avisos que alimentam a IA (`NotaContexto`) |
| Lembretes & Agenda | `/lembretes` | lembretes manuais, adiados e agendados |
| Relatórios | `/relatorios` | semanais + relatórios da portaria |
| Recursos | `/recursos` | hub de Estoque, Equipe e Fornecedores + estoque rápido |

As rotas antigas seguem funcionando (`/estoque`, `/funcionarios`, `/empresas` acendem
"Recursos"); `/whatsapp` redireciona (308) para `/comunicacao`.

## Fase 11 — implementada (quadro do usuário)

### Quadro Kanban

**As listas e as etiquetas são criadas pelo usuário** (`ColunaQuadro` e
`Etiqueta`) — nome, cor e posição são dados, não código. O que sobrou fixo é o
**papel** de cada lista, que é o que as automações leem:

| Papel | O que significa |
| --- | --- |
| `entrada` | onde cai chamado novo (WhatsApp e criação rápida). Só uma lista pode ter |
| `andamento` | trabalho em curso: conta como pendência e gera lembrete de inatividade |
| `encerrado` | fim de linha: sai das pendências e para de gerar lembrete |

A migração `20260806000000_colunas_e_etiquetas` converte o que existia: cada
valor do antigo enum `ServicoStatus` virou uma lista (com o rótulo que a tela já
mostrava) e cada `CategoriaServico` virou uma etiqueta. Nenhum cartão mudou de
lugar e o histórico continua completo.

- **Sem máquina de estados**: com listas do usuário não existe transição
  proibida — qualquer cartão vai para qualquer lista, como no Trello. Quem conta
  a viagem é o histórico (`ServicoMovimento`), que guarda o **nome** da lista
  junto do id, para continuar legível depois de renomear ou apagar a lista.
- **Arrastar e soltar** com `@dnd-kit`: funciona com mouse, **toque** (arraste
  começa após segurar 200 ms, para não brigar com o gesto de rolar) e **teclado**
  (Tab até o cartão, Espaço, setas, Espaço). O movimento aparece na hora (estado
  otimista) e reverte com mensagem se o servidor recusar.
- **Ordem dentro da lista** persiste (`Servico.ordem`): reordenar não muda de
  lista nem gera histórico; mudar de lista passa por `aplicarMovimento` (grava
  `ServicoMovimento` e encerra lembretes de inatividade) — igual ao `<select>`
  da tabela `/servicos`, ao menu "⋯" do cartão e ao modal.
- **Cartões** trazem as etiquetas aplicadas (quantas o usuário quiser), a
  prioridade, o valor, contadores 💰 orçamentos / 📎 anexos / 💬 notas, ⏰ quando
  há lembrete em aberto, o tempo 🕐 sem sair da lista (âmbar a partir de 7 dias,
  exceto em lista encerrada) e um avatar com as iniciais do responsável interno
  (`Funcionario`) ou da empresa terceirizada. Prioridade **alta/urgente** ganha
  faixa colorida no topo (a "capa" do cartão).

#### Funções no estilo Trello

O quadro é a tela de largura cheia do painel — por isso `/quadro` fica fora do
grupo de rotas `(padrao)`, que centraliza as demais telas em `max-w-6xl`. As
listas ficam lado a lado com rolagem horizontal do board e rolagem vertical
dentro de cada lista.

- **Criar lista** em "+ Adicionar outra lista", no fim do quadro. O menu "⋯" de
  cada lista renomeia, troca a cor (paleta fechada — ver adiante), define o papel,
  move para os lados e exclui. Excluir é bloqueado com explicação quando a lista
  tem cartões, é a última do quadro ou é a única de entrada.
- **Criar etiqueta** no botão "Etiquetas" da barra (gerenciador completo) ou
  direto dentro do cartão, em "+ nova" — nesse caso ela já entra marcada.
  Excluir uma etiqueta a tira dos cartões sem apagar cartão nenhum.
- **Cores** vêm de uma paleta fechada (`src/lib/cores.ts`): o Tailwind gera CSS
  varrendo o fonte, então cor livre viraria classe inexistente.
- **Adicionar um cartão** no rodapé (ou no "+" do cabeçalho) de qualquer lista:
  digita o título, Enter cria — Shift+Enter quebra linha, Esc fecha. O cartão
  nasce na lista clicada e no fim dela; o resto se preenche no cartão. O composer
  continua aberto para o próximo.
- **Abrir o cartão não troca de página**: um clique abre o modal com tudo
  (título, descrição, etiquetas, lista, prioridade, valor, responsável, empresa,
  solicitante, orçamentos, anexos, notas e histórico) e edição inline.
  Ctrl/Cmd+clique continua abrindo `/servicos/[id]` numa aba nova, e o link
  "abrir em página inteira" segue no modal.
- **Busca e filtros** no cabeçalho: texto (título, morador, responsável,
  empresa), etiquetas, prioridade e "parados há 7+ dias". Filtrar é só visual — a
  lista completa continua sendo a fonte da ordem enviada ao servidor, então um
  filtro ativo nunca embaralha a posição dos cartões escondidos. O contador da
  lista vira `visíveis/total`.
- **Recolher lista**: vira uma faixa estreita com o nome na vertical e a
  contagem; clicar expande de novo.
- **Cabeçalho da lista** mostra a contagem e a **soma dos valores** dos cartões
  visíveis.
- **Card expandido** também segue existindo como página (`/servicos/[id]`), para
  link direto.

### Anexos e notas do card

- **Anexos** (`AnexoServico`): imagem ou PDF, até 10 MB, em bucket **privado** do Supabase
  Storage. `src/lib/storage.ts` fala com a REST do Storage por `fetch` puro (sem
  `@supabase/supabase-js`), e o binário nunca é servido direto: `GET /api/anexos/[id]`
  exige sessão de admin e redireciona para uma URL assinada de 60s.
  **Sem as envs do Supabase o upload aparece desativado e o resto do sistema funciona** —
  mesma tolerância de `OPENAI_API_KEY`.
- **Notas** (`NotaServico`): anotações livres do andamento, dentro do card.

### Automação (nada é enviado ao morador)

- **Chamado do WhatsApp vira card na lista de entrada**: a classificação da IA devolve
  também `acao` (`chamado` | `duvida`), `etiqueta` e `titulo`. As etiquetas disponíveis
  são passadas no prompt e no enum do schema — a IA escolhe entre as que o usuário criou,
  ou nenhuma. Quando é **chamado**, o pipeline (`src/lib/whatsapp/pipeline.ts`) cria o
  `Servico` na lista de papel `entrada` (com etiqueta, prioridade, solicitante e vínculo
  1:1 com a mensagem), grava o movimento inicial e cria um **`Lembrete` para o síndico**. Uma **dúvida**
  não gera card. Reentrega do webhook não duplica (dedupe por `externalId` +
  `Servico.mensagemId` único), e falha da IA não cria nada: a mensagem entra crua na fila.
- **Nenhum aviso automático ao morador.** Os gatilhos "Aviso ao Morador" e "Pesquisa de
  Satisfação" da proposta original **não** foram implementados: mover um card não dispara
  mensagem nenhuma. A fila do WhatsApp segue como sempre — aprovar e enviar são manuais.
  Por isso só a lista de entrada exibe rótulo de gatilho no quadro: é a única com
  automação de verdade.
- **Assistente** tem a ferramenta `mover_servico` (move o cartão de lista, gravando o
  histórico) e trabalha com os nomes das listas e etiquetas do usuário: as definições das
  ferramentas são montadas a cada conversa a partir do banco, e os nomes disponíveis vão
  no prompt. O contexto da IA (`src/lib/contexto-ia.ts`) traz os cartões de toda lista
  não encerrada, com lista e etiquetas.

## Rodando local

1. Dependências: `npm install` (o `postinstall` gera o Prisma Client).
2. Copie `.env.example` para `.env` e preencha. Para banco local:
   ```
   DATABASE_URL="postgresql://postgres@localhost:5432/oslo"
   DIRECT_URL="postgresql://postgres@localhost:5432/oslo"
   ```
   Gere segredos: `openssl rand -hex 32` para `CRON_SECRET` e `AUTH_SECRET`; defina `ADMIN_PASSWORD`
   (mín. 8 chars) e, se quiser o login da portaria, `FUNCIONARIO_PASSWORD` (mín. 8 chars).
3. Migrations: `npx prisma migrate deploy` (ou `npx prisma migrate dev` para desenvolver schema).
4. `npm run dev` → http://localhost:3000 (login com `ADMIN_PASSWORD`).
5. Testar o cron manualmente:
   ```bash
   curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/lembretes
   ```
   Reexecutar é seguro (não duplica lembretes). Para simular serviço parado, recue `movidoEm` no banco.

## Deploy na Vercel

1. Crie o projeto Supabase e copie as connection strings (Settings → Database):
   - `DATABASE_URL` = *Transaction pooler* (porta **6543**)
   - `DIRECT_URL` = conexão direta / *Session* (porta **5432**)
2. **Aplique as migrations ao Supabase antes/depois de mexer no schema:**
   `npx prisma migrate deploy` (usa `DIRECT_URL` do seu `.env`). As migrations **não**
   rodam no build da Vercel — a conexão direta do Supabase costuma não ser acessível
   de dentro do build —, então este passo é manual e precisa ser repetido sempre que
   houver migrations novas. (Alternativa sem Prisma: rodar o SQL das migrations no
   *SQL Editor* do Supabase.)
3. Na Vercel, configure as envs do `.env.example` (exceto as da Fase 4, por enquanto).
   Com `CRON_SECRET` definida, o Vercel Cron envia `Authorization: Bearer $CRON_SECRET` automaticamente.
4. Os crons estão declarados em `vercel.json` (lembretes: `0 11 * * *` UTC = 08h BRT).
5. **Anexos dos cards (opcional):** no Supabase, *Storage* → *New bucket* com o nome de
   `SUPABASE_STORAGE_BUCKET` (default `anexos`) e **Public bucket desmarcado**. Configure
   `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` na Vercel. Sem isso o upload fica
   desativado e o resto do sistema funciona igual.
6. Deploy. O `postinstall` roda `prisma generate` no build.

> As migrations da Fase 10 são **duas** e a ordem importa: `..._fase10_kanban_enums`
> (cria `triagem` e `CategoriaServico`) e depois `..._fase10_kanban` (usa os tipos). O
> Postgres não permite usar um valor de enum na mesma transação em que ele foi criado, e o
> Prisma envolve cada migration numa transação — por isso a separação.

## Próximos passos

- Templates aprovados para responder fora da janela de 24h; suporte a mídia
  (imagem/áudio/documento) no webhook — hoje a foto de avaria entra como anexo à mão.
- Alternativa para o grupo de avisos (não coberto pela Cloud API).
- Envio externo de lembretes e do relatório semanal (e-mail/WhatsApp).
- Testes automatizados (as funções de `src/domain/` são puras e prontas para unit test —
  as regras de papel/exclusão de lista em `coluna.ts` são o candidato mais óbvio).
- Prévia (thumbnail) das imagens anexadas direto no card.
