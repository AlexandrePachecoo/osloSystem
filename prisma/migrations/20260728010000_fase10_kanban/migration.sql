-- Fase 10 — Kanban: cards ricos no quadro de atividades.
--
-- Servico ganha categoria (tag colorida), ordem (posição dentro da coluna),
-- responsável interno, solicitante (morador que abriu o chamado) e o vínculo
-- 1:1 com a mensagem de WhatsApp que originou o card. Notas e anexos viram
-- tabelas próprias — o binário do anexo fica num bucket privado do Supabase
-- Storage, aqui só o metadado.
--
-- Os ENUMs usados aqui foram criados na migration anterior (fase10_kanban_enums).

-- AlterTable
ALTER TABLE "Servico" ADD COLUMN     "categoria" "CategoriaServico" NOT NULL DEFAULT 'outros',
ADD COLUMN     "mensagemId" TEXT,
ADD COLUMN     "ordem" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "responsavelId" TEXT,
ADD COLUMN     "solicitanteNome" TEXT;

-- CreateTable
CREATE TABLE "NotaServico" (
    "id" TEXT NOT NULL,
    "servicoId" TEXT NOT NULL,
    "texto" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotaServico_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnexoServico" (
    "id" TEXT NOT NULL,
    "servicoId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "caminho" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "tamanho" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnexoServico_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Servico_mensagemId_key" ON "Servico"("mensagemId");

-- CreateIndex
CREATE INDEX "Servico_categoria_idx" ON "Servico"("categoria");

-- CreateIndex
CREATE INDEX "Servico_status_ordem_idx" ON "Servico"("status", "ordem");

-- CreateIndex
CREATE INDEX "Servico_responsavelId_idx" ON "Servico"("responsavelId");

-- CreateIndex
CREATE INDEX "NotaServico_servicoId_idx" ON "NotaServico"("servicoId");

-- CreateIndex
CREATE UNIQUE INDEX "AnexoServico_caminho_key" ON "AnexoServico"("caminho");

-- CreateIndex
CREATE INDEX "AnexoServico_servicoId_idx" ON "AnexoServico"("servicoId");

-- AddForeignKey
ALTER TABLE "Servico" ADD CONSTRAINT "Servico_responsavelId_fkey" FOREIGN KEY ("responsavelId") REFERENCES "Funcionario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Servico" ADD CONSTRAINT "Servico_mensagemId_fkey" FOREIGN KEY ("mensagemId") REFERENCES "MensagemWhatsApp"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotaServico" ADD CONSTRAINT "NotaServico_servicoId_fkey" FOREIGN KEY ("servicoId") REFERENCES "Servico"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnexoServico" ADD CONSTRAINT "AnexoServico_servicoId_fkey" FOREIGN KEY ("servicoId") REFERENCES "Servico"("id") ON DELETE CASCADE ON UPDATE CASCADE;
