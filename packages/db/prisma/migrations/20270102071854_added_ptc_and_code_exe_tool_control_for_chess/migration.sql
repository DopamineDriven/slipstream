-- AlterTable
ALTER TABLE "ChessMatch" ADD COLUMN     "allowCodeExecution" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "allowPTC" BOOLEAN NOT NULL DEFAULT true;
