-- Fase 10 — Kanban: novos tipos enum.
--
-- Esta migration só mexe em ENUMs, de propósito. O Postgres não permite USAR um
-- valor de enum recém-adicionado na MESMA transação em que ele foi criado, e o
-- Prisma envolve cada migration numa transação — por isso as colunas/tabelas que
-- referenciam estes tipos ficam na migration seguinte (fase10_kanban).

-- "triagem" é a nova primeira coluna do quadro (chamado recém-chegado, ainda
-- sem cotação). Entra ANTES de "orcamento" para a ordem do enum acompanhar a
-- ordem das colunas.
ALTER TYPE "ServicoStatus" ADD VALUE 'triagem' BEFORE 'orcamento';

-- CreateEnum
CREATE TYPE "CategoriaServico" AS ENUM ('urgencia', 'manutencao', 'limpeza', 'documentacao', 'outros');
