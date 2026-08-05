-- Colunas e etiquetas passam a ser DADOS, criados pelo usuário, em vez de
-- enums fixos no código.
--
-- Esta migração converte o que existe: cada valor de `ServicoStatus` vira uma
-- linha em "ColunaQuadro" (com o nome que a interface já mostrava) e cada
-- valor de `CategoriaServico` vira uma "Etiqueta". Nenhum cartão muda de lugar
-- e nenhum histórico se perde.

-- Papel da coluna: o que ela significa para lembretes, relatórios e IA.
CREATE TYPE "PapelColuna" AS ENUM ('entrada', 'andamento', 'encerrado');

CREATE TABLE "ColunaQuadro" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "cor" TEXT NOT NULL DEFAULT 'slate',
    "papel" "PapelColuna" NOT NULL DEFAULT 'andamento',
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ColunaQuadro_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Etiqueta" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "cor" TEXT NOT NULL DEFAULT 'slate',
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Etiqueta_pkey" PRIMARY KEY ("id")
);

-- Tabela de junção N:N implícita do Prisma (A = Etiqueta, B = Servico).
CREATE TABLE "_EtiquetaToServico" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_EtiquetaToServico_AB_pkey" PRIMARY KEY ("A","B")
);

-- As seis colunas que o quadro já tinha, com os rótulos que a interface
-- exibia (o enum guardava `orcamento`/`feito`; a tela dizia "Em cotação" e
-- "Concluído"). Ids fixos para o restante desta migração poder referenciá-los;
-- o formato imita um cuid porque as validações de entrada esperam isso.
INSERT INTO "ColunaQuadro" ("id", "nome", "cor", "papel", "ordem", "createdAt", "updatedAt") VALUES
  ('ccoluna0000000000000triagem', 'Triagem',      'rose',    'entrada',   0, now(), now()),
  ('ccoluna000000000000cotacao', 'Em cotação',   'amber',   'andamento', 1, now(), now()),
  ('ccoluna00000000000aprovado', 'Aprovado',     'blue',    'andamento', 2, now(), now()),
  ('ccoluna000000000andamento', 'Em andamento', 'violet',  'andamento', 3, now(), now()),
  ('ccoluna0000000000concluido', 'Concluído',    'emerald', 'encerrado', 4, now(), now()),
  ('ccoluna000000000rejeitado', 'Rejeitado',    'slate',   'encerrado', 5, now(), now());

INSERT INTO "Etiqueta" ("id", "nome", "cor", "ordem", "createdAt", "updatedAt") VALUES
  ('cetiq00000000000000urgencia', '🚨 Urgência',     'red',    0, now(), now()),
  ('cetiq0000000000manutencao', '🔧 Manutenção',   'indigo', 1, now(), now()),
  ('cetiq000000000000000limpeza', '🧹 Limpeza',      'teal',   2, now(), now()),
  ('cetiq000000000documentacao', '📄 Documentação', 'amber',  3, now(), now()),
  ('cetiq0000000000000000outros', '📌 Outros',       'slate',  4, now(), now());

-- Cada cartão vai para a coluna equivalente ao status que tinha.
ALTER TABLE "Servico" ADD COLUMN "colunaId" TEXT;

UPDATE "Servico" SET "colunaId" = CASE "status"
  WHEN 'triagem'      THEN 'ccoluna0000000000000triagem'
  WHEN 'orcamento'    THEN 'ccoluna000000000000cotacao'
  WHEN 'aprovado'     THEN 'ccoluna00000000000aprovado'
  WHEN 'em_andamento' THEN 'ccoluna000000000andamento'
  WHEN 'feito'        THEN 'ccoluna0000000000concluido'
  WHEN 'rejeitado'    THEN 'ccoluna000000000rejeitado'
END;

ALTER TABLE "Servico" ALTER COLUMN "colunaId" SET NOT NULL;

-- A categoria vira etiqueta. "outros" era o padrão de quem nunca escolheu
-- categoria — etiquetar todo mundo com ela só faria ruído no cartão.
INSERT INTO "_EtiquetaToServico" ("A", "B")
SELECT
  CASE "categoria"
    WHEN 'urgencia'     THEN 'cetiq00000000000000urgencia'
    WHEN 'manutencao'   THEN 'cetiq0000000000manutencao'
    WHEN 'limpeza'      THEN 'cetiq000000000000000limpeza'
    WHEN 'documentacao' THEN 'cetiq000000000documentacao'
  END,
  "id"
FROM "Servico"
WHERE "categoria" <> 'outros';

-- "mudou de status" virou "mudou de coluna".
ALTER TABLE "Servico" RENAME COLUMN "statusChangedAt" TO "movidoEm";

ALTER TABLE "Servico" DROP COLUMN "status";
ALTER TABLE "Servico" DROP COLUMN "categoria";

-- Histórico: mesma tabela, agora apontando para colunas. O nome da coluna é
-- copiado junto para o histórico continuar legível se ela for renomeada ou
-- apagada depois.
ALTER TABLE "ServicoStatusLog" RENAME TO "ServicoMovimento";
ALTER TABLE "ServicoMovimento" RENAME CONSTRAINT "ServicoStatusLog_pkey" TO "ServicoMovimento_pkey";
ALTER TABLE "ServicoMovimento" RENAME CONSTRAINT "ServicoStatusLog_servicoId_fkey" TO "ServicoMovimento_servicoId_fkey";
ALTER INDEX "ServicoStatusLog_servicoId_idx" RENAME TO "ServicoMovimento_servicoId_idx";

ALTER TABLE "ServicoMovimento" ADD COLUMN "deColunaId" TEXT;
ALTER TABLE "ServicoMovimento" ADD COLUMN "deNome" TEXT;
ALTER TABLE "ServicoMovimento" ADD COLUMN "paraColunaId" TEXT;
ALTER TABLE "ServicoMovimento" ADD COLUMN "paraNome" TEXT;

UPDATE "ServicoMovimento" SET
  "deColunaId" = CASE "deStatus"
    WHEN 'triagem'      THEN 'ccoluna0000000000000triagem'
    WHEN 'orcamento'    THEN 'ccoluna000000000000cotacao'
    WHEN 'aprovado'     THEN 'ccoluna00000000000aprovado'
    WHEN 'em_andamento' THEN 'ccoluna000000000andamento'
    WHEN 'feito'        THEN 'ccoluna0000000000concluido'
    WHEN 'rejeitado'    THEN 'ccoluna000000000rejeitado'
  END,
  "deNome" = CASE "deStatus"
    WHEN 'triagem'      THEN 'Triagem'
    WHEN 'orcamento'    THEN 'Em cotação'
    WHEN 'aprovado'     THEN 'Aprovado'
    WHEN 'em_andamento' THEN 'Em andamento'
    WHEN 'feito'        THEN 'Concluído'
    WHEN 'rejeitado'    THEN 'Rejeitado'
  END,
  "paraColunaId" = CASE "paraStatus"
    WHEN 'triagem'      THEN 'ccoluna0000000000000triagem'
    WHEN 'orcamento'    THEN 'ccoluna000000000000cotacao'
    WHEN 'aprovado'     THEN 'ccoluna00000000000aprovado'
    WHEN 'em_andamento' THEN 'ccoluna000000000andamento'
    WHEN 'feito'        THEN 'ccoluna0000000000concluido'
    WHEN 'rejeitado'    THEN 'ccoluna000000000rejeitado'
  END,
  "paraNome" = CASE "paraStatus"
    WHEN 'triagem'      THEN 'Triagem'
    WHEN 'orcamento'    THEN 'Em cotação'
    WHEN 'aprovado'     THEN 'Aprovado'
    WHEN 'em_andamento' THEN 'Em andamento'
    WHEN 'feito'        THEN 'Concluído'
    WHEN 'rejeitado'    THEN 'Rejeitado'
  END;

ALTER TABLE "ServicoMovimento" ALTER COLUMN "paraNome" SET NOT NULL;
ALTER TABLE "ServicoMovimento" DROP COLUMN "deStatus";
ALTER TABLE "ServicoMovimento" DROP COLUMN "paraStatus";

DROP TYPE "ServicoStatus";
DROP TYPE "CategoriaServico";

CREATE INDEX "ColunaQuadro_ordem_idx" ON "ColunaQuadro"("ordem");
CREATE INDEX "ColunaQuadro_papel_idx" ON "ColunaQuadro"("papel");
CREATE INDEX "Etiqueta_ordem_idx" ON "Etiqueta"("ordem");
CREATE INDEX "ServicoMovimento_createdAt_idx" ON "ServicoMovimento"("createdAt");
CREATE INDEX "_EtiquetaToServico_B_index" ON "_EtiquetaToServico"("B");
CREATE INDEX "Servico_colunaId_idx" ON "Servico"("colunaId");
CREATE INDEX "Servico_movidoEm_idx" ON "Servico"("movidoEm");
CREATE INDEX "Servico_colunaId_ordem_idx" ON "Servico"("colunaId", "ordem");

ALTER TABLE "Servico" ADD CONSTRAINT "Servico_colunaId_fkey" FOREIGN KEY ("colunaId") REFERENCES "ColunaQuadro"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ServicoMovimento" ADD CONSTRAINT "ServicoMovimento_deColunaId_fkey" FOREIGN KEY ("deColunaId") REFERENCES "ColunaQuadro"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ServicoMovimento" ADD CONSTRAINT "ServicoMovimento_paraColunaId_fkey" FOREIGN KEY ("paraColunaId") REFERENCES "ColunaQuadro"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "_EtiquetaToServico" ADD CONSTRAINT "_EtiquetaToServico_A_fkey" FOREIGN KEY ("A") REFERENCES "Etiqueta"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "_EtiquetaToServico" ADD CONSTRAINT "_EtiquetaToServico_B_fkey" FOREIGN KEY ("B") REFERENCES "Servico"("id") ON DELETE CASCADE ON UPDATE CASCADE;
